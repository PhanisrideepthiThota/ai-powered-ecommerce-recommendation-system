package com.ecommerce.backend.services;
import com.ecommerce.backend.models.Product;
import com.ecommerce.backend.repositories.ProductRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import java.util.List;

@Service
public class ProductService {
    @Autowired
    private ProductRepository productRepository;
    public List<Product> getAllProducts() { return productRepository.findAll(); }
    public Product getProduct(Long id) { return productRepository.findById(id).orElseThrow(); }
}