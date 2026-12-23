import hmac
import hashlib
import logging
import razorpay
from decimal import Decimal

from django.conf import settings
from django.db import transaction

from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework import status

from cart.models import Cart
from products.models import Product
from .models import Order, OrderItem
from .serializers import OrderSerializer, ShippingAddressSerializer
from .tasks import send_order_confirmation_email

logger = logging.getLogger(__name__)

FREE_SHIPPING_THRESHOLD = Decimal('499.00')
SHIPPING_FEE = Decimal('40.00')


class CheckoutError(Exception):
    """A customer-facing checkout validation failure (returned as HTTP 400)."""


def _razorpay_configured():
    return bool(settings.RAZORPAY_KEY_ID and settings.RAZORPAY_KEY_SECRET)


def _razorpay_client():
    return razorpay.Client(auth=(settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET))


def _unit_price(product):
    return product.offer_price or product.price


def _calculate_order_total(items):
    subtotal = Decimal('0')
    for item in items:
        subtotal += _unit_price(item.product) * item.quantity

    shipping = Decimal('0.00') if subtotal >= FREE_SHIPPING_THRESHOLD else SHIPPING_FEE
    return subtotal + shipping


def _validated_shipping(request):
    """Return Order shipping_* field values, or a 400 Response."""
    raw = request.data.get('shipping_address')
    if not isinstance(raw, dict):
        return None, Response(
            {'error': 'A shipping address is required.', 'shipping_address': ['This field is required.']},
            status=status.HTTP_400_BAD_REQUEST,
        )
    serializer = ShippingAddressSerializer(data=raw)
    if not serializer.is_valid():
        first_field, messages = next(iter(serializer.errors.items()))
        return None, Response(
            {
                'error': f'Invalid shipping address ({first_field.replace("_", " ")}): {messages[0]}',
                'shipping_address': serializer.errors,
            },
            status=status.HTTP_400_BAD_REQUEST,
        )
    return serializer.to_order_fields(), None


def _check_items_purchasable(items, products_by_id=None):
    """
    Raise CheckoutError if any cart item is no longer sold or lacks stock.

    `products_by_id` lets callers pass row-locked Product instances; otherwise
    the item's (possibly prefetched) product is used.
    """
    for item in items:
        product = products_by_id[item.product_id] if products_by_id else item.product
        if product.is_deleted:
            raise CheckoutError(f'"{product.title}" is no longer available. Please remove it from your cart.')
        if product.stock < item.quantity:
            raise CheckoutError(f'Insufficient stock for "{product.title}". Available: {product.stock}')


def _lock_products(items):
    """Lock every product in the cart with ONE query, in pk order (avoids deadlocks)."""
    product_ids = sorted({item.product_id for item in items})
    return {
        product.pk: product
        for product in Product.objects.select_for_update().filter(pk__in=product_ids).order_by('pk')
    }


def _create_items_and_deduct_stock(order, items, products_by_id):
    order_items = []
    for item in items:
        product = products_by_id[item.product_id]
        order_items.append(OrderItem(
            order=order,
            product=product,
            product_title=product.title,
            quantity=item.quantity,
            price=_unit_price(product),
        ))
        product.stock -= item.quantity
    OrderItem.objects.bulk_create(order_items)
    Product.objects.bulk_update(products_by_id.values(), ['stock'])


def _queue_confirmation_email(order_id):
    try:
        send_order_confirmation_email.delay(order_id)
    except Exception:
        # Queuing failure must not fail an order that is already committed.
        logger.exception('Failed to queue order confirmation email for order %s', order_id)


