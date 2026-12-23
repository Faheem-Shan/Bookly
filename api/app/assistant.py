"""M02 AI book assistant: POST /api/ai/chat/ (port of Backend/ai_assistant/views.py).

Catalogue questions (price limit, category, author, in stock, cheapest, "what books do
you have") are answered straight from the database. Anything else goes to Gemini with
the matching books as context.
"""
import logging
import re
from decimal import Decimal, InvalidOperation

from fastapi import APIRouter, Body, Depends
from sqlalchemy import and_, false, func, or_, select
from sqlalchemy.orm import Session, selectinload

from . import config
from .catalogue import EFFECTIVE_PRICE
from .db import get_db
from .deps import ApiError, get_optional_user, throttle
from .models import Category, Product

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/ai", tags=["ai"])

BROAD_PHRASES = ("what books do you have", "what books are available", "show me your books",
                 "show all books", "what categories do you have", "which categories do you have", "your catalogue")
CATEGORY_PHRASES = ("what categories", "which categories", "book categories")
CHEAPEST_PHRASES = ("cheapest book", "cheapest books", "lowest price", "least expensive")
IGNORED_CATEGORY_WORDS = {"what", "which", "show", "me", "available", "the", "our", "your",
                          "do", "you", "have", "any", "stock", "cheapest", "least", "expensive"}


def _understand(message, category_names):
    """Pull the structured filters out of the user's message (same rules as Django)."""
    text = re.sub(r"[^a-z0-9 ]+", " ", message.lower())
    max_price = None
    price_match = re.search(r"(?:under|below|less than|upto|up to)\s+(?:inr|rs)?\s*(\d+(?:\.\d+)?)", text)
    if price_match:
        try:
            max_price = Decimal(price_match.group(1))
        except InvalidOperation:
            max_price = None

    category = next((name for name in sorted(category_names, key=len, reverse=True)
                     if re.search(rf"\b{re.escape(name.lower())}\b", text)), None)
    hint = re.search(r"\b(?:in|category)\s+(?:the\s+)?([a-z][a-z-]*)", text) or re.search(r"\b([a-z][a-z-]*)\s+books?\b", text)
    author_match = re.search(r"\bby\s+([a-z0-9 .'-]+?)(?=\s+(?:under|below|in|with)\b|$)", text)
    in_stock = "in stock" in text or "available books" in text
    cheapest = any(p in text for p in CHEAPEST_PHRASES)
    author = author_match.group(1).strip() if author_match else None
    return {
        "text": text,
        "broad": any(p in text for p in BROAD_PHRASES),
        "category_question": any(p in text for p in CATEGORY_PHRASES),
        "max_price": max_price, "category": category, "author": author,
        "unknown_category": bool(not category and hint and hint.group(1) not in IGNORED_CATEGORY_WORDS),
        "in_stock": in_stock, "cheapest": cheapest,
        "structured": any(v is not None for v in (max_price, category, author)) or in_stock or cheapest,
    }


def _conditions(q):
    conditions = [Product.is_deleted.is_(False)]
    if q["unknown_category"]:
        conditions.append(false())
    if q["category"]:
        conditions.append(func.lower(Category.name) == q["category"].lower())
    if q["author"]:
        conditions.append(Product.author.icontains(q["author"]))
    if q["max_price"] is not None:
        conditions.append(or_(Product.offer_price <= q["max_price"],
                              and_(Product.offer_price.is_(None), Product.price <= q["max_price"])))
    if q["in_stock"]:
        conditions.append(Product.stock > 0)
    terms = [t for t in q["text"].split() if len(t) > 2][:8]
    if terms and not q["broad"] and not q["structured"]:
        conditions.append(or_(*[or_(Product.title.icontains(t), Product.author.icontains(t),
                                    Product.description.icontains(t), Category.name.icontains(t)) for t in terms]))
    return conditions


def _price(product):
    return f"{product.offer_price or product.price:.2f}"


