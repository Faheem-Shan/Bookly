from rest_framework import serializers
from products.models import Product
from products.serializers import CategorySerializer  # noqa: F401  (re-exported; has name validation)
from orders.models import Order, OrderItem

# --- Order Item Serializer ---
class OrderItemSerializer(serializers.ModelSerializer):
    book_title = serializers.SerializerMethodField()
    product_image = serializers.SerializerMethodField()

    class Meta:
        model = OrderItem
        fields = ['product_title', 'book_title', 'quantity', 'price', 'product_image']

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


# --- Order Serializer (Admin view) ---
class OrderSerializer(serializers.ModelSerializer):
    customer_name = serializers.StringRelatedField(source='user', read_only=True)
    total = serializers.ReadOnlyField(source='total_price')
    items = OrderItemSerializer(many=True, read_only=True)
    payment_method = serializers.SerializerMethodField()
    order_number = serializers.SerializerMethodField()

    class Meta:
        model = Order
        fields = [
            'id', 'order_number', 'customer_name', 'status', 'total', 'created_at',
            'razorpay_payment_id', 'items', 'payment_method',
            'shipping_full_name', 'shipping_city', 'shipping_pincode',
        ]

    def get_order_number(self, obj):
        return f"ORD-{10000 + obj.id}"

    def get_payment_method(self, obj):
        # razorpay_order_id is set when online checkout starts; keying on
        # razorpay_payment_id mislabelled unpaid online orders as COD.
        if obj.is_online_payment:
            if obj.razorpay_payment_id:
                return 'Online (Razorpay)'
            return 'Online (Razorpay) - payment not received'
        return 'Cash on Delivery'


class ProductSerializer(serializers.ModelSerializer):
    category_name = serializers.ReadOnlyField(source='category.name')
    is_in_stock = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = [
            'id', 'title', 'author', 'description', 'price', 'offer_price',
            'stock', 'is_in_stock', 'image', 'category', 'category_name',
            'popular', 'is_deleted', 'created_at',
        ]

    def get_is_in_stock(self, obj):
        return obj.stock > 0