"""M02 Catalogue — the scenarios from the former Django products app, on FastAPI."""
from io import BytesIO
from pathlib import Path

from PIL import Image

from app.core import config

LIST = "/api/products/"


def titles(client, **params):
    response = client.get(LIST, params=params)
    assert response.status_code == 200, response.text
    return [p["title"] for p in response.json()["results"]]


# ── Soft delete, toggle stock, search (original Django tests) ────────────────

def test_soft_deleted_books_are_hidden(client, make_product):
    make_product(title="Cosmos")
    make_product(title="Old Theory", is_deleted=True)
    assert titles(client) == ["Cosmos"]


def test_toggle_stock(client, make_product, staff_headers):
    book = make_product(stock=10)
    response = client.patch(f"{LIST}{book.id}/toggle-stock/", headers=staff_headers)
    assert response.status_code == 200 and response.json() == {"success": True, "stock": 0, "is_in_stock": False}
    assert client.patch(f"{LIST}{book.id}/toggle-stock/", headers=staff_headers).json()["stock"] == 10


def test_search_by_title(client, make_product):
    make_product(title="Cosmos")
    make_product(title="Other")
    assert titles(client, search="cosmos") == ["Cosmos"]


# ── Access ───────────────────────────────────────────────────────────────────

def test_anonymous_can_browse_and_sees_the_django_shape(client, make_product):
    book = make_product(title="Dracula", price="350", offer_price="210", stock=3)
    detail = client.get(f"{LIST}{book.id}/").json()
    assert detail["price"] == "350.00" and detail["offer_price"] == "210.00"
    assert detail["is_in_stock"] is True and detail["category_name"] == "Fiction"
    assert detail["created_at"].endswith("Z") and "is_deleted" not in detail
    assert set(detail) == {"id", "title", "author", "description", "language", "price", "offer_price", "stock",
                           "is_in_stock", "popular", "image", "category", "category_name", "created_at"}


def test_anonymous_cannot_write(client, make_category):
    category = make_category()
    response = client.post(LIST, json={"title": "T", "author": "A", "description": "D", "price": "1", "category": category.id})
    assert response.status_code == 401


def test_customer_cannot_write(client, make_user, auth_headers, make_product):
    make_user()
    headers = auth_headers()
    book = make_product()
    assert client.post(LIST, json={"title": "T"}, headers=headers).status_code == 403
    assert client.delete(f"{LIST}{book.id}/", headers=headers).status_code == 403
    assert client.patch(f"{LIST}{book.id}/set-stock/", json={"quantity": 1}, headers=headers).status_code == 403


def test_soft_deleted_detail_is_404(client, make_product):
    book = make_product(is_deleted=True)
    response = client.get(f"{LIST}{book.id}/")
    assert response.status_code == 404 and response.json() == {"detail": "No Product matches the given query."}


def test_bad_token_on_public_endpoint_is_401(client):
    assert client.get(LIST, headers={"Authorization": "Bearer garbage"}).status_code == 401


# ── Staff writes and validation ──────────────────────────────────────────────

def test_create_update_delete(client, make_category, staff_headers):
    category = make_category()
    created = client.post(LIST, json={"title": "New", "author": "A", "description": "D", "price": "100",
                                      "offer_price": "80", "category": category.id}, headers=staff_headers)
    assert created.status_code == 201
    book = created.json()
    assert book["stock"] == 0 and book["popular"] is False and book["price"] == "100.00"

    patched = client.patch(f"{LIST}{book['id']}/", json={"stock": 7}, headers=staff_headers)
    assert patched.status_code == 200 and patched.json()["stock"] == 7

    assert client.delete(f"{LIST}{book['id']}/", headers=staff_headers).status_code == 204
    assert client.get(f"{LIST}{book['id']}/").status_code == 404


def test_put_requires_all_fields(client, make_product, staff_headers):
    book = make_product()
    response = client.put(f"{LIST}{book.id}/", json={"title": "Only title"}, headers=staff_headers)
    assert response.status_code == 400
    assert set(response.json()) >= {"author", "description", "price", "category"}


