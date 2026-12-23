from decimal import Decimal

from rest_framework.test import APITestCase

from bookstore_backend.test_utils import (
    VALID_ADDRESS, jwt_client, make_admin, make_category, make_product, make_user,
)
from cart.models import Cart, CartItem
from orders.models import Order, OrderItem
from products.models import Category, Product

ADMIN_ENDPOINTS = [
    ('get', '/api/admin/dashboard/'),
    ('get', '/api/admin/users/'),
    ('patch', '/api/admin/users/1/toggle-block/'),
    ('post', '/api/admin/categories/'),
    ('patch', '/api/admin/categories/1/'),
    ('delete', '/api/admin/categories/1/'),
    ('get', '/api/admin/orders/'),
    ('patch', '/api/admin/orders/1/update-status/'),
    ('get', '/api/admin/products/'),
    ('post', '/api/admin/products/'),
    ('get', '/api/admin/products/1/'),
    ('delete', '/api/admin/products/1/'),
]


class AdminPermissionTests(APITestCase):
    def test_customers_get_403_and_anonymous_401(self):
        customer = jwt_client(make_user())
        for method, url in ADMIN_ENDPOINTS:
            self.assertEqual(getattr(customer, method)(url).status_code, 403, f'{method} {url}')
            self.assertEqual(getattr(self.client, method)(url).status_code, 401, f'{method} {url}')

    def test_category_list_is_public(self):
        self.assertEqual(self.client.get('/api/admin/categories/').status_code, 200)


class AdminOrderTests(APITestCase):
    def setUp(self):
        self.admin = jwt_client(make_admin())
        self.customer = make_user('buyer')
        self.book = make_product(title='Dracula', price='300', stock=5)

    def place_cod(self, quantity=2):
        cart, _ = Cart.objects.get_or_create(user=self.customer)
        CartItem.objects.create(cart=cart, product=self.book, quantity=quantity)
        response = jwt_client(self.customer).post('/api/orders/place-cod/', {'shipping_address': VALID_ADDRESS}, format='json')
        return Order.objects.get(pk=response.data['order_id'])

    def set_status(self, order, value):
        return self.admin.patch(f'/api/admin/orders/{order.pk}/update-status/', {'status': value}, format='json')

    def test_lifecycle_and_case_insensitive_status(self):
        order = self.place_cod()
        for value in ('processing', 'SHIPPED', 'Delivered'):
            self.assertEqual(self.set_status(order, value).status_code, 200, value)
        order.refresh_from_db()
        self.assertEqual(order.status, 'DELIVERED')

    def test_invalid_transition_and_value(self):
        order = self.place_cod()
        self.assertEqual(self.set_status(order, 'DELIVERED').status_code, 400)
        self.assertEqual(self.set_status(order, 'LOST').status_code, 400)
        self.assertEqual(self.admin.patch('/api/admin/orders/999999/update-status/', {'status': 'PAID'}).status_code, 404)

    def test_cancel_restores_stock(self):
        order = self.place_cod(quantity=2)
        self.book.refresh_from_db()
        self.assertEqual(self.book.stock, 3)
        self.assertEqual(self.set_status(order, 'CANCELLED').status_code, 200)
        self.book.refresh_from_db()
        self.assertEqual(self.book.stock, 5)

    def test_unpaid_online_order_cannot_be_fulfilled(self):
        order = Order.objects.create(user=self.customer, total_price=Decimal('340'), razorpay_order_id='order_X')
        self.assertEqual(self.set_status(order, 'PROCESSING').status_code, 400)
        self.assertEqual(self.set_status(order, 'PAID').status_code, 400)
        self.assertEqual(self.set_status(order, 'CANCELLED').status_code, 200)

    def test_dashboard_excludes_abandoned_and_cancelled_from_revenue(self):
        self.place_cod(quantity=1)                     # 300 + 40 shipping = 340 counted
        cancelled = self.place_cod(quantity=1)
        self.set_status(cancelled, 'CANCELLED')
        Order.objects.create(user=self.customer, total_price=Decimal('999'), razorpay_order_id='order_abandoned')
        data = self.admin.get('/api/admin/dashboard/').data
        self.assertEqual(data['totalRevenue'], 340.0)
        self.assertEqual(data['totalOrders'], 2)
        self.assertEqual(data['pendingOrders'], 1)

    def test_order_list_labels_payment_and_hides_abandoned(self):
        self.place_cod(quantity=1)
        Order.objects.create(user=self.customer, total_price=1, razorpay_order_id='order_abandoned')
        paid = Order.objects.create(user=self.customer, total_price=1, razorpay_order_id='order_paid',
                                    razorpay_payment_id='pay_1', status='PAID')
        rows = self.admin.get('/api/admin/orders/').data
        self.assertEqual(len(rows), 2)
        methods = {row['id']: row['payment_method'] for row in rows}
        self.assertEqual(methods[paid.pk], 'Online (Razorpay)')
        self.assertIn('Cash on Delivery', methods.values())
        self.assertEqual(len(self.admin.get('/api/admin/orders/?include_abandoned=true').data), 3)


