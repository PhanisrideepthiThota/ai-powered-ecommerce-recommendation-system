package com.ecommerce.backend.services;
import com.ecommerce.backend.models.Product;
import com.ecommerce.backend.models.User;
import com.ecommerce.backend.models.Wishlist;
import com.ecommerce.backend.models.WishlistItem;
import com.ecommerce.backend.repositories.ProductRepository;
import com.ecommerce.backend.repositories.UserRepository;
import com.ecommerce.backend.repositories.WishlistItemRepository;
import com.ecommerce.backend.repositories.WishlistRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
public class WishlistService {
    @Autowired private WishlistRepository wishlistRepository;
    @Autowired private WishlistItemRepository wishlistItemRepository;
    @Autowired private ProductRepository productRepository;
    @Autowired private UserRepository userRepository;
    
    @Transactional
    public Wishlist createWishlist(Wishlist w) {
        if(w.getShareToken() == null) {
            w.setShareToken(UUID.randomUUID().toString());
        }
        return wishlistRepository.save(w);
    }

    @Transactional
    public Wishlist save(Wishlist w) {
        return wishlistRepository.save(w);
    }

    @Transactional(readOnly = true)
    public Wishlist getById(Long id) {
        Wishlist w = wishlistRepository.findById(id).orElse(null);
        if (w != null && w.getUser() != null) w.getUser().getId();
        return w;
    }
    
    @Transactional(readOnly = true)
    public List<Wishlist> getUserWishlists(Long userId) {
        List<Wishlist> lists = wishlistRepository.findByUserId(userId);
        lists.forEach(w -> {
            if (w.getItems() != null) w.getItems().size();
        });
        return lists;
    }
    
    @Transactional(readOnly = true)
    public Optional<Wishlist> getByToken(String token) {
        Optional<Wishlist> opt = wishlistRepository.findByShareToken(token);
        opt.ifPresent(w -> {
            if (w.getItems() != null) w.getItems().size();
        });
        return opt;
    }

    @Transactional
    public Wishlist toggleVisibility(Long wishlistId) {
        Wishlist w = wishlistRepository.findById(wishlistId).orElseThrow(() -> new RuntimeException("Wishlist not found"));
        w.setPublic(!w.isPublic());
        if(w.isPublic() && w.getShareToken() == null) {
            w.setShareToken(UUID.randomUUID().toString());
        }
        return wishlistRepository.save(w);
    }

    @Transactional
    public WishlistItem addItem(Long wishlistId, Long productId) {
        Wishlist w = wishlistRepository.findById(wishlistId).orElseThrow(() -> new RuntimeException("Wishlist not found"));
        Product p = productRepository.findById(productId).orElseThrow(() -> new RuntimeException("Product not found"));
        
        // Prevent duplicate items
        if (w.getItems() != null) {
            boolean alreadyExists = w.getItems().stream()
                .anyMatch(item -> item.getProduct() != null && item.getProduct().getId().equals(productId));
            if (alreadyExists) {
                throw new RuntimeException("Item already in wishlist");
            }
        }

        WishlistItem item = WishlistItem.builder()
                .wishlist(w)
                .product(p)
                .addedAt(LocalDateTime.now())
                .purchased(false)
                .build();
        
        WishlistItem saved = wishlistItemRepository.save(item);
        if (w.getItems() != null) {
            w.getItems().add(saved);
        }
        return saved;
    }

    @Transactional
    public void removeItem(Long itemId, Long userId) {
        WishlistItem item = wishlistItemRepository.findById(itemId)
            .orElseThrow(() -> new RuntimeException("Item not found"));
        
        // Verify ownership: the item's wishlist must belong to the requesting user
        if (item.getWishlist() == null || item.getWishlist().getUser() == null || !item.getWishlist().getUser().getId().equals(userId)) {
            throw new RuntimeException("You do not own this wishlist item");
        }
        
        Wishlist w = item.getWishlist();
        if (w.getItems() != null) {
            w.getItems().remove(item);
        }
        wishlistItemRepository.delete(item);
    }

    @Transactional
    public WishlistItem reserveGift(Long itemId, Long purchasingUserId) {
        WishlistItem item = wishlistItemRepository.findById(itemId).orElseThrow(() -> new RuntimeException("Item not found"));
        if (item.getWishlist() == null || !item.getWishlist().isPublic()) {
            throw new RuntimeException("Cannot reserve items from a private wishlist");
        }
        if(item.isPurchased()) {
            throw new RuntimeException("Item already reserved/purchased");
        }
        User gifter = userRepository.findById(purchasingUserId).orElseThrow(() -> new RuntimeException("User not found"));
        
        item.setPurchased(true);
        item.setPurchasedBy(gifter);
        return wishlistItemRepository.save(item);
    }
}
