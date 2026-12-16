# recommendations.py — All recommendation API routes with full logging
import logging
from fastapi import APIRouter, Query, HTTPException
from typing import Optional
from app.services.engine import engine, ScoredProduct
from app.schemas.models import (
    RecommendationResponse,
    SimilarProductsResponse,
    SearchResponse,
    TrendingResponse,
    ProductSchema,
)

logger = logging.getLogger("recommendation.router")
router = APIRouter(prefix="/api/v1", tags=["recommendations"])


def _to_schema(scored: ScoredProduct) -> ProductSchema:
    """Convert ScoredProduct (with metadata) into the Pydantic response schema."""
    return ProductSchema(
        item_id=scored.item_id,
        name=scored.name,
        price=scored.price,
        rating=scored.rating,
        category=scored.category,
        description=scored.description,
        image=scored.image,
        rec_score=scored.rec_score,
        rec_source=scored.rec_source,
        rec_reason=scored.rec_reason,
    )


def _log_response(endpoint: str, count: int, sources: list):
    """Log summary of recommendation sources for each API call."""
    from collections import Counter
    source_counts = Counter(sources)
    logger.info(
        "[%s] returning %d products | sources: %s",
        endpoint, count, dict(source_counts),
    )


# ─────────────────────────────────────────────────────────────────────────────
# GET /api/v1/recommend
# Personalized recommendations: CF model if user_id is known, else category/trending.
# ─────────────────────────────────────────────────────────────────────────────
@router.get("/recommend", response_model=RecommendationResponse)
def recommend(
    user_id: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
    top_n: int = Query(10, ge=1, le=50),
):
    logger.info("[/recommend] user_id=%s category=%s top_n=%d", user_id, category, top_n)

    scored: list[ScoredProduct] = []
    engine_source: str = "trending"

    try:
        if user_id is not None:
            try:
                uid = int(user_id)
                scored = engine.get_cf_recommendations(uid, top_n=top_n)
                engine_source = "collaborative_filtering"

                # If category filter is also requested, prioritise category items
                # while retaining CF scores
                if (category):
                    scored = [p for p in scored if p.category.lower() == category.lower()]
                    # Top up from category ranking if needed
                    if len(scored) < top_n:
                        extra = engine.get_category_recommendations(category, top_n=top_n)
                        seen = {p.item_id for p in scored}
                        scored += [p for p in extra if p.item_id not in seen]
                    scored = scored[:top_n]
                    engine_source = "collaborative_filtering+category_filter"
            except (ValueError, TypeError, Exception) as inner_ex:
                logger.warning("[/recommend] CF failed or user out of index, falling back: %s", str(inner_ex))
                scored = engine.get_category_recommendations(category, top_n=top_n) if category \
                         else engine.get_trending(top_n=top_n)
                engine_source = "category_ranking" if category else "trending"
        elif category:
            scored = engine.get_category_recommendations(category, top_n=top_n)
            engine_source = "category_ranking"
        else:
            scored = engine.get_trending(top_n=top_n)
            engine_source = "trending"
    except Exception as ex:
        logger.error("[/recommend] Fatal recommendation error: %s", str(ex))
        scored = engine.get_trending(top_n=top_n)
        engine_source = "trending_fallback"

    schemas = [_to_schema(p) for p in scored]
    _log_response("/recommend", len(schemas), [s.rec_source for s in schemas])

    return RecommendationResponse(
        user_id=user_id,
        category=category,
        recommendations=schemas,
        total=len(schemas),
        cf_enabled=engine.cf_enabled,
        engine_source=engine_source,
    )


# ─────────────────────────────────────────────────────────────────────────────
# GET /api/v1/similar
# Content-based similarity using cosine distance within category.
# ─────────────────────────────────────────────────────────────────────────────
@router.get("/similar", response_model=SimilarProductsResponse)
def similar_products(
    item_id: int = Query(...),
    top_n: int = Query(8, ge=1, le=20),
):
    logger.info("[/similar] item_id=%d top_n=%d", item_id, top_n)

    base = engine.get_product_by_id(item_id)
    if not base:
        raise HTTPException(status_code=404, detail=f"Product {item_id} not found in catalog")

    scored = engine.get_similar_products(item_id, top_n=top_n)
    schemas = [_to_schema(p) for p in scored]
    _log_response("/similar", len(schemas), [s.rec_source for s in schemas])

    return SimilarProductsResponse(
        item_id=item_id,
        base_product_name=base.get("name", ""),
        base_category=base.get("category", ""),
        similar=schemas,
        total=len(schemas),
    )


# ─────────────────────────────────────────────────────────────────────────────
# GET /api/v1/trending
# Top-rated products, optionally filtered by category.
# ─────────────────────────────────────────────────────────────────────────────
@router.get("/trending", response_model=TrendingResponse)
def trending(
    category: Optional[str] = Query(None),
    top_n: int = Query(10, ge=1, le=30),
):
    logger.info("[/trending] category=%s top_n=%d", category, top_n)
    scored = engine.get_trending(category=category, top_n=top_n)
    schemas = [_to_schema(p) for p in scored]
    _log_response("/trending", len(schemas), [s.rec_source for s in schemas])
    return TrendingResponse(category=category, trending=schemas, total=len(schemas))


# ─────────────────────────────────────────────────────────────────────────────
# GET /api/v1/search
# Full-text search with relevance scores.
# ─────────────────────────────────────────────────────────────────────────────
@router.get("/search", response_model=SearchResponse)
def search_products(
    query: str = Query(..., min_length=1),
    top_n: int = Query(20, ge=1, le=50),
):
    logger.info("[/search] query='%s' top_n=%d", query, top_n)
    scored = engine.search(query, top_n=top_n)
    schemas = [_to_schema(p) for p in scored]
    _log_response("/search", len(schemas), [s.rec_source for s in schemas])
    return SearchResponse(query=query, results=schemas, total=len(schemas))


# ─────────────────────────────────────────────────────────────────────────────
# GET /api/v1/categories
# ─────────────────────────────────────────────────────────────────────────────
@router.get("/categories")
def get_categories():
    return {"categories": engine.get_all_categories()}


# ─────────────────────────────────────────────────────────────────────────────
# GET /api/v1/product/{item_id}
# ─────────────────────────────────────────────────────────────────────────────
@router.get("/product/{item_id}", response_model=ProductSchema)
def get_product(item_id: int):
    product = engine.get_product_by_id(item_id)
    if not product:
        raise HTTPException(status_code=404, detail="Product not found in catalog")
    logger.info("[/product] fetched item_id=%d name='%s'", item_id, product.get("name"))
    return ProductSchema(**product)


# ─────────────────────────────────────────────────────────────────────────────
# GET /api/v1/health
# ─────────────────────────────────────────────────────────────────────────────
@router.get("/health")
def health():
    return {
        "status": "ok",
        "engine_loaded": engine._loaded,
        "cf_enabled": engine.cf_enabled,
        "catalog_size": len(engine.all_products),
        "categories": engine.get_all_categories(),
        "cf_matrix_shape": (
            list(engine.interaction_matrix.shape)
            if engine.interaction_matrix is not None else None
        ),
    }
