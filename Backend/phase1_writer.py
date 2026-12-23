import os

FILES = {}

# ─── 1. orders/models.py ──────────────────────────────────────────────────────
FILES['Backend/orders/models.py'] = """from django.db import models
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
"""

# ─── 2. orders/serializers.py ─────────────────────────────────────────────────
FILES['Backend/orders/serializers.py'] = """from rest_framework import serializers
from .models import Order, OrderItem


class OrderItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = OrderItem
        fields = ['id', 'product', 'product_title', 'quantity', 'price']


class OrderSerializer(serializers.ModelSerializer):
    items = OrderItemSerializer(many=True, read_only=True)

    class Meta:
        model = Order
        fields = [
            'id', 'status', 'total_price', 'created_at',
            'razorpay_order_id', 'razorpay_payment_id',
            'shipping_full_name', 'shipping_phone',
            'shipping_address_line1', 'shipping_address_line2',
            'shipping_city', 'shipping_state', 'shipping_pincode',
            'items',
        ]
"""

# ─── 3. orders/views.py ───────────────────────────────────────────────────────
FILES['Backend/orders/views.py'] = """import hmac
import hashlib
import razorpay
from decimal import Decimal

from django.conf import settings
from django.db import transaction

from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework import status

from cart.models import Cart
from .models import Order, OrderItem
from .serializers import OrderSerializer


def _razorpay_client():
    return razorpay.Client(auth=(settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET))


class CreateRazorpayOrder(APIView):
    \"\"\"
    Step 1 of Razorpay flow.
    The backend CALCULATES the total from the database cart — never from the client.
    Creates a pending Razorpay order and stores the razorpay_order_id on the DB order.
    \"\"\"
    permission_classes = [IsAuthenticated]

    def post(self, request):
        try:
            cart = Cart.objects.prefetch_related('items__product').get(user=request.user)
        except Cart.DoesNotExist:
            return Response({'error': 'Cart not found'}, status=status.HTTP_404_NOT_FOUND)

        items = cart.items.all()
        if not items.exists():
            return Response({'error': 'Cart is empty'}, status=status.HTTP_400_BAD_REQUEST)

        # Server-side total calculation — client cannot tamper with this
        total = Decimal('0')
        for item in items:
            unit_price = item.product.offer_price or item.product.price
            total += unit_price * item.quantity

        # Add shipping and tax (same as frontend display, but authoritative)
        tax = (total * Decimal('0.02')).quantize(Decimal('0.01'))
        shipping = Decimal('10.00')
        grand_total = total + tax + shipping

        amount_paise = int(grand_total * 100)  # Razorpay expects paise (INR × 100)

        client = _razorpay_client()
        rz_order = client.order.create({
            'amount': amount_paise,
            'currency': 'INR',
            'payment_capture': 1,
        })

        # Collect shipping address from request body
        shipping_data = request.data.get('shipping_address', {})

        # Create the DB order in PENDING state NOW — linked to the Razorpay order
        db_order = Order.objects.create(
            user=request.user,
            total_price=grand_total,
            status='PENDING',
            razorpay_order_id=rz_order['id'],
            shipping_full_name=shipping_data.get('full_name', ''),
            shipping_phone=shipping_data.get('phone', ''),
            shipping_address_line1=shipping_data.get('address_line1', ''),
            shipping_address_line2=shipping_data.get('address_line2', ''),
            shipping_city=shipping_data.get('city', ''),
            shipping_state=shipping_data.get('state', ''),
            shipping_pincode=shipping_data.get('pincode', ''),
        )

        return Response({
            'razorpay_order_id': rz_order['id'],
            'amount': amount_paise,
            'currency': 'INR',
            'key': settings.RAZORPAY_KEY_ID,
            'db_order_id': db_order.id,
        })


class VerifyAndPlaceOrderView(APIView):
    \"\"\"
    Step 2 of Razorpay flow.
    Verifies the HMAC signature from Razorpay before marking the order as PAID.
    Deducts stock and clears the cart inside a single atomic transaction.
    \"\"\"
    permission_classes = [IsAuthenticated]

    def post(self, request):
        razorpay_order_id = request.data.get('razorpay_order_id')
        razorpay_payment_id = request.data.get('razorpay_payment_id')
        razorpay_signature = request.data.get('razorpay_signature')
        db_order_id = request.data.get('db_order_id')

        if not all([razorpay_order_id, razorpay_payment_id, razorpay_signature, db_order_id]):
            return Response({'error': 'Missing payment verification fields'}, status=status.HTTP_400_BAD_REQUEST)

        # ── HMAC Signature Verification ──────────────────────────────────────
        # Razorpay signs: razorpay_order_id|razorpay_payment_id with KEY_SECRET
        key_secret = settings.RAZORPAY_KEY_SECRET.encode('utf-8')
        message = f'{razorpay_order_id}|{razorpay_payment_id}'.encode('utf-8')
        expected_signature = hmac.new(key_secret, message, hashlib.sha256).hexdigest()

        if not hmac.compare_digest(expected_signature, razorpay_signature):
            return Response({'error': 'Payment verification failed. Invalid signature.'}, status=status.HTTP_400_BAD_REQUEST)

        # ── Fetch the existing PENDING order ─────────────────────────────────
        try:
            order = Order.objects.select_for_update().get(
                id=db_order_id,
                user=request.user,
                razorpay_order_id=razorpay_order_id,
                status='PENDING',
            )
        except Order.DoesNotExist:
            return Response({'error': 'Order not found or already processed'}, status=status.HTTP_404_NOT_FOUND)

        # ── Atomic: deduct stock, create order items, clear cart ─────────────
        with transaction.atomic():
            cart = Cart.objects.prefetch_related('items__product').get(user=request.user)

            # Validate stock & lock rows to prevent race conditions
            from products.models import Product
            for item in cart.items.select_related('product'):
                product = Product.objects.select_for_update().get(pk=item.product.pk)
                if product.stock < item.quantity:
                    return Response(
                        {'error': f'Insufficient stock for "{product.title}". Available: {product.stock}'},
                        status=status.HTTP_400_BAD_REQUEST
                    )

            # Create order items and deduct stock
            for item in cart.items.select_related('product'):
                product = Product.objects.select_for_update().get(pk=item.product.pk)
                unit_price = product.offer_price or product.price

                OrderItem.objects.create(
                    order=order,
                    product=product,
                    product_title=product.title,
                    quantity=item.quantity,
                    price=unit_price,
                )
                product.stock -= item.quantity
                product.save(update_fields=['stock'])

            # Mark order PAID and store payment IDs
            order.status = 'PAID'
            order.razorpay_payment_id = razorpay_payment_id
            order.razorpay_signature = razorpay_signature
            order.save(update_fields=['status', 'razorpay_payment_id', 'razorpay_signature'])

            # Clear cart
            cart.items.all().delete()

        return Response({'message': 'Payment verified and order placed successfully.', 'order_id': order.id})


class PlaceOrderCODView(APIView):
    \"\"\"
    Cash on Delivery (COD) order placement.
    No payment gateway — order is created atomically with stock deduction.
    \"\"\"
    permission_classes = [IsAuthenticated]

    def post(self, request):
        shipping_data = request.data.get('shipping_address', {})

        with transaction.atomic():
            try:
                cart = Cart.objects.prefetch_related('items__product').get(user=request.user)
            except Cart.DoesNotExist:
                return Response({'error': 'Cart not found'}, status=status.HTTP_404_NOT_FOUND)

            if not cart.items.exists():
                return Response({'error': 'Cart is empty'}, status=status.HTTP_400_BAD_REQUEST)

            # Validate stock for all items first
            from products.models import Product
            for item in cart.items.select_related('product'):
                product = Product.objects.select_for_update().get(pk=item.product.pk)
                if product.stock < item.quantity:
                    return Response(
                        {'error': f'Insufficient stock for "{product.title}". Available: {product.stock}'},
                        status=status.HTTP_400_BAD_REQUEST
                    )

            # Calculate total server-side
            total = Decimal('0')
            for item in cart.items.select_related('product'):
                unit_price = item.product.offer_price or item.product.price
                total += unit_price * item.quantity

            tax = (total * Decimal('0.02')).quantize(Decimal('0.01'))
            shipping = Decimal('10.00')
            grand_total = total + tax + shipping

            # Create order
            order = Order.objects.create(
                user=request.user,
                total_price=grand_total,
                status='PENDING',
                shipping_full_name=shipping_data.get('full_name', ''),
                shipping_phone=shipping_data.get('phone', ''),
                shipping_address_line1=shipping_data.get('address_line1', ''),
                shipping_address_line2=shipping_data.get('address_line2', ''),
                shipping_city=shipping_data.get('city', ''),
                shipping_state=shipping_data.get('state', ''),
                shipping_pincode=shipping_data.get('pincode', ''),
            )

            # Create items and deduct stock
            for item in cart.items.select_related('product'):
                product = Product.objects.select_for_update().get(pk=item.product.pk)
                unit_price = product.offer_price or product.price

                OrderItem.objects.create(
                    order=order,
                    product=product,
                    product_title=product.title,
                    quantity=item.quantity,
                    price=unit_price,
                )
                product.stock -= item.quantity
                product.save(update_fields=['stock'])

            # Clear cart
            cart.items.all().delete()

        return Response({'message': 'COD order placed successfully.', 'order_id': order.id})


class OrderListView(APIView):
    \"\"\"Returns the authenticated user's order history.\"\"\"
    permission_classes = [IsAuthenticated]

    def get(self, request):
        orders = (
            Order.objects
            .filter(user=request.user)
            .prefetch_related('items')
            .order_by('-created_at')
        )
        serializer = OrderSerializer(orders, many=True, context={'request': request})
        return Response(serializer.data)
"""

