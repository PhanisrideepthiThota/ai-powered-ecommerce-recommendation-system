import React, { useState } from 'react';
import { Form, Input, Button, Typography, notification, Divider } from 'antd';
import { MailOutlined, LockOutlined } from '@ant-design/icons';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

const { Title, Text, Paragraph } = Typography;

const Login = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);

  const handleForgotPassword = (e) => {
    e.preventDefault();
    notification.info({
      message: 'Demo Environment Alert',
      description: 'Self-service password reset is disabled in this demonstration environment. Please register a new account to continue exploring GOTCHU!.',
      placement: 'topRight',
      duration: 6
    });
  };

  const onFinish = async (values) => {
    setLoading(true);
    try {
      await login(values.email, values.password);
      notification.success({ 
        message: 'Welcome Back!', 
        description: 'Successfully signed in to your GOTCHU! account.'
      });
      navigate('/');
    } catch (error) {
      notification.error({ 
        message: 'Login Failed',
        description: error.response?.data?.message || 'Invalid email or password.'
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      {/* Brand Header */}
      <div className="auth-logo-container" onClick={() => navigate('/')}>
        <span className="auth-logo-text">GOT<span className="auth-logo-highlight">CHU!</span></span>
      </div>

      <div className="auth-card">
        <Title level={2} className="auth-title">Sign-In</Title>
        
        <Form layout="vertical" onFinish={onFinish} requiredMark={false}>
          <Form.Item
            label={<span className="auth-label">Email</span>}
            name="email"
            rules={[
              { required: true, message: 'Please enter your email' },
              { type: 'email', message: 'Please enter a valid email address' }
            ]}
          >
            <Input 
              prefix={<MailOutlined style={{ color: '#888' }} />} 
              placeholder="you@example.com" 
              className="auth-input" 
            />
          </Form.Item>

          <Form.Item
            label={
              <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%' }}>
                <span className="auth-label">Password</span>
                <a href="#" onClick={handleForgotPassword} style={{ fontSize: 12 }} className="text-link">Forgot password?</a>
              </div>
            }
            name="password"
            rules={[{ required: true, message: 'Please enter your password' }]}
          >
            <Input.Password 
              prefix={<LockOutlined style={{ color: '#888' }} />} 
              placeholder="Enter your password" 
              className="auth-input" 
            />
          </Form.Item>

          <Form.Item style={{ marginTop: 24, marginBottom: 12 }}>
            <Button className="btn-prime" htmlType="submit" loading={loading}>
              Sign-In
            </Button>
          </Form.Item>
        </Form>

        <Paragraph style={{ fontSize: 11, color: '#565959', marginTop: 15, lineHeight: 1.5, textAlign: 'left' }}>
          By continuing, you agree to GOTCHU!'s <span className="text-link">Conditions of Use</span> and <span className="text-link">Privacy Notice</span>.
        </Paragraph>

        <Divider style={{ margin: '22px 0' }}>
          <Text type="secondary" style={{ fontSize: 11, fontWeight: 500 }}>New to GOTCHU!?</Text>
        </Divider>

        <Button className="btn-secondary-auth" onClick={() => navigate('/signup')}>
          Create your GOTCHU! account
        </Button>
      </div>
    </div>
  );
};

export default Login;

