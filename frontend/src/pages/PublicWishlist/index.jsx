import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Typography, Button, message, Spin, Tag, Result } from 'antd';
import { GiftOutlined, HeartFilled, ShoppingCartOutlined, CheckCircleFilled } from '@ant-design/icons';
import { useAuth } from '../../context/AuthContext';
import { getPublicWishlist, reserveGift } from '../../services/api';

const { Title, Text, Paragraph } = Typography;

const FALLBACK_IMG = {
  Electronics: 'https://images.unsplash.com/photo-1518770660439-4636190af475?w=400&q=60',
  Footwear:    'https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=400&q=60',
  Fashion:     'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=400&q=60',
  Sports:      'https://images.unsplash.com/photo-1517649763962-0c623066013b?w=400&q=60',
  Beauty:      'https://images.unsplash.com/photo-1586495777744-4e6b0fc040fc?w=400&q=60',
  Furniture:   'https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=400&q=60',
};

const PublicWishlist = () => {
  const { token } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [wishlist, setWishlist] = useState(null);
  const [loading, setLoading]  = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [reservingId, setReservingId] = useState(null);

  const fetchWishlist = useCallback(async () => {
    try {
      const res = await getPublicWishlist(token);
      setWishlist(res.data);
    } catch {
      setNotFound(true);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    fetchWishlist();
  }, [fetchWishlist]);

  const handleReserve = async (itemId) => {
    if (!user) {
      message.info('Please sign in to reserve a gift.');
      navigate('/login');
      return;
    }
    setReservingId(itemId);
    try {
      await reserveGift(itemId);
      message.success('🎁 Gift reserved! They won\'t know who — it\'s a surprise!');
      fetchWishlist();
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to reserve gift.';
      message.error(msg);
    } finally {
      setReservingId(null);
    }
  };

  if (loading) {
    return (
      <div className="wishlist-empty-page">
        <Spin size="large" />
      </div>
    );
  }

  if (notFound || !wishlist) {
    return (
      <div className="wishlist-empty-page">
        <Result
          status="404"
          title="Wishlist Not Found"
          subTitle="This wishlist doesn't exist, has been set to private, or the link has expired."
          extra={
            <Button type="primary" onClick={() => navigate('/')}
              style={{ borderRadius: 12, height: 48, fontWeight: 700, background: '#0f1923', borderColor: '#0f1923' }}
            >
              Browse Store
            </Button>
          }
        />
      </div>
    );
  }

  const items = wishlist.items || [];
  const totalItems = items.length;
  const reservedCount = items.filter(i => i.purchased).length;

  return (
    <div className="page-content" style={{ maxWidth: 1100, paddingTop: 32 }}>

      {/* ── Public Wishlist Banner ─────────────────────────────────────────── */}
      <div className="pwl-banner">
        <div className="pwl-banner-glow" />
        <div style={{ position: 'relative', zIndex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
            <HeartFilled style={{ fontSize: 28, color: '#ff4d4f' }} />
            <Title level={2} style={{ margin: 0, color: '#fff', fontWeight: 800 }}>
              {wishlist.name || 'Wishlist'}
            </Title>
          </div>
          {wishlist.ownerName && (
            <Text style={{ color: 'rgba(255,255,255,.7)', fontSize: 15 }}>
              Shared by <strong style={{ color: '#ff9f00' }}>{wishlist.ownerName}</strong>
            </Text>
          )}
          <div className="pwl-banner-stats">
            <div className="pwl-stat">
              <ShoppingCartOutlined style={{ fontSize: 16 }} />
              <span>{totalItems} items</span>
            </div>
            <div className="pwl-stat">
              <GiftOutlined style={{ fontSize: 16 }} />
              <span>{reservedCount} reserved</span>
            </div>
            <div className="pwl-stat">
              <CheckCircleFilled style={{ fontSize: 16, color: '#10b981' }} />
              <span>{totalItems - reservedCount} available</span>
            </div>
          </div>
        </div>
      </div>

      {/* ── Info bar ──────────────────────────────────────────────────────── */}
      <div className="pwl-info-bar">
        <GiftOutlined style={{ color: '#ff9f00' }} />
        <Text style={{ fontSize: 13, color: '#64748b' }}>
          Reserve a gift to prevent duplicates — the wishlist owner won't see who reserved it!
        </Text>
      </div>

      {/* ── Items Grid ────────────────────────────────────────────────────── */}
      {items.length === 0 ? (
        <div className="wishlist-empty-card" style={{ marginTop: 40 }}>
          <HeartFilled style={{ fontSize: 48, color: '#e2e8f0' }} />
          <Title level={4} style={{ color: '#94a3b8' }}>This wishlist is empty</Title>
        </div>
      ) : (
        <div className="wl-grid">
          {items.map(item => {
            const prod = item.product || {};
            const imgSrc = prod.imageUrl || FALLBACK_IMG[prod.category] || FALLBACK_IMG.Electronics;
            const isReserved = item.purchased;

            return (
              <div
                className={`wl-item-card ${isReserved ? 'wl-item-reserved' : ''}`}
                key={item.id}
              >
                <div className="wl-item-img-wrap" onClick={() => navigate(`/product/${prod.id}`)}>
                  <img
                    src={imgSrc}
                    alt={prod.title}
                    className="wl-item-img"
                    onError={e => { e.target.src = FALLBACK_IMG[prod.category] || FALLBACK_IMG.Electronics; e.target.onerror = null; }}
                  />
                  {isReserved && (
                    <div className="wl-reserved-badge">
                      <CheckCircleFilled /> Reserved
                    </div>
                  )}
                </div>
                <div className="wl-item-body">
                  <Text className="wl-item-title" title={prod.title}>
                    {prod.title || '—'}
                  </Text>
                  {prod.category && (
                    <Tag color="default" style={{ marginTop: 4, fontSize: 11, borderRadius: 4 }}>
                      {prod.category}
                    </Tag>
                  )}
                  <div className="wl-item-price">
                    ₹{Number(prod.price || 0).toLocaleString('en-IN')}
                  </div>
                </div>
                <div className="wl-item-actions">
                  {isReserved ? (
                    <Button disabled block style={{ borderRadius: 8, height: 38, fontWeight: 600 }}>
                      <CheckCircleFilled style={{ color: '#10b981' }} /> Already Reserved
                    </Button>
                  ) : (
                    <Button
                      type="primary"
                      block
                      icon={<GiftOutlined />}
                      loading={reservingId === item.id}
                      onClick={() => handleReserve(item.id)}
                      style={{
                        borderRadius: 8, fontWeight: 700, height: 38,
                        background: 'linear-gradient(135deg, #ff9f00, #ff6b00)',
                        borderColor: '#ff9f00', color: '#fff',
                      }}
                    >
                      Reserve Gift
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default PublicWishlist;
