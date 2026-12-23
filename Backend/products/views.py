from django.db import models
from django.db.models.functions import Coalesce
from decimal import Decimal, InvalidOperation

from rest_framework import viewsets, generics, status, filters
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny, IsAdminUser, IsAuthenticatedOrReadOnly, SAFE_METHODS
from rest_framework.decorators import action
from rest_framework.response import Response

from .models import Category, Product
from .serializers import CategorySerializer, ProductSerializer


class IsAdminOrReadOnly(IsAuthenticatedOrReadOnly):
    """
    Custom permission:
    - GET / HEAD / OPTIONS  → allowed for everyone (public catalogue)
    - POST / PUT / PATCH / DELETE → allowed only for staff/superusers
    """
    def has_permission(self, request, view):
        if request.method in SAFE_METHODS:
            return True
        return bool(request.user and request.user.is_staff)


class CategoryViewSet(viewsets.ReadOnlyModelViewSet):
    """Public read-only category list."""
    queryset = Category.objects.all().order_by('name')
    serializer_class = CategorySerializer
    permission_classes = [AllowAny]
    # The shop filter needs every category; paging at 8 silently hid the rest.
    pagination_class = None


class ProductViewSet(viewsets.ModelViewSet):
    """
    Public catalogue: any visitor can list and retrieve products.
    Only staff (admin) can create, update, or delete products.
    """
    queryset = Product.objects.filter(is_deleted=False)
    serializer_class = ProductSerializer
    permission_classes = [IsAdminOrReadOnly]

    def get_queryset(self):
        queryset = Product.objects.filter(is_deleted=False)
        effective_price = Coalesce(
            'offer_price',
            'price',
            output_field=models.DecimalField(max_digits=10, decimal_places=2),
        )

        # 1. SEARCH: title or author
        search_query = self.request.query_params.get('search')
        if search_query:
            queryset = queryset.filter(
                models.Q(title__icontains=search_query) |
                models.Q(author__icontains=search_query)
            )

        # 2. CATEGORY FILTER
        category = self.request.query_params.get('category')
        if category and category != 'All':
            queryset = queryset.filter(category__name__iexact=category)

        # 3. AUTHOR FILTER
        author = self.request.query_params.get('author')
        if author:
            queryset = queryset.filter(author__icontains=author.strip())

        # 4. PRICE FILTERS use the effective customer price.
        for parameter, lookup in (('min_price', 'gte'), ('max_price', 'lte')):
            raw_price = self.request.query_params.get(parameter)
            if raw_price:
                try:
                    price = Decimal(raw_price)
                except (InvalidOperation, TypeError, ValueError):
                    raise ValidationError({parameter: 'Must be a valid number.'})
                if price < 0:
                    raise ValidationError({parameter: 'Must be non-negative.'})
                queryset = queryset.annotate(effective_price=effective_price).filter(
                    **{f'effective_price__{lookup}': price}
                )

        # 5. STOCK FILTER
        in_stock = self.request.query_params.get('in_stock')
        if in_stock:
            if in_stock.lower() == 'true':
                queryset = queryset.filter(stock__gt=0)
            elif in_stock.lower() == 'false':
                queryset = queryset.filter(stock=0)
            else:
                raise ValidationError({'in_stock': 'Must be true or false.'})

        # 6. POPULAR FILTER
        popular = self.request.query_params.get('popular')
        if popular == 'true':
            queryset = queryset.filter(popular=True)

        # 7. SORT
        sort_option = self.request.query_params.get('sort')
        if sort_option in ('price-asc', 'cheapest'):
            queryset = queryset.annotate(effective_price=effective_price).order_by('effective_price')
        elif sort_option in ('price-desc', 'most-expensive'):
            queryset = queryset.annotate(effective_price=effective_price).order_by('-effective_price')
        else:
            queryset = queryset.order_by('-id')

        return queryset.select_related('category').distinct()

    def perform_destroy(self, instance):
        """Soft delete: set is_deleted=True instead of removing the row."""
        instance.is_deleted = True
        instance.save(update_fields=['is_deleted'])

    @action(detail=True, methods=['patch'], url_path='toggle-stock', permission_classes=[IsAdminUser])
    def toggle_stock(self, request, pk=None):
        """Admin-only: toggle stock between 0 and a default restock quantity."""
        product = self.get_object()
        # If currently out of stock (0), restock to 10; otherwise zero it out
        product.stock = 0 if product.stock > 0 else 10
        product.save(update_fields=['stock'])
        return Response({
            'success': True,
            'stock': product.stock,
            'is_in_stock': product.is_in_stock,
        })

    @action(detail=True, methods=['patch'], url_path='set-stock', permission_classes=[IsAdminUser])
    def set_stock(self, request, pk=None):
        """Admin-only: set exact stock quantity."""
        product = self.get_object()
        qty = request.data.get('quantity')
        if qty is None or not str(qty).isdigit():
            return Response({'error': 'quantity must be a non-negative integer'}, status=status.HTTP_400_BAD_REQUEST)
        product.stock = int(qty)
        product.save(update_fields=['stock'])
        return Response({'success': True, 'stock': product.stock})


class CategoryProductListView(generics.ListAPIView):
    """Public: list in-stock products filtered by category name."""
    serializer_class = ProductSerializer
    permission_classes = [AllowAny]
    # The category page has no pagination controls; with the global page size
    # of 8 every book after the eighth was unreachable.
    pagination_class = None

    def get_queryset(self):
        category_name = self.kwargs['category_name']
        return (
            Product.objects
            .filter(category__name__iexact=category_name, is_deleted=False)
            .select_related('category')
            .filter(stock__gt=0)
            .order_by('-id')
        )