# ─── 4. orders/urls.py ────────────────────────────────────────────────────────
FILES['Backend/orders/urls.py'] = """from django.urls import path
from .views import CreateRazorpayOrder, VerifyAndPlaceOrderView, PlaceOrderCODView, OrderListView

urlpatterns = [
    # Step 1: Create Razorpay order (server-side amount calculation)
    path('create-payment/', CreateRazorpayOrder.as_view(), name='create-razorpay-order'),
    # Step 2: Verify Razorpay signature and place order (atomic, with stock deduction)
    path('verify-payment/', VerifyAndPlaceOrderView.as_view(), name='verify-razorpay-payment'),
    # COD orders
    path('place-cod/', PlaceOrderCODView.as_view(), name='place-cod-order'),
    # Order history
    path('', OrderListView.as_view(), name='order-list'),
]
"""

# ─── 5. products/views.py ─────────────────────────────────────────────────────
FILES['Backend/products/views.py'] = """from django.db import models
from rest_framework import viewsets, generics, status, filters
from rest_framework.permissions import AllowAny, IsAdminUser, IsAuthenticatedOrReadOnly, SAFE_METHODS
from rest_framework.decorators import action
from rest_framework.response import Response

from .models import Category, Product
from .serializers import CategorySerializer, ProductSerializer


class IsAdminOrReadOnly(IsAuthenticatedOrReadOnly):
    \"\"\"
    Custom permission:
    - GET / HEAD / OPTIONS  → allowed for everyone (public catalogue)
    - POST / PUT / PATCH / DELETE → allowed only for staff/superusers
    \"\"\"
    def has_permission(self, request, view):
        if request.method in SAFE_METHODS:
            return True
        return bool(request.user and request.user.is_staff)


class CategoryViewSet(viewsets.ReadOnlyModelViewSet):
    \"\"\"Public read-only category list.\"\"\"
    queryset = Category.objects.all()
    serializer_class = CategorySerializer
    permission_classes = [AllowAny]


class ProductViewSet(viewsets.ModelViewSet):
    \"\"\"
    Public catalogue: any visitor can list and retrieve products.
    Only staff (admin) can create, update, or delete products.
    \"\"\"
    queryset = Product.objects.filter(is_deleted=False)
    serializer_class = ProductSerializer
    permission_classes = [IsAdminOrReadOnly]

    def get_queryset(self):
        queryset = Product.objects.filter(is_deleted=False)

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

        # 3. POPULAR FILTER
        popular = self.request.query_params.get('popular')
        if popular == 'true':
            queryset = queryset.filter(popular=True)

        # 4. SORT
        sort_option = self.request.query_params.get('sort')
        if sort_option == 'price-asc':
            queryset = queryset.order_by('price')
        elif sort_option == 'price-desc':
            queryset = queryset.order_by('-price')
        else:
            queryset = queryset.order_by('-id')

        return queryset.select_related('category').distinct()

    def perform_destroy(self, instance):
        \"\"\"Soft delete: set is_deleted=True instead of removing the row.\"\"\"
        instance.is_deleted = True
        instance.save(update_fields=['is_deleted'])

    @action(detail=True, methods=['patch'], url_path='toggle-stock', permission_classes=[IsAdminUser])
    def toggle_stock(self, request, pk=None):
        \"\"\"Admin-only: toggle stock between 0 and a default restock quantity.\"\"\"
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
        \"\"\"Admin-only: set exact stock quantity.\"\"\"
        product = self.get_object()
        qty = request.data.get('quantity')
        if qty is None or not str(qty).isdigit():
            return Response({'error': 'quantity must be a non-negative integer'}, status=status.HTTP_400_BAD_REQUEST)
        product.stock = int(qty)
        product.save(update_fields=['stock'])
        return Response({'success': True, 'stock': product.stock})


class CategoryProductListView(generics.ListAPIView):
    \"\"\"Public: list products filtered by category name.\"\"\"
    serializer_class = ProductSerializer
    permission_classes = [AllowAny]

    def get_queryset(self):
        category_name = self.kwargs['category_name']
        return (
            Product.objects
            .filter(category__name__iexact=category_name, is_deleted=False)
            .select_related('category')
            .filter(stock__gt=0)
        )
"""

