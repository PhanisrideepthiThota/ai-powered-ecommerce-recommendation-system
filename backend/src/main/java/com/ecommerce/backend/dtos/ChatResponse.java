package com.ecommerce.backend.dtos;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ChatResponse {
    /** Gemini's natural language reply, stripped of structured tags */
    private String reply;

    /** Real products from the recommendation engine — traceable via rec_source */
    private List<ProductRecommendationDto> products;

    /** Parsed intent label: RECOMMEND_CATEGORY | SEARCH | GIFT_SEARCH | PRICE_FILTER | GENERAL */
    private String intent;

    /** Which recommendation API was called */
    private String engineCallMade;

    /** The actual query/params sent to the Python engine */
    private String engineQuery;

    /** Total products returned by the engine before frontend truncation */
    private int engineResultCount;
}
