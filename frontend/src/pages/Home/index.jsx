import React, { useState, useEffect } from 'react';
import { Typography, Spin, Empty, Row, Col, Alert, Carousel, Badge, Button, Flex } from 'antd';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { 
  FireOutlined, 
  ThunderboltOutlined, 
  ArrowRightOutlined, 
  RightOutlined,
  ShoppingOutlined,
  CarOutlined,
  CheckCircleOutlined,
  SafetyOutlined,
  CustomerServiceOutlined,
  AppstoreOutlined
} from '@ant-design/icons';
import ProductCard from '../../components/common/ProductCard';
import { getHomeRecommendations, searchProducts, getCategoryRecommendations } from '../../services/api';
import { useAuth } from '../../context/AuthContext';

const { Title, Text } = Typography;
const PLACEHOLDER_IMAGE = "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyMDAiIGhlaWdodD0iMjAwIiB2aWV3Qm94PSIwIDAgMjAwIDIwMCI+PHJlY3Qgd2lkdGg9IjIwMCIgaGVpZ2h0PSIyMDAiIGZpbGw9IiNmOGZhZmMiLz48dGV4dCB4PSI1MCUiIHk9IjUwJSIgZG9taW5hbnQtYmFzZWxpbmU9Im1pZGRsZSIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZm9udC1mYW1pbHk9InNhbnMtc2VyaWYiIGZvbnQtc2l6ZT0iMTgiIGZpbGw9IiMyMkM1NUUiIGZvbnQtd2VpZ2h0PSJib2xkIj5HT1RDSFUhPC90ZXh0Pjwvc3ZnPg==";

const HERO_SLIDES = [
  {
    image: "https://images.unsplash.com/photo-1472851294608-062f824d29cc?w=600&q=80",
    title: "Shopping That Gets You.",
    subtitle: "GOTCHU!",
    tagline: "Smart recommendations, premium products, and unbeatable deals tailored just for you.",
    action: "Explore Deals",
    path: "/"
  },
  {
    image: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=600&q=80",
    title: "Up to 40% Off Gadgets",
    subtitle: "The Ultimate Tech Showcase",
    tagline: "Upgrade your lifestyle with state-of-the-art electronics, noise-canceling audio, and smart home solutions.",
    action: "Shop Electronics",
    path: "/?category=Electronics"
  },
  {
    image: "https://images.unsplash.com/photo-1490481651871-ab68de25d43d?w=600&q=80",
    title: "Elite Wear & Styling",
    subtitle: "Summer Trends Collection",
    tagline: "Discover curated styles, premium fabrics, and high-fashion aesthetics to elevate your look.",
    action: "View Fashion",
    path: "/?category=Fashion"
  }
];