def test_price_validation(client, make_category, staff_headers):
    category = make_category()
    base = {"title": "T", "author": "A", "description": "D", "category": category.id}
    negative = client.post(LIST, json={**base, "price": "-1.00"}, headers=staff_headers)
    assert negative.status_code == 400 and "price" in negative.json()
    above = client.post(LIST, json={**base, "price": "100", "offer_price": "150"}, headers=staff_headers)
    assert above.status_code == 400 and "offer_price" in above.json()
    bad = client.post(LIST, json={**base, "price": "abc"}, headers=staff_headers)
    assert bad.json()["price"] == ["A valid number is required."]
    precise = client.post(LIST, json={**base, "price": "1.234"}, headers=staff_headers)
    assert precise.json()["price"] == ["Ensure that there are no more than 2 decimal places."]


def test_unknown_category_and_required_fields(client, staff_headers):
    response = client.post(LIST, json={"title": "T", "author": "A", "description": "D", "price": "1", "category": 999}, headers=staff_headers)
    assert response.json()["category"] == ['Invalid pk "999" - object does not exist.']
    empty = client.post(LIST, json={}, headers=staff_headers)
    assert empty.status_code == 400 and empty.json()["title"] == ["This field is required."]


def test_set_stock_validation(client, make_product, staff_headers):
    book = make_product()
    url = f"{LIST}{book.id}/set-stock/"
    assert client.patch(url, json={"quantity": -3}, headers=staff_headers).status_code == 400
    assert client.patch(url, json={"quantity": "abc"}, headers=staff_headers).status_code == 400
    assert client.patch(url, json={"quantity": 7}, headers=staff_headers).json()["stock"] == 7


def _png():
    buffer = BytesIO()
    Image.new("RGB", (2, 2), "red").save(buffer, format="PNG")
    return buffer.getvalue()


def test_multipart_create_with_image_and_empty_offer_price(client, make_category, staff_headers):
    """The admin form sends multipart with offer_price='' when there is no discount."""
    category = make_category()
    response = client.post(LIST, headers=staff_headers, data={
        "title": "With cover", "author": "A", "description": "D", "price": "199", "offer_price": "",
        "stock": "4", "popular": "false", "category": str(category.id),
    }, files={"image": ("my cover.png", _png(), "image/png")})
    assert response.status_code == 201, response.text
    book = response.json()
    assert book["offer_price"] is None and book["stock"] == 4
    assert book["image"].startswith("http://testserver/media/products/my_cover")
    stored = Path(config.MEDIA_ROOT) / book["image"].split("/media/")[1]
    assert stored.exists()
    assert client.get(book["image"].replace("http://testserver", "")).status_code == 200  # served at /media/


def test_non_image_upload_rejected(client, make_category, staff_headers):
    category = make_category()
    response = client.post(LIST, headers=staff_headers, data={
        "title": "T", "author": "A", "description": "D", "price": "1", "category": str(category.id),
    }, files={"image": ("evil.png", b"not an image", "image/png")})
    assert response.status_code == 400 and "image" in response.json()


def test_large_cover_is_shrunk_to_1200px_jpeg(client, make_category, staff_headers):
    big = BytesIO()
    Image.new("RGB", (1400, 2142), "navy").save(big, format="PNG")  # like the 1.4 MB book_5.png
    response = client.post(LIST, headers=staff_headers, data={
        "title": "Big cover", "author": "A", "description": "D", "price": "199", "category": str(make_category().id),
    }, files={"image": ("big cover.png", big.getvalue(), "image/png")})
    assert response.status_code == 201, response.text
    stored = Path(config.MEDIA_ROOT) / response.json()["image"].split("/media/")[1]
    assert stored.suffix == ".jpg"
    with Image.open(stored) as image:
        assert image.format == "JPEG" and max(image.size) == 1200 and image.size == (784, 1200)  # aspect kept


def test_small_cover_is_saved_exactly_as_uploaded(client, make_category, staff_headers):
    original = _png()
    response = client.post(LIST, headers=staff_headers, data={
        "title": "Small cover", "author": "A", "description": "D", "price": "199", "category": str(make_category().id),
    }, files={"image": ("small.png", original, "image/png")})
    stored = Path(config.MEDIA_ROOT) / response.json()["image"].split("/media/")[1]
    assert stored.suffix == ".png" and stored.read_bytes() == original


# ── Filters, sorting, pagination ─────────────────────────────────────────────

def _three_books(make_category, make_product):
    fiction, history = make_category("Fiction"), make_category("History")
    make_product(fiction, title="Alpha", price="400", offer_price="300", stock=3, author="Ann")  # effective 300
    make_product(history, title="Beta", price="200", stock=0, author="Bob")                     # effective 200
    make_product(fiction, title="Gamma", price="500", stock=1, author="Cat")                    # effective 500


