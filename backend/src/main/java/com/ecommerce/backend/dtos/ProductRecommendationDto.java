package com.ecommerce.backend.dtos;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ProductRecommendationDto {
    // ── Product fields ───────────────────────────────────────────────────────
    private Integer itemId;
    private String name;
    private Double price;
    private Double rating;
    private String category;
    private String description;
    private String image;

    // ── Recommendation metadata (from Python engine) ─────────────────────────
    /** Raw model score: CF dot-product score, cosine similarity, or normalized rating */
    private Double recScore;
    /** Source of the recommendation:
     *  collaborative_filtering | content_similarity | category_ranking | trending | full_text_search */
    private String recSource;
    /** Human-readable explanation of why this item was recommended */
    private String recReason;
}
