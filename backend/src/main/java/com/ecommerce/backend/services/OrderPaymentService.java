package com.ecommerce.backend.services;

import com.ecommerce.backend.dtos.CreateOrderRequest;
import com.ecommerce.backend.dtos.CreateOrderResponse;
import com.ecommerce.backend.dtos.PaymentVerifyRequest;
import com.ecommerce.backend.dtos.PaymentVerifyResponse;
import com.ecommerce.backend.dtos.ProductRecommendationDto;
import com.ecommerce.backend.models.Order;
import com.ecommerce.backend.models.OrderItem;
import com.ecommerce.backend.models.Product;
import com.ecommerce.backend.models.User;
import com.ecommerce.backend.repositories.OrderRepository;
import com.ecommerce.backend.repositories.ProductRepository;
import com.razorpay.RazorpayClient;
import org.json.JSONObject;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;

/**
 * OrderPaymentService — Secure Razorpay integration in TEST mode.
 *
 * Credentials flow:
 *   - keyId and keySecret are loaded EXCLUSIVELY from environment variables:
 *     RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET
 *   - The keySecret is NEVER returned to the frontend
 *   - The keyId (public) is sent to the frontend only in CreateOrderResponse
 *
 * Payment verification:
 *   - Uses HMAC-SHA256 to verify payment authenticity
 *   - Signature computed as: HMAC_SHA256(razorpayOrderId + "|" + razorpayPaymentId, keySecret)
 *   - This prevents frontend from faking a successful payment
 */
@Service
public class OrderPaymentService {

    private static final Logger log = LoggerFactory.getLogger(OrderPaymentService.class);

    private final OrderRepository orderRepository;
    private final ProductRepository productRepository;
    private final RecommendationService recommendationService;

    /**
     * Loaded from environment variable: RAZORPAY_KEY_ID
     * This is the PUBLIC key — safe to return to the frontend.
     */
    @Value("${razorpay.key.id}")
    private String keyId;

    /**
     * Loaded from environment variable: RAZORPAY_KEY_SECRET
     * This is SECRET — NEVER returned to the frontend, used only for HMAC signing.
     */
    @Value("${razorpay.key.secret}")
    private String keySecret;

    public OrderPaymentService(
            OrderRepository orderRepository,
            ProductRepository productRepository,
            RecommendationService recommendationService) {
        this.orderRepository = orderRepository;
        this.productRepository = productRepository;
        this.recommendationService = recommendationService;
    }

    public record TrustedOrderPricing(double subtotal, double tax, double grandTotal, List<OrderItem> items) {}

    /**
     * Resolves authoritative product prices from the catalog (FastAPI primary,
     * local ProductRepository fallback) and computes subtotal + 18% GST server-side.
     * Client-supplied amounts or unit prices are never trusted.
     */
    @Transactional
    public TrustedOrderPricing calculateTrustedPricing(CreateOrderRequest request) {
        if (request == null || request.getItems() == null || request.getItems().isEmpty()) {
            throw new IllegalArgumentException("Order must contain at least one item.");
        }

        double subtotal = 0.0;
        List<OrderItem> orderItems = new ArrayList<>();

        for (CreateOrderRequest.OrderItemRequest reqItem : request.getItems()) {
            if (reqItem.getItemId() == null) {
                throw new IllegalArgumentException("Item ID is required for every cart item.");
            }
            int qty = reqItem.getQuantity() != null ? reqItem.getQuantity() : 0;
            if (qty <= 0 || qty > 99) {
                throw new IllegalArgumentException("Invalid quantity for itemId=" + reqItem.getItemId());
            }

            Product product = resolveTrustedProduct(reqItem.getItemId());
            if (product.getPrice() == null || product.getPrice() <= 0) {
                throw new IllegalArgumentException("Invalid catalog price for itemId=" + reqItem.getItemId());
            }

            subtotal += product.getPrice() * qty;
            orderItems.add(OrderItem.builder()
                    .product(product)
                    .quantity(qty)
                    .price(product.getPrice())
                    .build());
        }

        double tax = Math.round(subtotal * 0.18);
        double grandTotal = subtotal + tax;
        return new TrustedOrderPricing(subtotal, tax, grandTotal, orderItems);
    }

