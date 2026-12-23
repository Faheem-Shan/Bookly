from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from django.shortcuts import get_object_or_404
from django.db import transaction

from .models import Cart, CartItem
from products.models import Product
from .serializers import CartSerializer

MAX_CART_QUANTITY = 20


def parse_product_id(raw_value):
    """Return a positive int product id, or None if the value is not one.

    Passing a non-numeric id straight to the ORM raised ValueError -> HTTP 500.
    """
    try:
        product_id = int(raw_value)
    except (TypeError, ValueError):
        return None
    return product_id if product_id > 0 else None


def invalid_product_id_response():
    return Response({'error': 'A valid product_id is required.'}, status=400)


class CartView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        cart, _ = Cart.objects.get_or_create(user=request.user)
        # Prefetch products so serialising N items costs 2 queries, not N+1.
        cart = Cart.objects.prefetch_related('items__product').get(pk=cart.pk)
        serializer = CartSerializer(cart)
        return Response(serializer.data)


class AddToCartView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        product_id = parse_product_id(request.data.get('product_id'))
        if product_id is None:
            return invalid_product_id_response()
        raw_quantity = request.data.get('quantity', 1)
        is_set = request.data.get('is_set', False)

        try:
            quantity = int(raw_quantity)
        except (TypeError, ValueError):
            return Response(
                {'error': 'Quantity must be a whole number.'},
                status=400,
            )

        if quantity < 0:
            return Response(
                {'error': 'Quantity cannot be negative.'},
                status=400,
            )

        if quantity > MAX_CART_QUANTITY:
            return Response(
                {'error': f'Quantity cannot exceed {MAX_CART_QUANTITY}.'},
                status=400,
            )

        with transaction.atomic():
            product = get_object_or_404(
                Product.objects.select_for_update(),
                id=product_id,
                is_deleted=False,
            )
            cart, _ = Cart.objects.get_or_create(user=request.user)

            cart_item, created = CartItem.objects.select_for_update().get_or_create(
                cart=cart,
                product=product,
            )

            requested_quantity = quantity if is_set else (
                quantity + (0 if created else cart_item.quantity)
            )

            if requested_quantity > product.stock:
                # get_or_create above may have just inserted a quantity=1 row;
                # returning early from atomic() would COMMIT it, leaving a
                # phantom item in the cart after an "out of stock" error.
                transaction.set_rollback(True)
                return Response(
                    {'error': f'Only {product.stock} units are available.'},
                    status=400,
                )

            if requested_quantity == 0:
                cart_item.delete()
                return Response({'message': 'Product removed from cart'})

            cart_item.quantity = requested_quantity
            cart_item.save(update_fields=['quantity'])

        return Response({'message': 'Cart updated successfully'})


class RemoveFromCartView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        product_id = parse_product_id(request.data.get('product_id'))
        if product_id is None:
            return invalid_product_id_response()
        cart = get_object_or_404(Cart, user=request.user)

        CartItem.objects.filter(
            cart=cart,
            product_id=product_id
        ).delete()

        return Response({"message": "Product removed from cart"})
