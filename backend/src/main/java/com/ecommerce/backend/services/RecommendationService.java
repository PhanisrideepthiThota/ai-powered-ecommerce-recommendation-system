package com.ecommerce.backend.services;

import com.ecommerce.backend.dtos.ProductRecommendationDto;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.reactive.function.client.WebClient;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

@Service
public class RecommendationService {

    private static final Logger log = LoggerFactory.getLogger(RecommendationService.class);

    private final WebClient webClient;
    private final ObjectMapper objectMapper = new ObjectMapper();

    public RecommendationService(
            WebClient.Builder webClientBuilder,
            @Value("${ai.service.url}") String aiUrl) {
        this.webClient = webClientBuilder.clone().baseUrl(aiUrl).build();
        log.info("RecommendationService initialised -> AI service: {}", aiUrl);
    }

    // ── Personalized / category-aware recommendations ────────────────────────
    public List<ProductRecommendationDto> getPersonalizedRecommendations(
            String userId, String category, int topN) {
        log.info("[RECOMMEND] calling Python engine | user={} category={} top_n={}", userId, category, topN);
        try {
            String raw = webClient.get()
                    .uri(ub -> {
                        var b = ub.path("/api/v1/recommend").queryParam("top_n", topN);
                        if (userId != null && !userId.isBlank()) b = b.queryParam("user_id", userId);
                        if (category != null && !category.isBlank()) b = b.queryParam("category", category);
                        return b.build();
                    })
                    .retrieve().bodyToMono(String.class).block();
            List<ProductRecommendationDto> result = parseRecommendations(raw);
            log.info("[RECOMMEND] received {} products (user={} category={})", result.size(), userId, category);
            logRecSources(result, "RECOMMEND");
            return result;
        } catch (Exception e) {
            log.error("[RECOMMEND] AI service error: {}", e.getMessage());
            return new ArrayList<>();
        }
    }

    // ── Similar products (content-based cosine similarity) ───────────────────
    public List<ProductRecommendationDto> getSimilarProducts(int itemId, int topN) {
        log.info("[SIMILAR] calling Python engine | item_id={} top_n={}", itemId, topN);
        try {
            String raw = webClient.get()
                    .uri(ub -> ub.path("/api/v1/similar")
                            .queryParam("item_id", itemId)
                            .queryParam("top_n", topN)
                            .build())
                    .retrieve().bodyToMono(String.class).block();
            List<ProductRecommendationDto> result = parseSimilarProducts(raw);
            log.info("[SIMILAR] {} similar products for item_id={}", result.size(), itemId);
            logRecSources(result, "SIMILAR");
            return result;
        } catch (Exception e) {
            log.error("[SIMILAR] AI service error: {}", e.getMessage());
            return new ArrayList<>();
        }
    }

    // ── Trending products ─────────────────────────────────────────────────────
    public List<ProductRecommendationDto> getTrending(String category, int topN) {
        log.info("[TRENDING] calling Python engine | category={} top_n={}", category, topN);
        try {
            String raw = webClient.get()
                    .uri(ub -> {
                        var b = ub.path("/api/v1/trending").queryParam("top_n", topN);
                        if (category != null && !category.isBlank()) b = b.queryParam("category", category);
                        return b.build();
                    })
                    .retrieve().bodyToMono(String.class).block();
            List<ProductRecommendationDto> result = parseTrending(raw);
            log.info("[TRENDING] {} trending products (category={})", result.size(), category);
            return result;
        } catch (Exception e) {
            log.error("[TRENDING] AI service error: {}", e.getMessage());
            return new ArrayList<>();
        }
    }

    // ── Keyword search ────────────────────────────────────────────────────────
    public List<ProductRecommendationDto> search(String query, int topN) {
        log.info("[SEARCH] calling Python engine | query='{}' top_n={}", query, topN);
        try {
            String raw = webClient.get()
                    .uri(ub -> ub.path("/api/v1/search")
                            .queryParam("query", query)
                            .queryParam("top_n", topN)
                            .build())
                    .retrieve().bodyToMono(String.class).block();
            List<ProductRecommendationDto> result = parseSearchResults(raw);
            log.info("[SEARCH] query='{}' -> {} results", query, result.size());
            logRecSources(result, "SEARCH");
            return result;
        } catch (Exception e) {
            log.error("[SEARCH] AI service error: {}", e.getMessage());
            return new ArrayList<>();
        }
    }

