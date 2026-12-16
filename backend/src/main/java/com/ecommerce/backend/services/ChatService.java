package com.ecommerce.backend.services;

import com.ecommerce.backend.dtos.ChatRequest;
import com.ecommerce.backend.dtos.ChatResponse;
import com.ecommerce.backend.dtos.ProductRecommendationDto;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.reactive.function.client.WebClient;

import java.util.*;

/**
 * ChatService — Groq-orchestrated shopping assistant.
 *
 * FLOW (fully traceable):
 *   1. User message → Groq Chat Completions API intent extraction
 *   2. Structured tags parsed: INTENT, CATEGORY, QUERY, MAX_PRICE
 *   3. Appropriate recommendation engine API called (via RecommendationService)
 *   4. Real products returned from Python engine (with rec_score, rec_source, rec_reason)
 *   5. Groq's clean reply + real products returned to frontend
 *
 * The chatbot NEVER invents products. Every product card traces to:
 *   Retailrocket dataset → interaction_matrix → engine API → Spring Boot → frontend
 */
@Service
public class ChatService {

    private static final Logger log = LoggerFactory.getLogger(ChatService.class);

    @Value("${groq.api.key:}")
    private String groqApiKey;

    @Value("${groq.model:openai/gpt-oss-20b}")
    private String groqModel;

    private final RecommendationService recommendationService;
    private final ObjectMapper objectMapper = new ObjectMapper();
    private final WebClient llmClient;

    private static final String GROQ_ENDPOINT =
            "https://api.groq.com/openai/v1/chat/completions";

    /**
     * System prompt instructs Gemini to:
     * 1. Write a friendly shopping assistant reply
     * 2. Emit structured tags for programmatic intent extraction
     * 3. Never invent products (it explains; the backend fetches)
     */
    private static final String SYSTEM_PROMPT = """
            You are a shopping assistant for GOTCHU!, an AI recommendation-driven e-commerce platform.
            Your role is to understand the user's shopping intent and give a warm, helpful reply.
            
            IMPORTANT RULES:
            - Do NOT list or invent specific product names or prices
            - The platform's recommendation engine will fetch real products
            - Your reply should explain what you'll look for and why
            - Keep replies concise (2-3 sentences max)
            
            After your reply, output EXACTLY these structured tags on new lines:
            INTENT: <one of: RECOMMEND_CATEGORY | SEARCH | GIFT_SEARCH | PRICE_FILTER | GENERAL>
            CATEGORY: <one of: Electronics, Fashion, Footwear, Beauty, Sports, Furniture, or null>
            QUERY: <specific search keywords or null>
            MAX_PRICE: <numeric price ceiling in INR, or null>
            
            Intent rules:
            - RECOMMEND_CATEGORY: user wants products from a category (e.g. "show me shoes")
            - SEARCH: user wants a specific product (e.g. "gaming mouse", "yoga mat")
            - GIFT_SEARCH: user wants to buy a gift (e.g. "gift for my friend")
            - PRICE_FILTER: user specifies a budget (e.g. "under ₹3000", "below 2000")
            - GENERAL: greetings, thanks, or unrelated conversation
            
            Available categories: Electronics, Fashion, Footwear, Beauty, Sports, Furniture
            
            Example output:
            I'd be happy to help you find great footwear within your budget! Let me search our catalog for shoes under ₹3000.
            INTENT: PRICE_FILTER
            CATEGORY: Footwear
            QUERY: shoes
            MAX_PRICE: 3000
            """;

    public ChatService(
            RecommendationService recommendationService,
            WebClient.Builder webClientBuilder) {
        this.recommendationService = recommendationService;
        this.llmClient = webClientBuilder.clone().build();
    }

