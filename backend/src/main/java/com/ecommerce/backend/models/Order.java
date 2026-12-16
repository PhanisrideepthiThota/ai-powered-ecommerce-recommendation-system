package com.ecommerce.backend.models;

import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDateTime;
import java.util.List;

@Entity
@Table(name = "orders")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Order {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id")
    private User user;

    /** Total amount in INR (rupees, NOT paise) */
    private Double totalAmount;

    /**
     * Order lifecycle:
     *   PENDING  → Razorpay order created, awaiting user payment
     *   SUCCESS  → Payment verified via HMAC signature check in backend
     *   FAILED   → Signature mismatch or payment error reported
     *   REFUNDED → Post-payment refund initiated
     */
    private String status;

    // ── Razorpay fields ───────────────────────────────────────────────────────
    /** Razorpay order ID: rzp_order_... */
    private String razorpayOrderId;

    /** Razorpay payment ID: pay_... (set after successful payment) */
    private String razorpayPaymentId;

    /**
     * Razorpay signature received in the checkout callback.
     * Stored after HMAC-SHA256 verification to audit payment authenticity.
     */
    private String razorpaySignature;

    /** Receipt string sent to Razorpay for reference */
    private String receipt;

    /** Currency — always INR for this platform */
    @Builder.Default
    private String currency = "INR";

    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;

    @OneToMany(mappedBy = "order", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<OrderItem> items;

    @PrePersist
    protected void onCreate() {
        this.createdAt = LocalDateTime.now();
        this.updatedAt = LocalDateTime.now();
    }

    @PreUpdate
    protected void onUpdate() {
        this.updatedAt = LocalDateTime.now();
    }
}
