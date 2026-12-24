"""M02 Catalogue endpoints: /api/products/* (rules live in services/book_service.py)."""
from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy.orm import Session

from ..core.dependencies import get_optional_user, read_payload, require_staff
from ..database.connection import get_db
from ..schemas.book import category_json, category_summary_json, product_json
from ..services import book_service
from ..models.book import LANGUAGES

router = APIRouter(prefix="/api/products", tags=["catalogue"])


@router.get("/categories/")
def list_categories(request: Request, db: Session = Depends(get_db), user=Depends(get_optional_user)):
    stats = book_service.category_book_stats(db)
    return [category_summary_json(request, c, stats) for c in book_service.all_categories(db)]


@router.get("/languages/")
def list_languages():
    return list(LANGUAGES)


@router.get("/categories/{category_id}/")
def get_category(category_id: int, db: Session = Depends(get_db), user=Depends(get_optional_user)):
    return category_json(book_service.get_category(db, category_id))


@router.get("/category/{category_name}/")
def category_products(category_name: str, request: Request, db: Session = Depends(get_db),
                      user=Depends(get_optional_user)):
    return [product_json(request, p) for p in book_service.in_stock_books_of_category(db, category_name)]


@router.get("/")
def list_products(request: Request, db: Session = Depends(get_db), user=Depends(get_optional_user)):
    page = book_service.product_page(db, request)
    return {**page, "results": [product_json(request, p) for p in page["results"]]}


@router.post("/", status_code=201)
def create_product(request: Request, payload: dict = Depends(read_payload), db: Session = Depends(get_db),
                   user=Depends(get_optional_user)):
    require_staff(user)
    return product_json(request, book_service.create_product(db, payload))


@router.get("/{product_id}/")
def get_product(product_id: int, request: Request, db: Session = Depends(get_db), user=Depends(get_optional_user)):
    return product_json(request, book_service.get_active_product(db, product_id))


@router.put("/{product_id}/")
def replace_product(product_id: int, request: Request, payload: dict = Depends(read_payload),
                    db: Session = Depends(get_db), user=Depends(get_optional_user)):
    require_staff(user)
    return product_json(request, book_service.update_product(db, product_id, payload, partial=False))


@router.patch("/{product_id}/")
def update_product(product_id: int, request: Request, payload: dict = Depends(read_payload),
                   db: Session = Depends(get_db), user=Depends(get_optional_user)):
    require_staff(user)
    return product_json(request, book_service.update_product(db, product_id, payload, partial=True))


@router.delete("/{product_id}/", status_code=204)
def delete_product(product_id: int, db: Session = Depends(get_db), user=Depends(get_optional_user)):
    require_staff(user)
    book_service.soft_delete_product(db, product_id)
    return Response(status_code=204)


@router.patch("/{product_id}/toggle-stock/")
def toggle_stock(product_id: int, db: Session = Depends(get_db), user=Depends(get_optional_user)):
    require_staff(user)
    product = book_service.toggle_stock(db, product_id)
    return {"success": True, "stock": product.stock, "is_in_stock": product.stock > 0}


@router.patch("/{product_id}/set-stock/")
def set_stock(product_id: int, payload: dict = Depends(read_payload), db: Session = Depends(get_db),
              user=Depends(get_optional_user)):
    require_staff(user)
    product = book_service.set_stock(db, product_id, payload.get("quantity"))
    return {"success": True, "stock": product.stock}
