import re

from rest_framework import serializers
from .models import Order, OrderItem


class ShippingAddressSerializer(serializers.Serializer):
    """
    Validates the shipping address sent at checkout.

    Previously the address dict was written to the order unchecked: orders
    could be placed with no address at all, a non-dict payload raised
    AttributeError (HTTP 500) and over-long values raised a DB error (HTTP 500).
    Max lengths mirror the Order.shipping_* columns.
    """
    full_name = serializers.CharField(max_length=200)
    phone = serializers.CharField(max_length=20)
    address_line1 = serializers.CharField(max_length=255)
    address_line2 = serializers.CharField(max_length=255, required=False, allow_blank=True, default='')
    city = serializers.CharField(max_length=100)
    state = serializers.CharField(max_length=100)
    pincode = serializers.CharField(max_length=10)

    def validate_phone(self, value):
        digits = re.sub(r'\D', '', value)
        if len(digits) == 12 and digits.startswith('91'):
            digits = digits[2:]
        if not re.fullmatch(r'[6-9]\d{9}', digits):
            raise serializers.ValidationError('Enter a valid 10-digit mobile number.')
        return digits

    def validate_pincode(self, value):
        value = value.strip()
        if not re.fullmatch(r'\d{6}', value):
            raise serializers.ValidationError('Enter a valid 6-digit PIN code.')
        return value

    def to_order_fields(self):
        data = self.validated_data
        return {
            'shipping_full_name': data['full_name'],
            'shipping_phone': data['phone'],
            'shipping_address_line1': data['address_line1'],
            'shipping_address_line2': data.get('address_line2', ''),
            'shipping_city': data['city'],
            'shipping_state': data['state'],
            'shipping_pincode': data['pincode'],
        }


class OrderItemSerializer(serializers.ModelSerializer):
    book_title = serializers.SerializerMethodField()
    product_image = serializers.SerializerMethodField()

    class Meta:
        model = OrderItem
        fields = ['id', 'product', 'product_title', 'book_title', 'quantity', 'price', 'product_image']

    def get_book_title(self, obj):
        if obj.product_title and obj.product_title.strip():
            return obj.product_title
        if obj.product and obj.product.title:
            return obj.product.title
        return "Book Item"

    def get_product_image(self, obj):
        if obj.product and obj.product.image:
            return obj.product.image.url
        return None


class OrderSerializer(serializers.ModelSerializer):
    items = OrderItemSerializer(many=True, read_only=True)
    order_number = serializers.SerializerMethodField()
    payment_method = serializers.SerializerMethodField()

    class Meta:
        model = Order
        fields = [
            'id', 'order_number', 'status', 'total_price', 'created_at',
            'razorpay_order_id', 'razorpay_payment_id', 'payment_method',
            'shipping_full_name', 'shipping_phone',
            'shipping_address_line1', 'shipping_address_line2',
            'shipping_city', 'shipping_state', 'shipping_pincode',
            'items',
        ]

    def get_order_number(self, obj):
        return f"ORD-{10000 + obj.id}"

    def get_payment_method(self, obj):
        return 'ONLINE' if obj.is_online_payment else 'COD'
