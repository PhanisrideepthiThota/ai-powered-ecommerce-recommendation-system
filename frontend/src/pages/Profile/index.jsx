import React, { useEffect } from 'react';
import { Card, Row, Col, Typography, Avatar, Button, Divider, List, Tag } from 'antd';
import { 
  ShoppingOutlined, 
  LockOutlined, 
  HeartOutlined, 
  EnvironmentOutlined, 
  CreditCardOutlined,
  UserOutlined,
  LogoutOutlined,
  RightOutlined
} from '@ant-design/icons';
import { useAuth } from '../../context/AuthContext';
import { useNavigate } from 'react-router-dom';

const { Title, Text } = Typography;

const Profile = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!user) {
      navigate('/login');
    }
  }, [user, navigate]);

  if (!user) {
    return null;
  }

  const accountCards = [
    {
      title: 'Your Orders',
      desc: 'Track, return, or buy things again',
      icon: <ShoppingOutlined style={{ fontSize: 32, color: 'var(--primary-green)' }} />,
      onClick: () => {}
    },
    {
      title: 'Login & Security',
      desc: 'Edit login, name, and mobile number',
      icon: <LockOutlined style={{ fontSize: 32, color: 'var(--primary-green)' }} />,
      onClick: () => {}
    },
    {
      title: 'Your Wishlist',
      desc: 'View your saved and shared lists',
      icon: <HeartOutlined style={{ fontSize: 32, color: 'var(--primary-green)' }} />,
      onClick: () => navigate('/wishlist')
    },
    {
      title: 'Your Addresses',
      desc: 'Edit addresses for orders and gifts',
      icon: <EnvironmentOutlined style={{ fontSize: 32, color: 'var(--primary-green)' }} />,
      onClick: () => {}
    },
    {
      title: 'Payment Options',
      desc: 'Edit or add payment methods',
      icon: <CreditCardOutlined style={{ fontSize: 32, color: 'var(--primary-green)' }} />,
      onClick: () => {}
    }
  ];

  const displayName = user.name || user.email.split('@')[0];

  return (
    <div style={{ background: 'var(--surface)', padding: '40px', borderRadius: 8, marginTop: 20, boxShadow: '0 4px 16px rgba(0,0,0,0.03)' }}>
      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 40 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
          <Avatar size={80} icon={<UserOutlined />} style={{ backgroundColor: 'var(--primary-green)' }} />
          <div>
            <Title level={2} style={{ margin: 0, fontWeight: 700 }}>
              Hello, {displayName}
            </Title>
            <Text type="secondary" style={{ fontSize: 16 }}>{user.email}</Text>
          </div>
        </div>
        <Button 
          icon={<LogoutOutlined />} 
          onClick={() => { logout(); navigate('/'); }}
          danger
          size="large"
          style={{ borderRadius: 20, fontWeight: 600 }}
        >
          Sign Out
        </Button>
      </div>

      <Divider />

      {/* ── Amazon-style Grid ─────────────────────────────────────────────── */}
      <Title level={3} style={{ fontWeight: 700, marginBottom: 24 }}>Your Account</Title>
      
      <Row gutter={[20, 20]}>
        {accountCards.map((card, idx) => (
          <Col xs={24} sm={12} lg={8} key={idx}>
            <Card 
              hoverable 
              onClick={card.onClick}
              style={{ 
                borderRadius: 8, 
                border: '1px solid var(--border-color)', 
                background: 'var(--surface)',
                height: '100%',
              }}
              bodyStyle={{ padding: 20 }}
            >
              <div style={{ display: 'flex', gap: 15, alignItems: 'center' }}>
                <div style={{ flexShrink: 0 }}>
                  {card.icon}
                </div>
                <div>
                  <Title level={4} style={{ margin: '0 0 2px', fontSize: 17, fontWeight: 700 }}>
                    {card.title}
                  </Title>
                  <Text type="secondary" style={{ fontSize: 13 }}>
                    {card.desc}
                  </Text>
                </div>
              </div>
            </Card>
          </Col>
        ))}
      </Row>

      {/* ── Recent Activity ────────────────────────────────────────────────── */}
      <div style={{ marginTop: 50 }}>
        <Title level={3} style={{ fontWeight: 700, marginBottom: 20 }}>Recent Activity</Title>
        <Card style={{ borderRadius: 8, border: '1px solid var(--border-color)', background: 'var(--surface)' }}>
          <List
            itemLayout="horizontal"
            dataSource={[
              { title: 'Welcome to GOTCHU!', date: 'Just now', tag: 'System', color: 'green' },
              { title: 'Account security verified', date: 'Today', tag: 'Security', color: 'blue' },
              { title: 'Profile updated', date: 'Yesterday', tag: 'Profile', color: 'default' }
            ]}
            renderItem={item => (
              <List.Item>
                <List.Item.Meta
                  title={<Text strong>{item.title}</Text>}
                  description={item.date}
                />
                <Tag color={item.color}>{item.tag}</Tag>
              </List.Item>
            )}
          />
        </Card>
      </div>
    </div>
  );
};

export default Profile;
