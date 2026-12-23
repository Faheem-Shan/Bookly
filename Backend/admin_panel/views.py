import logging

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import IsAdminUser
from django.db import transaction
from django.db.models import F, Q, Sum

from products.models import Product, Category
from orders.models import Order
from orders.tasks import send_order_status_email
from accounts.models import User
from accounts.token_utils import revoke_user_refresh_tokens
from products.serializers import ProductSerializer
from accounts.serializers import UserSerializer
from .serializers import CategorySerializer, OrderSerializer

logger = logging.getLogger(__name__)

ORDER_STATUS_TRANSITIONS = {
    'PENDING': {'PAID', 'PROCESSING', 'CANCELLED', 'FAILED'},
    'PAID': {'PROCESSING'},
    'PROCESSING': {'SHIPPED', 'CANCELLED'},
    'SHIPPED': {'DELIVERED'},
    'DELIVERED': set(),
    'CANCELLED': set(),
    'FAILED': {'PENDING'},
}

# Razorpay checkouts that were started but never verified: no money received,
# no order items, no stock deducted. They must not count as orders or revenue.
ABANDONED_ONLINE_CHECKOUT = Q(razorpay_order_id__isnull=False, razorpay_payment_id__isnull=True)


class AdminDashboardStats(APIView):
    permission_classes = [IsAdminUser]

    def get(self, request):
        try:
            real_orders = Order.objects.exclude(ABANDONED_ONLINE_CHECKOUT)
            total_orders = real_orders.count()
            pending_count = real_orders.filter(status="PENDING").count()
            delivered_count = real_orders.filter(status="DELIVERED").count()

            # Revenue: exclude cancelled/failed orders and unpaid online checkouts
            revenue_query = real_orders.exclude(status__in=['CANCELLED', 'FAILED']).aggregate(total=Sum('total_price'))
            total_revenue = revenue_query.get('total') or 0

            # 5 Most Recent Orders
            recent_orders = real_orders.select_related('user').prefetch_related('items__product').order_by('-created_at')[:5]
            recent_orders_data = OrderSerializer(recent_orders, many=True).data

            # Out of stock items (active)
            out_of_stock_qs = Product.objects.filter(stock=0, is_deleted=False).values('id', 'title', 'price', 'category__name')[:5]

            return Response({
                "totalProducts": Product.objects.filter(is_deleted=False).count(),
                "totalUsers": User.objects.count(),
                "totalOrders": total_orders,
                "deliveredOrders": delivered_count,
                "pendingOrders": pending_count,
                "outOfStock": Product.objects.filter(stock=0, is_deleted=False).count(),
                "totalRevenue": float(total_revenue),
                "recentOrders": recent_orders_data,
                "outOfStockProducts": list(out_of_stock_qs),
            })
        except Exception:
            logger.exception('Admin dashboard stats failed')
            return Response({"error": "Failed to load dashboard stats"}, status=500)

class AdminUserListView(APIView):
    permission_classes = [IsAdminUser]

    def get(self, request):
        users = User.objects.select_related('profile').order_by('-date_joined')
        serializer = UserSerializer(users, many=True)
        return Response(serializer.data)

    def patch(self, request, pk):
        try:
            target_user = User.objects.get(pk=pk)

            # Prevent blocking self or any admin/staff/superuser
            if target_user == request.user:
                return Response({"error": "You cannot block your own account"}, status=status.HTTP_400_BAD_REQUEST)

            if target_user.is_staff or target_user.is_superuser or (hasattr(target_user, 'profile') and target_user.profile.role == 'admin'):
                return Response({"error": "Admin accounts cannot be blocked"}, status=status.HTTP_400_BAD_REQUEST)

            profile = getattr(target_user, 'profile', None)
            if not profile:
                return Response({"error": "This user has no profile record"}, status=status.HTTP_400_BAD_REQUEST)

            with transaction.atomic():
                profile.is_blocked = not profile.is_blocked
                profile.save(update_fields=['is_blocked'])
                if profile.is_blocked:
                    revoke_user_refresh_tokens(target_user)

            return Response({"message": "User status updated", "is_blocked": profile.is_blocked})
        except User.DoesNotExist:
            return Response({"error": "User not found"}, status=status.HTTP_404_NOT_FOUND)


class CategoryListCreateView(APIView):

    def get_permissions(self):
        if self.request.method == 'POST':
            return [IsAdminUser()]
        return []

    def get(self, request):
        categories = Category.objects.all().order_by('name')
        serializer = CategorySerializer(categories, many=True)
        return Response(serializer.data)

    def post(self, request):
        serializer = CategorySerializer(data=request.data)
        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

class CategoryDetailView(APIView):
    permission_classes = [IsAdminUser]

    def patch(self, request, pk):
        try:
            category = Category.objects.get(pk=pk)
            serializer = CategorySerializer(category, data=request.data, partial=True)
            if serializer.is_valid():
                serializer.save()
                return Response(serializer.data)
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        except Category.DoesNotExist:
            return Response(status=status.HTTP_404_NOT_FOUND)

    def delete(self, request, pk):
        try:
            category = Category.objects.get(pk=pk)
        except Category.DoesNotExist:
            return Response(status=status.HTTP_404_NOT_FOUND)

        # Product.category is on_delete=CASCADE: deleting a category used to
        # hard-delete every book in it (and their cart rows). Refuse instead.
        active_count = category.products.filter(is_deleted=False).count()
        if active_count:
            return Response(
                {"error": f"This category still has {active_count} active book(s). "
                          "Move or delete them before deleting the category."},
                status=status.HTTP_409_CONFLICT,
            )
        category.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

