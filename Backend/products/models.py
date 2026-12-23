from django.db import models


class Category(models.Model):
    name = models.CharField(max_length=100)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.name


class Product(models.Model):
    category = models.ForeignKey(
        Category,
        on_delete=models.CASCADE,
        related_name='products',
        db_index=True
    )
    title = models.CharField(max_length=200, db_index=True)
    author = models.CharField(max_length=200, db_index=True)
    description = models.TextField()
    price = models.DecimalField(max_digits=10, decimal_places=2)
    offer_price = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    # Changed from BooleanField to PositiveIntegerField for proper inventory management.
    # Allows tracking exact quantity, prevents overselling, and supports stock reservation.
    stock = models.PositiveIntegerField(default=0)
    popular = models.BooleanField(default=False)
    image = models.ImageField(upload_to='products/', null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    is_deleted = models.BooleanField(default=False, db_index=True)

    @property
    def is_in_stock(self):
        return self.stock > 0

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['is_deleted', '-created_at']),
            models.Index(fields=['category', 'is_deleted']),
        ]

    def __str__(self):
        return self.title
