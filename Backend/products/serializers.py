from rest_framework import serializers
from .models import Category, Product


class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ['id', 'name']

    def validate_name(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError('Category name cannot be blank.')
        duplicates = Category.objects.filter(name__iexact=value)
        if self.instance is not None:
            duplicates = duplicates.exclude(pk=self.instance.pk)
        if duplicates.exists():
            raise serializers.ValidationError('A category with this name already exists.')
        return value


class ProductSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source='category.name', read_only=True)
    is_in_stock = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = [
            'id', 'title', 'author', 'description', 'price', 'offer_price',
            'stock', 'is_in_stock', 'popular', 'image', 'category', 'category_name',
            'created_at',
        ]
        # Never expose is_deleted to the public API

    def get_is_in_stock(self, obj):
        return obj.stock > 0

    def validate(self, attrs):
        price = attrs.get('price', getattr(self.instance, 'price', None))
        offer_price = attrs.get('offer_price', getattr(self.instance, 'offer_price', None))

        if price is not None and price < 0:
            raise serializers.ValidationError({'price': 'Price cannot be negative.'})
        if offer_price is not None:
            if offer_price < 0:
                raise serializers.ValidationError({'offer_price': 'Offer price cannot be negative.'})
            if price is not None and offer_price > price:
                raise serializers.ValidationError(
                    {'offer_price': 'Offer price cannot be higher than the regular price.'}
                )
        return attrs
