from decimal import Decimal
from unittest import mock

from django.core import mail
from django.test import override_settings
from rest_framework.test import APITestCase

from bookstore_backend.test_utils import (
    VALID_ADDRESS, jwt_client, make_product, make_user, razorpay_signature,
)
from cart.models import Cart, CartItem
from orders.models import Order, OrderItem


class CheckoutBase(APITestCase):
    def setUp(self):
        self.user = make_user('buyer')
        self.client = jwt_client(self.user)
        # 210 (offer) x2 = 420 -> below 499 so +40 shipping = 460.00
        self.book = make_product(title='Dracula', price='350', offer_price='210', stock=5)
        self.cart = Cart.objects.create(user=self.user)
        CartItem.objects.create(cart=self.cart, product=self.book, quantity=2)

    def refresh_stock(self):
        self.book.refresh_from_db()
        return self.book.stock


class CODCheckoutTests(CheckoutBase):
    url = '/api/orders/place-cod/'

    def test_cod_order_success(self):
        response = self.client.post(self.url, {'shipping_address': VALID_ADDRESS}, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        order = Order.objects.get(pk=response.data['order_id'])
        self.assertEqual(order.status, 'PENDING')
        self.assertEqual(order.total_price, Decimal('460.00'))
        self.assertEqual(order.shipping_city, 'Kochi')
        self.assertFalse(order.is_online_payment)
        item = OrderItem.objects.get(order=order)
        self.assertEqual((item.quantity, item.price, item.product_title), (2, Decimal('210.00'), 'Dracula'))
        self.assertEqual(self.refresh_stock(), 3)
        self.assertFalse(CartItem.objects.filter(cart=self.cart).exists())
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn(f'ORD-{10000 + order.id}', mail.outbox[0].subject)

    def test_free_shipping_at_threshold(self):
        CartItem.objects.filter(cart=self.cart).update(quantity=3)  # 630 >= 499
        response = self.client.post(self.url, {'shipping_address': VALID_ADDRESS}, format='json')
        self.assertEqual(Order.objects.get(pk=response.data['order_id']).total_price, Decimal('630.00'))

    def test_client_supplied_total_is_ignored(self):
        response = self.client.post(self.url, {'shipping_address': VALID_ADDRESS, 'total_price': '1.00', 'amount': 1}, format='json')
        self.assertEqual(Order.objects.get(pk=response.data['order_id']).total_price, Decimal('460.00'))

    def test_address_validation(self):
        cases = [
            {},                                                        # missing
            {'shipping_address': 'just a string'},                     # wrong type (was HTTP 500)
            {'shipping_address': {**VALID_ADDRESS, 'pincode': '12'}},  # bad PIN
            {'shipping_address': {**VALID_ADDRESS, 'phone': '123'}},   # bad phone
            {'shipping_address': {**VALID_ADDRESS, 'full_name': 'x' * 300}},  # too long (was HTTP 500)
            {'shipping_address': {**VALID_ADDRESS, 'city': ''}},       # blank required
        ]
        for payload in cases:
            response = self.client.post(self.url, payload, format='json')
            self.assertEqual(response.status_code, 400, payload)
            self.assertIn('error', response.data)
        self.assertEqual(Order.objects.count(), 0)
        self.assertEqual(self.refresh_stock(), 5)

    def test_insufficient_stock_rolls_back(self):
        self.book.stock = 1
        self.book.save()
        response = self.client.post(self.url, {'shipping_address': VALID_ADDRESS}, format='json')
        self.assertEqual(response.status_code, 400)
        self.assertIn('Insufficient stock', response.data['error'])
        self.assertEqual(Order.objects.count(), 0)
        self.assertTrue(CartItem.objects.filter(cart=self.cart).exists())

    def test_deleted_product_cannot_be_checked_out(self):
        self.book.is_deleted = True
        self.book.save()
        response = self.client.post(self.url, {'shipping_address': VALID_ADDRESS}, format='json')
        self.assertEqual(response.status_code, 400)
        self.assertIn('no longer available', response.data['error'])

    def test_empty_cart(self):
        CartItem.objects.all().delete()
        self.assertEqual(self.client.post(self.url, {'shipping_address': VALID_ADDRESS}, format='json').status_code, 400)

    def test_requires_auth(self):
        self.client.credentials()
        self.assertEqual(self.client.post(self.url, {'shipping_address': VALID_ADDRESS}, format='json').status_code, 401)


def fake_gateway(order_id='order_TEST123', amount=46000, captured=True, order_status='paid'):
    client = mock.MagicMock()
    client.order.create.return_value = {'id': order_id, 'amount': amount, 'currency': 'INR'}
    client.order.fetch.return_value = {'id': order_id, 'amount': amount, 'currency': 'INR', 'status': order_status}
    client.payment.fetch.return_value = {
        'id': 'pay_TEST456', 'order_id': order_id, 'amount': amount, 'currency': 'INR',
        'status': 'captured' if captured else 'authorized', 'captured': captured,
    }
    return client


class RazorpayCreateTests(CheckoutBase):
    url = '/api/orders/create-payment/'

    def test_create_payment_uses_server_side_amount(self):
        gateway = fake_gateway()
        with mock.patch('orders.views._razorpay_client', return_value=gateway):
            response = self.client.post(self.url, {'shipping_address': VALID_ADDRESS, 'amount': 100}, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data['amount'], 46000)
        gateway.order.create.assert_called_once()
        self.assertEqual(gateway.order.create.call_args[0][0]['amount'], 46000)
        order = Order.objects.get(pk=response.data['db_order_id'])
        self.assertEqual((order.status, order.razorpay_order_id), ('PENDING', 'order_TEST123'))
        self.assertTrue(order.is_awaiting_online_payment)
        # No stock is taken and no items are created until payment is verified
        self.assertEqual(self.refresh_stock(), 5)
        self.assertEqual(order.items.count(), 0)

    def test_stock_checked_before_taking_payment(self):
        self.book.stock = 1
        self.book.save()
        gateway = fake_gateway()
        with mock.patch('orders.views._razorpay_client', return_value=gateway):
            response = self.client.post(self.url, {'shipping_address': VALID_ADDRESS}, format='json')
        self.assertEqual(response.status_code, 400)
        gateway.order.create.assert_not_called()
        self.assertEqual(Order.objects.count(), 0)

    def test_address_required_before_payment(self):
        gateway = fake_gateway()
        with mock.patch('orders.views._razorpay_client', return_value=gateway):
            response = self.client.post(self.url, {}, format='json')
        self.assertEqual(response.status_code, 400)
        gateway.order.create.assert_not_called()

    def test_gateway_error_returns_502_not_500(self):
        gateway = fake_gateway()
        gateway.order.create.side_effect = Exception('network down')
        with mock.patch('orders.views._razorpay_client', return_value=gateway):
            response = self.client.post(self.url, {'shipping_address': VALID_ADDRESS}, format='json')
        self.assertEqual(response.status_code, 502)
        self.assertEqual(Order.objects.count(), 0)

    @override_settings(RAZORPAY_KEY_SECRET='')
    def test_missing_keys_returns_503(self):
        response = self.client.post(self.url, {'shipping_address': VALID_ADDRESS}, format='json')
        self.assertEqual(response.status_code, 503)


class RazorpayVerifyTests(CheckoutBase):
    url = '/api/orders/verify-payment/'

    def setUp(self):
        super().setUp()
        self.order = Order.objects.create(
            user=self.user, total_price=Decimal('460.00'), status='PENDING', razorpay_order_id='order_TEST123',
            shipping_full_name='Asha', shipping_city='Kochi',
        )

    def payload(self, **overrides):
        data = {
            'db_order_id': self.order.pk,
            'razorpay_order_id': 'order_TEST123',
            'razorpay_payment_id': 'pay_TEST456',
            'razorpay_signature': razorpay_signature('order_TEST123', 'pay_TEST456'),
        }
        data.update(overrides)
        return data

    def verify(self, gateway=None, client=None, **overrides):
        with mock.patch('orders.views._razorpay_client', return_value=gateway or fake_gateway()):
            return (client or self.client).post(self.url, self.payload(**overrides), format='json')

    def test_valid_payment_marks_paid_deducts_stock_clears_cart(self):
        response = self.verify()
        self.assertEqual(response.status_code, 200, response.data)
        self.order.refresh_from_db()
        self.assertEqual(self.order.status, 'PAID')
        self.assertEqual(self.order.razorpay_payment_id, 'pay_TEST456')
        self.assertEqual(self.order.items.count(), 1)
        self.assertEqual(self.refresh_stock(), 3)
        self.assertFalse(CartItem.objects.filter(cart=self.cart).exists())
        self.assertEqual(len(mail.outbox), 1)

    def test_replay_is_rejected(self):
        self.assertEqual(self.verify().status_code, 200)
        CartItem.objects.create(cart=self.cart, product=self.book, quantity=2)
        self.assertEqual(self.verify().status_code, 404)
        self.assertEqual(self.refresh_stock(), 3)

    def test_forged_signature_rejected(self):
        response = self.verify(razorpay_signature='0' * 64)
        self.assertEqual(response.status_code, 400)
        self.order.refresh_from_db()
        self.assertEqual(self.order.status, 'PENDING')
        self.assertEqual(self.refresh_stock(), 5)

    def test_other_users_order_is_not_accessible(self):
        attacker = jwt_client(make_user('attacker'))
        self.assertEqual(self.verify(client=attacker).status_code, 404)

    def test_amount_mismatch_rejected(self):
        response = self.verify(gateway=fake_gateway(amount=100))
        self.assertEqual(response.status_code, 400)

    def test_uncaptured_payment_rejected(self):
        response = self.verify(gateway=fake_gateway(captured=False, order_status='attempted'))
        self.assertEqual(response.status_code, 400)

    def test_gateway_lookup_failure_502(self):
        gateway = fake_gateway()
        gateway.payment.fetch.side_effect = Exception('timeout')
        self.assertEqual(self.verify(gateway=gateway).status_code, 502)

    def test_malformed_fields_400(self):
        self.assertEqual(self.verify(db_order_id='abc').status_code, 400)
        self.assertEqual(self.verify(razorpay_signature=['x']).status_code, 400)
        self.assertEqual(self.client.post(self.url, {}, format='json').status_code, 400)

    def test_captured_payment_with_sold_out_stock_is_recorded_as_failed(self):
        self.book.stock = 1
        self.book.save()
        response = self.verify()
        self.assertEqual(response.status_code, 400)
        self.assertIn('refunded', response.data['error'])
        self.order.refresh_from_db()
        self.assertEqual(self.order.status, 'FAILED')
        self.assertEqual(self.order.razorpay_payment_id, 'pay_TEST456')
        self.assertEqual(self.refresh_stock(), 1)


class OrderHistoryTests(CheckoutBase):
    def test_lists_only_own_real_orders_without_n_plus_one(self):
        self.client.post('/api/orders/place-cod/', {'shipping_address': VALID_ADDRESS}, format='json')
        for i in range(3):
            book = make_product(title=f'Extra {i}', stock=5)
            CartItem.objects.create(cart=self.cart, product=book, quantity=1)
        self.client.post('/api/orders/place-cod/', {'shipping_address': VALID_ADDRESS}, format='json')
        # abandoned online checkout + someone else's order
        Order.objects.create(user=self.user, total_price=1, razorpay_order_id='order_abandoned')
        Order.objects.create(user=make_user('someone'), total_price=1)

        with self.assertNumQueries(5):  # user, profile, orders, items, products
            response = self.client.get('/api/orders/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data), 2)
        self.assertTrue(all(o['payment_method'] == 'COD' for o in response.data))
