package com.ecommerce.backend.models;

import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(name = "products")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Product {
    /** Catalog item id from the recommendation engine (Retailrocket dataset). */
    @Id
    private Long id;

    private String title;
    
    @Column(length = 1000)
    private String description;
    
    private Double price;
    private String category;
    private String imageUrl;
}
