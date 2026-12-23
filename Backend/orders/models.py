from django.db import models
from django.contrib.auth.models import User
from products.models import Product


class Order(models.Model):
    STATUS_CHOICES = [
        ('PENDING', 'Pending'),
        ('PAID', 'Paid'),
        ('PROCESSING', 'Processing'),
        ('SHIPPED', 'Shipped'),
        ('DELIVERED', 'Delivered'),
        ('CANCELLED', 'Cancelled'),
        ('FAILED', 'Failed'),
    ]

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='orders', db_index=True)
    total_price = models.DecimalField(max_digits=10, decimal_places=2)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='PENDING', db_index=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    # Razorpay payment references - stored server-side for verification
    razorpay_order_id = models.CharField(max_length=100, blank=True, null=True)
    razorpay_payment_id = models.CharField(max_length=100, blank=True, null=True)
    razorpay_signature = models.CharField(max_length=200, blank=True, null=True)

    # Shipping address snapshot - captured at time of order, not linked to a live record
    shipping_full_name = models.CharField(max_length=200, blank=True)
    shipping_phone = models.CharField(max_length=20, blank=True)
    shipping_address_line1 = models.CharField(max_length=255, blank=True)
    shipping_address_line2 = models.CharField(max_length=255, blank=True)
    shipping_city = models.CharField(max_length=100, blank=True)
    shipping_state = models.CharField(max_length=100, blank=True)
    shipping_pincode = models.CharField(max_length=10, blank=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"Order #{self.id} by {self.user.username} [{self.status}]"

    @property
    def is_online_payment(self):
        """Razorpay orders get a razorpay_order_id when checkout starts; COD orders never do."""
        return bool(self.razorpay_order_id)

    @property
    def is_awaiting_online_payment(self):
        """A Razorpay checkout that was started but never verified (abandoned or failed in the browser)."""
        return self.is_online_payment and not self.razorpay_payment_id


class OrderItem(models.Model):
    order = models.ForeignKey(Order, related_name='items', on_delete=models.CASCADE)
    product = models.ForeignKey(Product, on_delete=models.SET_NULL, null=True)
    quantity = models.PositiveIntegerField()
    # Price is snapshotted at time of purchase so historical orders are accurate
    price = models.DecimalField(max_digits=10, decimal_places=2)
    # Denormalise product title in case product is deleted later
    product_title = models.CharField(max_length=200, default='')

    def __str__(self):
        return f"{self.product_title} x {self.quantity}"
