import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Row, Col, Card, Button, Divider, Result, Spin, Steps,
  Form, Input, Typography, Tag, Alert,
} from 'antd';
import {
  LockOutlined, SafetyCertificateOutlined, CreditCardOutlined,
  CheckCircleFilled, CloseCircleFilled, ShoppingOutlined, HomeOutlined,
  EnvironmentOutlined, ShoppingCartOutlined
} from '@ant-design/icons';
import { createRazorpayOrder, verifyPayment } from '../../services/api';
import { useAuth } from '../../context/AuthContext';

const { Title, Text } = Typography;

// ── Razorpay script loader ───────────────────────────────────────────────────
const loadRazorpayScript = () =>
  new Promise((resolve) => {
    if (document.getElementById('razorpay-sdk')) { resolve(true); return; }
    const script = document.createElement('script');
    script.id  = 'razorpay-sdk';
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload  = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });

const Checkout = () => {
  const navigate   = useNavigate();
  const { user }   = useAuth();
  // Step: 0=Address/Cart, 1=Payment, 2=Confirmation
  const [step,     setStep]    = useState(0);     
  const [loading,  setLoading] = useState(false);
  const [result,   setResult]  = useState(null); 
  const [form]     = Form.useForm();

  const [cart, setCart] = useState(() => JSON.parse(localStorage.getItem('gotchu_cart') || '[]'));
  const total  = cart.reduce((s, i) => s + i.price * i.quantity, 0);
  const gst    = Math.round(total * 0.18);
  const grandTotal = total + gst;

  // Auto-populate form fields if user is logged in
  useEffect(() => {
    if (user) {
      form.setFieldsValue({
        name: user.name || '',
        email: user.email || '',
      });
    }
  }, [user, form]);

  // Clear cart upon successful order
  useEffect(() => {
    if (result?.success) {
      localStorage.removeItem('gotchu_cart');
      setCart([]);
      window.dispatchEvent(new Event('cart_updated'));
    }
  }, [result]);

  const handlePay = async () => {
    if (!user) {
      navigate('/login');
      return;
    }
    if (cart.length === 0 || grandTotal <= 0) {
      setResult({ success: false, message: 'Your cart is empty. Add items before checking out.' });
      setStep(2);
      return;
    }
    try {
      await form.validateFields();
    } catch { return; }

    setLoading(true);
    setStep(1); // Move to Payment step visually

    const scriptLoaded = await loadRazorpayScript();
    if (!scriptLoaded) {
      setResult({ success: false, message: 'Could not load Razorpay SDK.' });
      setStep(2);
      setLoading(false);
      return;
    }

    let orderData;
    try {
      const res = await createRazorpayOrder(grandTotal, cart.map(i => ({
        itemId: Number(i.itemId), name: i.name, quantity: i.quantity,
      })));
      orderData = res.data;
    } catch (err) {
      const msg = err.response?.data?.error ?? 'Failed to create payment order.';
      setResult({ success: false, message: msg });
      setStep(2);
      setLoading(false);
      return;
    }

    const options = {
      key:         orderData.razorpayKeyId,
      amount:      orderData.amountInPaise,
      currency:    orderData.currency,
      name:        'GOTCHU!',
      description: 'AI-Recommended Products Purchase',
      order_id:    orderData.razorpayOrderId,
      receipt:     orderData.receipt,
      theme:       { color: '#22c55e' },
      handler: async (razorpayResponse) => {
        try {
          const verifyRes = await verifyPayment(
            orderData.orderId,
            razorpayResponse.razorpay_order_id,
            razorpayResponse.razorpay_payment_id,
            razorpayResponse.razorpay_signature,
          );
          const v = verifyRes.data;
          setResult({
            success:   v.success,
            message:   v.message,
            paymentId: v.razorpayPaymentId,
            orderId:   v.orderId,
          });
        } catch {
          setResult({
            success: false,
            message: 'Payment verification failed.',
            paymentId: razorpayResponse.razorpay_payment_id,
          });
        }
        setStep(2); // Confirmation step
        setLoading(false);
      },
      modal: {
        ondismiss: () => {
          setStep(0);
          setLoading(false);
        },
      },
      prefill: {
        name:  form.getFieldValue('name'),
        email: form.getFieldValue('email'),
        contact: form.getFieldValue('phone'),
      },
    };

    const rzp = new window.Razorpay(options);
    rzp.on('payment.failed', (response) => {
      setResult({
        success: false,
        message: `Payment failed: ${response.error?.description ?? 'Unknown error'}`,
        paymentId: response.error?.metadata?.payment_id,
      });
      setStep(2);
      setLoading(false);
    });
    rzp.open();
  };

  const stepsItems = [
    { title: 'Cart & Address', icon: <ShoppingCartOutlined /> },
    { title: 'Payment', icon: <CreditCardOutlined /> },
    { title: 'Confirmation', icon: <SafetyCertificateOutlined /> },
  ];

  if (step === 2 && result) {
    return (
      <div style={{ maxWidth: 640, margin: '60px auto', padding: '0 16px' }}>
        <Steps current={2} items={stepsItems} style={{ marginBottom: 40 }} />
        <Card style={{ borderRadius: 16, boxShadow: '0 8px 24px rgba(0,0,0,0.05)' }}>
          {result.success ? (
            <Result
              icon={<CheckCircleFilled style={{ color: '#52c41a', fontSize: 72 }} />}
              title={<span style={{ fontWeight: 800, fontSize: 24 }}>Payment Successful! 🎉</span>}
              subTitle={
                <div style={{ fontSize: 15, color: '#555', lineHeight: 1.8 }}>
                  {result.message}
                  <br />
                  <Tag color="green" style={{ marginTop: 8, fontSize: 13 }}>
                    Payment ID: {result.paymentId}
                  </Tag>
                  <Tag color="blue" style={{ marginTop: 4, fontSize: 13 }}>
                    Order ID: #{result.orderId}
                  </Tag>
                </div>
              }
              extra={[
                <Button
                  key="home" className="btn-prime" icon={<HomeOutlined />} size="large"
                  onClick={() => navigate('/')}
                >
                  Continue Shopping
                </Button>,
                <Button key="orders" size="large" onClick={() => navigate('/profile')}>
                  View Orders
                </Button>
              ]}
            >
              <Alert
                type="info" showIcon
                icon={<SafetyCertificateOutlined />}
                message="Payment Verified securely via HMAC-SHA256."
                style={{ textAlign: 'left', borderRadius: 8 }}
              />
            </Result>
          ) : (
            <Result
              icon={<CloseCircleFilled style={{ color: '#ff4d4f', fontSize: 72 }} />}
              title={<span style={{ fontWeight: 800, fontSize: 24 }}>Payment Failed</span>}
              subTitle={<span style={{ fontSize: 15, color: '#555' }}>{result.message}</span>}
              extra={[
                <Button
                  key="retry" className="btn-prime" size="large"
                  onClick={() => { setStep(0); setResult(null); }}
                >
                  Try Again
                </Button>,
                <Button key="home" size="large" onClick={() => navigate('/')}>
                  Continue Shopping
                </Button>,
              ]}
            />
          )}
        </Card>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 1100, margin: '0 auto', padding: '24px 16px 48px' }}>
      <div style={{ marginBottom: 32, textAlign: 'center' }}>
        <Title level={2} style={{ margin: 0, fontWeight: 800 }}>
          <ShoppingOutlined style={{ marginRight: 10, color: 'var(--primary-green)' }} />
          Secure Checkout
        </Title>
      </div>

      <Steps current={step} items={stepsItems} style={{ marginBottom: 40, maxWidth: 600, margin: '0 auto 40px' }} />

      <Row gutter={[32, 32]}>
        <Col xs={24} lg={14}>
          <Card
            title={<span style={{ fontWeight: 700, fontSize: 16 }}><EnvironmentOutlined /> Delivery Address</span>}
            style={{ borderRadius: 12, marginBottom: 16, border: '1px solid #e5e7eb', boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}
          >
            <Form form={form} layout="vertical" requiredMark={false} size="large">
              <Row gutter={16}>
                <Col span={12}>
                  <Form.Item name="name" label={<span style={{ fontWeight: 600 }}>Full Name</span>}
                    rules={[{ required: true, message: 'Enter your name' }]}>
                    <Input placeholder="Rahul Sharma" style={{ borderRadius: 8 }} />
                  </Form.Item>
                </Col>
                <Col span={12}>
                  <Form.Item name="phone" label={<span style={{ fontWeight: 600 }}>Phone Number</span>}
                    rules={[{ required: true, message: 'Enter phone number' }, { len: 10, message: '10 digits' }]}>
                    <Input placeholder="9876543210" maxLength={10} style={{ borderRadius: 8 }} />
                  </Form.Item>
                </Col>
              </Row>
              <Form.Item name="email" label={<span style={{ fontWeight: 600 }}>Email Address</span>}
                rules={[{ required: true, type: 'email', message: 'Enter a valid email' }]}>
                <Input placeholder="rahul@example.com" style={{ borderRadius: 8 }} />
              </Form.Item>
              <Form.Item name="address" label={<span style={{ fontWeight: 600 }}>Delivery Address</span>}
                rules={[{ required: true, message: 'Enter your address' }]}>
                <Input.TextArea rows={3} placeholder="123, Main Street, Mumbai 400001" style={{ borderRadius: 8 }} />
              </Form.Item>
            </Form>
          </Card>

          <Alert
            type="warning" showIcon style={{ borderRadius: 12 }}
            message="🧪 Razorpay Test Mode Active"
            description={
              <div style={{ fontSize: 12, lineHeight: 1.8 }}>
                <strong>Use test card:</strong> 4111 1111 1111 1111 · Expiry: any future · CVV: any 3 digits<br />
                No real money will be charged.
              </div>
            }
          />
        </Col>

        <Col xs={24} lg={10}>
          <Card
            title={<span style={{ fontWeight: 700, fontSize: 16 }}>Order Summary</span>}
            style={{ borderRadius: 12, position: 'sticky', top: 80, border: '1px solid #e5e7eb', boxShadow: '0 4px 16px rgba(0,0,0,0.04)' }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16, marginBottom: 20 }}>
              {cart.map(item => (
                <div key={item.itemId} style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                  <img
                    src={item.image} alt={item.name}
                    style={{ width: 60, height: 60, objectFit: 'cover', borderRadius: 8, border: '1px solid #f0f0f0', flexShrink: 0 }}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {item.name}
                    </div>
                    <div style={{ fontSize: 12, color: '#9ca3af' }}>{item.category} · Qty: {item.quantity}</div>
                  </div>
                  <div style={{ fontWeight: 800, color: '#1a1a2e', fontSize: 15, flexShrink: 0 }}>
                    ₹{(item.price * item.quantity).toLocaleString('en-IN')}
                  </div>
                </div>
              ))}
            </div>
            <Divider style={{ margin: '16px 0' }} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 20 }}>
              {[
                ['Subtotal', total],
                ['Shipping', 0],
                ['Tax (18% GST)', Math.round(total * 0.18)],
              ].map(([label, val]) => (
                <div key={label} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}>
                  <span style={{ color: '#6b7280' }}>{label}</span>
                  <span style={{ fontWeight: label === 'Tax (18% GST)' ? 500 : 400 }}>
                    {val === 0 ? <Tag color="green" style={{ margin: 0 }}>FREE</Tag> : `₹${val.toLocaleString('en-IN')}`}
                  </span>
                </div>
              ))}
              <Divider style={{ margin: '12px 0' }} />
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 20, fontWeight: 800 }}>
                <span>Total</span>
                <span style={{ color: '#b91c1c' }}>
                  ₹{(total + Math.round(total * 0.18)).toLocaleString('en-IN')}
                </span>
              </div>
            </div>

            <Button
              className="btn-prime" size="large" block
              icon={loading ? <Spin size="small" /> : <CreditCardOutlined />}
              loading={loading} disabled={cart.length === 0} onClick={handlePay}
              style={{
                fontWeight: 800, height: 56, fontSize: 16, borderRadius: 12,
              }}
            >
              {!user ? 'Sign In to Pay' : (loading ? 'Processing...' : `Pay Securely ₹${grandTotal.toLocaleString('en-IN')}`)}
            </Button>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 16, marginTop: 16, fontSize: 12, color: '#9ca3af' }}>
              <span><LockOutlined /> 256-bit SSL</span>
              <span><SafetyCertificateOutlined /> Secure</span>
            </div>
          </Card>
        </Col>
      </Row>
    </div>
  );
};

export default Checkout;