    private Product resolveTrustedProduct(Integer itemId) {
        Optional<ProductRecommendationDto> catalogItem = recommendationService.getProductById(itemId);
        if (catalogItem.isPresent()) {
            ProductRecommendationDto dto = catalogItem.get();
            Product entity = productRepository.findById(itemId.longValue()).orElseGet(Product::new);
            entity.setId(itemId.longValue());
            entity.setTitle(dto.getName());
            entity.setPrice(dto.getPrice());
            entity.setCategory(dto.getCategory());
            entity.setImageUrl(dto.getImage());
            String desc = dto.getDescription();
            if (desc != null && desc.length() > 1000) desc = desc.substring(0, 1000);
            entity.setDescription(desc);
            return productRepository.save(entity);
        }

        return productRepository.findById(itemId.longValue())
                .orElseThrow(() -> new IllegalArgumentException("Unknown product itemId=" + itemId));
    }

    // ─────────────────────────────────────────────────────────────────────────
    // CREATE ORDER
    // Creates a Razorpay order and persists an internal Order record (PENDING).
    // Returns public keyId + razorpayOrderId to the frontend — NO secrets.
    // ─────────────────────────────────────────────────────────────────────────
    @Transactional
    public CreateOrderResponse createOrder(CreateOrderRequest request, User currentUser) throws Exception {
        if (currentUser == null) {
            throw new SecurityException("Authenticated user required to create an order.");
        }

        // Validate key configuration
        if (keyId == null || keyId.isBlank() || keyId.equals("rzp_test_placeholder")
                || keySecret == null || keySecret.isBlank()) {
            throw new IllegalStateException(
                "Razorpay keys not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET environment variables.");
        }

        TrustedOrderPricing pricing = calculateTrustedPricing(request);
        double amountInRupees = pricing.grandTotal();
        long   amountInPaise  = Math.round(amountInRupees * 100);   // Razorpay uses paise
        String currency       = request.getCurrency() != null ? request.getCurrency() : "INR";

        if (request.getAmount() != null && Math.abs(request.getAmount() - amountInRupees) > 1.0) {
            log.warn("[PAYMENT] Ignoring client-supplied amount ₹{}; using trusted server total ₹{}",
                    request.getAmount(), amountInRupees);
        }

        log.info("[PAYMENT] Creating Razorpay order | user={} amount=₹{} ({}p) currency={}",
                currentUser.getEmail(), amountInRupees, amountInPaise, currency);

        // ── Step 1: Create order in Razorpay ──────────────────────────────────
        RazorpayClient razorpay = new RazorpayClient(keyId, keySecret);

        JSONObject orderRequest = new JSONObject();
        orderRequest.put("amount",   amountInPaise);
        orderRequest.put("currency", currency);
        orderRequest.put("receipt",  "rcpt_" + System.currentTimeMillis());
        orderRequest.put("payment_capture", 1);   // auto-capture on success

        com.razorpay.Order rzpOrder = razorpay.orders.create(orderRequest);
        String rzpOrderId = rzpOrder.get("id");

        log.info("[PAYMENT] Razorpay order created | rzp_order_id={}", rzpOrderId);

        // ── Step 2: Persist internal order as PENDING ─────────────────────────
        Order internalOrder = Order.builder()
                .user(currentUser)
                .totalAmount(amountInRupees)
                .status("PENDING")
                .razorpayOrderId(rzpOrderId)
                .receipt(orderRequest.getString("receipt"))
                .currency(currency)
                .items(new ArrayList<>())
                .build();

        for (OrderItem item : pricing.items()) {
            item.setOrder(internalOrder);
            internalOrder.getItems().add(item);
        }

        Order saved = orderRepository.save(internalOrder);
        log.info("[PAYMENT] Internal order saved | id={} userId={} status=PENDING", saved.getId(), currentUser.getId());

        // ── Step 3: Return public info ONLY (no secret) ───────────────────────
        return CreateOrderResponse.builder()
                .orderId(saved.getId())
                .razorpayOrderId(rzpOrderId)
                .amountInPaise(amountInPaise)
                .currency(currency)
                .razorpayKeyId(keyId)          // PUBLIC key only — never the secret
                .receipt(saved.getReceipt())
                .build();
    }