# ─── 6. settings.py security hardening ───────────────────────────────────────
FILES['Backend/bookstore_backend/settings.py'] = """import os
from pathlib import Path
from datetime import timedelta
from dotenv import load_dotenv

# 1. Path Definitions & Env Loading
BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(os.path.join(BASE_DIR, '.env'))

# 2. Security Settings
SECRET_KEY = os.getenv('SECRET_KEY')
if not SECRET_KEY:
    raise ValueError(
        'SECRET_KEY is not set in the environment. '
        'Add it to your .env file before running the server.'
    )

DEBUG = os.getenv('DEBUG', 'False') == 'True'

ALLOWED_HOSTS = [
    h.strip()
    for h in os.getenv('ALLOWED_HOSTS', 'localhost,127.0.0.1').split(',')
    if h.strip()
] + ['.onrender.com']

# 3. Application Definition
INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',

    # Third-party
    'rest_framework',
    'corsheaders',
    'django_filters',
    'rest_framework_simplejwt',
    'drf_yasg',

    # Local apps
    'accounts',
    'products',
    'cart',
    'orders',
    'wishlist',
    'admin_panel',
]

MIDDLEWARE = [
    'corsheaders.middleware.CorsMiddleware',
    'django.middleware.security.SecurityMiddleware',
    'whitenoise.middleware.WhiteNoiseMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
    # NOTE: AdminErrorHandlerMiddleware removed — it was leaking internal
    # error details (stack traces, DB schemas) in error responses.
    # DRF's built-in exception handler returns safe JSON errors instead.
]

ROOT_URLCONF = 'bookstore_backend.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'bookstore_backend.wsgi.application'

# 4. Database (PostgreSQL via dj_database_url)
import dj_database_url

DATABASE_URL = os.getenv('DATABASE_URL')
if not DATABASE_URL:
    raise ValueError('DATABASE_URL is not set in the environment.')

DATABASES = {
    'default': dj_database_url.config(default=DATABASE_URL, conn_max_age=600)
}

# 5. Password Validation
AUTH_PASSWORD_VALIDATORS = [
    {'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator'},
    {
        'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator',
        'OPTIONS': {'min_length': 8},
    },
    {'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator'},
    {'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator'},
]

# 6. Internationalization
LANGUAGE_CODE = 'en-us'
TIME_ZONE = 'UTC'
USE_I18N = True
USE_TZ = True

# 7. Static and Media Files
STATIC_URL = '/static/'
STATIC_ROOT = os.path.join(BASE_DIR, 'staticfiles')

MEDIA_URL = '/media/'
MEDIA_ROOT = BASE_DIR / 'media'

# 8. DRF & JWT Settings
REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': (
        'rest_framework_simplejwt.authentication.JWTAuthentication',
    ),
    # Default is IsAuthenticated — individual views override with AllowAny where needed
    'DEFAULT_PERMISSION_CLASSES': (
        'rest_framework.permissions.IsAuthenticated',
    ),
    'DEFAULT_PAGINATION_CLASS': 'rest_framework.pagination.PageNumberPagination',
    'PAGE_SIZE': 8,
    # Rate limiting: applied globally, tightened per-view on auth endpoints
    'DEFAULT_THROTTLE_CLASSES': [
        'rest_framework.throttling.AnonRateThrottle',
        'rest_framework.throttling.UserRateThrottle',
    ],
    'DEFAULT_THROTTLE_RATES': {
        'anon': '60/minute',
        'user': '300/minute',
        'auth': '10/minute',   # Scoped throttle for login/register/forgot-password
    },
}

SIMPLE_JWT = {
    'ACCESS_TOKEN_LIFETIME': timedelta(minutes=60),
    'REFRESH_TOKEN_LIFETIME': timedelta(days=7),
    'AUTH_HEADER_TYPES': ('Bearer',),
    'ROTATE_REFRESH_TOKENS': True,
    'BLACKLIST_AFTER_ROTATION': False,  # Enable after adding simplejwt.token_blacklist app
}

# CORS — restrict to known origins in production
_CORS_ORIGINS_ENV = os.getenv('CORS_ALLOWED_ORIGINS', '')
if _CORS_ORIGINS_ENV:
    CORS_ALLOWED_ORIGINS = [o.strip() for o in _CORS_ORIGINS_ENV.split(',') if o.strip()]
else:
    # Development fallback — tighten in production via CORS_ALLOWED_ORIGINS env var
    CORS_ALLOW_ALL_ORIGINS = DEBUG  # True only in dev; False in production

# 9. Swagger/Redoc API Docs
SWAGGER_SETTINGS = {
    'SECURITY_DEFINITIONS': {
        'Bearer': {
            'type': 'apiKey',
            'name': 'Authorization',
            'in': 'header',
        }
    },
    'USE_SESSION_AUTH': False,
    'PERSIST_AUTH': True,
}

# 10. Email (SMTP)
EMAIL_BACKEND = 'django.core.mail.backends.smtp.EmailBackend'
EMAIL_HOST = 'smtp.gmail.com'
EMAIL_PORT = 587
EMAIL_USE_TLS = True
EMAIL_HOST_USER = os.getenv('EMAIL_HOST_USER')
EMAIL_HOST_PASSWORD = os.getenv('EMAIL_HOST_PASSWORD')
DEFAULT_FROM_EMAIL = EMAIL_HOST_USER

# Frontend base URL — used in password reset emails (no hardcoded localhost!)
FRONTEND_BASE_URL = os.getenv('FRONTEND_BASE_URL', 'http://localhost:5173')

# 11. Razorpay Settings
RAZORPAY_KEY_ID = os.getenv('RAZORPAY_KEY_ID')
RAZORPAY_KEY_SECRET = os.getenv('RAZORPAY_KEY_SECRET')
"""

for path, content in FILES.items():
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8') as f:
        f.write(content)
    print(f'Written: {path}')

print('All files written successfully.')
