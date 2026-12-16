package com.ecommerce.backend.dtos;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import java.util.List;

/**
 * Sent by the frontend to initiate a new Razorpay order.
 * The backend creates the Razorpay order and returns the order ID + public key.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CreateOrderRequest {
    /** Total in rupees (e.g. 2999.00) */
    private Double amount;

    /** ISO 4217 currency — default INR */
    private String currency;

    /** Optional notes for the order */
    private String notes;

    /** Cart items being purchased */
    private List<OrderItemRequest> items;

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class OrderItemRequest {
        private Integer itemId;
        private String  name;
        private Double  price;
        private Integer quantity;
    }
}
