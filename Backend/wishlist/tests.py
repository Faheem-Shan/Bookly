from rest_framework.test import APITestCase

from bookstore_backend.test_utils import jwt_client, make_product, make_user


class WishlistTests(APITestCase):
    def setUp(self):
        self.client = jwt_client(make_user())
        self.book = make_product(title='Dracula')

    def ids(self):
        return [p['id'] for p in self.client.get('/api/wishlist/').data['products']]

    def test_add_list_remove(self):
        self.assertEqual(self.client.post('/api/wishlist/add/', {'product_id': self.book.pk}, format='json').status_code, 200)
        self.client.post('/api/wishlist/add/', {'product_id': self.book.pk}, format='json')  # idempotent
        self.assertEqual(self.ids(), [self.book.pk])
        self.assertEqual(self.client.post('/api/wishlist/remove/', {'product_id': self.book.pk}, format='json').status_code, 200)
        self.assertEqual(self.ids(), [])

    def test_invalid_product_id_400(self):
        self.assertEqual(self.client.post('/api/wishlist/add/', {'product_id': 'abc'}, format='json').status_code, 400)
        self.client.get('/api/wishlist/')
        self.assertEqual(self.client.post('/api/wishlist/remove/', {'product_id': 'abc'}, format='json').status_code, 400)

    def test_deleted_product_cannot_be_added_and_is_hidden(self):
        gone = make_product(title='Gone', is_deleted=True)
        self.assertEqual(self.client.post('/api/wishlist/add/', {'product_id': gone.pk}, format='json').status_code, 404)
        self.client.post('/api/wishlist/add/', {'product_id': self.book.pk}, format='json')
        self.book.is_deleted = True
        self.book.save()
        self.assertEqual(self.ids(), [])

    def test_requires_auth(self):
        self.client.credentials()
        self.assertEqual(self.client.get('/api/wishlist/').status_code, 401)