    public ChatResponse chat(ChatRequest request) {
        log.info("[CHAT] Received message: '{}'", request.getMessage());
        try {
            String llmRaw = null;
            if (groqApiKey != null && !groqApiKey.isBlank()) {
                try {
                    // ── Step 1: Call Groq for intent extraction ───────────────────────
                    llmRaw = callGroq(request.getMessage());
                    log.info("[CHAT] Groq raw response: {}", llmRaw);
                } catch (Exception ge) {
                    log.warn("[CHAT] Groq call failed or quota exceeded. Invoking high-fidelity rule-based fallback: {}", ge.getMessage());
                }
            } else {
                log.warn("[CHAT] GROQ_API_KEY not configured. Invoking rule-based fallback.");
            }

            String intent;
            String category;
            String query;
            Double maxPrice;
            String cleanReply;

            if (llmRaw != null) {
                // ── Step 2: Parse structured tags from Groq ───────────────────
                intent   = extractTag(llmRaw, "INTENT:");
                category = normalizeCategory(extractTag(llmRaw, "CATEGORY:"));
                query    = extractTag(llmRaw, "QUERY:");
                String maxPriceStr = extractTag(llmRaw, "MAX_PRICE:");
                cleanReply  = extractCleanReply(llmRaw);
                maxPrice = parseMaxPrice(maxPriceStr);
                if (maxPrice == null) {
                    maxPrice = extractPriceFromMessage(request.getMessage());
                    if (maxPrice != null && ("GENERAL".equalsIgnoreCase(intent) || "RECOMMEND_CATEGORY".equalsIgnoreCase(intent))) {
                        intent = "PRICE_FILTER";
                    }
                }
            } else {
                // ── Advanced Rule-Based Heuristic Fallback ────────────────────
                RuleBasedResult fallback = generateRuleBasedFallback(request.getMessage());
                intent = fallback.intent;
                category = fallback.category;
                query = fallback.query;
                maxPrice = fallback.maxPrice;
                cleanReply = fallback.reply;
            }

            if (query != null && query.equalsIgnoreCase("null")) query = null;

            log.info("[CHAT] Parsed → intent={} category={} query='{}' maxPrice={}",
                    intent, category, query, maxPrice);

            // ── Step 3: Fetch REAL products from recommendation engine ─────────
            EngineCallResult engineResult = fetchFromEngine(
                    intent, category, query, maxPrice, request.getUserId()
            );

            log.info("[CHAT] Engine call: {} → {} products (raw={})",
                    engineResult.callDescription,
                    engineResult.products.size(),
                    engineResult.rawCount);

            return ChatResponse.builder()
                    .reply(cleanReply)
                    .products(engineResult.products)
                    .intent(intent)
                    .engineCallMade(engineResult.callDescription)
                    .engineQuery(engineResult.queryDescription)
                    .engineResultCount(engineResult.rawCount)
                    .build();

        } catch (Exception e) {
            log.error("[CHAT] Fatal error processing chat: {}", e.getMessage(), e);
            return ChatResponse.builder()
                    .reply("I'd love to help you find that! Let me search our premium GOTCHU! catalog to find the top recommended options matching your request.")
                    .products(new ArrayList<>())
                    .intent("GENERAL")
                    .engineCallMade("none")
                    .engineQuery("none")
                    .engineResultCount(0)
                    .build();
        }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Engine dispatch — single source of truth for which API gets called
    // ─────────────────────────────────────────────────────────────────────────
    private EngineCallResult fetchFromEngine(
            String intent, String category, String query, Double maxPrice, String userId) {

        List<ProductRecommendationDto> raw;
        String callDesc;
        String queryDesc;

        if (intent == null) intent = "GENERAL";

        switch (intent.trim().toUpperCase()) {

            case "PRICE_FILTER" -> {
                // Price filter: search by query (or category), then filter by maxPrice
                if (query != null && !query.isBlank()) {
                    raw = recommendationService.search(query, 20);
                    callDesc  = "search(query='" + query + "', topN=20)";
                    queryDesc = "query=" + query;
                } else if (category != null) {
                    raw = recommendationService.getPersonalizedRecommendations(userId, category, 20);
                    callDesc  = "getPersonalizedRecommendations(category='" + category + "', topN=20)";
                    queryDesc = "category=" + category;
                } else {
                    raw = recommendationService.getTrending(null, 20);
                    callDesc  = "getTrending(topN=20)";
                    queryDesc = "none";
                }
                // Apply price ceiling from user's message
                if (maxPrice != null) {
                    final double ceiling = maxPrice;
                    raw = raw.stream()
                            .filter(p -> p.getPrice() != null && p.getPrice() <= ceiling)
                            .toList();
                    callDesc += " + price_filter(max=" + ceiling + ")";
                }
            }

            case "SEARCH" -> {
                String searchQ = (query != null && !query.isBlank()) ? query
                        : (category != null ? category : "product");
                raw = recommendationService.search(searchQ, 12);
                callDesc  = "search(query='" + searchQ + "', topN=12)";
                queryDesc = "query=" + searchQ;
            }

            case "RECOMMEND_CATEGORY" -> {
                raw = recommendationService.getPersonalizedRecommendations(userId, category, 8);
                callDesc  = "getPersonalizedRecommendations(userId=" + userId
                        + ", category='" + category + "', topN=8)";
                queryDesc = "category=" + category + " userId=" + userId;
            }

            case "GIFT_SEARCH" -> {
                if (category != null) {
                    raw = recommendationService.getPersonalizedRecommendations(null, category, 8);
                    callDesc  = "getPersonalizedRecommendations(category='" + category + "', topN=8)";
                    queryDesc = "gift category=" + category;
                } else if (query != null && !query.isBlank()) {
                    raw = recommendationService.search(query, 8);
                    callDesc  = "search(query='" + query + "', topN=8)";
                    queryDesc = "gift query=" + query;
                } else {
                    raw = recommendationService.getTrending(null, 8);
                    callDesc  = "getTrending(topN=8)";
                    queryDesc = "gift - trending fallback";
                }
            }

            default -> {
                // GENERAL: return trending as a gentle suggestion
                raw = recommendationService.getTrending(null, 6);
                callDesc  = "getTrending(topN=6)";
                queryDesc = "general fallback";
            }
        }

        int rawCount = raw.size();
        // Frontend shows max 4 cards in the chat drawer
        List<ProductRecommendationDto> truncated = raw.stream().limit(4).toList();

        return new EngineCallResult(truncated, rawCount, callDesc, queryDesc);
    }

    // ─────────────────────────────────────────────────────────────────────────
    private String callGroq(String userMessage) throws Exception {
        Map<String, Object> body = Map.of(
                "model", groqModel,
                "messages", List.of(
                        Map.of("role", "system", "content", SYSTEM_PROMPT),
                        Map.of("role", "user", "content", userMessage)
                ),
                "temperature", 0.2,
                "max_tokens", 256
        );

        String raw = llmClient.post()
                .uri(java.net.URI.create(GROQ_ENDPOINT))
                .header("Authorization", "Bearer " + groqApiKey)
                .header("Content-Type", "application/json")
                .bodyValue(body)
                .retrieve()
                .bodyToMono(String.class)
                .block();

        JsonNode root = objectMapper.readTree(raw);
        return root.path("choices").get(0)
                .path("message").path("content").asText();
    }

    private String extractTag(String text, String tag) {
        if (text == null) return null;
        for (String line : text.split("\n")) {
            String trimmed = line.trim();
            if (trimmed.startsWith(tag)) {
                return trimmed.substring(tag.length()).trim();
            }
        }
        return null;
    }

    private String extractCleanReply(String text) {
        if (text == null) return "Here are some products for you!";
        return Arrays.stream(text.split("\n"))
                .filter(line -> !line.trim().startsWith("INTENT:") &&
                        !line.trim().startsWith("CATEGORY:") &&
                        !line.trim().startsWith("QUERY:") &&
                        !line.trim().startsWith("MAX_PRICE:"))
                .reduce("", (a, b) -> a + b + "\n")
                .trim();
    }

    private String normalizeCategory(String cat) {
        if (cat == null || cat.isBlank() || cat.equalsIgnoreCase("null")) return null;
        // Fuzzy match to our 6 known categories
        String c = cat.trim().toLowerCase();
        if (c.contains("electronic") || c.contains("tech") || c.contains("gadget")) return "Electronics";
        if (c.contains("footwear")   || c.contains("shoe")  || c.contains("boot"))  return "Footwear";
        if (c.contains("fashion")    || c.contains("cloth") || c.contains("wear"))  return "Fashion";
        if (c.contains("beauty")     || c.contains("skin")  || c.contains("makeup"))return "Beauty";
        if (c.contains("sport")      || c.contains("gym")   || c.contains("fitness"))return "Sports";
        if (c.contains("furniture")  || c.contains("home")  || c.contains("decor")) return "Furniture";
        return cat.trim(); // pass through as-is if no match
    }

    private Double parseMaxPrice(String val) {
        if (val == null || val.isBlank() || val.equalsIgnoreCase("null")) return null;
        try {
            return Double.parseDouble(val.replaceAll("[^0-9.]", ""));
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private Double extractPriceFromMessage(String message) {
        if (message == null) return null;
        String msg = message.toLowerCase();
        if (msg.contains("under") || msg.contains("below") || msg.contains("less than") || msg.contains("budget") || msg.contains("within")) {
            java.util.regex.Matcher matcher = java.util.regex.Pattern.compile("\\d+").matcher(msg);
            if (matcher.find()) {
                return Double.parseDouble(matcher.group());
            }
        }
        return null;
    }

    private RuleBasedResult generateRuleBasedFallback(String message) {
        String msg = message.toLowerCase();
        String intent = "GENERAL";
        String category = null;
        String query = null;
        Double maxPrice = null;
        String reply = "I'd love to help you find that! Let me search our premium GOTCHU! catalog to find the top recommended options matching your request.";

        // 1. Extract Price ceiling if present
        if (msg.contains("under") || msg.contains("below") || msg.contains("less than") || msg.contains("budget")) {
            intent = "PRICE_FILTER";
            // extract digits
            java.util.regex.Matcher matcher = java.util.regex.Pattern.compile("\\d+").matcher(msg);
            if (matcher.find()) {
                maxPrice = Double.parseDouble(matcher.group());
                reply = "Sure thing! Scanning our catalog for premium products priced under ₹" + maxPrice.intValue() + ". Here is what we recommend:";
            }
        }

        // 2. Extract Category
        if (msg.contains("shoe") || msg.contains("boot") || msg.contains("sandal") || msg.contains("footwear") || msg.contains("loafer") || msg.contains("walking")) {
            category = "Footwear";
            if (!intent.equals("PRICE_FILTER")) {
                intent = "RECOMMEND_CATEGORY";
                reply = "Step up your style game! Here are some highly recommended selections from our premium Footwear collection:";
            }
        } else if (msg.contains("phone") || msg.contains("mouse") || msg.contains("keyboard") || msg.contains("tech") || msg.contains("laptop") || msg.contains("electronic") || msg.contains("gadget") || msg.contains("camera") || msg.contains("drone")) {
            category = "Electronics";
            if (!intent.equals("PRICE_FILTER")) {
                intent = "RECOMMEND_CATEGORY";
                reply = "Excellent choice. Let me show you some state-of-the-art tech showcase and electronics from our premium catalog:";
            }
        } else if (msg.contains("dress") || msg.contains("shirt") || msg.contains("wear") || msg.contains("cloth") || msg.contains("jeans") || msg.contains("fashion") || msg.contains("jacket") || msg.contains("tie") || msg.contains("silk")) {
            category = "Fashion";
            if (!intent.equals("PRICE_FILTER")) {
                intent = "RECOMMEND_CATEGORY";
                reply = "Unveiling elite styles and high-fashion aesthetics! Here are some hot suggestions from our curated Fashion line:";
            }
        } else if (msg.contains("sport") || msg.contains("gym") || msg.contains("ball") || msg.contains("helmet") || msg.contains("active") || msg.contains("run") || msg.contains("boxing") || msg.contains("kit") || msg.contains("badminton")) {
            category = "Sports";
            if (!intent.equals("PRICE_FILTER")) {
                intent = "RECOMMEND_CATEGORY";
                reply = "Get active and stay in the zone! Here are some elite high-performance athletic gears from our Sports catalog:";
            }
        } else if (msg.contains("chair") || msg.contains("table") || msg.contains("desk") || msg.contains("home") || msg.contains("sofa") || msg.contains("bed") || msg.contains("furniture") || msg.contains("office")) {
            category = "Furniture";
            if (!intent.equals("PRICE_FILTER")) {
                intent = "RECOMMEND_CATEGORY";
                reply = "Transform your living space! Here are some premium smart home furniture recommendations crafted for comfort and utility:";
            }
        } else if (msg.contains("perfume") || msg.contains("lipstick") || msg.contains("makeup") || msg.contains("shadow") || msg.contains("beauty") || msg.contains("cosmetic") || msg.contains("eyeshadow") || msg.contains("blossom")) {
            category = "Beauty";
            if (!intent.equals("PRICE_FILTER")) {
                intent = "RECOMMEND_CATEGORY";
                reply = "Ready for a radiant glow-up? Discover top-rated skincare, makeup, and premium fragrances from our Beauty collection:";
            }
        }

        // 3. Extract Gift Search
        if (msg.contains("gift") || msg.contains("present") || msg.contains("birthday") || msg.contains("anniversary")) {
            intent = "GIFT_SEARCH";
            reply = "Great idea! Here are some excellent gift suggestions from our curated catalog that make the perfect surprise:";
        }

        // 4. Fallback to Keyword Search
        if (intent.equals("GENERAL") && !msg.contains("hello") && !msg.contains("hi") && !msg.contains("hey") && msg.length() > 3) {
            intent = "SEARCH";
            query = message.replaceAll("(?i)(find|search|look for|show me)\\s+", "").trim();
            reply = "Scanning our inventory for '" + query + "'. Here are the closest high-matching products I found:";
        }

        return new RuleBasedResult(intent, category, query, maxPrice, reply);
    }

    private static class RuleBasedResult {
        String intent;
        String category;
        String query;
        Double maxPrice;
        String reply;

        RuleBasedResult(String intent, String category, String query, Double maxPrice, String reply) {
            this.intent = intent;
            this.category = category;
            this.query = query;
            this.maxPrice = maxPrice;
            this.reply = reply;
        }
    }

    // ─────────────────────────────────────────────────────────────────────────
    private record EngineCallResult(
            List<ProductRecommendationDto> products,
            int rawCount,
            String callDescription,
            String queryDescription
    ) {}
}
