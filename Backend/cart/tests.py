from rest_framework.test import APITestCase

from bookstore_backend.test_utils import jwt_client, make_product, make_user
from cart.models import CartItem
from cart.views import MAX_CART_QUANTITY


class CartTests(APITestCase):
    def setUp(self):
        self.user = make_user()
        self.client = jwt_client(self.user)
        self.book = make_product(title='Dracula', price='350', offer_price='210', stock=5)

    def add(self, product_id=None, quantity=1, **extra):
        return self.client.post('/api/cart/add/', {'product_id': product_id or self.book.pk, 'quantity': quantity, **extra}, format='json')

    def cart_items(self):
        return self.client.get('/api/cart/').data['items']

    def test_requires_authentication(self):
        self.client.credentials()
        self.assertEqual(self.client.get('/api/cart/').status_code, 401)
        self.assertEqual(self.client.post('/api/cart/add/', {'product_id': self.book.pk}).status_code, 401)

    def test_add_accumulates_and_exposes_prices(self):
        self.assertEqual(self.add(quantity=2).status_code, 200)
        self.assertEqual(self.add(quantity=1).status_code, 200)
        items = self.cart_items()
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]['quantity'], 3)
        self.assertEqual(items[0]['product_price'], '350.00')
        self.assertEqual(items[0]['product_offer_price'], '210.00')

    def test_cannot_exceed_stock(self):
        self.add(quantity=4)
        response = self.add(quantity=2)
        self.assertEqual(response.status_code, 400)
        self.assertIn('Only 5', response.data['error'])
        self.assertEqual(self.cart_items()[0]['quantity'], 4)

    def test_rejected_add_of_new_product_leaves_no_phantom_item(self):
        """Regression (found in browser E2E): over-stock add of a product not yet
        in the cart returned 400 but committed a quantity=1 cart row."""
        response = self.add(quantity=6)  # stock is 5
        self.assertEqual(response.status_code, 400)
        self.assertEqual(self.cart_items(), [])
        self.assertFalse(CartItem.objects.exists())

    def test_quantity_validation(self):
        self.assertEqual(self.add(quantity=-1).status_code, 400)
        self.assertEqual(self.add(quantity='two').status_code, 400)
        self.assertEqual(self.add(quantity=MAX_CART_QUANTITY + 1).status_code, 400)

    def test_set_quantity_and_set_zero_removes(self):
        self.add(quantity=3)
        self.assertEqual(self.add(quantity=1, is_set=True).status_code, 200)
        self.assertEqual(self.cart_items()[0]['quantity'], 1)
        self.add(quantity=0, is_set=True)
        self.assertEqual(self.cart_items(), [])

    def test_invalid_product_id_is_400_not_500(self):
        for bad in ('abc', None, -4, '1.5'):
            response = self.client.post('/api/cart/add/', {'product_id': bad}, format='json')
            self.assertEqual(response.status_code, 400, bad)
        self.assertEqual(self.client.post('/api/cart/remove/', {'product_id': 'abc'}, format='json').status_code, 400)

    def test_unknown_or_deleted_product_404(self):
        self.assertEqual(self.add(product_id=999999).status_code, 404)
        gone = make_product(title='Gone', is_deleted=True)
        self.assertEqual(self.add(product_id=gone.pk).status_code, 404)

    def test_remove(self):
        self.add()
        self.assertEqual(self.client.post('/api/cart/remove/', {'product_id': self.book.pk}, format='json').status_code, 200)
        self.assertEqual(self.cart_items(), [])

    def test_carts_are_isolated_per_user(self):
        self.add(quantity=2)
        other = jwt_client(make_user('other'))
        self.assertEqual(other.get('/api/cart/').data['items'], [])
        # Other user removing the same product id must not touch our cart
        other.post('/api/cart/add/', {'product_id': self.book.pk}, format='json')
        other.post('/api/cart/remove/', {'product_id': self.book.pk}, format='json')
        self.assertEqual(self.cart_items()[0]['quantity'], 2)

    def test_cart_read_has_no_n_plus_one(self):
        for i in range(6):
            self.add(product_id=make_product(title=f'B{i}').pk)
        self.client.get('/api/cart/')  # warm-up (cart already exists)
        # auth user + profile + cart get_or_create + cart refetch + items prefetch + products prefetch
        with self.assertNumQueries(6):
            response = self.client.get('/api/cart/')
        self.assertEqual(len(response.data['items']), 6)
        self.assertEqual(CartItem.objects.count(), 6)