    // ─────────────────────────────────────────────────────────────────────────
    // VERIFY PAYMENT
    // HMAC-SHA256 signature verification — the ONLY secure way to confirm payment.
    // This runs entirely in the backend; the frontend cannot fake this.
    // ─────────────────────────────────────────────────────────────────────────
    @Transactional
    public PaymentVerifyResponse verifyPayment(PaymentVerifyRequest request, User currentUser) {
        if (currentUser == null) {
            return failed("Authentication required.", request != null ? request.getOrderId() : null, null);
        }
        log.info("[PAYMENT] Verifying payment | user={} orderId={} rzpOrderId={} rzpPaymentId={}",
                currentUser.getEmail(), request.getOrderId(), request.getRazorpayOrderId(), request.getRazorpayPaymentId());

        // ── Step 1: Load order from DB & verify ownership ─────────────────────
        Order order = orderRepository.findById(request.getOrderId()).orElse(null);
        if (order == null) {
            log.error("[PAYMENT] Order not found: {}", request.getOrderId());
            return failed("Order not found in database.", request.getOrderId(), null);
        }
        if (order.getUser() == null || !order.getUser().getId().equals(currentUser.getId())) {
            log.warn("[PAYMENT] Unauthorized verify attempt | orderId={} requester={}", order.getId(), currentUser.getEmail());
            throw new SecurityException("You do not own this order.");
        }

        // ── Step 2: Validate razorpayOrderId matches what we stored ───────────
        if (request.getRazorpayOrderId() == null || !request.getRazorpayOrderId().equals(order.getRazorpayOrderId())) {
            log.warn("[PAYMENT] razorpayOrderId mismatch | stored={} received={}",
                    order.getRazorpayOrderId(), request.getRazorpayOrderId());
            order.setStatus("FAILED");
            orderRepository.save(order);
            return failed("Order ID mismatch.", order.getId(), request.getRazorpayPaymentId());
        }

        // ── Step 3: HMAC-SHA256 signature verification ────────────────────────
        // Razorpay spec: signature = HMAC_SHA256(razorpayOrderId + "|" + razorpayPaymentId, keySecret)
        boolean signatureValid = verifyHmacSignature(
                request.getRazorpayOrderId(),
                request.getRazorpayPaymentId(),
                request.getRazorpaySignature()
        );

        if (!signatureValid) {
            log.warn("[PAYMENT] Signature verification FAILED | orderId={}", order.getId());
            order.setStatus("FAILED");
            orderRepository.save(order);
            return failed("Payment signature verification failed. Possible tamper attempt.", order.getId(), request.getRazorpayPaymentId());
        }

        // ── Step 4: Signature valid — mark SUCCESS ────────────────────────────
        order.setStatus("SUCCESS");
        order.setRazorpayPaymentId(request.getRazorpayPaymentId());
        order.setRazorpaySignature(request.getRazorpaySignature());
        orderRepository.save(order);

        log.info("[PAYMENT] ✅ Payment VERIFIED | orderId={} paymentId={} amount=₹{}",
                order.getId(), request.getRazorpayPaymentId(), order.getTotalAmount());

        return PaymentVerifyResponse.builder()
                .success(true)
                .status("SUCCESS")
                .message("Payment successful! Your order has been confirmed.")
                .orderId(order.getId())
                .razorpayPaymentId(request.getRazorpayPaymentId())
                .build();
    }

    // ─────────────────────────────────────────────────────────────────────────
    // HMAC-SHA256 Signature Verification
    // Implements Razorpay's official signature verification algorithm.
    // See: https://razorpay.com/docs/payments/server-integration/java/payment-gateway/build-integration/#verify-signature
    // ─────────────────────────────────────────────────────────────────────────
    private boolean verifyHmacSignature(String rzpOrderId, String rzpPaymentId, String receivedSignature) {
        try {
            if (keySecret == null || keySecret.isBlank()
                    || rzpOrderId == null || rzpPaymentId == null || receivedSignature == null) {
                return false;
            }
            String payload = rzpOrderId + "|" + rzpPaymentId;
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(keySecret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] hash = mac.doFinal(payload.getBytes(StandardCharsets.UTF_8));
            String computedSignature = HexFormat.of().formatHex(hash);

            boolean match = computedSignature.equalsIgnoreCase(receivedSignature);
            String sigPreview = receivedSignature.length() >= 8 ? receivedSignature.substring(0, 8) + "..." : "***";
            log.debug("[PAYMENT] HMAC check | computed={} received={} match={}",
                    computedSignature.substring(0, 8) + "...", // log only prefix for security
                    sigPreview,
                    match);
            return match;
        } catch (Exception e) {
            log.error("[PAYMENT] HMAC computation error: {}", e.getMessage());
            return false;
        }
    }

    private PaymentVerifyResponse failed(String msg, Long orderId, String paymentId) {
        return PaymentVerifyResponse.builder()
                .success(false)
                .status("FAILED")
                .message(msg)
                .orderId(orderId)
                .razorpayPaymentId(paymentId)
                .build();
    }
}