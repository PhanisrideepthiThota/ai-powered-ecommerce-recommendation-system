package com.ecommerce.backend;

import com.ecommerce.backend.dtos.ChatRequest;
import com.ecommerce.backend.dtos.ChatResponse;
import com.ecommerce.backend.dtos.CreateOrderRequest;
import com.ecommerce.backend.models.Order;
import com.ecommerce.backend.models.Product;
import com.ecommerce.backend.models.User;
import com.ecommerce.backend.repositories.OrderRepository;
import com.ecommerce.backend.repositories.ProductRepository;
import com.ecommerce.backend.repositories.UserRepository;
import com.ecommerce.backend.services.ChatService;
import com.ecommerce.backend.services.OrderPaymentService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;

import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = {
        "razorpay.key.id=rzp_test_unit_key",
        "razorpay.key.secret=unit_test_razorpay_secret_key",
        "ai.service.url=http://127.0.0.1:18999"
})
class ApiIntegrationTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private OrderRepository orderRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private ProductRepository productRepository;

    @Autowired
    private OrderPaymentService orderPaymentService;

    @Autowired
    private ChatService chatService;

    @Value("${razorpay.key.secret}")
    private String razorpaySecret;

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Test
    void authAndWishlistEndToEndFlow() throws Exception {
        String email = "test_" + System.nanoTime() + "@example.com";

        // 1. Register user
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Test User",
                                "email", email,
                                "password", "secret123"
                        ))))
                .andExpect(status().isOk())
                .andExpect(content().string("User registered successfully"));

        // 2. Duplicate registration fails with 400
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Test User",
                                "email", email,
                                "password", "secret123"
                        ))))
                .andExpect(status().isBadRequest());

        // 3. Protected route rejected without JWT
        mockMvc.perform(get("/api/wishlists/my"))
                .andExpect(status().isForbidden());

        // 4. Login returns JWT
        MvcResult loginResult = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", email,
                                "password", "secret123"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token", not(emptyOrNullString())))
                .andReturn();

        String token = objectMapper.readTree(loginResult.getResponse().getContentAsString())
                .path("token").asText();

        // 5. Create wishlist
        MvcResult wlRes = mockMvc.perform(post("/api/wishlists")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"QA Wishlist\",\"public\":false}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").isNumber())
                .andReturn();

        long wishlistId = objectMapper.readTree(wlRes.getResponse().getContentAsString()).path("id").asLong();

        // 6. Add item to wishlist
        MvcResult addRes = mockMvc.perform(post("/api/wishlists/" + wishlistId + "/items")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "id", 201,
                                "title", "Premium Smartphone X",
                                "price", 65000.0,
                                "image", "https://example.com/phone.jpg",
                                "category", "Electronics"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andReturn();

        long itemId = objectMapper.readTree(addRes.getResponse().getContentAsString()).path("id").asLong();

        // 7. Reserving on a private wishlist must be rejected
        mockMvc.perform(post("/api/wishlists/items/" + itemId + "/reserve")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isBadRequest());

        // 8. Toggle public and fetch via public token
        MvcResult visRes = mockMvc.perform(put("/api/wishlists/" + wishlistId + "/visibility")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.public").value(true))
                .andReturn();

        String shareToken = objectMapper.readTree(visRes.getResponse().getContentAsString())
                .path("shareToken").asText();

        mockMvc.perform(get("/api/wishlists/public/" + shareToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(1)));

        // 9. Reserve gift on public wishlist succeeds
        mockMvc.perform(post("/api/wishlists/items/" + itemId + "/reserve")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        // 10. Remove item
        mockMvc.perform(delete("/api/wishlists/items/" + itemId)
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));
    }

    private String registerAndLogin(String prefix) throws Exception {
        String email = prefix + "_" + System.nanoTime() + "@example.com";
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", prefix,
                                "email", email,
                                "password", "secret123"
                        ))))
                .andExpect(status().isOk());

        MvcResult loginResult = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", email,
                                "password", "secret123"
                        ))))
                .andExpect(status().isOk())
                .andReturn();

        return objectMapper.readTree(loginResult.getResponse().getContentAsString())
                .path("token").asText() + "|" + email;
    }

    @Test
    void paymentSecurityServerSidePricingAndHmacFlow() throws Exception {
        // 1. Unauthenticated order endpoints must be rejected
        mockMvc.perform(post("/api/orders/create")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"amount\":1.0,\"items\":[{\"itemId\":201,\"quantity\":1}]}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/orders/verify")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"orderId\":1,\"razorpayOrderId\":\"o\",\"razorpayPaymentId\":\"p\",\"razorpaySignature\":\"s\"}"))
                .andExpect(status().isForbidden());

        // 2. Server-side pricing ignores tampered client amount & item price
        productRepository.save(Product.builder()
                .id(9901L)
                .title("Trusted Item")
                .price(1000.0)
                .category("Electronics")
                .build());

        CreateOrderRequest tamperedReq = CreateOrderRequest.builder()
                .amount(1.0)
                .items(List.of(new CreateOrderRequest.OrderItemRequest(9901, "Tampered", 1.0, 2)))
                .build();
        OrderPaymentService.TrustedOrderPricing pricing = orderPaymentService.calculateTrustedPricing(tamperedReq);
        assertEquals(2000.0, pricing.subtotal());
        assertEquals(360.0, pricing.tax());
        assertEquals(2360.0, pricing.grandTotal());

        // 3. Ownership + HMAC verification
        String[] owner = registerAndLogin("owner").split("\\|", 2);
        String[] other = registerAndLogin("other").split("\\|", 2);
        User ownerUser = userRepository.findByEmail(owner[1]).orElseThrow();

        Order pendingOrder = orderRepository.save(Order.builder()
                .user(ownerUser)
                .totalAmount(2360.0)
                .status("PENDING")
                .razorpayOrderId("order_test_hmac_123")
                .receipt("rcpt_test_1")
                .currency("INR")
                .build());

        String paymentId = "pay_test_hmac_456";
        String payload = pendingOrder.getRazorpayOrderId() + "|" + paymentId;

        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(razorpaySecret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        String validSignature = HexFormat.of().formatHex(mac.doFinal(payload.getBytes(StandardCharsets.UTF_8)));

        // Non-owner cannot verify someone else's order (403)
        mockMvc.perform(post("/api/orders/verify")
                        .header("Authorization", "Bearer " + other[0])
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "orderId", pendingOrder.getId(),
                                "razorpayOrderId", pendingOrder.getRazorpayOrderId(),
                                "razorpayPaymentId", paymentId,
                                "razorpaySignature", validSignature
                        ))))
                .andExpect(status().isForbidden());

        // Owner with tampered signature rejected with 402
        mockMvc.perform(post("/api/orders/verify")
                        .header("Authorization", "Bearer " + owner[0])
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "orderId", pendingOrder.getId(),
                                "razorpayOrderId", pendingOrder.getRazorpayOrderId(),
                                "razorpayPaymentId", paymentId,
                                "razorpaySignature", "bad"
                        ))))
                .andExpect(status().isPaymentRequired())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.status").value("FAILED"));

        // Owner with valid HMAC signature accepted with 200
        mockMvc.perform(post("/api/orders/verify")
                        .header("Authorization", "Bearer " + owner[0])
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "orderId", pendingOrder.getId(),
                                "razorpayOrderId", pendingOrder.getRazorpayOrderId(),
                                "razorpayPaymentId", paymentId,
                                "razorpaySignature", validSignature
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.status").value("SUCCESS"));
    }

    @Test
    void chatRuleBasedFallbackWorksWhenLlmUnavailable() {
        Object originalKey = org.springframework.test.util.ReflectionTestUtils.getField(chatService, "groqApiKey");
        try {
            org.springframework.test.util.ReflectionTestUtils.setField(chatService, "groqApiKey", "");
            ChatResponse res = chatService.chat(new ChatRequest("Recommend shoes under 3000", "1", null));
            assertEquals("PRICE_FILTER", res.getIntent());
            org.junit.jupiter.api.Assertions.assertTrue(
                    res.getReply() != null && res.getReply().contains("3000"));
        } finally {
            org.springframework.test.util.ReflectionTestUtils.setField(chatService, "groqApiKey", originalKey);
        }
    }
}