class AdminProductTests(APITestCase):
    def setUp(self):
        self.admin = jwt_client(make_admin())
        self.category = make_category('Fiction')

    def test_create_product_without_offer_price_multipart(self):
        """Regression: the admin form sends offer_price='' when no offer is set."""
        response = self.admin.post('/api/admin/products/', {
            'title': 'New', 'author': 'A', 'category': self.category.pk, 'price': '199',
            'offer_price': '', 'stock': '4', 'description': 'D', 'popular': 'false',
        }, format='multipart')
        self.assertEqual(response.status_code, 201, response.data)
        self.assertIsNone(Product.objects.get(title='New').offer_price)

    def test_delete_is_soft_and_hidden_from_admin_list(self):
        book = make_product(self.category, title='Keep history')
        order = Order.objects.create(user=make_user(), total_price=1)
        OrderItem.objects.create(order=order, product=book, quantity=1, price=1, product_title=book.title)
        self.assertEqual(self.admin.delete(f'/api/admin/products/{book.pk}/').status_code, 204)
        book.refresh_from_db()
        self.assertTrue(book.is_deleted)
        self.assertEqual(OrderItem.objects.get(order=order).product_id, book.pk)  # history intact
        self.assertNotIn(book.pk, [p['id'] for p in self.admin.get('/api/admin/products/').data])
        self.assertEqual(self.admin.get(f'/api/admin/products/{book.pk}/').status_code, 404)

    def test_patch_stock(self):
        book = make_product(self.category)
        self.assertEqual(self.admin.patch(f'/api/admin/products/{book.pk}/', {'stock': 12}, format='json').status_code, 200)
        book.refresh_from_db()
        self.assertEqual(book.stock, 12)


class AdminCategoryTests(APITestCase):
    def setUp(self):
        self.admin = jwt_client(make_admin())

    def test_create_rename_and_duplicate_names(self):
        created = self.admin.post('/api/admin/categories/', {'name': 'Poetry'}, format='json')
        self.assertEqual(created.status_code, 201)
        self.assertEqual(self.admin.post('/api/admin/categories/', {'name': ' poetry '}, format='json').status_code, 400)
        self.assertEqual(self.admin.patch(f"/api/admin/categories/{created.data['id']}/", {'name': 'Verse'}, format='json').status_code, 200)

    def test_cannot_delete_category_with_active_books(self):
        category = make_category('History')
        make_product(category)
        response = self.admin.delete(f'/api/admin/categories/{category.pk}/')
        self.assertEqual(response.status_code, 409)
        self.assertTrue(Category.objects.filter(pk=category.pk).exists())
        self.assertEqual(Product.objects.count(), 1)

    def test_delete_empty_category(self):
        category = make_category('Empty')
        self.assertEqual(self.admin.delete(f'/api/admin/categories/{category.pk}/').status_code, 204)


class AdminUserTests(APITestCase):
    def setUp(self):
        self.admin_user = make_admin()
        self.admin = jwt_client(self.admin_user)

    def test_block_unblock_and_immediate_effect(self):
        customer = make_user('customer')
        customer_client = jwt_client(customer)
        response = self.admin.patch(f'/api/admin/users/{customer.pk}/toggle-block/')
        self.assertTrue(response.data['is_blocked'])
        self.assertEqual(customer_client.get('/api/orders/').status_code, 401)
        self.assertFalse(self.admin.patch(f'/api/admin/users/{customer.pk}/toggle-block/').data['is_blocked'])

    def test_cannot_block_self_or_admins(self):
        self.assertEqual(self.admin.patch(f'/api/admin/users/{self.admin_user.pk}/toggle-block/').status_code, 400)
        other_admin = make_admin('admin2')
        self.assertEqual(self.admin.patch(f'/api/admin/users/{other_admin.pk}/toggle-block/').status_code, 400)

    def test_user_list(self):
        make_user('a')
        make_user('b')
        rows = self.admin.get('/api/admin/users/').data
        self.assertEqual(len(rows), 3)
        self.assertIn('is_blocked', rows[0])
