package com.ecommerce.backend.dtos;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/** Returned to the frontend after payment verification completes. */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PaymentVerifyResponse {
    /** true = signature matched, payment confirmed */
    private boolean success;

    /** "SUCCESS" or "FAILED" */
    private String status;

    /** Human-readable message */
    private String message;

    /** Our internal DB order ID for the frontend to store */
    private Long orderId;

    /** Razorpay payment ID for the receipt/display */
    private String razorpayPaymentId;
}