def test_category_filter_case_insensitive(client, make_category, make_product):
    _three_books(make_category, make_product)
    assert sorted(titles(client, category="fiction")) == ["Alpha", "Gamma"]
    assert len(titles(client, category="All")) == 3


def test_price_filter_uses_effective_price(client, make_category, make_product):
    _three_books(make_category, make_product)
    assert sorted(titles(client, max_price="350")) == ["Alpha", "Beta"]
    assert titles(client, min_price="250", max_price="450") == ["Alpha"]
    assert client.get(LIST, params={"min_price": "abc"}).status_code == 400
    assert client.get(LIST, params={"min_price": "-5"}).status_code == 400


def test_in_stock_and_popular_filters(client, make_category, make_product):
    _three_books(make_category, make_product)
    assert sorted(titles(client, in_stock="true")) == ["Alpha", "Gamma"]
    assert titles(client, in_stock="false") == ["Beta"]
    assert client.get(LIST, params={"in_stock": "maybe"}).status_code == 400
    make_product(title="Star", popular=True)
    assert titles(client, popular="true") == ["Star"]


def test_sort_by_effective_price(client, make_category, make_product):
    _three_books(make_category, make_product)
    assert titles(client, sort="price-asc") == ["Beta", "Alpha", "Gamma"]
    assert titles(client, sort="price-desc") == ["Gamma", "Alpha", "Beta"]
    assert titles(client) == ["Gamma", "Beta", "Alpha"]  # default: newest (highest id) first


def test_search_by_author_and_injection_string(client, make_category, make_product):
    _three_books(make_category, make_product)
    assert titles(client, search="bob") == ["Beta"]
    assert titles(client, search="'; DROP TABLE products_product; --") == []
    assert len(titles(client)) == 3


def test_pagination_matches_drf(client, make_product):
    for i in range(13):
        make_product(title=f"Book {i:02d}")
    first = client.get(LIST, params={"search": "Book"}).json()
    assert first["count"] == 13 and len(first["results"]) == 8 and first["previous"] is None
    assert first["next"] == "http://testserver/api/products/?page=2&search=Book"  # DRF sorts params
    second = client.get(LIST, params={"search": "Book", "page": 2}).json()
    assert len(second["results"]) == 5 and second["next"] is None
    assert second["previous"] == "http://testserver/api/products/?search=Book"
    assert client.get(LIST, params={"page": 99}).json() == {"detail": "Invalid page."}


# ── Categories ───────────────────────────────────────────────────────────────

def test_all_categories_unpaginated_and_sorted(client, make_category):
    for name in ["Poetry", "Art", "Zen"] + [f"Cat {i:02d}" for i in range(10)]:
        make_category(name)
    data = client.get("/api/products/categories/").json()
    assert isinstance(data, list) and len(data) == 13 and data[0]["name"] == "Art"
    first = data[0]
    detail = client.get(f"/api/products/categories/{first['id']}/").json()
    assert detail == {"id": first["id"], "name": first["name"]}  # the list adds book_count and cover
    assert client.get("/api/products/categories/9999/").status_code == 404


def test_category_products_returns_all_in_stock_books(client, make_category, make_product):
    category = make_category("Malayalam")
    for i in range(11):
        make_product(category, title=f"Book {i}", stock=2)
    make_product(category, title="Sold out", stock=0)
    make_product(category, title="Gone", is_deleted=True)
    data = client.get("/api/products/category/malayalam/").json()
    names = [p["title"] for p in data]
    assert len(names) == 11 and "Sold out" not in names and "Gone" not in names


# ── AI assistant (database answers; Gemini not called) ───────────────────────

def test_assistant_structured_answers(client, make_category, make_product):
    _three_books(make_category, make_product)
    cheap = client.post("/api/ai/chat/", json={"message": "books under 350"}).json()["answer"]
    assert cheap.startswith("I found 2 matching books.") and "Gamma" not in cheap
    stock = client.post("/api/ai/chat/", json={"message": "what is in stock"}).json()["answer"]
    assert "Beta" not in stock
    cats = client.post("/api/ai/chat/", json={"message": "what categories do you have"}).json()["answer"]
    assert cats == "Our book categories are: Fiction, History."
    none = client.post("/api/ai/chat/", json={"message": "books by nobody special"}).json()["answer"]
    assert none == "I could not find books matching those filters."


