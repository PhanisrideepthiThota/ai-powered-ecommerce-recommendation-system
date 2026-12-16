# engine.py — Recommendation Engine with full scoring metadata
# ─────────────────────────────────────────────────────────────────────────────
# Data provenance:
#   events.csv (Retailrocket) → preprocess.py → cleaned_data.csv
#   → sample_data.py → sampled_data.csv
#   → build_interaction_matrix.py → interaction_matrix.npz (csr_matrix)
#   → ItemCFModel.fit() → item-item cosine similarity matrix
#   → engine.get_cf_recommendations() → scored product list → API response
# ─────────────────────────────────────────────────────────────────────────────

import json
import logging
import sys
import numpy as np
from pathlib import Path
from typing import List, Optional, Tuple
from dataclasses import dataclass, field
from sklearn.metrics.pairwise import cosine_similarity
from scipy.sparse import load_npz

# ── Structured logging ────────────────────────────────────────────────────────
logging.basicConfig(
    format="%(asctime)s [%(levelname)s] %(name)s — %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
    level=logging.INFO,
)
logger = logging.getLogger("recommendation.engine")

# ── Resolve paths ────────────────────────────────────────────────────────────
BASE_DIR    = Path(__file__).resolve().parents[2]  # ai-recommendation/
DATA_DIR    = BASE_DIR / "data"
PROCESSED_DIR = DATA_DIR / "processed"
SRC_DIR     = BASE_DIR / "src"
sys.path.insert(0, str(SRC_DIR))

# ── Product catalog files (real data, not mocked) ────────────────────────────
CATEGORY_FILES = {
    "Beauty":      DATA_DIR / "beauty.json",
    "Electronics": DATA_DIR / "electronics.json",
    "Fashion":     DATA_DIR / "fashion.json",
    "Footwear":    DATA_DIR / "footwear.json",
    "Furniture":   DATA_DIR / "furniture.json",
    "Sports":      DATA_DIR / "sports.json",
}


@dataclass
class ScoredProduct:
    """A product enriched with recommendation metadata."""
    item_id: int
    name: str
    price: float
    rating: Optional[float]
    category: str
    description: Optional[str]
    image: Optional[str]

    # ── Recommendation metadata ────────────────────────────────────────────────
    rec_score: float = 0.0       # raw model score (CF dot-product or cosine sim)
    rec_source: str = "unknown"  # "collaborative_filtering" | "content_similarity" | "trending" | "search"
    rec_reason: str = ""         # human-readable explanation

    @classmethod
    def from_dict(
        cls,
        product: dict,
        score: float,
        source: str,
        reason: str,
    ) -> "ScoredProduct":
        return cls(
            item_id=product["item_id"],
            name=product["name"],
            price=float(product.get("price", 0)),
            rating=product.get("rating"),
            category=product.get("category", ""),
            description=product.get("description"),
            image=product.get("image"),
            rec_score=round(float(score), 6),
            rec_source=source,
            rec_reason=reason,
        )


