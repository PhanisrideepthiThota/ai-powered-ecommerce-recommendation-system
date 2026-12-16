package com.ecommerce.backend.controllers;
import com.ecommerce.backend.models.Wishlist;
import com.ecommerce.backend.models.WishlistItem;
import com.ecommerce.backend.models.Product;
import com.ecommerce.backend.models.User;
import com.ecommerce.backend.repositories.UserRepository;
import com.ecommerce.backend.repositories.ProductRepository;
import com.ecommerce.backend.services.WishlistService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;
import org.springframework.transaction.annotation.Transactional;
import java.util.*;
import java.util.Optional;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/wishlists")
public class WishlistController {
    @Autowired private WishlistService wishlistService;
    @Autowired private UserRepository userRepository;
    @Autowired private ProductRepository productRepository;
    
    private User getCurrentUser() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        String email = auth.getName();
        return userRepository.findByEmail(email).orElseThrow(() -> new RuntimeException("User not found"));
    }

    private Map<String, Object> toWishlistDto(Wishlist w) {
        Map<String, Object> dto = new LinkedHashMap<>();
        dto.put("id", w.getId());
        dto.put("name", w.getName());
        dto.put("public", w.isPublic());
        dto.put("shareToken", w.getShareToken());
        dto.put("ownerName", w.getUser() != null ? w.getUser().getName() : null);

        List<Map<String, Object>> items = new ArrayList<>();
        if (w.getItems() != null) {
            for (WishlistItem item : w.getItems()) {
                Map<String, Object> itemDto = new LinkedHashMap<>();
                itemDto.put("id", item.getId());
                itemDto.put("addedAt", item.getAddedAt());
                itemDto.put("purchased", item.isPurchased());

                if (item.getProduct() != null) {
                    Map<String, Object> prod = new LinkedHashMap<>();
                    prod.put("id", item.getProduct().getId());
                    prod.put("title", item.getProduct().getTitle());
                    prod.put("price", item.getProduct().getPrice());
                    prod.put("imageUrl", item.getProduct().getImageUrl());
                    prod.put("category", item.getProduct().getCategory());
                    itemDto.put("product", prod);
                }
                items.add(itemDto);
            }
        }
        dto.put("items", items);
        return dto;
    }

    @PostMapping
    @Transactional
    public ResponseEntity<?> create(@RequestBody Wishlist wishlist) {
        wishlist.setUser(getCurrentUser());
        Wishlist created = wishlistService.createWishlist(wishlist);
        return ResponseEntity.ok(toWishlistDto(created));
    }
    
    @GetMapping("/my")
    @Transactional
    public ResponseEntity<?> getMyWishlists() {
        List<Wishlist> wishlists = wishlistService.getUserWishlists(getCurrentUser().getId());
        return ResponseEntity.ok(wishlists.stream().map(this::toWishlistDto).collect(Collectors.toList()));
    }
    
    @PutMapping("/{id}/visibility")
    @Transactional
    public ResponseEntity<?> toggleVisibility(@PathVariable Long id) {
        User current = getCurrentUser();
        Wishlist w = wishlistService.getById(id);
        if (w == null) return ResponseEntity.notFound().build();
        if (!w.getUser().getId().equals(current.getId())) {
            return ResponseEntity.status(403).body("You do not own this wishlist");
        }
        Wishlist updated = wishlistService.toggleVisibility(id);
        return ResponseEntity.ok(toWishlistDto(updated));
    }

    @PutMapping("/{id}/rename")
    @Transactional
    public ResponseEntity<?> renameWishlist(@PathVariable Long id, @RequestBody Map<String, String> body) {
        User current = getCurrentUser();
        Wishlist w = wishlistService.getById(id);
        if (w == null) return ResponseEntity.notFound().build();
        if (!w.getUser().getId().equals(current.getId())) {
            return ResponseEntity.status(403).body("You do not own this wishlist");
        }
        w.setName(body.getOrDefault("name", "My Wishlist"));
        Wishlist updated = wishlistService.save(w);
        return ResponseEntity.ok(toWishlistDto(updated));
    }
    
    @PostMapping("/{id}/items")
    public ResponseEntity<?> addItem(@PathVariable Long id, @RequestBody Map<String, Object> itemData) {
        User current = getCurrentUser();
        Wishlist w = wishlistService.getById(id);
        if (w == null) return ResponseEntity.notFound().build();
        if (w.getUser() == null || !w.getUser().getId().equals(current.getId())) {
            return ResponseEntity.status(403).body(Map.of("error", "You do not own this wishlist"));
        }

        // 🛡️ Safe ID Parsing (Handles Strings like "101" or Doubles like 101.0)
        Object rawId = itemData.get("id");
        if (rawId == null) {
            return ResponseEntity.badRequest().body(Map.of("error", "Product ID is missing"));
        }
        
        Long productId;
        try {
            if (rawId instanceof Number) {
                productId = ((Number) rawId).longValue();
            } else {
                productId = Long.valueOf(rawId.toString().split("\\.")[0]);
            }
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("error", "Invalid Product ID format"));
        }

        Product p = productRepository.findById(productId).orElseGet(() -> {
            Product newP = new Product();
            newP.setId(productId);
            newP.setTitle((String) itemData.get("title"));
            
            // 🛡️ Safe Price Parsing
            Object rawPrice = itemData.get("price");
            if (rawPrice != null) {
                newP.setPrice(rawPrice instanceof Number ? ((Number) rawPrice).doubleValue() : Double.valueOf(rawPrice.toString()));
            } else {
                newP.setPrice(0.0);
            }
            
            newP.setImageUrl((String) itemData.get("image"));
            newP.setCategory((String) itemData.get("category"));
            newP.setDescription((String) itemData.getOrDefault("description", "Premium product from LUFFY STORE"));
            return productRepository.save(newP);
        });

        try {
            WishlistItem item = wishlistService.addItem(id, p.getId());
            return ResponseEntity.ok(Map.of("id", item.getId(), "success", true));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @DeleteMapping("/items/{itemId}")
    public ResponseEntity<?> removeItem(@PathVariable Long itemId) {
        User current = getCurrentUser();
        try {
            wishlistService.removeItem(itemId, current.getId());
            return ResponseEntity.ok(Map.of("success", true));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @GetMapping("/public/{token}")
    @Transactional
    public ResponseEntity<?> getPublicWishlist(@PathVariable String token) {
        Optional<Wishlist> opt = wishlistService.getByToken(token);
        if (opt.isEmpty()) return ResponseEntity.notFound().build();
        Wishlist w = opt.get();
        if (!w.isPublic()) {
            return ResponseEntity.status(403).body(Map.of("error", "Wishlist is private"));
        }
        return ResponseEntity.ok(toWishlistDto(w));
    }

    @PostMapping("/items/{itemId}/reserve")
    public ResponseEntity<?> reserveGift(@PathVariable Long itemId) {
        User current = getCurrentUser();
        try {
            WishlistItem item = wishlistService.reserveGift(itemId, current.getId());
            return ResponseEntity.ok(Map.of("success", true, "id", item.getId()));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }
}