    // ── Single product lookup (authoritative catalog source) ────────────────
    public Optional<ProductRecommendationDto> getProductById(int itemId) {
        log.info("[PRODUCT] fetching product from Python catalog | item_id={}", itemId);
        try {
            String raw = webClient.get()
                    .uri("/api/v1/product/{itemId}", itemId)
                    .retrieve().bodyToMono(String.class).block();
            if (raw == null || raw.isBlank()) {
                return Optional.empty();
            }
            JsonNode node = objectMapper.readTree(raw);
            if (node.path("item_id").isMissingNode()) {
                return Optional.empty();
            }
            ProductRecommendationDto dto = ProductRecommendationDto.builder()
                    .itemId(node.path("item_id").asInt())
                    .name(node.path("name").asText())
                    .price(node.path("price").asDouble())
                    .rating(node.path("rating").asDouble())
                    .category(node.path("category").asText())
                    .description(node.path("description").asText())
                    .image(node.path("image").asText())
                    .recScore(node.path("rec_score").asDouble())
                    .recSource(node.path("rec_source").asText("unknown"))
                    .recReason(node.path("rec_reason").asText(""))
                    .build();
            return Optional.of(dto);
        } catch (Exception e) {
            log.warn("[PRODUCT] AI catalog lookup failed for item_id={}: {}", itemId, e.getMessage());
            return Optional.empty();
        }
    }

    // ── Health check ──────────────────────────────────────────────────────────
    public boolean isHealthy() {
        try {
            String result = webClient.get().uri("/api/v1/health")
                    .retrieve().bodyToMono(String.class).block();
            boolean healthy = result != null && result.contains("ok");
            log.info("[HEALTH] Python AI service: {}", healthy ? "UP" : "DOWN");
            return healthy;
        } catch (Exception e) {
            log.warn("[HEALTH] Python AI service unreachable: {}", e.getMessage());
            return false;
        }
    }

    // ── Parsing helpers ───────────────────────────────────────────────────────

    private List<ProductRecommendationDto> parseRecommendations(String raw) throws Exception {
        return parseProductArray(objectMapper.readTree(raw).path("recommendations"));
    }

    private List<ProductRecommendationDto> parseSimilarProducts(String raw) throws Exception {
        return parseProductArray(objectMapper.readTree(raw).path("similar"));
    }

    private List<ProductRecommendationDto> parseTrending(String raw) throws Exception {
        return parseProductArray(objectMapper.readTree(raw).path("trending"));
    }

    private List<ProductRecommendationDto> parseSearchResults(String raw) throws Exception {
        return parseProductArray(objectMapper.readTree(raw).path("results"));
    }

    /**
     * Parses JSON product array into DTOs — critically maps rec_score, rec_source,
     * rec_reason from the Python engine response to preserve recommendation provenance.
     */
    private List<ProductRecommendationDto> parseProductArray(JsonNode array) {
        List<ProductRecommendationDto> result = new ArrayList<>();
        if (array.isArray()) {
            for (JsonNode node : array) {
                ProductRecommendationDto dto = ProductRecommendationDto.builder()
                        .itemId(node.path("item_id").asInt())
                        .name(node.path("name").asText())
                        .price(node.path("price").asDouble())
                        .rating(node.path("rating").asDouble())
                        .category(node.path("category").asText())
                        .description(node.path("description").asText())
                        .image(node.path("image").asText())
                        // Recommendation metadata — must not be dropped
                        .recScore(node.path("rec_score").asDouble())
                        .recSource(node.path("rec_source").asText("unknown"))
                        .recReason(node.path("rec_reason").asText(""))
                        .build();
                result.add(dto);
            }
        }
        return result;
    }

    /** Log per-source distribution so Spring Boot logs show recommendation provenance */
    private void logRecSources(List<ProductRecommendationDto> dtos, String endpoint) {
        Map<String, Long> counts = dtos.stream()
                .collect(Collectors.groupingBy(
                        d -> d.getRecSource() != null ? d.getRecSource() : "unknown",
                        Collectors.counting()));
        log.info("[{}] recommendation sources breakdown: {}", endpoint, counts);
    }
}