class RecommendationEngine:
    """
    Singleton recommendation engine loaded once at FastAPI startup.

    Sources:
      - Item-Based Collaborative Filtering (Retailrocket sparse interaction matrix)
      - Content-Based Cosine Similarity   (per-category price+rating features)
      - Popularity-Based Trending         (rating-sorted catalog fallback)
      - Full-Text Search                  (keyword match over catalog)

    Every public method returns List[ScoredProduct] — every item carries
    its model score, source label, and human-readable reason.
    """

    def __init__(self):
        self.all_products: List[dict] = []
        self.category_groups: dict = {}
        self.similarity_store: dict = {}   # category → (n×n cosine sim matrix)
        self.id_index_store: dict = {}     # category → {item_id: row_idx}

        # CF model assets (Retailrocket)
        self.interaction_matrix = None     # scipy.sparse csr_matrix (users × items)
        self.item_similarity    = None     # scipy.sparse csr_matrix (items × items)
        self.item_map:   dict  = {}        # matrix_col_idx → real Retailrocket item_id
        self.item_to_index: dict = {}      # real item_id → matrix_col_idx

        self.cf_enabled = False
        self._loaded    = False

    # ─────────────────────────────────────────────────────────────────────────
    def load(self):
        """Called once at startup via FastAPI lifespan event."""
        logger.info("[INFO] Loading RecommendationEngine...")
        self._load_product_catalog()
        self._build_content_similarity()
        self._load_cf_model()
        self._loaded = True
        logger.info(
            "[SUCCESS] RecommendationEngine ready | CF=%s | Catalog=%d products | Categories=%s",
            "ENABLED" if self.cf_enabled else "DISABLED (run pipeline first)",
            len(self.all_products),
            list(self.category_groups.keys()),
        )

    # ── 1. Product catalog ────────────────────────────────────────────────────
    def _load_product_catalog(self):
        for category, path in CATEGORY_FILES.items():
            if not path.exists():
                logger.warning("Catalog not found: %s", path)
                continue
            with open(path) as f:
                items = json.load(f)
            for item in items:
                item["category"] = category
            self.all_products.extend(items)
            self.category_groups[category] = items
        logger.info(
            "📦 Catalog loaded: %d products across %d categories",
            len(self.all_products), len(self.category_groups),
        )

    # ── 2. Content-based similarity (price + rating vectors) ─────────────────
    def _build_content_similarity(self):
        for category, items in self.category_groups.items():
            if len(items) < 2:
                continue
            prices  = np.array([i.get("price",  0) for i in items], dtype=float)
            ratings = np.array([i.get("rating", 3) for i in items], dtype=float)
            max_price  = prices.max()  if prices.max()  > 0 else 1
            max_rating = ratings.max() if ratings.max() > 0 else 1
            vectors = np.column_stack([prices / max_price, ratings / max_rating])
            sim = cosine_similarity(vectors)
            self.similarity_store[category] = sim
            self.id_index_store[category] = {
                item["item_id"]: idx for idx, item in enumerate(items)
            }
        logger.info(
            "🔗 Content similarity built for %d categories", len(self.similarity_store)
        )

    # ── 3. CF model (Retailrocket sparse matrix) ──────────────────────────────
    def _load_cf_model(self):
        """
        Data provenance:
          events.csv (Retailrocket)
            → preprocess.py → cleaned_data.csv
            → sample_data.py → sampled_data.csv
            → build_interaction_matrix.py → interaction_matrix.npz
        """
        matrix_path  = PROCESSED_DIR / "interaction_matrix.npz"
        sampled_path = PROCESSED_DIR / "sampled_data.csv"

        for path, cmd in [
            (matrix_path,  "python src/build_interaction_matrix.py"),
            (sampled_path, "python src/sample_data.py"),
        ]:
            if not path.exists():
                logger.warning(
                    "CF DISABLED — %s not found. Run: %s", path.name, cmd
                )
                return

        import pandas as pd
        df = pd.read_csv(sampled_path)
        self.interaction_matrix = load_npz(matrix_path)

        # Build bidirectional index maps
        item_ids = df["item_id"].astype("category")
        self.item_map      = dict(enumerate(item_ids.cat.categories))
        self.item_to_index = {v: k for k, v in self.item_map.items()}

        # item-item cosine similarity from the Retailrocket interaction matrix (sparse)
        self.item_similarity = cosine_similarity(
            self.interaction_matrix.T, dense_output=False
        )
        self.cf_enabled = True
        logger.info(
            "🤖 CF model ready | Matrix: %s (users×items) | Similarity: %s (items×items) | Catalog items in CF: %d",
            self.interaction_matrix.shape,
            self.item_similarity.shape,
            len(self.item_map),
        )

    # ─────────────────────────────────────────────────────────────────────────
    # PUBLIC API — every method returns List[ScoredProduct]
    # ─────────────────────────────────────────────────────────────────────────

    def get_cf_recommendations(
        self, user_id: int, top_n: int = 10
    ) -> List[ScoredProduct]:
        """
        Item-Based CF using Retailrocket interaction matrix.
        Score = user_interaction_vector · item_similarity_matrix (dot product).
        Higher score = stronger collective interaction signal.
        """
        if not self.cf_enabled:
            logger.warning(
                "[CF] Interaction matrix not loaded — falling back to trending"
            )
            return self.get_trending(top_n=top_n)

        if user_id >= self.interaction_matrix.shape[0]:
            logger.warning(
                "[CF] user_id=%d out of range (max=%d) — falling back to trending",
                user_id, self.interaction_matrix.shape[0] - 1,
            )
            return self.get_trending(top_n=top_n)

        user_vector = self.interaction_matrix[user_id]
        # Core CF scoring: dot product of user's interaction vector × item similarity
        raw_scores = user_vector.dot(self.item_similarity).toarray().ravel()

        # Exclude already-interacted items (honest filtering)
        n_interacted = len(user_vector.indices)
        raw_scores[user_vector.indices] = -np.inf

        top_idxs = np.argsort(raw_scores)[::-1][:top_n * 3]  # oversample to allow catalog mapping

        results: List[ScoredProduct] = []
        for idx in top_idxs:
            if len(results) >= top_n:
                break
            score = float(raw_scores[idx])
            if score == -np.inf:
                continue
            real_item_id = self.item_map.get(int(idx))
            if real_item_id is None:
                continue
            product = self._find_product(real_item_id)
            if product:
                sp = ScoredProduct.from_dict(
                    product=product,
                    score=score,
                    source="collaborative_filtering",
                    reason=(
                        f"Recommended by Item-CF model based on {n_interacted} interactions "
                        f"from {self.interaction_matrix.shape[0]} users in the Retailrocket dataset. "
                        f"CF score: {score:.4f}"
                    ),
                )
                results.append(sp)

        logger.info(
            "[CF] user_id=%d | requested=%d | cf_mapped=%d | n_interacted=%d",
            user_id, top_n, len(results), n_interacted,
        )

        # Pad with trending if CF doesn't cover full top_n (catalog gap)
        if len(results) < top_n:
            existing_ids = {r.item_id for r in results}
            padding = self.get_trending(top_n=top_n)
            for p in padding:
                if len(results) >= top_n:
                    break
                if p.item_id not in existing_ids:
                    p.rec_reason = (
                        f"Padded with trending (CF produced {len(results)}/{top_n} results). "
                        + p.rec_reason
                    )
                    results.append(p)
                    existing_ids.add(p.item_id)

        return results[:top_n]

    def get_similar_products(
        self, item_id: int, top_n: int = 8
    ) -> List[ScoredProduct]:
        """
        Content-based similarity using cosine distance of [price, rating] vectors
        within the same product category. Score is the cosine similarity value.
        """
        product = self._find_product(item_id)
        if not product:
            logger.warning("[SIMILAR] item_id=%d not found in catalog", item_id)
            return []

        category = product["category"]
        items  = self.category_groups.get(category, [])
        sim    = self.similarity_store.get(category)
        id_map = self.id_index_store.get(category, {})
        idx    = id_map.get(item_id)

        if sim is None or idx is None:
            logger.warning(
                "[SIMILAR] No similarity data for item_id=%d category=%s",
                item_id, category,
            )
            return []

        # Get all similarity scores for this item
        scores_row = list(enumerate(sim[idx]))
        scores_row.sort(key=lambda x: x[1], reverse=True)

        results: List[ScoredProduct] = []
        for i, score in scores_row:
            if len(results) >= top_n:
                break
            if i == idx:
                continue  # skip self
            candidate = items[i]
            sp = ScoredProduct.from_dict(
                product=candidate,
                score=score,
                source="content_similarity",
                reason=(
                    f"Similar to '{product['name']}' (item_id={item_id}) within category '{category}'. "
                    f"Cosine similarity score: {score:.4f} based on [price, rating] feature vectors."
                ),
            )
            results.append(sp)

        logger.info(
            "[SIMILAR] item_id=%d category=%s | returned=%d similar products",
            item_id, category, len(results),
        )
        return results

    def _resolve_category(self, category: Optional[str]) -> Tuple[Optional[str], List[dict]]:
        if not category:
            return None, self.all_products
        if category in self.category_groups:
            return category, self.category_groups[category]
        lower = category.strip().lower()
        for key, items in self.category_groups.items():
            if key.lower() == lower:
                return key, items
        return category, []

    def get_category_recommendations(
        self, category: str, top_n: int = 10
    ) -> List[ScoredProduct]:
        """
        Category-aware recommendations: products sorted by rating within a category.
        Score = normalized rating (0.0–1.0).
        """
        resolved_cat, items = self._resolve_category(category)
        if not items:
            logger.warning("[CATEGORY] Unknown category: %s", category)
            return []

        max_rating = max((i.get("rating", 0) for i in items), default=1)
        sorted_items = sorted(items, key=lambda x: x.get("rating", 0), reverse=True)

        results = []
        for item in sorted_items[:top_n]:
            raw_rating = item.get("rating", 0)
            norm_score = raw_rating / max_rating if max_rating > 0 else 0
            sp = ScoredProduct.from_dict(
                product=item,
                score=norm_score,
                source="category_ranking",
                reason=(
                    f"Top-rated in '{resolved_cat}' category. "
                    f"Rating: {raw_rating}/5 (normalized score: {norm_score:.4f})"
                ),
            )
            results.append(sp)

        logger.info(
            "[CATEGORY] category=%s | returned=%d products | top_score=%.4f",
            resolved_cat, len(results), results[0].rec_score if results else 0,
        )
        return results

    def get_trending(
        self, category: Optional[str] = None, top_n: int = 10
    ) -> List[ScoredProduct]:
        """
        Trending: highest-rated products across all or one category.
        Score = normalized rating.
        """
        resolved_cat, pool = self._resolve_category(category) if category else (None, self.all_products)
        if not pool:
            return []

        max_rating = max((i.get("rating", 0) for i in pool), default=1)
        sorted_pool = sorted(pool, key=lambda x: x.get("rating", 0), reverse=True)

        results = []
        for item in sorted_pool[:top_n]:
            raw_rating = item.get("rating", 0)
            norm_score = raw_rating / max_rating if max_rating > 0 else 0
            label = f"'{resolved_cat}'" if resolved_cat else "all categories"
            sp = ScoredProduct.from_dict(
                product=item,
                score=norm_score,
                source="trending",
                reason=(
                    f"Trending product in {label}. "
                    f"Rating: {raw_rating}/5 (normalized popularity score: {norm_score:.4f})"
                ),
            )
            results.append(sp)

        logger.info(
            "[TRENDING] category=%s | returned=%d | top_score=%.4f",
            category, len(results), results[0].rec_score if results else 0,
        )
        return results

    def search(self, query: str, top_n: int = 20) -> List[ScoredProduct]:
        """
        Full-text search over product names, descriptions, and categories.
        Score = relevance (title match > description match > category match).
        """
        q = query.lower()
        results: List[ScoredProduct] = []

        for product in self.all_products:
            name_match  = q in product.get("name", "").lower()
            desc_match  = q in product.get("description", "").lower()
            cat_match   = q in product.get("category", "").lower()

            if not (name_match or desc_match or cat_match):
                continue

            # Score: title match = 1.0, description = 0.6, category = 0.3
            score = max(
                1.0 if name_match else 0,
                0.6 if desc_match else 0,
                0.3 if cat_match  else 0,
            )
            match_type = "name" if name_match else ("description" if desc_match else "category")
            sp = ScoredProduct.from_dict(
                product=product,
                score=score,
                source="full_text_search",
                reason=(
                    f"Matched query '{query}' on product {match_type}. "
                    f"Search relevance score: {score:.1f}"
                ),
            )
            results.append(sp)

        results.sort(key=lambda x: x.rec_score, reverse=True)
        logger.info(
            "[SEARCH] query='%s' | matched=%d products", query, len(results)
        )
        return results[:top_n]

    def get_product_by_id(self, item_id: int) -> Optional[dict]:
        return self._find_product(item_id)

    def get_all_categories(self) -> List[str]:
        return list(self.category_groups.keys())

    def _find_product(self, item_id: int) -> Optional[dict]:
        return next((p for p in self.all_products if p["item_id"] == item_id), None)


# Singleton instance
engine = RecommendationEngine()