class CreateRazorpayOrder(APIView):
    """
    Step 1 of Razorpay flow.
    The backend CALCULATES the total from the database cart — never from the client.
    Creates a pending Razorpay order and stores the razorpay_order_id on the DB order.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        shipping_fields, error_response = _validated_shipping(request)
        if error_response:
            return error_response

        try:
            cart = Cart.objects.prefetch_related('items__product').get(user=request.user)
        except Cart.DoesNotExist:
            return Response({'error': 'Cart not found'}, status=status.HTTP_404_NOT_FOUND)

        items = list(cart.items.all())
        if not items:
            return Response({'error': 'Cart is empty'}, status=status.HTTP_400_BAD_REQUEST)

        # Check stock BEFORE taking money. Previously a customer could pay for an
        # out-of-stock or deleted book and only fail at verification time.
        try:
            _check_items_purchasable(items)
        except CheckoutError as exc:
            return Response({'error': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        if not _razorpay_configured():
            logger.error('Razorpay keys are not configured; cannot start online payment.')
            return Response(
                {'error': 'Online payment is currently unavailable. Please use Cash on Delivery.'},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        # Server-side total calculation — client cannot tamper with this.
        grand_total = _calculate_order_total(items)
        amount_paise = int(grand_total * 100)  # Razorpay expects paise (INR × 100)

        try:
            rz_order = _razorpay_client().order.create({
                'amount': amount_paise,
                'currency': 'INR',
                'payment_capture': 1,
            })
        except Exception:
            logger.exception('Razorpay order creation failed for user %s', request.user.pk)
            return Response(
                {'error': 'Unable to start online payment right now. Please try again.'},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        # Create the DB order in PENDING state NOW — linked to the Razorpay order
        db_order = Order.objects.create(
            user=request.user,
            total_price=grand_total,
            status='PENDING',
            razorpay_order_id=rz_order['id'],
            **shipping_fields,
        )

        return Response({
            'razorpay_order_id': rz_order['id'],
            'amount': amount_paise,
            'currency': 'INR',
            'key': settings.RAZORPAY_KEY_ID,
            'db_order_id': db_order.id,
        })


class VerifyAndPlaceOrderView(APIView):
    """
    Step 2 of Razorpay flow.
    Verifies the HMAC signature from Razorpay before marking the order as PAID.
    Deducts stock and clears the cart inside a single atomic transaction.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        razorpay_order_id = request.data.get('razorpay_order_id')
        razorpay_payment_id = request.data.get('razorpay_payment_id')
        razorpay_signature = request.data.get('razorpay_signature')
        db_order_id = request.data.get('db_order_id')

        if not all([razorpay_order_id, razorpay_payment_id, razorpay_signature, db_order_id]):
            return Response({'error': 'Missing payment verification fields'}, status=status.HTTP_400_BAD_REQUEST)

        if not all(isinstance(v, str) for v in (razorpay_order_id, razorpay_payment_id, razorpay_signature)):
            return Response({'error': 'Invalid payment verification fields'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            db_order_id = int(db_order_id)
        except (TypeError, ValueError):
            return Response({'error': 'Invalid order id'}, status=status.HTTP_400_BAD_REQUEST)

        if not _razorpay_configured():
            logger.error('Razorpay keys are not configured; cannot verify payment.')
            return Response({'error': 'Unable to verify payment right now.'}, status=status.HTTP_503_SERVICE_UNAVAILABLE)

        try:
            order = Order.objects.get(
                id=db_order_id,
                user=request.user,
                razorpay_order_id=razorpay_order_id,
                status='PENDING',
            )
        except Order.DoesNotExist:
            return Response({'error': 'Order not found or already processed'}, status=status.HTTP_404_NOT_FOUND)

        # ── HMAC Signature Verification ──────────────────────────────────────
        # Razorpay signs: razorpay_order_id|razorpay_payment_id with KEY_SECRET
        key_secret = settings.RAZORPAY_KEY_SECRET.encode('utf-8')
        message = f'{razorpay_order_id}|{razorpay_payment_id}'.encode('utf-8')
        expected_signature = hmac.new(key_secret, message, hashlib.sha256).hexdigest()

        if not hmac.compare_digest(expected_signature, razorpay_signature):
            return Response({'error': 'Payment verification failed. Invalid signature.'}, status=status.HTTP_400_BAD_REQUEST)

        expected_amount = int(order.total_price * 100)

        try:
            client = _razorpay_client()
            gateway_order = client.order.fetch(razorpay_order_id)
            gateway_payment = client.payment.fetch(razorpay_payment_id)
        except Exception:
            logger.exception('Razorpay verification lookup failed for order %s', order.id)
            return Response({'error': 'Unable to verify payment with Razorpay.'}, status=status.HTTP_502_BAD_GATEWAY)

        payment_captured = gateway_payment.get('captured') in (True, 1, '1')
        gateway_data_matches = (
            gateway_order.get('id') == razorpay_order_id and
            gateway_order.get('amount') == expected_amount and
            gateway_order.get('currency') == 'INR' and
            gateway_order.get('status') == 'paid' and
            gateway_payment.get('order_id') == razorpay_order_id and
            gateway_payment.get('amount') == expected_amount and
            gateway_payment.get('currency') == 'INR' and
            gateway_payment.get('status') == 'captured' and
            payment_captured
        )

        if not gateway_data_matches:
            return Response(
                {'error': 'Payment verification failed. Gateway payment details do not match the order.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # ── Atomic: lock the order, deduct stock, create order items, clear cart
        with transaction.atomic():
            try:
                order = Order.objects.select_for_update().get(
                    id=db_order_id,
                    user=request.user,
                    razorpay_order_id=razorpay_order_id,
                    status='PENDING',
                )
            except Order.DoesNotExist:
                return Response({'error': 'Order not found or already processed'}, status=status.HTTP_404_NOT_FOUND)

            if Order.objects.filter(razorpay_payment_id=razorpay_payment_id).exclude(pk=order.pk).exists():
                return Response({'error': 'Payment has already been processed'}, status=status.HTTP_400_BAD_REQUEST)

            try:
                cart = Cart.objects.get(user=request.user)
            except Cart.DoesNotExist:
                cart = None
            items = list(cart.items.all()) if cart else []

            try:
                if not items:
                    raise CheckoutError('Cart is empty')
                products_by_id = _lock_products(items)
                for item in items:
                    item.product = products_by_id[item.product_id]
                if _calculate_order_total(items) != order.total_price:
                    raise CheckoutError('Cart changed after payment was created. Please start checkout again.')
                _check_items_purchasable(items, products_by_id)
            except CheckoutError as exc:
                # The money HAS been captured at this point. Record the payment
                # on a FAILED order so it is visible to admins for refund instead
                # of leaving an anonymous PENDING row.
                order.status = 'FAILED'
                order.razorpay_payment_id = razorpay_payment_id
                order.razorpay_signature = razorpay_signature
                order.save(update_fields=['status', 'razorpay_payment_id', 'razorpay_signature'])
                logger.error(
                    'REFUND REQUIRED: payment %s captured for order %s but fulfilment failed: %s',
                    razorpay_payment_id, order.id, exc,
                )
                return Response(
                    {'error': f'{exc} Your payment was received and will be refunded.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            _create_items_and_deduct_stock(order, items, products_by_id)

            # Mark order PAID and store payment IDs
            order.status = 'PAID'
            order.razorpay_payment_id = razorpay_payment_id
            order.razorpay_signature = razorpay_signature
            order.save(update_fields=['status', 'razorpay_payment_id', 'razorpay_signature'])

            cart.items.all().delete()

        _queue_confirmation_email(order.id)
        return Response({'message': 'Payment verified and order placed successfully.', 'order_id': order.id})


class PlaceOrderCODView(APIView):
    """
    Cash on Delivery (COD) order placement.
    No payment gateway — order is created atomically with stock deduction.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        shipping_fields, error_response = _validated_shipping(request)
        if error_response:
            return error_response

        with transaction.atomic():
            try:
                cart = Cart.objects.get(user=request.user)
            except Cart.DoesNotExist:
                return Response({'error': 'Cart not found'}, status=status.HTTP_404_NOT_FOUND)

            items = list(cart.items.all())
            if not items:
                return Response({'error': 'Cart is empty'}, status=status.HTTP_400_BAD_REQUEST)

            products_by_id = _lock_products(items)
            for item in items:
                item.product = products_by_id[item.product_id]
            try:
                _check_items_purchasable(items, products_by_id)
            except CheckoutError as exc:
                return Response({'error': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

            # Calculate total server-side
            grand_total = _calculate_order_total(items)

            order = Order.objects.create(
                user=request.user,
                total_price=grand_total,
                status='PENDING',
                **shipping_fields,
            )
            _create_items_and_deduct_stock(order, items, products_by_id)

            cart.items.all().delete()

        _queue_confirmation_email(order.id)
        return Response({'message': 'COD order placed successfully.', 'order_id': order.id})


class OrderListView(APIView):
    """Returns the authenticated user's order history."""
    permission_classes = [IsAuthenticated]

    def get(self, request):
        orders = (
            Order.objects
            .filter(user=request.user)
            # Abandoned Razorpay checkouts (never paid, no items) are not orders
            # from the customer's point of view.
            .exclude(razorpay_order_id__isnull=False, razorpay_payment_id__isnull=True)
            .prefetch_related('items__product')
            .order_by('-created_at')
        )
        serializer = OrderSerializer(orders, many=True, context={'request': request})
        return Response(serializer.data)
