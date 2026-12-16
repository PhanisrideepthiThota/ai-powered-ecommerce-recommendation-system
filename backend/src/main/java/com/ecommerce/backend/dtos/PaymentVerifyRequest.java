package com.ecommerce.backend.dtos;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * Sent by the frontend after Razorpay checkout completes.
 * These three fields arrive in the Razorpay success callback and
 * must ALL be verified in the backend before marking payment SUCCESS.
 *
 * The backend verifies: HMAC-SHA256(razorpayOrderId + "|" + razorpayPaymentId, keySecret)
 * must match razorpaySignature.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PaymentVerifyRequest {
    /** Our internal DB order ID */
    private Long orderId;

    /** From Razorpay callback: handler.razorpay_order_id */
    private String razorpayOrderId;

    /** From Razorpay callback: handler.razorpay_payment_id */
    private String razorpayPaymentId;

    /** From Razorpay callback: handler.razorpay_signature */
    private String razorpaySignature;
}
