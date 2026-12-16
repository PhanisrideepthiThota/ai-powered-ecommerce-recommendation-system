import React, { useRef, useState, useEffect } from 'react';
import { Button, Rate, Modal, Typography, notification, Divider } from 'antd';
import { HeartOutlined, HeartFilled, LeftOutlined, RightOutlined, EyeOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { getMyWishlists, createWishlist, addWishlistItem, removeWishlistItem } from '../../services/api';

const { Text, Title } = Typography;

const PLACEHOLDER_IMAGE = "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyMDAiIGhlaWdodD0iMjAwIiB2aWV3Qm94PSIwIDAgMjAwIDIwMCI+PHJlY3Qgd2lkdGg9IjIwMCIgaGVpZ2h0PSIyMDAiIGZpbGw9IiNmOGZhZmMiLz48dGV4dCB4PSI1MCUiIHk9IjUwJSIgZG9taW5hbnQtYmFzZWxpbmU9Im1pZGRsZSIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZm9udC1mYW1pbHk9InNhbnMtc2VyaWYiIGZvbnQtc2l6ZT0iMTgiIGZpbGw9IiMyMkM1NUUiIGZvbnQtd2VpZ2h0PSJib2xkIj5HT1RDSFUhPC90ZXh0Pjwvc3ZnPg==";

const RecommendationCarousel = ({ products = [] }) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const scrollRef = useRef(null);
  
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);
  
  // Quick View Modal State
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [isModalVisible, setIsModalVisible] = useState(false);
  
  // Wishlist Cache
  const [wishlistItems, setWishlistItems] = useState({});
  const [wishlistBusy, setWishlistBusy] = useState({});

  // Sync scroll arrows
  const checkScroll = () => {
    if (scrollRef.current) {
      const { scrollLeft, scrollWidth, clientWidth } = scrollRef.current;
      setCanScrollLeft(scrollLeft > 5);
      setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 5);
    }
  };

  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      el.addEventListener('scroll', checkScroll);
      // Run once at load
      setTimeout(checkScroll, 300);
    }
    return () => {
      if (el) el.removeEventListener('scroll', checkScroll);
    };
  }, [products]);

  // Load wishlist items for local toggle synchronization
  useEffect(() => {
    const fetchWishlist = async () => {
      if (!user) return;
      try {
        const res = await getMyWishlists();
        const list = res.data?.[0];
        if (list && list.items) {
          const map = {};
          list.items.forEach(i => {
            map[String(i.product?.id)] = i.id;
          });
          setWishlistItems(map);
        }
      } catch (err) {
        console.error("Error loading wishlist inside carousel:", err);
      }
    };
    fetchWishlist();
  }, [user]);

  const handleScroll = (direction) => {
    if (scrollRef.current) {
      const { clientWidth } = scrollRef.current;
      const scrollAmount = clientWidth * 0.75;
      scrollRef.current.scrollBy({
        left: direction === 'left' ? -scrollAmount : scrollAmount,
        behavior: 'smooth'
      });
    }
  };

  const handleWishlist = async (e, product) => {
    e.preventDefault();
    e.stopPropagation();
    
    if (!user) {
      notification.warning({ message: 'Please sign in to save items' });
      navigate('/login');
      return;
    }

    const rawId = product.item_id ?? product.itemId ?? product.id;
    const itemId = rawId ? parseInt(String(rawId).split('.')[0], 10) : null;
    if (!itemId) return;

    if (wishlistBusy[itemId]) return;
    
    setWishlistBusy(prev => ({ ...prev, [itemId]: true }));

    const isWishlisted = !!wishlistItems[itemId];
    const wishlistItemId = wishlistItems[itemId];

    try {
      if (isWishlisted && wishlistItemId) {
        await removeWishlistItem(wishlistItemId);
        setWishlistItems(prev => {
          const next = { ...prev };
          delete next[itemId];
          return next;
        });
        window.dispatchEvent(new Event('wishlist_updated'));
        notification.success({ message: 'Removed from Wishlist', placement: 'bottomRight' });
      } else {
        let listId;
        const res = await getMyWishlists();
        if (res.data?.length > 0) {
          listId = res.data[0].id;
        } else {
          const createRes = await createWishlist({ name: 'My Wishlist', public: false });
          listId = createRes.data.id;
        }

        const name = product.name ?? product.title ?? '—';
        const price = Number(product.price ?? 0);
        const image = product.image ?? product.imageUrl ?? PLACEHOLDER_IMAGE;

        const addRes = await addWishlistItem(listId, { ...product, id: itemId, title: name, price, image });
        
        setWishlistItems(prev => ({ ...prev, [itemId]: addRes.data.id }));
        window.dispatchEvent(new Event('wishlist_updated'));
        notification.success({ message: 'Saved to Wishlist', placement: 'bottomRight' });
      }
    } catch (err) {
      notification.error({ message: err.response?.data?.error || 'Could not update wishlist' });
    } finally {
      setWishlistBusy(prev => ({ ...prev, [itemId]: false }));
    }
  };

  const openQuickView = (e, product) => {
    e.preventDefault();
    e.stopPropagation();
    setSelectedProduct(product);
    setIsModalVisible(true);
  };

  const handleAddToCart = (e, product) => {
    e.stopPropagation();
    const rawId = product.item_id ?? product.itemId ?? product.id;
    const itemId = rawId ? parseInt(String(rawId).split('.')[0], 10) : null;
    const name = product.name ?? product.title ?? '—';
    const price = Number(product.price ?? 0);
    const image = product.image ?? product.imageUrl ?? PLACEHOLDER_IMAGE;

    const existingCart = JSON.parse(localStorage.getItem('gotchu_cart') || '[]');
    const existingItem = existingCart.find((i) => String(i.itemId) === String(itemId));
    if (existingItem) {
      existingItem.quantity += 1;
    } else {
      existingCart.push({ itemId, name, price, quantity: 1, category: product.category, image });
    }
    localStorage.setItem('gotchu_cart', JSON.stringify(existingCart));
    window.dispatchEvent(new Event('cart_updated'));
    notification.success({ message: 'Added to Cart', placement: 'bottomRight' });
  };

  if (!products || products.length === 0) return null;

  return (
    <div style={{ position: 'relative', marginTop: 40, marginBottom: 40 }}>
      <Title level={3} className="premium-title" style={{ fontSize: 22, marginBottom: 24, color: 'var(--text-primary)' }}>
        Customers Also Viewed <span className="glow-orange" style={{ fontSize: 13, fontWeight: 500, marginLeft: 8, verticalAlign: 'middle', textShadow: 'none', color: 'var(--primary-green)' }}>✨ Recommended for you</span>
      </Title>

      {/* Outer wrapper to contain relative absolute positioning of navigation buttons */}
      <div style={{ position: 'relative', width: '100%' }}>
        {/* Left Scroll Button */}
        {canScrollLeft && (
          <Button 
            type="text" 
            icon={<LeftOutlined style={{ fontSize: 18, color: 'var(--text-primary)' }} />} 
            onClick={() => handleScroll('left')}
            style={{
              position: 'absolute',
              top: '50%',
              left: -18,
              transform: 'translateY(-50%)',
              zIndex: 100,
              width: 44,
              height: 64,
              background: 'var(--surface)',
              border: '1px solid var(--border-color)',
              borderRadius: '0 8px 8px 0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 4px 12px rgba(0,0,0,0.05)',
              transition: 'all 0.3s'
            }}
            className="carousel-nav-btn"
          />
        )}

        {/* Right Scroll Button */}
        {canScrollRight && (
          <Button 
            type="text" 
            icon={<RightOutlined style={{ fontSize: 18, color: 'var(--text-primary)' }} />} 
            onClick={() => handleScroll('right')}
            style={{
              position: 'absolute',
              top: '50%',
              right: -18,
              transform: 'translateY(-50%)',
              zIndex: 100,
              width: 44,
              height: 64,
              background: 'var(--surface)',
              border: '1px solid var(--border-color)',
              borderRadius: '8px 0 0 8px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 4px 12px rgba(0,0,0,0.05)',
              transition: 'all 0.3s'
            }}
            className="carousel-nav-btn"
          />
        )}

        {/* Horizontal Scroll Container */}
        <div 
          ref={scrollRef}
          style={{
            display: 'flex',
            overflowX: 'auto',
            gap: 22,
            padding: '10px 4px 20px 4px',
            scrollBehavior: 'smooth',
            scrollbarWidth: 'none', // Hide standard Firefox scrollbar
            msOverflowStyle: 'none', // Hide standard Edge scrollbar
          }}
          className="carousel-scroll-viewport"
        >
          {products.map((p) => {
            const rawId = p.item_id ?? p.itemId ?? p.id;
            const itemId = rawId ? parseInt(String(rawId).split('.')[0], 10) : null;
            const name = p.name ?? p.title ?? '—';
            const price = Number(p.price ?? 0);
            const image = p.image ?? p.imageUrl ?? PLACEHOLDER_IMAGE;
            const isWishlisted = !!wishlistItems[itemId];
            const busy = !!wishlistBusy[itemId];

            return (
              <div 
                key={itemId}
                style={{
                  flex: '0 0 200px', // Precise width for cards
                  background: 'var(--surface)',
                  border: '1px solid var(--border-color)',
                  borderRadius: 14,
                  padding: 14,
                  display: 'flex',
                  flexDirection: 'column',
                  height: 330,
                  position: 'relative',
                  overflow: 'hidden',
                  cursor: 'pointer',
                  boxShadow: '0 4px 10px rgba(0, 0, 0, 0.02)',
                  transition: 'all 0.35s cubic-bezier(0.4, 0, 0.2, 1)'
                }}
                onClick={() => navigate(`/product/${itemId}`)}
                className="carousel-glass-card"
              >
                {/* Image Container with 1:1 Aspect Ratio */}
                <div 
                  style={{
                    width: '100%',
                    paddingTop: '100%', // 1:1 Aspect Ratio
                    position: 'relative',
                    borderRadius: 8,
                    overflow: 'hidden',
                    background: '#fff',
                    marginBottom: 12
                  }}
                  className="carousel-image-wrap"
                >
                  <img 
                    src={image} 
                    alt={name} 
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: '100%',
                      height: '100%',
                      objectFit: 'contain',
                      padding: 10,
                      transition: 'transform 0.5s ease'
                    }}
                    onError={(e) => { e.currentTarget.src = PLACEHOLDER_IMAGE; }}
                    className="carousel-card-img"
                  />

                  {/* Wishlist Button Overlay */}
                  <Button 
                    type="text" 
                    icon={isWishlisted ? <HeartFilled style={{ color: 'var(--primary-green)' }} /> : <HeartOutlined style={{ color: 'var(--text-secondary)' }} />} 
                    onClick={(e) => handleWishlist(e, p)}
                    loading={busy}
                    style={{
                      position: 'absolute',
                      top: 8,
                      right: 8,
                      zIndex: 10,
                      background: 'rgba(255, 255, 255, 0.9)',
                      border: '1px solid var(--border-color)',
                      borderRadius: '50%',
                      width: 32,
                      height: 32,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      boxShadow: '0 2px 8px rgba(0,0,0,0.05)',
                      transition: 'all 0.3s'
                    }}
                    className="carousel-wishlist-btn"
                  />

                  {/* "Quick View" Overlay Rise on Hover */}
                  <div 
                    style={{
                      position: 'absolute',
                      bottom: 0,
                      left: 0,
                      width: '100%',
                      padding: '8px 4px',
                      background: 'rgba(255, 255, 255, 0.95)',
                      display: 'flex',
                      justifyContent: 'center',
                      alignItems: 'center',
                      opacity: 0,
                      transform: 'translateY(100%)',
                      transition: 'all 0.3s ease-in-out',
                      zIndex: 5
                    }}
                    className="carousel-quick-view-overlay"
                  >
                    <Button 
                      type="primary" 
                      size="small"
                      icon={<EyeOutlined />}
                      onClick={(e) => openQuickView(e, p)}
                      style={{
                        background: 'var(--surface)',
                        color: 'var(--text-primary)',
                        borderColor: 'var(--border-color)',
                        borderRadius: 12,
                        fontSize: 11,
                        fontWeight: 600,
                        height: 26,
                        boxShadow: '0 4px 10px rgba(0,0,0,0.05)'
                      }}
                    >
                      Quick View
                    </Button>
                  </div>
                </div>

                {/* Typography Hierarchy Details */}
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                  {/* Category breadcrumb */}
                  <div style={{ fontSize: 10, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 2 }}>
                    {p.category ?? 'GOTCHU! STORE'}
                  </div>
                  
                  {/* Title */}
                  <div 
                    style={{
                      fontSize: 13,
                      fontWeight: 600,
                      color: 'var(--text-primary)',
                      lineHeight: '17px',
                      height: 34,
                      overflow: 'hidden',
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      marginBottom: 4,
                      transition: 'color 0.2s'
                    }}
                    className="carousel-card-title"
                    title={name}
                  >
                    {name}
                  </div>

                  {/* Star rating */}
                  <div style={{ marginBottom: 4, display: 'flex', alignItems: 'center' }}>
                    <Rate disabled defaultValue={p.rating ?? 4.5} style={{ fontSize: 10, color: 'var(--primary-green)' }} />
                    <span style={{ fontSize: 10, color: 'var(--text-secondary)', marginLeft: 4 }}>({p.rating ?? 4.5})</span>
                  </div>

                  {/* Price and Cart CTA spacer */}
                  <div style={{ marginTop: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Text strong style={{ fontSize: 15, color: 'var(--text-primary)' }}>
                      <span style={{ fontSize: 10, verticalAlign: 'super', marginRight: 1, color: 'var(--text-secondary)' }}>₹</span>
                      {price.toLocaleString('en-IN')}
                    </Text>

                    <Button 
                      className="btn-prime"
                      size="small"
                      onClick={(e) => handleAddToCart(e, p)}
                      style={{
                        borderRadius: 14,
                        fontSize: 10,
                        height: 24,
                        padding: '0 8px'
                      }}
                    >
                      + Add
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Global CSS injection */}
      <style dangerouslySetInnerHTML={{__html: `
        .carousel-scroll-viewport::-webkit-scrollbar {
          display: none;
        }
        
        .carousel-glass-card:hover {
          transform: translateY(-4px) scale(1.02);
          border-color: var(--primary-green) !important;
          box-shadow: 0 12px 24px rgba(34, 197, 94, 0.08) !important;
        }

        .carousel-glass-card:hover .carousel-card-img {
          transform: scale(1.06);
        }

        .carousel-glass-card:hover .carousel-quick-view-overlay {
          opacity: 1 !important;
          transform: translateY(0) !important;
        }

        .carousel-glass-card:hover .carousel-card-title {
          color: var(--primary-green) !important;
        }

        .carousel-nav-btn:hover {
          background: #F1F5F9 !important;
          border-color: #CBD5E1 !important;
        }

        .carousel-wishlist-btn:hover {
          transform: scale(1.1);
          border-color: var(--primary-green) !important;
          color: var(--primary-green) !important;
        }
      `}} />

      <Modal
        open={isModalVisible}
        onCancel={() => setIsModalVisible(false)}
        footer={null}
        width={680}
        centered
        styles={{
          body: {
            background: 'var(--surface)',
            color: 'var(--text-primary)',
            padding: '24px 16px',
            borderRadius: 14
          }
        }}
        maskStyle={{
          background: 'rgba(0,0,0,0.6)'
        }}
        closeIcon={<span style={{ color: 'var(--text-primary)', fontSize: 16 }}>✕</span>}
      >
        {selectedProduct && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20 }}>
            {/* Modal Image column */}
            <div style={{ flex: '1 1 240px', display: 'flex', justifyContent: 'center', alignItems: 'center', background: 'var(--bg-light)', borderRadius: 10, padding: 16 }}>
              <img 
                src={selectedProduct.image ?? selectedProduct.imageUrl ?? PLACEHOLDER_IMAGE} 
                alt={selectedProduct.name ?? selectedProduct.title} 
                style={{ maxWidth: '100%', maxHeight: 250, objectFit: 'contain' }}
                onError={(e) => { e.currentTarget.src = PLACEHOLDER_IMAGE; }}
              />
            </div>

            {/* Modal Details column */}
            <div style={{ flex: '1 1 300px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
              <div>
                <span style={{ fontSize: 11, color: 'var(--primary-green)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                  {selectedProduct.category}
                </span>
                
                <Title level={3} style={{ color: 'var(--text-primary)', marginTop: 4, marginBottom: 8, fontSize: 20, fontWeight: 700 }}>
                  {selectedProduct.name ?? selectedProduct.title}
                </Title>

                <div style={{ display: 'flex', alignItems: 'center', marginBottom: 12 }}>
                  <Rate disabled defaultValue={selectedProduct.rating ?? 4.5} style={{ fontSize: 12, color: 'var(--primary-green)' }} />
                  <span style={{ color: 'var(--text-secondary)', fontSize: 12, marginLeft: 6 }}>({selectedProduct.rating ?? 4.5} rating)</span>
                </div>

                <Divider style={{ borderColor: 'var(--border-color)', margin: '12px 0' }} />

                <p style={{ color: 'var(--text-secondary)', fontSize: 13, lineHeight: '20px', maxHeight: 110, overflowY: 'auto', margin: 0 }}>
                  {selectedProduct.description || "Premium quality e-commerce merchandise carefully selected and scored by the GOTCHU! recommendation engine."}
                </p>
              </div>

              <div>
                <Divider style={{ borderColor: 'var(--border-color)', margin: '14px 0' }} />
                
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
                  <div>
                    <span style={{ color: 'var(--text-secondary)', fontSize: 11 }}>GOTCHU! Price</span>
                    <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--text-primary)' }}>
                      <span style={{ fontSize: 14, verticalAlign: 'super', marginRight: 2 }}>₹</span>
                      {Number(selectedProduct.price ?? 0).toLocaleString('en-IN')}
                    </div>
                  </div>

                  <span style={{ color: 'var(--primary-green)', fontSize: 12, fontWeight: 600 }}>✓ In Stock</span>
                </div>

                <div style={{ display: 'flex', gap: 10 }}>
                  <Button 
                    type="default" 
                    icon={<EyeOutlined />}
                    onClick={() => {
                      setIsModalVisible(false);
                      navigate(`/product/${selectedProduct.item_id ?? selectedProduct.itemId ?? selectedProduct.id}`);
                    }}
                    style={{ flex: 1, borderRadius: 8, height: 38 }}
                  >
                    View Details
                  </Button>
                  <Button 
                    className="btn-prime"
                    onClick={(e) => {
                      handleAddToCart(e, selectedProduct);
                      setIsModalVisible(false);
                    }}
                    style={{ flex: 1, borderRadius: 8, height: 38 }}
                  >
                    Add to Cart
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default RecommendationCarousel;
