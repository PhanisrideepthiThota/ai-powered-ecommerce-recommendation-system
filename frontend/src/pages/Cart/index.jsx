import React, { useState, useEffect } from 'react';
import { Row, Col, Card, Button, InputNumber, Typography, Divider, Empty, notification } from 'antd';
import { ShoppingCartOutlined, DeleteOutlined, CreditCardOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';

const { Title, Text } = Typography;

const PLACEHOLDER_IMAGE = "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyMDAiIGhlaWdodD0iMjAwIiB2aWV3Qm94PSIwIDAgMjAwIDIwMCI+PHJlY3Qgd2lkdGg9IjIwMCIgaGVpZ2h0PSIyMDAiIGZpbGw9IiNmOGZhZmMiLz48dGV4dCB4PSI1MCUiIHk9IjUwJSIgZG9taW5hbnQtYmFzZWxpbmU9Im1pZGRsZSIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZm9udC1mYW1pbHk9InNhbnMtc2VyaWYiIGZvbnQtc2l6ZT0iMTgiIGZpbGw9IiMyMkM1NUUiIGZvbnQtd2VpZ2h0PSJib2xkIj5HT1RDSFUhPC90ZXh0Pjwvc3ZnPg==";

const Cart = () => {
  const [cart, setCart] = useState([]);
  const navigate = useNavigate();

  useEffect(() => {
    loadCart();
    window.addEventListener('cart_updated', loadCart);
    return () => window.removeEventListener('cart_updated', loadCart);
  }, []);

  const loadCart = () => {
    setCart(JSON.parse(localStorage.getItem('gotchu_cart') || '[]'));
  };

  const updateQuantity = (itemId, newQuantity) => {
    const updated = cart.map(item => {
      if (item.itemId === itemId) {
        return { ...item, quantity: Math.max(1, newQuantity) };
      }
      return item;
    });
    setCart(updated);
    localStorage.setItem('gotchu_cart', JSON.stringify(updated));
    window.dispatchEvent(new Event('cart_updated'));
  };

  const removeItem = (itemId) => {
    const updated = cart.filter(item => item.itemId !== itemId);
    setCart(updated);
    localStorage.setItem('gotchu_cart', JSON.stringify(updated));
    window.dispatchEvent(new Event('cart_updated'));
    notification.success({ message: 'Item removed', placement: 'bottomRight' });
  };

  const clearCart = () => {
    setCart([]);
    localStorage.removeItem('gotchu_cart');
    window.dispatchEvent(new Event('cart_updated'));
  };

  const total = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);

  if (cart.length === 0) {
    return (
      <div style={{ padding: '60px 20px', textAlign: 'center', background: 'var(--surface)', borderRadius: 8, boxShadow: '0 4px 16px rgba(0,0,0,0.03)' }}>
        <Empty
          image={<ShoppingCartOutlined style={{ fontSize: 64, color: 'var(--text-secondary)' }} />}
          description={<span style={{ fontSize: 18, color: 'var(--text-secondary)' }}>Your GOTCHU! Cart is empty.</span>}
        >
          <Button className="btn-prime" size="large" onClick={() => navigate('/')} style={{ marginTop: 24 }}>
            Continue Shopping
          </Button>
        </Empty>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 1200, margin: '0 auto', padding: '32px 16px' }}>
      <Title level={2} style={{ marginBottom: 24 }}>Shopping Cart</Title>
      <Row gutter={[24, 24]}>
        <Col xs={24} md={16}>
          <div style={{ background: 'var(--surface)', padding: 24, borderRadius: 8, boxShadow: '0 4px 16px rgba(0,0,0,0.03)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #eee', paddingBottom: 12, marginBottom: 16 }}>
              <Text strong style={{ fontSize: 16 }}>Price</Text>
            </div>
            {cart.map((item, idx) => (
              <React.Fragment key={item.itemId}>
                <Row gutter={16} align="middle" style={{ padding: '16px 0' }}>
                  <Col xs={6} sm={4}>
                    <img src={item.image || PLACEHOLDER_IMAGE} alt={item.name} onError={(e) => { e.currentTarget.src = PLACEHOLDER_IMAGE; }} style={{ width: '100%', borderRadius: 4, objectFit: 'cover' }} />
                  </Col>
                  <Col xs={18} sm={14}>
                    <Text strong style={{ fontSize: 16, display: 'block', marginBottom: 8, cursor: 'pointer', color: 'var(--text-primary)' }} onClick={() => navigate(`/product/${item.itemId}`)}>
                      {item.name}
                    </Text>
                    <Text type="secondary" style={{ display: 'block', marginBottom: 12 }}>{item.category}</Text>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                      <InputNumber
                        min={1}
                        max={99}
                        value={item.quantity}
                        onChange={(val) => updateQuantity(item.itemId, val)}
                      />
                      <Button type="link" danger icon={<DeleteOutlined />} onClick={() => removeItem(item.itemId)}>
                        Delete
                      </Button>
                    </div>
                  </Col>
                  <Col xs={24} sm={6} style={{ textAlign: 'right' }}>
                    <Text strong style={{ fontSize: 18 }}>₹{(item.price * item.quantity).toLocaleString('en-IN')}</Text>
                  </Col>
                </Row>
                {idx < cart.length - 1 && <Divider style={{ margin: 0 }} />}
              </React.Fragment>
            ))}
            <div style={{ textAlign: 'right', marginTop: 16 }}>
              <Button type="link" danger onClick={clearCart}>Empty Cart</Button>
            </div>
          </div>
        </Col>

        <Col xs={24} md={8}>
          <Card style={{ borderRadius: 8, boxShadow: '0 4px 16px rgba(0,0,0,0.03)', border: '1px solid var(--border-color)', background: 'var(--surface)' }}>
            <Title level={4} style={{ marginTop: 0 }}>Subtotal ({cart.reduce((s,i)=>s+i.quantity,0)} items)</Title>
            <div style={{ fontSize: 24, fontWeight: 'bold', marginBottom: 24, color: 'var(--text-primary)' }}>
              ₹{total.toLocaleString('en-IN')}
            </div>
            <Button
              className="btn-prime"
              size="large"
              block
              icon={<CreditCardOutlined />}
              onClick={() => navigate('/checkout')}
              style={{ fontWeight: 600, height: 48 }}
            >
              Proceed to Buy
            </Button>
          </Card>
        </Col>
      </Row>
    </div>
  );
};

export default Cart;
