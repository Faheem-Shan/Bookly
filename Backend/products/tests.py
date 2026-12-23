from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase
from django.contrib.auth.models import User

from bookstore_backend.test_utils import jwt_client, make_category, make_product, make_user
from .models import Product, Category


class ProductTests(APITestCase):
    """Original tests (kept) — admin catalogue behaviour."""

    def setUp(self):
        self.admin_user = User.objects.create_superuser(
            username='admin',
            password='password123',
            email='admin@test.com'
        )
        self.client.force_authenticate(user=self.admin_user)
        self.category = Category.objects.create(name="Science")
        self.active_book = Product.objects.create(
            category=self.category, title="Cosmos", author="Carl Sagan",
            price=25.00, stock=True, is_deleted=False,
        )
        self.deleted_book = Product.objects.create(
            category=self.category, title="Old Theory", author="Unknown",
            price=5.00, stock=True, is_deleted=True,
        )

    def test_soft_delete_filtering(self):
        response = self.client.get(reverse('product-list'))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        results = response.data.get('results', response.data)
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]['title'], "Cosmos")

    def test_toggle_stock_action(self):
        url = reverse('product-toggle-stock', kwargs={'pk': self.active_book.pk})
        response = self.client.patch(url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.active_book.refresh_from_db()
        self.assertFalse(self.active_book.stock)

    def test_search_functionality(self):
        response = self.client.get(reverse('product-list'), {'search': 'Cosmos'})
        results = response.data.get('results', response.data)
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]['title'], "Cosmos")


class CatalogueAccessTests(APITestCase):
    def setUp(self):
        self.category = make_category('Fiction')
        self.book = make_product(self.category, title='Dracula')
        self.list_url = reverse('product-list')
        self.payload = {
            'title': 'New Book', 'author': 'Someone', 'description': 'Desc',
            'price': '100.00', 'stock': 5, 'category': self.category.pk,
        }

    def test_anonymous_can_browse(self):
        self.assertEqual(self.client.get(self.list_url).status_code, 200)
        self.assertEqual(self.client.get(reverse('product-detail', args=[self.book.pk])).status_code, 200)

    def test_anonymous_cannot_write(self):
        self.assertEqual(self.client.post(self.list_url, self.payload).status_code, 401)

    def test_customer_cannot_write(self):
        client = jwt_client(make_user())
        self.assertEqual(client.post(self.list_url, self.payload).status_code, 403)
        self.assertEqual(client.delete(reverse('product-detail', args=[self.book.pk])).status_code, 403)
        self.assertEqual(client.patch(reverse('product-set-stock', args=[self.book.pk]), {'quantity': 1}).status_code, 403)

    def test_soft_deleted_product_detail_404(self):
        self.book.is_deleted = True
        self.book.save()
        self.assertEqual(self.client.get(reverse('product-detail', args=[self.book.pk])).status_code, 404)

    def test_is_deleted_not_exposed(self):
        data = self.client.get(reverse('product-detail', args=[self.book.pk])).data
        self.assertNotIn('is_deleted', data)


class ProductValidationTests(APITestCase):
    def setUp(self):
        self.client.force_authenticate(User.objects.create_superuser('a', 'a@x.com', 'pw'))
        self.category = make_category()
        self.base = {'title': 'T', 'author': 'A', 'description': 'D', 'stock': 1, 'category': self.category.pk}

    def test_negative_price_rejected(self):
        response = self.client.post(reverse('product-list'), {**self.base, 'price': '-1.00'})
        self.assertEqual(response.status_code, 400)
        self.assertIn('price', response.data)

    def test_offer_price_above_price_rejected(self):
        response = self.client.post(reverse('product-list'), {**self.base, 'price': '100', 'offer_price': '150'})
        self.assertEqual(response.status_code, 400)
        self.assertIn('offer_price', response.data)

    def test_valid_offer_accepted(self):
        response = self.client.post(reverse('product-list'), {**self.base, 'price': '100', 'offer_price': '80'})
        self.assertEqual(response.status_code, 201)

    def test_set_stock_validation(self):
        book = make_product(self.category)
        url = reverse('product-set-stock', args=[book.pk])
        self.assertEqual(self.client.patch(url, {'quantity': -3}).status_code, 400)
        self.assertEqual(self.client.patch(url, {'quantity': 'abc'}).status_code, 400)
        self.assertEqual(self.client.patch(url, {'quantity': 7}).data['stock'], 7)


