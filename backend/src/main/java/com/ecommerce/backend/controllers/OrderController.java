package com.ecommerce.backend.controllers;

import com.ecommerce.backend.dtos.CreateOrderRequest;
import com.ecommerce.backend.dtos.CreateOrderResponse;
import com.ecommerce.backend.dtos.PaymentVerifyRequest;
import com.ecommerce.backend.dtos.PaymentVerifyResponse;
import com.ecommerce.backend.models.User;
import com.ecommerce.backend.repositories.UserRepository;
import com.ecommerce.backend.services.OrderPaymentService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/**
 * OrderController — Authenticated Razorpay payment API endpoints.
 *
 * Endpoints:
 *   POST /api/orders/create  → creates a Razorpay order using server-trusted prices
 *   POST /api/orders/verify  → verifies HMAC-SHA256 signature & ownership, marks order SUCCESS/FAILED
 */
@RestController
@RequestMapping("/api/orders")
public class OrderController {

    private static final Logger log = LoggerFactory.getLogger(OrderController.class);
    private final OrderPaymentService orderPaymentService;
    private final UserRepository userRepository;

    public OrderController(OrderPaymentService orderPaymentService, UserRepository userRepository) {
        this.orderPaymentService = orderPaymentService;
        this.userRepository = userRepository;
    }

    private User getCurrentUser() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || "anonymousUser".equals(auth.getPrincipal())) {
            throw new SecurityException("Authentication required.");
        }
        return userRepository.findByEmail(auth.getName())
                .orElseThrow(() -> new SecurityException("Authenticated user not found."));
    }

    /**
     * POST /api/orders/create
     * Creates a Razorpay order in test mode using server-computed trusted product prices.
     * Returns the Razorpay order ID + public key ID for the frontend checkout modal.
     * The secret key is NEVER returned.
     */
    @PostMapping("/create")
    public ResponseEntity<?> createOrder(@RequestBody CreateOrderRequest request) {
        try {
            User currentUser = getCurrentUser();
            log.info("[ORDER] POST /api/orders/create | user={} items={}",
                    currentUser.getEmail(), request.getItems() != null ? request.getItems().size() : 0);
            CreateOrderResponse response = orderPaymentService.createOrder(request, currentUser);
            return ResponseEntity.ok(response);
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("error", e.getMessage()));
        } catch (IllegalStateException e) {
            log.error("[ORDER] Configuration error: {}", e.getMessage());
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .body(Map.of("error", "Payment gateway not configured: " + e.getMessage()));
        } catch (Exception e) {
            log.error("[ORDER] Failed to create order: {}", e.getMessage());
            return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                    .body(Map.of("error", "Failed to create payment order: " + e.getMessage()));
        }
    }

    /**
     * POST /api/orders/verify
     * Verifies payment using HMAC-SHA256 signature and order ownership.
     * This is the ONLY secure way to confirm payment — never trust the frontend alone.
     * Returns { success, status, message, orderId, razorpayPaymentId }.
     */
    @PostMapping("/verify")
    public ResponseEntity<PaymentVerifyResponse> verifyPayment(
            @RequestBody PaymentVerifyRequest request) {
        try {
            User currentUser = getCurrentUser();
            log.info("[ORDER] POST /api/orders/verify | user={} orderId={}",
                    currentUser.getEmail(), request.getOrderId());
            PaymentVerifyResponse response = orderPaymentService.verifyPayment(request, currentUser);
            HttpStatus status = response.isSuccess() ? HttpStatus.OK : HttpStatus.PAYMENT_REQUIRED;
            return ResponseEntity.status(status).body(response);
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(PaymentVerifyResponse.builder()
                            .success(false)
                            .status("FAILED")
                            .message(e.getMessage())
                            .orderId(request != null ? request.getOrderId() : null)
                            .build());
        }
    }
}