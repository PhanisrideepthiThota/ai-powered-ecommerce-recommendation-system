import React, { useState, useEffect, useCallback } from 'react';
import { 
  Typography, Button, Spin, Empty, Row, Col, 
  notification, Divider, Card, Switch, Tag, Tooltip, Input, Space 
} from 'antd';
import { 
  HeartFilled, DeleteOutlined, ShoppingOutlined, 
  LockOutlined, GlobalOutlined, CopyOutlined 
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { 
  getMyWishlists, createWishlist, removeWishlistItem, 
  toggleWishlistVisibility 
} from '../../services/api';
import ProductCard from '../../components/common/ProductCard';

const { Title, Text } = Typography;

const Wishlist = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [wishlist, setWishlist] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchWishlist = useCallback(async () => {
    if (!user) { setLoading(false); return; }
    try {
      const res = await getMyWishlists();
      if (res.data && res.data.length > 0) {
        setWishlist(res.data[0]);
      } else {
        // Auto-create a default wishlist if none exists
        const createRes = await createWishlist({ name: 'My Wishlist', public: false });
        setWishlist(createRes.data);
      }
    } catch (err) {
      console.error('Wishlist fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchWishlist();
    window.addEventListener('wishlist_updated', fetchWishlist);
    return () => window.removeEventListener('wishlist_updated', fetchWishlist);
  }, [fetchWishlist]);

  const handleToggleVisibility = async () => {
    if (!wishlist) return;
    try {
      const res = await toggleWishlistVisibility(wishlist.id);
      setWishlist(res.data);
      notification.success({ 
        message: `Wishlist is now ${res.data.public ? 'Public' : 'Private'}`,
        description: res.data.public ? 'Anyone with the link can view this list.' : 'Only you can see this list.'
      });
    } catch (err) {
      notification.error({ message: 'Failed to update visibility' });
    }
  };

  const handleCopyLink = () => {
    const link = `${window.location.origin}/wishlist/public/${wishlist.shareToken}`;
    navigator.clipboard.writeText(link);
    notification.info({ message: 'Link copied to clipboard!' });
  };

  const handleRemove = async (itemId) => {
    try {
      await removeWishlistItem(itemId);
      notification.success({ message: 'Item removed from wishlist' });
      window.dispatchEvent(new Event('wishlist_updated'));
      fetchWishlist();
    } catch (err) {
      notification.error({ message: 'Failed to remove item' });
    }
  };

  if (loading) return <div style={{ textAlign: 'center', padding: '100px' }}><Spin size="large" /></div>;

  if (!user) {
    return (
      <div style={{ textAlign: 'center', padding: '100px 20px', background: 'white', borderRadius: 8 }}>
        <HeartFilled style={{ fontSize: 64, color: '#ff4d4f', marginBottom: 20 }} />
        <Title level={2}>Your Wishlist Awaits</Title>
        <Text type="secondary" style={{ display: 'block', marginBottom: 30 }}>
          Sign in to see the items you've saved.
        </Text>
        <Button className="btn-amazon-yellow" size="large" onClick={() => navigate('/login')} style={{ width: 200 }}>
          Sign In
        </Button>
      </div>
    );
  }

  const items = wishlist?.items || [];

  return (
    <div style={{ background: 'white', padding: '30px', borderRadius: 8, marginTop: 20 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 15, marginBottom: 20 }}>
        <HeartFilled style={{ fontSize: 32, color: '#ff4d4f' }} />
        <Title level={2} style={{ margin: 0 }}>{wishlist?.name || 'My Wishlist'}</Title>
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 15 }}>
          <Text type="secondary">{items.length} items</Text>
          <Divider type="vertical" />
          <Space>
            {wishlist?.public ? <GlobalOutlined style={{ color: '#52c41a' }} /> : <LockOutlined style={{ color: '#8c8c8c' }} />}
            <Text strong>{wishlist?.public ? 'Public' : 'Private'}</Text>
            <Switch checked={wishlist?.public} onChange={handleToggleVisibility} size="small" />
          </Space>
        </div>
      </div>

      {wishlist?.public && (
        <div style={{ 
          background: '#f6ffed', 
          border: '1px solid #b7eb8f', 
          padding: '12px 20px', 
          borderRadius: 6, 
          marginBottom: 30,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}>
          <Space>
            <GlobalOutlined style={{ color: '#52c41a' }} />
            <Text>Your wishlist is public. Share this link with friends:</Text>
            <Text code>{`${window.location.origin}/wishlist/public/${wishlist.shareToken}`}</Text>
          </Space>
          <Button icon={<CopyOutlined />} onClick={handleCopyLink} size="small">Copy Link</Button>
        </div>
      )}

      <Divider />

      {items.length > 0 ? (
        <Row gutter={[20, 20]}>
          {items.map(item => (
            <Col xs={12} sm={12} md={8} lg={6} xl={4} key={item.id}>
              <div style={{ position: 'relative' }}>
                <ProductCard product={{
                  id: item.product?.id,
                  item_id: item.product?.id,
                  name: item.product?.title,
                  title: item.product?.title,
                  price: item.product?.price,
                  image: item.product?.imageUrl,
                  imageUrl: item.product?.imageUrl,
                  category: item.product?.category,
                }} />
                <Button 
                  danger 
                  type="text" 
                  icon={<DeleteOutlined />} 
                  onClick={() => handleRemove(item.id)}
                  style={{ position: 'absolute', top: 5, left: 5, zIndex: 10, background: 'rgba(255,255,255,0.8)' }}
                >
                  Remove
                </Button>
              </div>
            </Col>
          ))}
        </Row>
      ) : (
        <Empty
          image={<ShoppingOutlined style={{ fontSize: 64, color: '#d9d9d9' }} />}
          description={
            <div style={{ marginTop: 20 }}>
              <Title level={4}>Your wishlist is empty</Title>
              <Text type="secondary">Save items you like to see them here.</Text>
            </div>
          }
        >
          <Button className="btn-amazon-yellow" size="large" onClick={() => navigate('/')} style={{ marginTop: 10 }}>
            Start Shopping
          </Button>
        </Empty>
      )}
    </div>
  );
};

export default Wishlist;