class FilterAndSortTests(APITestCase):
    def setUp(self):
        self.fiction = make_category('Fiction')
        self.history = make_category('History')
        # effective prices: 300 (offer), 200, 500
        self.a = make_product(self.fiction, title='Alpha', price='400', offer_price='300', stock=3, author='Ann')
        self.b = make_product(self.history, title='Beta', price='200', stock=0, author='Bob')
        self.c = make_product(self.fiction, title='Gamma', price='500', stock=1, author='Cat')

    def titles(self, params):
        response = self.client.get(reverse('product-list'), params)
        self.assertEqual(response.status_code, 200, response.data)
        return [p['title'] for p in response.data['results']]

    def test_category_filter_case_insensitive(self):
        self.assertCountEqual(self.titles({'category': 'fiction'}), ['Alpha', 'Gamma'])

    def test_price_filter_uses_effective_price(self):
        self.assertCountEqual(self.titles({'max_price': '350'}), ['Alpha', 'Beta'])
        self.assertCountEqual(self.titles({'min_price': '250', 'max_price': '450'}), ['Alpha'])

    def test_invalid_price_filter_400(self):
        self.assertEqual(self.client.get(reverse('product-list'), {'min_price': 'abc'}).status_code, 400)
        self.assertEqual(self.client.get(reverse('product-list'), {'min_price': '-5'}).status_code, 400)

    def test_in_stock_filter(self):
        self.assertCountEqual(self.titles({'in_stock': 'true'}), ['Alpha', 'Gamma'])
        self.assertEqual(self.titles({'in_stock': 'false'}), ['Beta'])
        self.assertEqual(self.client.get(reverse('product-list'), {'in_stock': 'maybe'}).status_code, 400)

    def test_sort_by_effective_price(self):
        self.assertEqual(self.titles({'sort': 'price-asc'}), ['Beta', 'Alpha', 'Gamma'])
        self.assertEqual(self.titles({'sort': 'price-desc'}), ['Gamma', 'Alpha', 'Beta'])

    def test_search_by_author_and_injection_string(self):
        self.assertEqual(self.titles({'search': 'bob'}), ['Beta'])
        self.assertEqual(self.titles({'search': "'; DROP TABLE products_product; --"}), [])
        self.assertEqual(Product.objects.count(), 3)

    def test_pagination_page_size(self):
        for i in range(10):
            make_product(self.fiction, title=f'Extra {i}')
        response = self.client.get(reverse('product-list'))
        self.assertEqual(response.data['count'], 13)
        self.assertEqual(len(response.data['results']), 8)


class CategoryListingTests(APITestCase):
    def test_all_categories_returned_unpaginated(self):
        for i in range(12):
            make_category(f'Cat {i:02d}')
        response = self.client.get('/api/products/categories/')
        self.assertEqual(response.status_code, 200)
        self.assertIsInstance(response.data, list)
        self.assertEqual(len(response.data), 12)

    def test_category_products_returns_all_in_stock_books(self):
        cat = make_category('Malayalam')
        for i in range(11):
            make_product(cat, title=f'Book {i}', stock=2)
        make_product(cat, title='Sold out', stock=0)
        make_product(cat, title='Gone', is_deleted=True)
        response = self.client.get('/api/products/category/malayalam/')
        self.assertEqual(response.status_code, 200)
        titles = [p['title'] for p in response.data]
        self.assertEqual(len(titles), 11)
        self.assertNotIn('Sold out', titles)
        self.assertNotIn('Gone', titles)
