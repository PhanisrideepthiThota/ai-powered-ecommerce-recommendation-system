package com.ecommerce.backend.dtos;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * Returned to the frontend after a Razorpay order is created.
 * The frontend uses these values to open the Razorpay checkout modal.
 *
 * SECURITY NOTE:
 *   - Only the PUBLIC key ID is returned (never the secret)
 *   - The secret stays in the backend for signature verification only
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CreateOrderResponse {
    /** Our internal DB order ID */
    private Long orderId;

    /** Razorpay order ID: rzp_order_... — passed to the checkout modal */
    private String razorpayOrderId;

    /** Amount in PAISE (Razorpay format: ₹999 = 99900) */
    private Long amountInPaise;

    /** Always "INR" for this platform */
    private String currency;

    /**
     * Razorpay public key ID (rzp_test_...).
     * This is the ONLY Razorpay credential the frontend ever receives.
     * The secret is never sent to the frontend.
     */
    private String razorpayKeyId;

    /** Receipt identifier for this transaction */
    private String receipt;
}