@router.post("/chat/", dependencies=[Depends(throttle("ai"))])
def chat(payload: dict = Body(default={}), db: Session = Depends(get_db), user=Depends(get_optional_user)):
    message = payload.get("message").strip() if isinstance(payload.get("message"), str) else ""
    if not message:
        raise ApiError(400, {"error": "Message is required."})
    if len(message) > 500:
        raise ApiError(400, {"error": "Message is too long."})

    q = _understand(message, list(db.scalars(select(Category.name))))
    conditions = _conditions(q)
    base = select(Product).join(Category).where(*conditions)
    order = (EFFECTIVE_PRICE,) if q["cheapest"] else (Product.popular.desc(),)
    products = db.scalars(base.options(selectinload(Product.category))
                          .order_by(*order, Product.created_at.desc()).limit(12)).all()

    if q["broad"] or q["structured"]:
        if q["structured"] and not products:
            return {"answer": "I could not find books matching those filters."}
        all_categories = list(db.scalars(select(Category.name).join(Product)
                                         .where(Product.is_deleted.is_(False)).distinct().order_by(Category.name)))
        if q["category_question"] and not q["structured"]:
            names = ", ".join(all_categories) if all_categories else "No categories are available right now."
            return {"answer": f"Our book categories are: {names}."}

        lines = [f"{i}. {p.title} by {p.author} (INR {_price(p)}, {p.stock} in stock)" for i, p in enumerate(products, 1)]
        if q["structured"]:
            total = db.scalar(select(func.count()).select_from(base.subquery()))
            heading = f"I found {total} matching books.\n\n"
        else:
            total = db.scalar(select(func.count()).select_from(Product).where(Product.is_deleted.is_(False)))
            heading = f"We have {total} books across {len(all_categories)} categories.\n\n"
        answer = heading + ("\n".join(lines) if lines else "No books are available right now.")
        if total > len(products):
            answer += f"\n\nShowing the first {len(products)} books."
        return {"answer": answer}

    return {"answer": _ask_gemini(message, products, payload.get("history"))}


def _ask_gemini(message, products, history):
    try:
        from langchain_core.messages import HumanMessage, SystemMessage
        from langchain_google_genai import ChatGoogleGenerativeAI
    except ImportError:
        raise ApiError(503, {"error": "AI assistant dependencies are not installed."})
    if not config.GEMINI_API_KEY:
        raise ApiError(503, {"error": "AI assistant is not configured."})

    books = "\n".join(f"- {p.title} by {p.author}; category: {p.category.name}; price: INR {_price(p)}; stock: {p.stock}"
                      for p in products) or "No matching books were found in the catalogue."
    categories = ", ".join(sorted({p.category.name for p in products})) or "No categories available."
    system_prompt = (
        "You are Bookly, a concise bookstore assistant. Answer only from the catalogue data below. "
        "Never invent books, prices, stock, discounts, delivery promises, or policies. "
        "If the catalogue does not contain the answer, say so clearly. "
        "Do not process payments, change orders, or request passwords or secret data. "
        "Keep answers under 120 words.\n\n"
        f"CATALOGUE CATEGORIES:\n{categories}\n\nCATALOGUE BOOKS:\n{books}"
    )
    previous = [HumanMessage(content=item["content"][:500]) for item in (history or [])[-6:]
                if isinstance(item, dict) and item.get("role") == "user" and isinstance(item.get("content"), str) and item["content"]]
    try:
        model = ChatGoogleGenerativeAI(model=config.GEMINI_MODEL, google_api_key=config.GEMINI_API_KEY,
                                       temperature=0.2, max_output_tokens=250)
        result = model.invoke([SystemMessage(content=system_prompt), *previous, HumanMessage(content=message)])
    except Exception:
        logger.exception("Book assistant request failed.")
        raise ApiError(502, {"error": "The book assistant is temporarily unavailable."})
    if isinstance(result.content, list):
        return "\n".join(b.get("text", "") for b in result.content if isinstance(b, dict) and b.get("text"))
    return str(result.content)
