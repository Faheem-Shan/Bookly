import logging
import re
from decimal import Decimal, InvalidOperation

from django.conf import settings
from django.db.models import DecimalField, Q
from django.db.models.functions import Coalesce
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

logger = logging.getLogger(__name__)


class BookAssistantView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'ai'

    def post(self, request):
        message = request.data.get('message', '').strip()
        if not message:
            return Response({'error': 'Message is required.'}, status=status.HTTP_400_BAD_REQUEST)
        if len(message) > 500:
            return Response({'error': 'Message is too long.'}, status=status.HTTP_400_BAD_REQUEST)

        from products.models import Product
        from products.models import Category

        normalized_message = re.sub(r'[^a-z0-9 ]+', ' ', message.lower())
        broad_catalogue_request = any(
            phrase in normalized_message
            for phrase in (
                'what books do you have',
                'what books are available',
                'show me your books',
                'show all books',
                'what categories do you have',
                'which categories do you have',
                'your catalogue',
            )
        )
        category_request = any(
            phrase in normalized_message
            for phrase in ('what categories', 'which categories', 'book categories')
        )
        in_stock_request = 'in stock' in normalized_message or 'available books' in normalized_message
        max_price = None
        price_match = re.search(
            r'(?:under|below|less than|upto|up to)\s+(?:inr|rs)?\s*(\d+(?:\.\d+)?)',
            normalized_message,
        )
        if price_match:
            try:
                max_price = Decimal(price_match.group(1))
            except InvalidOperation:
                max_price = None

        category_names = list(Category.objects.values_list('name', flat=True))
        category_name = next(
            (
                name
                for name in sorted(category_names, key=len, reverse=True)
                if re.search(rf'\b{re.escape(name.lower())}\b', normalized_message)
            ),
            None,
        )
        category_hint = re.search(
            r'\b(?:in|category)\s+(?:the\s+)?([a-z][a-z-]*)',
            normalized_message,
        ) or re.search(r'\b([a-z][a-z-]*)\s+books?\b', normalized_message)
        ignored_category_words = {
            'what', 'which', 'show', 'me', 'available', 'the', 'our', 'your',
            'do', 'you', 'have', 'any', 'stock', 'cheapest', 'least', 'expensive',
        }
        unknown_category = bool(
            not category_name and category_hint and
            category_hint.group(1) not in ignored_category_words
        )
        author_match = re.search(r'\bby\s+([a-z0-9 .\'-]+?)(?=\s+(?:under|below|in|with)\b|$)', normalized_message)
        author_name = author_match.group(1).strip() if author_match else None
        cheapest_request = any(
            phrase in normalized_message
            for phrase in ('cheapest book', 'cheapest books', 'lowest price', 'least expensive')
        )
        structured_request = any(
            (value is not None for value in (max_price, category_name, author_name))
        ) or in_stock_request or cheapest_request

        search_terms = [term for term in normalized_message.split() if len(term) > 2][:8]
        product_query = Q(is_deleted=False)
        if unknown_category:
            product_query &= Q(pk__in=[])
        if category_name:
            product_query &= Q(category__name__iexact=category_name)
        if author_name:
            product_query &= Q(author__icontains=author_name)
        if max_price is not None:
            product_query &= Q(offer_price__lte=max_price) | Q(
                offer_price__isnull=True,
                price__lte=max_price,
            )
        if in_stock_request:
            product_query &= Q(stock__gt=0)
        if search_terms and not broad_catalogue_request and not structured_request:
            term_query = Q()
            for term in search_terms:
                term_query |= (
                    Q(title__icontains=term) |
                    Q(author__icontains=term) |
                    Q(description__icontains=term) |
                    Q(category__name__icontains=term)
                )
            product_query &= term_query

        products = list(
            Product.objects.filter(product_query)
            .select_related('category')
            .annotate(
                effective_price=Coalesce(
                    'offer_price',
                    'price',
                    output_field=DecimalField(max_digits=10, decimal_places=2),
                )
            )
            .order_by('effective_price' if cheapest_request else '-popular', '-created_at')[:12]
        )

        if broad_catalogue_request or structured_request:
            if structured_request and not products:
                return Response({'answer': 'I could not find books matching those filters.'})
            all_categories = list(
                Product.objects.filter(is_deleted=False)
                .values_list('category__name', flat=True)
                .distinct()
                .order_by('category__name')
            )
            if category_request and not structured_request:
                answer = (
                    'Our book categories are: '
                    + (', '.join(all_categories) if all_categories else 'No categories are available right now.')
                    + '.'
                )
            else:
                product_lines = [
                    f'{index}. {product.title} by {product.author} '
                    f'(INR {product.offer_price or product.price}, '
                    f'{product.stock} in stock)'
                    for index, product in enumerate(products, start=1)
                ]
                total_books = (
                    Product.objects.filter(product_query).count()
                    if structured_request else Product.objects.filter(is_deleted=False).count()
                )
                heading = (
                    f'I found {total_books} matching books.\n\n'
                    if structured_request else
                    f'We have {total_books} books across {len(all_categories)} categories.\n\n'
                )
                answer = heading + (
                    '\n'.join(product_lines) if product_lines else 'No books are available right now.'
                )
                if total_books > len(products):
                    answer += f'\n\nShowing the first {len(products)} books.'
            return Response({'answer': answer})

        try:
            from langchain_core.messages import HumanMessage, SystemMessage
            from langchain_google_genai import ChatGoogleGenerativeAI
        except ImportError:
            return Response(
                {'error': 'AI assistant dependencies are not installed.'},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        api_key = getattr(settings, 'GEMINI_API_KEY', '')
        if not api_key:
            return Response(
                {'error': 'AI assistant is not configured.'},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        categories = sorted({product.category.name for product in products})
        product_context = '\n'.join(
            f'- {product.title} by {product.author}; '
            f'category: {product.category.name}; '
            f'price: INR {product.offer_price or product.price}; '
            f'stock: {product.stock}'
            for product in products
        ) or 'No matching books were found in the catalogue.'
        category_context = ', '.join(categories) or 'No categories available.'

        system_prompt = (
            'You are Bookly, a concise bookstore assistant. '
            'Answer only from the catalogue data below. '
            'Never invent books, prices, stock, discounts, delivery promises, or policies. '
            'If the catalogue does not contain the answer, say so clearly. '
            'Do not process payments, change orders, or request passwords or secret data. '
            'Keep answers under 120 words.\n\n'
            f'CATALOGUE CATEGORIES:\n{category_context}\n\n'
            f'CATALOGUE BOOKS:\n{product_context}'
        )

        history = request.data.get('history', [])
        if not isinstance(history, list):
            history = []
        history_messages = [
            HumanMessage(content=item.get('content', '')[:500])
            for item in history[-6:]
            if isinstance(item, dict) and item.get('role') == 'user' and item.get('content')
        ]

        try:
            model = ChatGoogleGenerativeAI(
                model=getattr(settings, 'GEMINI_MODEL', 'gemini-3.8-flash'),
                google_api_key=api_key,
                temperature=0.2,
                max_output_tokens=250,
            )
            result = model.invoke([
                SystemMessage(content=system_prompt),
                *history_messages,
                HumanMessage(content=message),
            ])
            if isinstance(result.content, str):
                answer = result.content
            elif isinstance(result.content, list):
                answer = '\n'.join(
                    block.get('text', '')
                    for block in result.content
                    if isinstance(block, dict) and block.get('text')
                )
            else:
                answer = str(result.content)
            return Response({'answer': answer})
        except Exception:
            logger.exception('Book assistant request failed.')
            return Response(
                {'error': 'The book assistant is temporarily unavailable.'},
                status=status.HTTP_502_BAD_GATEWAY,
            )