def test_assistant_validation_and_unconfigured_llm(client, monkeypatch):
    assert client.post("/api/ai/chat/", json={}).status_code == 400
    assert client.post("/api/ai/chat/", json={"message": "x" * 501}).status_code == 400
    monkeypatch.setattr(config, "GEMINI_API_KEY", "")
    response = client.post("/api/ai/chat/", json={"message": "tell me a story about dragons"})
    assert response.status_code == 503


def test_category_list_counts_what_the_shop_lists_and_prefers_an_in_stock_cover(client, make_category, make_product):
    """BS-003: the home tile count equals the shop's count for that category (sold-out books included,
    deleted ones not); the cover is the newest in-stock book's, else the newest book's."""
    english, tamil, empty = make_category("English"), make_category("Tamil"), make_category("Poetry")
    make_product(title="Old", category=english, stock=2, image="products/old.jpg")
    make_product(title="New", category=english, stock=1, image="products/new.jpg")
    make_product(title="Sold out", category=english, stock=0, image="products/sold.jpg")
    make_product(title="Gone", category=english, stock=5, image="products/gone.jpg", is_deleted=True)
    make_product(title="No cover", category=tamil, stock=3, image=None)
    make_product(title="Sold-out newest", category=tamil, stock=0, image="products/tamil-sold.jpg")
    rows = {c["name"]: c for c in client.get("/api/products/categories/").json()}
    assert rows["English"]["book_count"] == 3 and rows["English"]["cover"].endswith("/media/products/new.jpg")
    for name in ("English", "Tamil"):
        assert client.get(f"/api/products/?category={name}").json()["count"] == rows[name]["book_count"]
    assert rows["Tamil"]["book_count"] == 2 and rows["Tamil"]["cover"].endswith("/media/products/tamil-sold.jpg")
    assert rows["Poetry"]["book_count"] == 0 and rows["Poetry"]["cover"] is None
    assert set(rows["English"]) == {"id", "name", "book_count", "cover"}


def test_book_language_defaults_validates_and_filters(client, make_category, make_product, staff_headers):
    category = make_category("Classics")
    created = client.post(LIST, json={"title": "Chemmeen", "author": "Thakazhi", "description": "D",
                                      "price": "200", "category": category.id}, headers=staff_headers)
    assert created.status_code == 201 and created.json()["language"] == "English"  # default

    book_id = created.json()["id"]
    changed = client.patch(f"{LIST}{book_id}/", json={"language": "Malayalam"}, headers=staff_headers)
    assert changed.status_code == 200 and changed.json()["language"] == "Malayalam"

    refused = client.patch(f"{LIST}{book_id}/", json={"language": "Klingon"}, headers=staff_headers)
    assert refused.status_code == 400 and "language" in refused.json()
    assert client.get(f"{LIST}{book_id}/").json()["language"] == "Malayalam"  # nothing saved

    make_product(category=category, title="Godaan", language="Hindi")
    titles = lambda q: [b["title"] for b in client.get(f"{LIST}?{q}").json()["results"]]
    assert titles("language=malayalam") == ["Chemmeen"]  # case does not matter
    assert titles("language=Hindi&category=Classics") == ["Godaan"]
    assert sorted(titles("language=All")) == ["Chemmeen", "Godaan"]


def test_language_list_is_public(client):
    response = client.get("/api/products/languages/")
    assert response.status_code == 200 and response.json() == ["English", "Malayalam", "Hindi", "Tamil"]


def test_customer_cannot_set_language(client, make_product, auth_headers, make_user):
    book = make_product()
    make_user()
    response = client.patch(f"{LIST}{book.id}/", json={"language": "Tamil"}, headers=auth_headers())
    assert response.status_code == 403


def test_price_must_be_above_zero_and_the_database_refuses_bad_values(client, make_category, make_product, staff_headers):
    category = make_category()
    base = {"title": "T", "author": "A", "description": "D", "category": category.id}
    zero = client.post(LIST, json={**base, "price": "0"}, headers=staff_headers)
    assert zero.status_code == 400 and zero.json()["price"] == ["Price must be greater than 0."]

    import pytest
    from sqlalchemy import update
    from sqlalchemy.exc import IntegrityError
    from app.database.connection import SessionLocal
    from app.models import Product
    book = make_product()
    for values in ({"price": 0}, {"price": -5}, {"offer_price": 999}, {"offer_price": -1}, {"stock": -1}):
        with SessionLocal() as db, pytest.raises(IntegrityError):
            db.execute(update(Product).where(Product.id == book.id).values(**values))
            db.commit()