const CATEGORIES_DATA = [
  { name: 'Electronics', img: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=300&q=80', badge: 'Tech Up' },
  { name: 'Fashion', img: 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=300&q=80', badge: 'New Season' },
  { name: 'Footwear', img: 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=300&q=80', badge: 'Hot Steppers' },
  { name: 'Beauty', img: 'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?w=300&q=80', badge: 'Glow Up' },
  { name: 'Sports', img: 'https://images.unsplash.com/photo-1517649763962-0c623066013b?w=300&q=80', badge: 'Get Active' },
  { name: 'Furniture', img: 'https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=300&q=80', badge: 'Smart Home' }
];

const Home = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [products, setProducts] = useState([]);
  const [error, setError] = useState(null);
  const [currentSlide, setCurrentSlide] = useState(0);
  
  const searchQ = searchParams.get('search');
  const catQ    = searchParams.get('category');

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      setError(null);
      try {
        let res;
        if (searchQ) res = await searchProducts(searchQ);
        else if (catQ) res = await getCategoryRecommendations(catQ, user?.id);
        else res = await getHomeRecommendations(user?.id);
        
        const resData = res?.data || {};
        const data = resData.recommendations || resData.results || resData.trending || resData.similar || (Array.isArray(resData) ? resData : []);
        setProducts(data);
      } catch (err) { 
        console.error('Home Fetch Error:', err);
        setError('Unable to load products. Please check if the backend services are running.');
      }
      finally { setLoading(false); }
    };
    fetchData();
  }, [searchQ, catQ, user]);

  // Derived datasets for homepage sections
  const dealProducts = !searchQ && !catQ ? products.slice(0, Math.min(4, products.length)) : [];
  const regularProducts = !searchQ && !catQ ? products.slice(Math.min(4, products.length)) : products;

  return (
    <div className="premium-bg" style={{ paddingBottom: 40 }}>
      {!searchQ && !catQ && (
        <>
          {/* ── 1. Curved Premium Hero Banner Section ─────────────────── */}
          <div style={{ padding: '24px 20px 0 20px', maxWidth: 1400, margin: '0 auto' }}>
            <div style={{
              background: 'linear-gradient(135deg, #F0FDF4 0%, #E8F5E9 100%)',
              borderRadius: '24px',
              overflow: 'hidden',
              border: '1px solid rgba(34, 197, 94, 0.08)',
              position: 'relative',
              boxShadow: '0 4px 20px rgba(0,0,0,0.01)'
            }}>
              <Carousel 
                autoplay 
                effect="fade" 
                speed={1000} 
                autoplaySpeed={6000} 
                dots={true}
                afterChange={(current) => setCurrentSlide(current)}
              >
                {HERO_SLIDES.map((slide, idx) => {
                  const words = slide.title.split(' ');
                  const firstPart = words.slice(0, -2).join(' ');
                  const secondPart = words.slice(-2).join(' ');

                  return (
                    <div key={idx} style={{ outline: 'none' }}>
                      <Row gutter={[24, 24]} align="middle" style={{ minHeight: 380, padding: '40px 60px' }}>
                        <Col xs={24} md={12}>
                          <div style={{ maxWidth: 520 }}>
                            <Badge count={idx === 0 ? "Featured" : "Special Offer"} style={{ backgroundColor: '#22C55E', color: '#fff', fontWeight: 700, border: 'none', marginBottom: 16, borderRadius: 6 }} />
                            <Title level={1} style={{ color: '#0F172A', margin: '0 0 12px 0', fontSize: '3rem', fontWeight: 800, lineHeight: 1.15, fontFamily: "'Inter', sans-serif" }}>
                              {firstPart} <span style={{ color: '#22C55E' }}>{secondPart}</span>
                            </Title>
                            <Text style={{ color: '#475569', fontSize: 15, display: 'block', marginBottom: 30, lineHeight: 1.6, fontWeight: 500 }}>
                              {slide.tagline}
                            </Text>
                            <Flex gap={12}>
                              <Button 
                                type="primary" 
                                className="btn-prime" 
                                size="large"
                                icon={<ShoppingOutlined />}
                                style={{ height: 44, padding: '0 24px', borderRadius: 8, fontWeight: 700 }}
                                onClick={() => navigate(slide.path)}
                              >
                                {slide.action}
                              </Button>
                              <Button 
                                type="default" 
                                size="large"
                                style={{ height: 44, padding: '0 24px', borderRadius: 8, fontWeight: 700, background: 'white', border: '1px solid #cbd5e1', color: '#0F172A' }}
                                onClick={() => {
                                  const el = document.getElementById('browse-categories-anchor');
                                  el?.scrollIntoView({ behavior: 'smooth' });
                                }}
                              >
                                Shop Categories
                              </Button>
                            </Flex>
                          </div>
                        </Col>
                        <Col xs={24} md={12} style={{ display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
                          <img 
                            src={slide.image} 
                            alt={slide.title} 
                            style={{ maxWidth: '85%', maxHeight: 300, objectFit: 'contain', borderRadius: 16, filter: 'drop-shadow(0 10px 20px rgba(0,0,0,0.04))', transition: 'transform 0.3s' }}
                            className="hero-image-zoom"
                          />
                        </Col>
                      </Row>
                    </div>
                  );
                })}
              </Carousel>
            </div>
          </div>

          {/* ── 2. Feature Trust Badges Strip (Premium Horizontal) ─────────────── */}
          <div style={{ maxWidth: 1400, margin: '24px auto', padding: '0 20px' }}>
            <div style={{
              background: 'white',
              border: '1px solid var(--border-color)',
              borderRadius: '12px',
              padding: '20px 24px',
              boxShadow: '0 2px 8px rgba(0,0,0,0.02)'
            }}>
              <Row gutter={[16, 24]} justify="space-between" align="middle" style={{ width: '100%', margin: 0 }}>
                {[
                  { icon: <CarOutlined style={{ fontSize: 24, color: '#22C55E' }} />, title: "Free Delivery", desc: "On orders above ₹499" },
                  { icon: <SafetyOutlined style={{ fontSize: 24, color: '#22C55E' }} />, title: "Best Quality", desc: "100% Original Products" },
                  { icon: <CheckCircleOutlined style={{ fontSize: 24, color: '#22C55E' }} />, title: "Secure Payments", desc: "100% Safe & Secure" },
                  { icon: <CustomerServiceOutlined style={{ fontSize: 24, color: '#22C55E' }} />, title: "24/7 Support", desc: "We're here to help" }
                ].map((item, idx) => (
                  <Col xs={12} sm={12} md={6} key={idx} style={{ padding: '0 12px' }}>
                    <Flex align="center" gap={12} style={{ 
                      borderRight: idx < 3 ? '1px solid var(--border-color)' : 'none',
                      paddingRight: idx < 3 ? 16 : 0
                    }} className="trust-badge-col">
                      <div style={{ 
                        width: 44, 
                        height: 44, 
                        borderRadius: '50%', 
                        background: 'rgba(34, 197, 94, 0.06)', 
                        display: 'flex', 
                        alignItems: 'center', 
                        justifyContent: 'center',
                        flexShrink: 0
                      }}>
                        {item.icon}
                      </div>
                      <Flex vertical style={{ lineHeight: 1.25 }}>
                        <Text style={{ fontWeight: 700, fontSize: 14, color: '#0F172A' }}>{item.title}</Text>
                        <Text style={{ fontSize: 11, color: '#64748B' }}>{item.desc}</Text>
                      </Flex>
                    </Flex>
                  </Col>
                ))}
              </Row>
            </div>
          </div>

          {/* ── 3. Elevated Category Cards Row ──────────────────────── */}
          <div id="browse-categories-anchor" style={{ maxWidth: 1400, margin: '20px auto 30px auto', padding: '0 20px', position: 'relative', zIndex: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
              <Title level={4} style={{ color: 'var(--text-primary)', margin: 0, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 8, letterSpacing: '-0.5px' }}>
                <FireOutlined style={{ color: '#22C55E' }} /> Browse Categories
              </Title>
              <Text style={{ color: '#22C55E', fontSize: 13, cursor: 'pointer', fontWeight: 600 }} onClick={() => navigate('/')}>
                View All Categories <RightOutlined style={{ fontSize: 10, marginLeft: 2 }} />
              </Text>
            </div>
            
            <div className="scroll-container" style={{ paddingBottom: 16 }}>
              {CATEGORIES_DATA.map(c => (
                <div 
                  key={c.name}
                  onClick={() => navigate(`/?category=${c.name}`)}
                  onKeyDown={(e) => { if (e.key === 'Enter') navigate(`/?category=${c.name}`); }}
                  tabIndex={0}
                  className="saas-card category-card-elevated"
                  style={{ 
                    flex: '0 0 160px', 
                    padding: 16, 
                    cursor: 'pointer', 
                    height: 180, 
                    display: 'flex', 
                    flexDirection: 'column', 
                    justifyContent: 'space-between',
                    position: 'relative',
                    overflow: 'hidden',
                    background: 'white',
                    border: '1px solid var(--border-color)',
                    borderRadius: '16px',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.02)',
                    transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)'
                  }}
                >
                  <div style={{ position: 'absolute', top: 10, right: 10 }}>
                    <Badge count={c.badge} style={{ backgroundColor: 'rgba(34, 197, 94, 0.08)', color: '#22C55E', border: '1px solid rgba(34, 197, 94, 0.2)', fontWeight: 600, fontSize: 8 }} />
                  </div>
                  
                  <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '15px 0 5px 0' }}>
                    <img 
                      src={c.img} 
                      style={{ maxWidth: '100%', maxHeight: 75, objectFit: 'contain', transition: 'transform 0.3s' }}
                      alt={c.name}
                      className="category-card-img"
                      onError={(e) => { e.currentTarget.src = PLACEHOLDER_IMAGE; }}
                    />
                  </div>
                  
                  <div style={{ textAlign: 'center' }}>
                    <Text strong style={{ color: 'var(--text-primary)', fontSize: 14, display: 'block', fontWeight: 700 }}>{c.name}</Text>
                  </div>
                </div>
              ))}
              
              {/* Dynamic "More" Category Card matching target visual */}
              <div 
                onClick={() => navigate('/')}
                className="saas-card category-card-elevated"
                style={{ 
                  flex: '0 0 160px', 
                  padding: 16, 
                  cursor: 'pointer', 
                  height: 180, 
                  display: 'flex', 
                  flexDirection: 'column', 
                  justifyContent: 'space-between',
                  position: 'relative',
                  overflow: 'hidden',
                  background: 'white',
                  border: '1px solid var(--border-color)',
                  borderRadius: '16px',
                  boxShadow: '0 2px 8px rgba(0,0,0,0.02)',
                  transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)'
                }}
              >
                <div style={{ position: 'absolute', top: 10, right: 10 }}>
                  <Badge count="Explore" style={{ backgroundColor: 'rgba(34, 197, 94, 0.08)', color: '#22C55E', border: '1px solid rgba(34, 197, 94, 0.2)', fontWeight: 600, fontSize: 8 }} />
                </div>
                
                <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '15px 0 5px 0' }}>
                  <div style={{
                    width: 52,
                    height: 52,
                    borderRadius: '50%',
                    background: 'rgba(34, 197, 94, 0.06)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#22C55E'
                  }}>
                    <AppstoreOutlined style={{ fontSize: 24 }} />
                  </div>
                </div>
                
                <div style={{ textAlign: 'center' }}>
                  <Text strong style={{ color: 'var(--text-primary)', fontSize: 14, display: 'block', fontWeight: 700 }}>More</Text>
                </div>
              </div>
            </div>
          </div>

          {/* ── 4. Lightning Deals Section ────────────────────────────────── */}
          {dealProducts.length > 0 && (
            <div style={{ maxWidth: 1400, margin: '0 auto 30px auto', padding: '0 20px', position: 'relative', zIndex: 10 }}>
              <div style={{ 
                background: 'var(--surface)', 
                border: '1px solid var(--border-color)',
                borderRadius: 12, 
                padding: '24px 20px',
                boxShadow: '0 4px 16px rgba(0,0,0,0.03)'
              }}>
                <div style={{ display: 'flex', alignContent: 'center', justifyContent: 'space-between', marginBottom: 20, flexWrap: 'wrap', gap: 12 }}>
                  <Flex align="center" gap={8}>
                    <ThunderboltOutlined className="glow-orange" style={{ fontSize: 20, color: 'var(--primary-green)' }} />
                    <Title level={3} style={{ color: 'var(--text-primary)', margin: 0, fontWeight: 700 }}>Lightning Deals</Title>
                    <Badge count="20% OFF" style={{ backgroundColor: '#ef4444', color: 'white', fontWeight: 600, border: 'none', marginLeft: 8 }} />
                  </Flex>
                  <Text style={{ color: 'var(--text-secondary)', fontSize: 14 }}>
                    Ends soon! Limited stock items.
                  </Text>
                </div>
                
                <Row gutter={[20, 20]}>
                  {dealProducts.map(p => (
                    <Col xs={12} sm={12} md={8} lg={6} key={p.item_id || p.itemId}>
                      <div style={{ position: 'relative' }}>
                        <div style={{ position: 'absolute', top: 12, left: 12, zIndex: 5 }}>
                          <span style={{ background: '#ef4444', color: 'white', fontSize: 11, fontWeight: 700, padding: '3px 8px', borderRadius: 4, boxShadow: '0 2px 8px rgba(239, 68, 68, 0.4)' }}>
                            LIMITED TIME
                          </span>
                        </div>
                        <ProductCard product={p} />
                      </div>
                    </Col>
                  ))}
                </Row>
              </div>
            </div>
          )}
        </>
      )}

      {/* ── 4. Main Products Display Area (Recommendations or Search) ─────── */}
      <div style={{ maxWidth: 1400, margin: '0 auto', padding: '0 20px', position: 'relative', zIndex: 10 }}>
        <div style={{ 
          background: 'var(--surface)', 
          border: '1px solid var(--border-color)',
          padding: '24px', 
          borderRadius: 12, 
          marginTop: (!searchQ && !catQ) ? 0 : 20,
          boxShadow: '0 4px 16px rgba(0,0,0,0.03)'
        }}>
          <Title level={3} style={{ color: 'var(--text-primary)', marginBottom: 24, fontWeight: 700 }}>
            {searchQ ? `Results for "${searchQ}"` : catQ ? `${catQ}` : 'Recommended for You'}
          </Title>

          {error && (
            <Alert 
              message="Connection Issue" 
              description={error} 
              type="warning" 
              showIcon 
              style={{ marginBottom: 24, background: 'rgba(251, 191, 36, 0.08)', border: '1px solid rgba(251, 191, 36, 0.3)' }}
            />
          )}

          {loading ? (
            <div style={{ textAlign: 'center', padding: '100px 0' }}>
              <Spin size="large" tip={<Text style={{ color: 'var(--text-secondary)', marginTop: 10 }}>Loading recommendations...</Text>} />
            </div>
          ) : regularProducts && regularProducts.length > 0 ? (
            <Row gutter={[20, 20]}>
              {regularProducts.map(p => (
                <Col xs={12} sm={12} md={8} lg={6} xl={4} key={p.item_id || p.itemId}>
                  <ProductCard product={p} />
                </Col>
              ))}
            </Row>
          ) : (
            <Empty description={<span style={{ color: 'var(--text-secondary)' }}>No products available at the moment.</span>} />
          )}
        </div>
      </div>
    </div>
  );
};

export default Home;
