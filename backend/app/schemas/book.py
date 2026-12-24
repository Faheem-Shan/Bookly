"""Catalogue: the product/category JSON and the parsers for product form fields.

Field errors use Django REST framework's exact messages, which the admin form shows.
"""
from decimal import Decimal, InvalidOperation

from ..utils.helpers import iso, media_url, money

REQUIRED = "This field is required."


def product_json(request, product):
    return {
        "id": product.id, "title": product.title, "author": product.author,
        "description": product.description, "language": product.language, "price": money(product.price),
        "offer_price": money(product.offer_price), "stock": product.stock,
        "is_in_stock": product.stock > 0, "popular": product.popular,
        "image": media_url(request, product.image), "category": product.category_id,
        "category_name": product.category.name, "created_at": iso(product.created_at),
    }


def category_summary_json(request, category, stats):
    """Public category list: the category plus its in-stock book count and a cover for the home page."""
    count, cover = stats.get(category.id, (0, None))
    return {**category_json(category), "book_count": count, "cover": media_url(request, cover)}


def category_json(category):
    return {"id": category.id, "name": category.name}


def decimal_field(value, errors, field, allow_null=False):
    if value is None or (value == "" and allow_null):
        if allow_null:
            return None
        errors[field] = ["This field may not be null."]
        return None
    try:
        number = Decimal(str(value).strip())
    except InvalidOperation:
        errors[field] = ["A valid number is required."]
        return None
    if not number.is_finite():
        errors[field] = ["A valid number is required."]
        return None
    sign, digits, exponent = number.as_tuple()
    decimals = max(0, -exponent)
    whole = max(0, len(digits) + exponent)
    if decimals > 2:
        errors[field] = ["Ensure that there are no more than 2 decimal places."]
    elif whole > 8:
        errors[field] = ["Ensure that there are no more than 8 digits before the decimal point."]
    return number


def integer_field(value, errors, field):
    try:
        number = int(str(value).strip())
    except ValueError:
        errors[field] = ["A valid integer is required."]
        return None
    if number < 0:
        errors[field] = ["Ensure this value is greater than or equal to 0."]
    elif number > 2147483647:
        errors[field] = ["Ensure this value is less than or equal to 2147483647."]
    return number


def boolean_field(value, errors, field):
    text = str(value).strip().lower()
    if text in ("true", "1", "yes", "on"):
        return True
    if text in ("false", "0", "no", "off", ""):
        return False
    errors[field] = ["Must be a valid boolean."]
    return None
