import React, { useState } from 'react';
import { Form, Input, Button, Typography, Divider, Alert, notification } from 'antd';
import { UserOutlined, LockOutlined, MailOutlined, ArrowRightOutlined } from '@ant-design/icons';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

const { Title, Text, Paragraph } = Typography;

const Register = () => {
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState(null);
  const { register }          = useAuth();
  const navigate              = useNavigate();

  const onFinish = async (values) => {
    setLoading(true);
    setError(null);
    try {
      await register({
        name: values.name,
        email: values.email,
        password: values.password
      });
      notification.success({ 
        message: 'Account Created',
        description: 'Your account has been created successfully. Please sign in.'
      });
      navigate('/login');
    } catch (err) {
      const serverMsg = typeof err.response?.data === 'string'
        ? err.response.data
        : (err.response?.data?.message || err.response?.data?.error);
      setError(serverMsg || err.message || 'Failed to register. Please try again.');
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
        <Title level={2} className="auth-title">Create Account</Title>
        <Paragraph style={{ fontSize: 13, color: '#666', marginBottom: 20 }}>
          Join GOTCHU! and get personalized AI recommendation matches.
        </Paragraph>

        {error && (
          <Alert
            message={error}
            type="error"
            showIcon
            style={{ marginBottom: 20, borderRadius: 6 }}
          />
        )}

        <Form
          name="register_form"
          layout="vertical"
          onFinish={onFinish}
          requiredMark={false}
        >
          <Form.Item
            name="name"
            label={<span className="auth-label">Full Name</span>}
            rules={[{ required: true, message: 'Please enter your full name' }]}
          >
            <Input 
              prefix={<UserOutlined style={{ color: '#888' }} />} 
              placeholder="Rahul Sharma" 
              className="auth-input"
            />
          </Form.Item>

          <Form.Item
            name="email"
            label={<span className="auth-label">Email Address</span>}
            rules={[
              { required: true, message: 'Please enter your email address' },
              { type: 'email', message: 'Please enter a valid email' }
            ]}
          >
            <Input 
              prefix={<MailOutlined style={{ color: '#888' }} />} 
              placeholder="you@example.com" 
              className="auth-input"
            />
          </Form.Item>

          <Form.Item
            name="password"
            label={<span className="auth-label">Password</span>}
            rules={[
              { required: true, message: 'Please enter a password' },
              { min: 6, message: 'Password must be at least 6 characters' }
            ]}
          >
            <Input.Password 
              prefix={<LockOutlined style={{ color: '#888' }} />} 
              placeholder="At least 6 characters" 
              className="auth-input"
            />
          </Form.Item>

          <Form.Item style={{ marginTop: 24, marginBottom: 12 }}>
            <Button
              type="primary"
              htmlType="submit"
              block
              loading={loading}
              className="btn-prime"
            >
              Create Account
            </Button>
          </Form.Item>
        </Form>

        <Paragraph style={{ fontSize: 11, color: '#565959', marginTop: 15, lineHeight: 1.5, textAlign: 'left' }}>
          By creating an account, you agree to GOTCHU!'s <span className="text-link">Conditions of Use</span> and <span className="text-link">Privacy Notice</span>.
        </Paragraph>

        <Divider style={{ margin: '22px 0' }} />

        <div style={{ textAlign: 'center' }}>
          <Text style={{ fontSize: 13 }}>
            Already have an account?{' '}
            <Link to="/login" className="text-link" style={{ fontWeight: 600 }}>
              Sign-In <ArrowRightOutlined style={{ fontSize: 10 }} />
            </Link>
          </Text>
        </div>
      </div>
    </div>
  );
};

export default Register;

