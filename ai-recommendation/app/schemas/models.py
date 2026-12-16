from pydantic import BaseModel
from typing import Optional, List


class ProductSchema(BaseModel):
    """
    A product with full recommendation metadata.
    rec_score, rec_source, rec_reason are mandatory for traceability.
    """
    item_id: int
    name: str
    price: float
    rating: Optional[float] = None
    category: str
    description: Optional[str] = None
    image: Optional[str] = None

    # ── Recommendation metadata ────────────────────────────────────────────────
    rec_score: float = 0.0
    # "collaborative_filtering" | "content_similarity" | "category_ranking" | "trending" | "full_text_search"
    rec_source: str = "unknown"
    # Human-readable explanation of why this product was recommended
    rec_reason: str = ""

    class Config:
        from_attributes = True


class RecommendationResponse(BaseModel):
    user_id: Optional[str] = None
    category: Optional[str] = None
    recommendations: List[ProductSchema]
    total: int
    cf_enabled: bool = False        # tells client whether CF model is active
    engine_source: str = ""         # describes the scoring method used


class SimilarProductsResponse(BaseModel):
    item_id: int
    base_product_name: str = ""
    base_category: str = ""
    similar: List[ProductSchema]
    total: int


class SearchResponse(BaseModel):
    query: str
    results: List[ProductSchema]
    total: int


class TrendingResponse(BaseModel):
    category: Optional[str] = None
    trending: List[ProductSchema]
    total: int
