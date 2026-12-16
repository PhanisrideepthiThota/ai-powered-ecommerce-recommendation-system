import React, { useRef, useState, useEffect } from 'react';
import { Layout, AutoComplete, Input, Badge, Dropdown, Flex, Typography, Select } from 'antd';
import { Link, useNavigate } from 'react-router-dom';
import { ShoppingCartOutlined, HeartOutlined, UserOutlined, MenuOutlined, DownOutlined, SearchOutlined } from '@ant-design/icons';
import { useAuth } from '../../context/AuthContext';
import ChatWidget from '../common/ChatWidget';
import { searchProducts, getMyWishlists } from '../../services/api';

const { Header, Content, Footer } = Layout;
const { Text } = Typography;

const CATEGORIES = ['Electronics', 'Fashion', 'Footwear', 'Beauty', 'Sports', 'Furniture'];

const AppLayout = ({ children }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [options, setOptions] = useState([]);
  const [searchVal, setSearchVal] = useState('');
  const [cartCount, setCartCount] = useState(0);
  const [wishlistCount, setWishlistCount] = useState(0);
  const debounceRef = useRef(null);

  const updateCounts = async () => {
    const cart = JSON.parse(localStorage.getItem('gotchu_cart') || '[]');
    setCartCount(cart.reduce((sum, item) => sum + item.quantity, 0));
    if (user && localStorage.getItem('token')) {
      try {
        const res = await getMyWishlists();
        if (res.data?.[0]?.items) setWishlistCount(res.data[0].items.length);
      } catch (e) {}
    } else {
      setWishlistCount(0);
    }
  };

  useEffect(() => {
    updateCounts();
    window.addEventListener('cart_updated', updateCounts);
    window.addEventListener('wishlist_updated', updateCounts);
    return () => {
      window.removeEventListener('cart_updated', updateCounts);
      window.removeEventListener('wishlist_updated', updateCounts);
    };
  }, [user]);

  const handleSearchChange = (val) => {
    setSearchVal(val);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!val || val.length < 2) { setOptions([]); return; }
    debounceRef.current = setTimeout(async () => {
      try {
        const res = await searchProducts(val, 8);
        const items = res.data?.results || res.data || [];
        setOptions(items.map(p => {
          const rawId = p?.item_id ?? p?.itemId ?? p?.id;
          return {
            value: p.name,
            label: <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <img src={p.image || p.imageUrl || "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyMDAiIGhlaWdodD0iMjAwIiB2aWV3Qm94PSIwIDAgMjAwIDIwMCI+PHJlY3Qgd2lkdGg9IjIwMCIgaGVpZ2h0PSIyMDAiIGZpbGw9IiNmOGZhZmMiLz48dGV4dCB4PSI1MCUiIHk9IjUwJSIgZG9taW5hbnQtYmFzZWxpbmU9Im1pZGRsZSIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZm9udC1mYW1pbHk9InNhbnMtc2VyaWYiIGZvbnQtc2l6ZT0iMTgiIGZpbGw9IiMyMkM1NUUiIGZvbnQtd2VpZ2h0PSJib2xkIj5HT1RDSFUhPC90ZXh0Pjwvc3ZnPg=="} style={{ width: 30, height: 30, objectFit: 'contain' }} />
              <span>{p.name}</span>
            </div>,
            itemId: rawId ? parseInt(String(rawId).split('.')[0], 10) : null
          };
        }));
      } catch (e) {}
    }, 300);
  };

  const menuItems = [
    { key: 'profile', label: 'My Profile', icon: <UserOutlined />, onClick: () => navigate('/profile') },
    { type: 'divider' },
    { key: 'logout', label: 'Sign Out', onClick: () => { logout(); navigate('/'); }, danger: true },
  ];

  const displayName = user?.name || user?.email?.split('@')[0] || 'User';



  return (
    <Layout style={{ minHeight: '100vh' }}>
      {/* ── Main Navigation (Premium Redesigned Navbar) ───────────────── */}
      <Header className="header-main">
        <div className="header-top-row">
          
          {/* Brand Logo & Tagline Stacked */}
          <Link 
            to="/" 
            style={{ 
              color: 'var(--text-primary)', 
              textDecoration: 'none', 
              flexShrink: 0,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              lineHeight: 1.1
            }}
            className="brand-logo"
          >
            <div style={{ 
              fontSize: 28, 
              fontWeight: 800, 
              letterSpacing: '-1.2px',
              fontFamily: "'Inter', sans-serif"
            }}>
              GOT<span style={{ 
                background: 'var(--gradient-primary)', 
                WebkitBackgroundClip: 'text', 
                WebkitTextFillColor: 'transparent',
                paddingLeft: '1px'
              }}>CHU!</span>
            </div>
            <div style={{ fontSize: 10.5, color: 'var(--text-secondary)', fontWeight: 600, letterSpacing: '0.2px', marginTop: -1 }}>
              Shopping That Gets You.
            </div>
          </Link>

          {/* Icon/Button Hierarchy aligned side-by-side */}
          <Flex align="center" gap={32} style={{ flexShrink: 0 }} className="header-actions-container">
            {user ? (
              <Dropdown menu={{ items: menuItems }} placement="bottomRight" arrow>
                <Flex 
                  align="center" 
                  gap={8} 
                  style={{ 
                    cursor: 'pointer', 
                    padding: '4px 8px', 
                    borderRadius: 8, 
                    transition: 'all 0.2s' 
                  }}
                  className="nav-action-btn"
                >
                  <UserOutlined style={{ color: 'var(--text-primary)', fontSize: 20 }} />
                  <Flex vertical style={{ lineHeight: 1.1 }}>
                    <Text style={{ color: 'var(--text-secondary)', fontSize: 10 }}>Hello, {displayName}</Text>
                    <Text style={{ color: 'var(--text-primary)', fontWeight: 700, fontSize: 13 }}>Account</Text>
                  </Flex>
                </Flex>
              </Dropdown>
            ) : (
              <Link to="/login" style={{ textDecoration: 'none' }}>
                <Flex 
                  align="center" 
                  gap={8} 
                  style={{ 
                    cursor: 'pointer', 
                    padding: '4px 8px', 
                    borderRadius: 8, 
                    transition: 'all 0.2s' 
                  }}
                  className="nav-action-btn"
                >
                  <UserOutlined style={{ color: 'var(--text-primary)', fontSize: 20 }} />
                  <Flex vertical style={{ lineHeight: 1.1 }}>
                    <Text style={{ color: 'var(--text-secondary)', fontSize: 10 }}>Hello, Sign in</Text>
                    <Text style={{ color: 'var(--text-primary)', fontWeight: 700, fontSize: 13 }}>Account</Text>
                  </Flex>
                </Flex>
              </Link>
            )}

            {/* Wishlist Icon Button */}
            <Link 
              to="/wishlist" 
              style={{ 
                color: 'var(--text-primary)',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                transition: 'all 0.2s',
                textDecoration: 'none'
              }}
              className="nav-icon-btn"
            >
              <Badge count={wishlistCount} size="small" offset={[2, -2]} color="var(--primary-green)">
                <HeartOutlined style={{ fontSize: 20 }} />
              </Badge>
              <Text style={{ color: 'var(--text-primary)', fontWeight: 700, fontSize: 13 }}>Wishlist</Text>
            </Link>

            {/* Cart Icon Button */}
            <Link 
              to="/cart" 
              style={{ 
                color: 'var(--text-primary)', 
                textDecoration: 'none',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                transition: 'all 0.2s'
              }}
              className="nav-cart-btn"
            >
              <Badge count={cartCount} showZero={false} size="small" offset={[2, -2]} color="var(--primary-green)">
                <ShoppingCartOutlined style={{ fontSize: 20 }} />
              </Badge>
              <Text style={{ color: 'var(--text-primary)', fontWeight: 700, fontSize: 13 }}>Cart</Text>
            </Link>
          </Flex>
        </div>

        {/* Compact Centered Search Bar */}
        <div className="header-search-container">
          <div className="navbar-search-wrapper">
            <AutoComplete
              options={options}
              value={searchVal}
              onChange={handleSearchChange}
              onSelect={(v, opt) => { 
                if (opt.itemId) navigate(`/product/${opt.itemId}`); 
                setSearchVal(''); 
              }}
              style={{ flexGrow: 1 }}
            >
              <Input 
                placeholder="Search products, brands, categories and more..." 
                bordered={false}
                className="navbar-search-input"
                onPressEnter={(e) => {
                  const val = e.target.value;
                  if (val) navigate(`/?search=${val}`);
                }}
                suffix={
                  <SearchOutlined 
                    onClick={() => {
                      if (searchVal) navigate(`/?search=${searchVal}`);
                    }}
                    style={{ color: '#475569', fontSize: 17, cursor: 'pointer' }} 
                  />
                }
              />
            </AutoComplete>
          </div>
        </div>
      </Header>

      {/* ── Category Strip (Deep Navy contrasting bar) ─────────────────── */}
      <div 
        className="header-sub"
        style={{
          background: '#0f172a',
          borderBottom: '1px solid rgba(255,255,255,0.04)',
          height: 40,
          lineHeight: '40px',
          padding: '0 24px',
          display: 'flex',
          alignItems: 'center',
          gap: 24
        }}
      >
        <div 
          onClick={() => navigate('/')} 
          style={{ 
            color: 'white', 
            display: 'flex', 
            alignItems: 'center', 
            gap: 8, 
            cursor: 'pointer',
            fontSize: 13,
            fontWeight: 700
          }}
          className="all-category-btn"
        >
          <MenuOutlined style={{ fontSize: 13 }} /> 
          <Text strong style={{ color: 'white', fontSize: 13 }}>All</Text>
        </div>
        {CATEGORIES.map(c => (
          <Link 
            key={c} 
            to={`/?category=${c}`}
            style={{
              fontSize: 13,
              fontWeight: 600,
              color: '#cbd5e1',
              textDecoration: 'none',
              transition: 'color 0.2s'
            }}
            className="category-strip-link"
          >
            {c}
          </Link>
        ))}
        {/* Dropdown More matching inspiration visual */}
        <div 
          style={{
            fontSize: 13,
            fontWeight: 600,
            color: '#cbd5e1',
            textDecoration: 'none',
            transition: 'color 0.2s',
            cursor: 'pointer',
            marginLeft: 8,
            display: 'flex',
            alignItems: 'center',
            gap: 4
          }}
          className="category-strip-link"
        >
          <span>More</span>
          <DownOutlined style={{ fontSize: 9 }} />
        </div>
      </div>

      <Content style={{ background: 'var(--bg-light)', minHeight: 'calc(100vh - 105px - 80px)' }}>
        <div style={{ maxWidth: 1400, margin: '0 auto', padding: '0 24px 24px 24px' }}>
          {children}
        </div>
      </Content>

      {/* ── Back to Top Bar ──────────────────────────────────────── */}
      <div 
        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        style={{ 
          background: 'var(--dark-green)', 
          color: 'white', 
          textAlign: 'center', 
          padding: '12px 0', 
          fontSize: 13, 
          cursor: 'pointer',
          transition: 'background 0.2s',
          fontWeight: 600
        }}
        onMouseEnter={(e) => e.currentTarget.style.background = '#065F46'}
        onMouseLeave={(e) => e.currentTarget.style.background = 'var(--dark-green)'}
      >
        Back to top
      </div>

      {/* ── Ultra Sleek Minimal Footer ─────────────────────────────────── */}
      <Footer style={{ background: '#0F172A', color: '#94A3B8', padding: '16px 24px', fontSize: 12 }}>
        <div style={{ maxWidth: 1400, margin: '0 auto' }}>
          <Flex align="center" justify="space-between" wrap="wrap" gap={16}>
            <Flex align="baseline" gap={8}>
              <span style={{ color: '#FFFFFF', fontWeight: 800, fontSize: 16, letterSpacing: '-0.5px' }}>GOTCHU!</span>
              <span style={{ color: 'var(--primary-green)', fontWeight: 500, fontSize: 12 }}>Shopping That Gets You.</span>
            </Flex>
            <span style={{ color: '#64748B', fontSize: 11 }}>© 2026 GOTCHU!. All Rights Reserved.</span>
          </Flex>
        </div>
      </Footer>

      <ChatWidget />
    </Layout>
  );
};

export default AppLayout;
