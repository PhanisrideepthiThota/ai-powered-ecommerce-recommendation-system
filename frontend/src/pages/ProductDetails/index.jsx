import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Row, Col, Typography, Button, Rate, Divider, Breadcrumb, notification, Spin, Flex, Badge } from 'antd';
import { HeartOutlined, ShareAltOutlined, ShoppingCartOutlined, ThunderboltOutlined } from '@ant-design/icons';
import { getProductById, getSimilarProducts, getMyWishlists, createWishlist, addWishlistItem } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import ProductCard from '../../components/common/ProductCard';
import RecommendationCarousel from '../../components/common/RecommendationCarousel';

const { Title, Text } = Typography;

const PLACEHOLDER_IMAGE = "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyMDAiIGhlaWdodD0iMjAwIiB2aWV3Qm94PSIwIDAgMjAwIDIwMCI+PHJlY3Qgd2lkdGg9IjIwMCIgaGVpZ2h0PSIyMDAiIGZpbGw9IiNmOGZhZmMiLz48dGV4dCB4PSI1MCUiIHk9IjUwJSIgZG9taW5hbnQtYmFzZWxpbmU9Im1pZGRsZSIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZm9udC1mYW1pbHk9InNhbnMtc2VyaWYiIGZvbnQtc2l6ZT0iMTgiIGZpbGw9IiMyMkM1NUUiIGZvbnQtd2VpZ2h0PSJib2xkIj5HT1RDSFUhPC90ZXh0Pjwvc3ZnPg==";

const ProductDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [product, setProduct] = useState(null);
  const [similar, setSimilar] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        const res = await getProductById(id);
        const found = res.data;
        if (found) {
          setProduct(found);
          try {
            const simRes = await getSimilarProducts(id, 6);
            const simData = simRes.data.similar || simRes.data.results || (Array.isArray(simRes.data) ? simRes.data : []);
            setSimilar(simData);
          } catch (e) {
            setSimilar([]);
          }
        }
      } catch (e) { 
        console.error(e); 
      } finally { 
        setLoading(false); 
      }
    };
    fetchData();
    window.scrollTo(0, 0);
  }, [id]);

  const handleAddCart = () => {
    const existingCart = JSON.parse(localStorage.getItem('gotchu_cart') || '[]');
    const existingItem = existingCart.find(i => String(i.itemId) === String(id));
    if (existingItem) existingItem.quantity += 1;
    else existingCart.push({ itemId: id, name: product.name, price: product.price, quantity: 1, category: product.category, image: product.image });
    localStorage.setItem('gotchu_cart', JSON.stringify(existingCart));
    window.dispatchEvent(new Event('cart_updated'));
    notification.success({ message: 'Added to Cart', placement: 'bottomRight' });
  };

  const handleBuyNow = () => {
    const existingCart = JSON.parse(localStorage.getItem('gotchu_cart') || '[]');
    const existingItem = existingCart.find(i => String(i.itemId) === String(id));
    if (!existingItem) {
      existingCart.push({ itemId: id, name: product.name, price: product.price, quantity: 1, category: product.category, image: product.image });
      localStorage.setItem('gotchu_cart', JSON.stringify(existingCart));
      window.dispatchEvent(new Event('cart_updated'));
    }
    navigate('/checkout');
  };

  const handleAddToList = async () => {
    if (!user) {
      notification.warning({ message: 'Please sign in to save items' });
      navigate('/login');
      return;
    }
    try {
      const res = await getMyWishlists();
      const listId = res.data?.length > 0
        ? res.data[0].id
        : (await createWishlist({ name: 'My Wishlist', public: false })).data.id;
      await addWishlistItem(listId, { ...product, id: Number(id) });
      window.dispatchEvent(new Event('wishlist_updated'));
      notification.success({ message: 'Saved to Wishlist', placement: 'bottomRight' });
    } catch (err) {
      notification.error({ message: err.response?.data?.error || 'Could not update wishlist' });
    }
  };

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      notification.info({ message: 'Product link copied!', placement: 'bottomRight' });
    } catch {
      notification.info({ message: 'Copy URL from browser address bar', placement: 'bottomRight' });
    }
  };

  if (loading) return <div style={{ textAlign: 'center', padding: '100px 0' }}><Spin size="large" tip={<Text style={{ color: '#94a3b8', marginTop: 10 }}>Loading product details...</Text>} /></div>;
  if (!product) return <div style={{ textAlign: 'center', padding: '100px 0', color: '#94a3b8' }}>Product not found.</div>;

  return (
    <div style={{ 
      background: 'var(--surface)', 
      border: '1px solid var(--border-color)', 
      padding: '24px', 
      borderRadius: 12, 
      marginTop: 16,
      boxShadow: '0 2px 12px rgba(0,0,0,0.03)'
    }}>
      {/* Breadcrumbs for Navigation */}
      <Breadcrumb style={{ marginBottom: 20 }}>
        <Breadcrumb.Item><Link to="/" style={{ color: 'var(--text-secondary)' }}>Home</Link></Breadcrumb.Item>
        <Breadcrumb.Item><Link to={`/?category=${product.category}`} style={{ color: 'var(--text-secondary)' }}>{product.category}</Link></Breadcrumb.Item>
        <Breadcrumb.Item><span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{product.name}</span></Breadcrumb.Item>
      </Breadcrumb>

      {/* Balanced 3-Column Product Details Row */}
      <Row gutter={[24, 24]}>
        
        {/* Column 1: Reduced Product Image Container */}
        <Col xs={24} md={7} lg={7}>
          <div className="product-image-container" style={{ 
            width: '100%', 
            height: 280, 
            display: 'flex', 
            justifyContent: 'center', 
            alignItems: 'center',
            padding: 16,
            overflow: 'hidden',
            background: '#F8FAFC',
            borderRadius: 12,
            border: '1px solid var(--border-color)'
          }}>
            <img 
              src={product.image} 
              alt={product.name} 
              style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', borderRadius: 8, transition: 'transform 0.3s' }} 
              onError={(e) => { e.currentTarget.src = PLACEHOLDER_IMAGE; }}
              onMouseEnter={(e) => e.currentTarget.style.transform = 'scale(1.05)'}
              onMouseLeave={(e) => e.currentTarget.style.transform = 'scale(1)'}
            />
          </div>
        </Col>

        {/* Column 2: Information & Hierarchy Details */}
        <Col xs={24} md={11} lg={11}>
          <Title level={2} style={{ color: 'var(--text-primary)', fontSize: 24, margin: '0 0 6px', fontWeight: 700 }}>
             {product.name ?? product.title}
          </Title>
          
          <Flex align="center" gap={8} style={{ marginBottom: 12 }}>
            <Rate disabled defaultValue={4.5} style={{ fontSize: 13, color: 'var(--primary-green)' }} />
            <Text style={{ color: 'var(--primary-green)', cursor: 'pointer', fontSize: 13, fontWeight: 500 }}>
              {Math.floor(Math.random() * 2000 + 100)} ratings
            </Text>
          </Flex>
          
          <Divider style={{ margin: '8px 0', borderColor: 'var(--border-color)' }} />
          
          {/* Pricing Row with Glowing Badges */}
          <Flex align="baseline" gap={4} style={{ margin: '8px 0' }}>
            <span style={{ fontSize: 13, color: 'var(--text-secondary)', verticalAlign: 'super' }}>₹</span>
            <span style={{ fontSize: 28, color: 'var(--text-primary)', fontWeight: 800 }}>
              {Number(product.price).toLocaleString('en-IN')}
            </span>
            <Badge count="Verified Deal" style={{ backgroundColor: 'rgba(34, 197, 94, 0.08)', color: 'var(--primary-green)', border: '1px solid rgba(34, 197, 94, 0.2)', marginLeft: 12, fontWeight: 600 }} />
          </Flex>
          
          <div style={{ color: '#16A34A', fontSize: 15, fontWeight: 600, margin: '6px 0' }}>✓ In Stock</div>
          
          <Divider style={{ margin: '8px 0', borderColor: 'var(--border-color)' }} />
          
          {/* Bulleted Product Description Specifications */}
          <Title level={5} style={{ color: 'var(--text-primary)', fontSize: 15, fontWeight: 700, marginBottom: 8 }}>
            About this Item
          </Title>
          <ul style={{ paddingLeft: 16, color: 'var(--text-secondary)', lineHeight: '22px', fontSize: 13 }}>
            <li style={{ marginBottom: 6 }}>{product.description || "Premium quality e-commerce merchandise carefully selected and scored by the GOTCHU! recommendation engine."}</li>
            <li style={{ marginBottom: 6 }}>Professional grade build quality with GOTCHU! AI-recommendation engine validation.</li>
            <li>Eco-friendly secure packaging and guaranteed fast delivery.</li>
          </ul>
        </Col>

        {/* Column 3: Premium Buy Box */}
        <Col xs={24} md={6} lg={6}>
          <div style={{ 
            padding: '24px 20px', 
            background: '#F8FAFC', 
            border: '1px solid var(--border-color)', 
            borderRadius: 12 
          }}>
            <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--text-primary)', marginBottom: 4 }}>
              ₹{Number(product.price).toLocaleString('en-IN')}
            </div>
            
            <Text style={{ display: 'block', color: 'var(--text-secondary)', fontSize: 13, marginBottom: 16 }}>
              FREE delivery <Text strong style={{ color: '#16A34A' }}>Tomorrow</Text>.
            </Text>
            
            <Button 
              className="btn-prime" 
              block 
              icon={<ShoppingCartOutlined />}
              onClick={handleAddCart} 
              style={{ marginBottom: 10 }}
            >
              Add to Cart
            </Button>
            
            <Button 
              className="btn-amazon-orange" 
              block 
              icon={<ThunderboltOutlined />}
              onClick={handleBuyNow}
            >
              Buy Now
            </Button>

            <Divider style={{ margin: '16px 0', borderColor: 'var(--border-color)' }} />
            
            <Flex justify="space-between">
              <Button type="text" icon={<HeartOutlined />} onClick={handleAddToList} style={{ color: 'var(--text-secondary)', fontSize: 12, padding: '4px 8px' }}
                onMouseEnter={(e)=>e.currentTarget.style.color='var(--primary-green)'} onMouseLeave={(e)=>e.currentTarget.style.color='var(--text-secondary)'}>
                Add to List
              </Button>
              <Button type="text" icon={<ShareAltOutlined />} onClick={handleShare} style={{ color: 'var(--text-secondary)', fontSize: 12, padding: '4px 8px' }}
                onMouseEnter={(e)=>e.currentTarget.style.color='var(--primary-green)'} onMouseLeave={(e)=>e.currentTarget.style.color='var(--text-secondary)'}>
                Share
              </Button>
            </Flex>
          </div>
        </Col>
      </Row>

      {/* Recommended Products Carousel */}
      <RecommendationCarousel products={similar} />
    </div>
  );
};

export default ProductDetails;
