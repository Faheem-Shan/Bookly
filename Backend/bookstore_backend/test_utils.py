"""Shared fixtures for the backend test-suite (imported only by tests)."""
import hashlib
import hmac
from decimal import Decimal

from django.conf import settings
from django.contrib.auth.models import User
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from products.models import Category, Product

VALID_ADDRESS = {
    'full_name': 'Asha Reader',
    'phone': '9876543210',
    'address_line1': '12 Library Road',
    'address_line2': 'Near Park',
    'city': 'Kochi',
    'state': 'Kerala',
    'pincode': '682001',
}


def make_user(username='reader', password='Str0ng!Passw0rd', email=None, **extra):
    user = User.objects.create_user(
        username=username,
        password=password,
        email=email if email is not None else f'{username}@example.com',
        **extra,
    )
    return user


def make_admin(username='admin'):
    return User.objects.create_superuser(username=username, password='Adm1n!Passw0rd', email=f'{username}@example.com')


def jwt_client(user):
    """APIClient authenticated with a real JWT (exercises the auth class)."""
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f'Bearer {RefreshToken.for_user(user).access_token}')
    return client


def make_category(name='Fiction'):
    return Category.objects.create(name=name)


def make_product(category=None, title='Dracula', price='350.00', offer_price=None, stock=10, **extra):
    return Product.objects.create(
        category=category or Category.objects.get_or_create(name='Fiction')[0],
        title=title,
        author=extra.pop('author', 'Bram Stoker'),
        description=extra.pop('description', 'A gothic classic.'),
        price=Decimal(price),
        offer_price=Decimal(offer_price) if offer_price is not None else None,
        stock=stock,
        **extra,
    )


def razorpay_signature(order_id, payment_id, secret=None):
    secret = (secret or settings.RAZORPAY_KEY_SECRET).encode()
    return hmac.new(secret, f'{order_id}|{payment_id}'.encode(), hashlib.sha256).hexdigest()