# ---  Order Management ---
class AdminOrderListView(APIView):
    permission_classes = [IsAdminUser]

    def get(self, request):
        try:
            orders = Order.objects.all()
            if request.query_params.get('include_abandoned') != 'true':
                orders = orders.exclude(ABANDONED_ONLINE_CHECKOUT)
            orders = orders.select_related('user').prefetch_related('items__product').order_by('-created_at')
            serializer = OrderSerializer(orders, many=True)
            return Response(serializer.data)
        except Exception:
            logger.exception('Admin order list failed')
            return Response({"error": "Failed to fetch orders"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

class AdminOrderUpdateStatusView(APIView):
    permission_classes = [IsAdminUser]

    def patch(self, request, pk):
        try:
            with transaction.atomic():
                order = Order.objects.select_for_update().get(pk=pk)
                raw_status = request.data.get('status')
                if not isinstance(raw_status, str) or not raw_status.strip():
                    return Response({"error": "Status not provided"}, status=status.HTTP_400_BAD_REQUEST)

                new_status = raw_status.strip().upper()
                allowed_statuses = dict(Order.STATUS_CHOICES)
                if new_status not in allowed_statuses:
                    return Response(
                        {"error": "Invalid order status", "allowed_statuses": list(allowed_statuses)},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

                old_status = order.status
                if new_status == old_status:
                    return Response({"message": "Status unchanged", "status": order.status})

                if new_status not in ORDER_STATUS_TRANSITIONS.get(old_status, set()):
                    return Response(
                        {"error": f"Cannot change order status from {old_status} to {new_status}"},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

                # An online order is only fulfilled once its payment is verified
                # (PAID). Unpaid or failed Razorpay orders have no items and no
                # money received, so they can only be cancelled or failed.
                if (
                    order.is_online_payment and old_status in ('PENDING', 'FAILED')
                    and new_status not in ('CANCELLED', 'FAILED')
                ):
                    return Response(
                        {"error": "This online order's payment was never verified. "
                                  "It can only be cancelled or marked failed."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

                if new_status == 'CANCELLED':
                    # Stock was deducted when the order was placed; give it back.
                    for item in order.items.select_related('product'):
                        if item.product_id:
                            Product.objects.filter(pk=item.product_id).update(stock=F('stock') + item.quantity)

                order.status = new_status
                order.save(update_fields=['status'])

            # If status changed, send notification email asynchronously
            try:
                send_order_status_email.delay(order.id, new_status)
            except Exception:
                logger.exception('Failed to queue status email for order %s', order.id)

            return Response({"message": "Status updated", "status": order.status})
        except Order.DoesNotExist:
            return Response({"error": "Order not found"}, status=status.HTTP_404_NOT_FOUND)


class AdminProductListView(APIView):
    permission_classes = [IsAdminUser]

    def get(self, request):
        # Soft-deleted books are hidden here too, otherwise "deleted" products
        # reappear in the admin catalogue after a reload.
        products = Product.objects.filter(is_deleted=False).select_related('category').order_by('-id')
        serializer = ProductSerializer(products, many=True)
        return Response(serializer.data)

    def post(self, request):
        serializer = ProductSerializer(data=request.data)
        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

class AdminProductDetailView(APIView):
    permission_classes = [IsAdminUser]

    def _get_product(self, pk):
        return Product.objects.get(pk=pk, is_deleted=False)

    def get(self, request, pk):
        try:
            product = self._get_product(pk)
            serializer = ProductSerializer(product)
            return Response(serializer.data)
        except Product.DoesNotExist:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)

    def put(self, request, pk):
        try:
            product = self._get_product(pk)
            serializer = ProductSerializer(product, data=request.data)
            if serializer.is_valid():
                serializer.save()
                return Response(serializer.data)
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        except Product.DoesNotExist:
            return Response(status=status.HTTP_404_NOT_FOUND)

    def patch(self, request, pk):
        try:
            product = self._get_product(pk)
            serializer = ProductSerializer(product, data=request.data, partial=True)
            if serializer.is_valid():
                serializer.save()
                return Response(serializer.data)
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        except Product.DoesNotExist:
            return Response(status=status.HTTP_404_NOT_FOUND)

    def delete(self, request, pk):
        try:
            product = self._get_product(pk)
        except Product.DoesNotExist:
            return Response(status=status.HTTP_404_NOT_FOUND)
        # Soft delete, consistent with the public ProductViewSet. A hard delete
        # cascaded to cart items and nulled OrderItem.product (losing images
        # and links in order history).
        product.is_deleted = True
        product.save(update_fields=['is_deleted'])
        return Response(status=status.HTTP_204_NO_CONTENT)
