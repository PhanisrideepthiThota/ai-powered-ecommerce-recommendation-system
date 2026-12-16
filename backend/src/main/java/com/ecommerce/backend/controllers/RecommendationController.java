package com.ecommerce.backend.controllers;

import com.ecommerce.backend.dtos.ProductRecommendationDto;
import com.ecommerce.backend.services.RecommendationService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController
@RequestMapping("/api/recommendations")
public class RecommendationController {

    @Autowired
    private RecommendationService recommendationService;

    /** Homepage feed — personalized or category-aware */
    @GetMapping("/home")
    public List<ProductRecommendationDto> home(
            @RequestParam(required = false) String userId,
            @RequestParam(required = false, defaultValue = "12") int topN) {
        return recommendationService.getPersonalizedRecommendations(userId, null, topN);
    }

    /** Category page recommendations */
    @GetMapping("/category")
    public List<ProductRecommendationDto> byCategory(
            @RequestParam String category,
            @RequestParam(required = false) String userId,
            @RequestParam(required = false, defaultValue = "12") int topN) {
        return recommendationService.getPersonalizedRecommendations(userId, category, topN);
    }

    /** Product detail page — "Customers also viewed" */
    @GetMapping("/similar")
    public List<ProductRecommendationDto> similar(
            @RequestParam int itemId,
            @RequestParam(required = false, defaultValue = "8") int topN) {
        return recommendationService.getSimilarProducts(itemId, topN);
    }

    /** Trending products */
    @GetMapping("/trending")
    public List<ProductRecommendationDto> trending(
            @RequestParam(required = false) String category,
            @RequestParam(required = false, defaultValue = "10") int topN) {
        return recommendationService.getTrending(category, topN);
    }

    /** Global search */
    @GetMapping("/search")
    public List<ProductRecommendationDto> search(
            @RequestParam String query,
            @RequestParam(required = false, defaultValue = "20") int topN) {
        return recommendationService.search(query, topN);
    }

    /** Health proxy — checks Python service status */
    @GetMapping("/health")
    public boolean health() {
        return recommendationService.isHealthy();
    }
}