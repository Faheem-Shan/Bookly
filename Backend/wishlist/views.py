from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from django.shortcuts import get_object_or_404
from django.db.models import Prefetch

from .models import Wishlist
from products.models import Product
from .serializers import WishlistSerializer
from cart.views import parse_product_id, invalid_product_id_response


class WishlistView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        wishlist, _ = Wishlist.objects.get_or_create(user=request.user)
        wishlist = Wishlist.objects.prefetch_related(
            Prefetch(
                'products',
                # Soft-deleted books must not linger in wishlists.
                queryset=Product.objects.filter(is_deleted=False).select_related('category'),
            )
        ).get(pk=wishlist.pk)
        serializer = WishlistSerializer(wishlist)
        return Response(serializer.data)


class AddToWishlistView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        product_id = parse_product_id(request.data.get('product_id'))
        if product_id is None:
            return invalid_product_id_response()
        product = get_object_or_404(Product, id=product_id, is_deleted=False)

        wishlist, _ = Wishlist.objects.get_or_create(user=request.user)
        wishlist.products.add(product)

        return Response({"message": "Product added to wishlist"})

class RemoveFromWishlistView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        product_id = parse_product_id(request.data.get('product_id'))
        if product_id is None:
            return invalid_product_id_response()
        wishlist = get_object_or_404(Wishlist, user=request.user)

        wishlist.products.remove(product_id)
        return Response({"message": "Product removed from wishlist"})
