import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Button, Input, Spin, Drawer, FloatButton, Divider, Tag, Tooltip, message } from 'antd';
import {
  RobotOutlined, SendOutlined, ShoppingCartOutlined,
  HeartOutlined, StarFilled, LinkOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { sendChatMessage } from '../../services/api';

const { TextArea } = Input;

// ── Engine source → badge ──────────────────────────────────────────────────────
const SOURCE_LABEL = {
  collaborative_filtering: { label: '✨ CF', color: 'blue' },
  'collaborative_filtering+category_filter': { label: '✨ CF+Cat', color: 'blue' },
  content_similarity: { label: '🔗 Similar', color: 'green' },
  category_ranking:   { label: '⭐ Top Rated', color: 'orange' },
  trending:           { label: '🔥 Trending', color: 'red' },
  full_text_search:   { label: '🔍 Search', color: 'purple' },
};

const PLACEHOLDER_IMAGE = "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyMDAiIGhlaWdodD0iMjAwIiB2aWV3Qm94PSIwIDAgMjAwIDIwMCI+PHJlY3Qgd2lkdGg9IjIwMCIgaGVpZ2h0PSIyMDAiIGZpbGw9IiNmOGZhZmMiLz48dGV4dCB4PSI1MCUiIHk9IjUwJSIgZG9taW5hbnQtYmFzZWxpbmU9Im1pZGRsZSIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZm9udC1mYW1pbHk9InNhbnMtc2VyaWYiIGZvbnQtc2l6ZT0iMTgiIGZpbGw9IiMyMkM1NUUiIGZvbnQtd2VpZ2h0PSJib2xkIj5HT1RDSFUhPC90ZXh0Pjwvc3ZnPg==";

// ── Quick-prompt suggestions ───────────────────────────────────────────────────
const QUICK_PROMPTS = [
  '👟 Shoes under ₹3000',
  '💻 Best laptops',
  '🎁 Gift for friend',
  '🔥 Trending now',
  '💄 Beauty products',
  '⚽ Sports gear',
];

const INITIAL_MESSAGES = [
  {
    role: 'ai',
    text: "👋 Hi! I'm your GOTCHU! shopping assistant powered by **Groq AI**.\n\nI fetch real recommendations from our engine trained on the Retailrocket dataset. Try asking:\n• \"Recommend shoes under ₹3000\"\n• \"Best electronics for gifting\"\n• \"What's trending in sports?\"",
    products: [],
    meta: null,
  },
];

// ────────────────────────────────────────────────────────────────────────────────
// ChatWidget Component
// ────────────────────────────────────────────────────────────────────────────────
const ChatWidget = () => {
  const { user } = useAuth();
  const [open,     setOpen]     = useState(false);
  const [messages, setMessages] = useState(INITIAL_MESSAGES);
  const [input,    setInput]    = useState('');
  const [loading,  setLoading]  = useState(false);
  const bottomRef = useRef(null);
  const navigate  = useNavigate();
  const [drawerWidth, setDrawerWidth] = useState(window.innerWidth < 500 ? '100%' : 440);

  useEffect(() => {
    const handleResize = () => {
      setDrawerWidth(window.innerWidth < 500 ? '100%' : 440);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const pushMessage = useCallback((msg) => {
    setMessages(prev => [...prev, msg]);
  }, []);

  const handleSend = async (text) => {
    const userText = (text ?? input).trim();
    if (!userText || loading) return;
    setInput('');

    pushMessage({ role: 'user', text: userText, products: [], meta: null });
    setLoading(true);

    try {
      const res  = await sendChatMessage(userText, user?.id);
      const data = res.data;

      // Log traceability info in the browser console
      console.group(`[CHAT] User: "${userText}"`);
      console.log('Intent parsed by Gemini:', data.intent);
      console.log('Engine API called:', data.engineCallMade);
      console.log('Engine query params:', data.engineQuery);
      console.log('Raw engine result count:', data.engineResultCount);
      console.log('Products shown:', data.products?.length ?? 0);
      console.groupEnd();

      pushMessage({
        role: 'ai',
        text: data.reply ?? 'Here are some products from our recommendation engine!',
        products: data.products ?? [],
        meta: {
          intent: data.intent,
          engineCall: data.engineCallMade,
          engineQuery: data.engineQuery,
          rawCount: data.engineResultCount,
        },
      });
    } catch (err) {
      console.error('[CHAT] API error:', err);
      pushMessage({
        role: 'ai',
        text: '⚠️ Could not reach the recommendation engine. Please ensure the backend is running.',
        products: [],
        meta: null,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  // Format AI reply text (support bold via **)
  const formatText = (text) => {
    if (!text) return null;
    return text.split('\n').map((line, i) => {
      const parts = line.split(/\*\*(.*?)\*\*/g);
      return (
        <div key={i} style={{ marginBottom: line === '' ? 6 : 2 }}>
          {parts.map((part, j) =>
            j % 2 === 1 ? <strong key={j}>{part}</strong> : part
          )}
        </div>
      );
    });
  };

  return (
    <>
      {/* ── Floating Button ──────────────────────────────────────────────────── */}
      <FloatButton
        className="chat-float-btn"
        icon={
          <svg width="24" height="24" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ display: 'block', margin: 'auto' }}>
            <rect x="5" y="8" width="18" height="14" rx="4" stroke="#ffffff" strokeWidth="2.5" fill="none" />
            <circle cx="10" cy="14" r="1.5" fill="#ffffff" />
            <circle cx="18" cy="14" r="1.5" fill="#ffffff" />
            <path d="M11 18h6" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" />
            <path d="M14 8V4" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" />
            <circle cx="14" cy="3" r="1.5" fill="#ffffff" />
            <rect x="2" y="12" width="3" height="6" rx="1.5" fill="#ffffff" />
            <rect x="23" y="12" width="3" height="6" rx="1.5" fill="#ffffff" />
          </svg>
        }
        tooltip="GOTCHU! Assistant"
        onClick={() => setOpen(true)}
        badge={{ dot: true, color: '#10B981' }}
        style={{ bottom: 32, right: 32, width: 56, height: 56 }}
      />

      {/* ── Chat Drawer ──────────────────────────────────────────────────────── */}
      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        placement="right"
        width={drawerWidth}
        styles={{ body: { padding: 0, display: 'flex', flexDirection: 'column', height: '100%' } }}
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              width: 36, height: 36, borderRadius: '50%',
              background: 'var(--gradient-primary)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              flexShrink: 0,
            }}>
              <RobotOutlined style={{ color: '#fff', fontSize: 18 }} />
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: 16, lineHeight: 1.2, letterSpacing: '-0.5px' }}>GOTCHU! Assistant</div>
              <div style={{ fontSize: 11, color: 'var(--primary-green)', fontWeight: 600 }}>
                ● Groq AI · Recommendation Engine
              </div>
            </div>
          </div>
        }
        footer={
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {/* Quick prompts */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {QUICK_PROMPTS.map(p => (
                <Tag
                  key={p}
                  onClick={() => handleSend(p)}
                  style={{
                    cursor: 'pointer', borderRadius: 12, fontSize: 11,
                    padding: '2px 10px', transition: 'all .15s',
                    background: '#F0FDF4', borderColor: '#86EFAC', color: '#15803D',
                  }}
                >
                  {p}
                </Tag>
              ))}
            </div>

            {/* Input row */}
            <div style={{ display: 'flex', gap: 8 }}>
              <TextArea
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder='e.g. "Recommend shoes under ₹3000" or "gift for mum"'
                autoSize={{ minRows: 1, maxRows: 4 }}
                style={{ borderRadius: 10, fontSize: 13 }}
                disabled={loading}
              />
              <Button
                type="primary"
                icon={<SendOutlined />}
                onClick={() => handleSend()}
                loading={loading}
                style={{
                  height: 'auto', borderRadius: 10,
                  background: 'var(--dark-green)', borderColor: 'var(--dark-green)',
                  color: '#fff', flexShrink: 0,
                }}
              />
            </div>
          </div>
        }
      >
        {/* ── Message List ────────────────────────────────────────────────────── */}
        <div className="chat-messages" style={{ flex: 1, overflowY: 'auto', height: 0 }}>
          {messages.map((msg, idx) => (
            <div key={idx} style={{ marginBottom: 16 }}>
              {/* Bubble */}
              <div style={{ display: 'flex', justifyContent: msg.role === 'user' ? 'flex-end' : 'flex-start' }}>
                {msg.role === 'ai' && (
                  <div style={{
                    width: 28, height: 28, borderRadius: '50%',
                    background: 'var(--gradient-primary)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    flexShrink: 0, marginRight: 8, marginTop: 2,
                  }}>
                    <RobotOutlined style={{ color: '#fff', fontSize: 13 }} />
                  </div>
                )}
                <div className={msg.role === 'user' ? 'chat-bubble-user' : 'chat-bubble-ai'}>
                  {formatText(msg.text)}
                </div>
              </div>

              {/* ── Engine traceability badge ──────────────────────────────────── */}
              {msg.role === 'ai' && msg.meta && msg.meta.intent !== 'GENERAL' && (
                <div style={{ marginLeft: 36, marginTop: 6 }}>
                  <Tooltip
                    title={
                      <div style={{ fontSize: 11, lineHeight: 1.6 }}>
                        <div><strong>Intent:</strong> {msg.meta.intent}</div>
                        <div><strong>Engine API:</strong> {msg.meta.engineCall}</div>
                        <div><strong>Params:</strong> {msg.meta.engineQuery}</div>
                        <div><strong>Raw results:</strong> {msg.meta.rawCount} products</div>
                        <div><strong>Showing:</strong> {msg.products?.length ?? 0} of {msg.meta.rawCount}</div>
                      </div>
                    }
                    placement="bottomLeft"
                  >
                    <Tag
                      icon={<LinkOutlined />}
                      color="default"
                      style={{ fontSize: 10, cursor: 'help', borderRadius: 8 }}
                    >
                      Engine: {msg.meta.intent} · {msg.meta.rawCount} results
                    </Tag>
                  </Tooltip>
                </div>
              )}

              {/* ── Product cards from recommendation engine ───────────────────── */}
              {msg.products && msg.products.length > 0 && (
                <div style={{ marginLeft: 36, marginTop: 10 }}>
                  <div style={{ fontSize: 11, color: '#9ca3af', marginBottom: 8, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.5px' }}>
                    From Recommendation Engine
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {msg.products.map((p, i) => {
                      const rawId = p.item_id ?? p.itemId ?? p.id;
                      const itemId = rawId ? parseInt(String(rawId).split('.')[0], 10) : null;
                      const price    = Number(p.price ?? 0);
                      const recSrc   = p.recSource ?? p.rec_source;
                      const recScore = p.recScore  ?? p.rec_score;
                      const recReason= p.recReason ?? p.rec_reason;
                      const badge    = SOURCE_LABEL[recSrc];

                      return (
                        <div
                          key={i}
                          onClick={() => navigate(`/product/${itemId}`)}
                          style={{
                            display: 'flex', gap: 10, background: '#fff', borderRadius: 10,
                            padding: 10, cursor: 'pointer',
                            border: '1px solid #e5e7eb',
                            transition: 'box-shadow .15s, transform .15s',
                          }}
                          onMouseEnter={e => {
                            e.currentTarget.style.boxShadow = '0 4px 16px rgba(0,0,0,.1)';
                            e.currentTarget.style.transform = 'translateY(-1px)';
                          }}
                          onMouseLeave={e => {
                            e.currentTarget.style.boxShadow = 'none';
                            e.currentTarget.style.transform = 'none';
                          }}
                        >
                          {/* Product image — uses catalog image, falls back to category image */}
                          <div style={{ flexShrink: 0, position: 'relative' }}>
                            <img
                              src={p.image ?? p.imageUrl ?? PLACEHOLDER_IMAGE}
                              alt={p.name}
                              style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 8, border: '1px solid #f0f0f0' }}
                              onError={e => {
                                e.target.src = PLACEHOLDER_IMAGE;
                                e.target.onerror = null;
                              }}
                            />
                            {/* Mini rec-source badge on image */}
                            {badge && (
                              <div style={{
                                position: 'absolute', bottom: -6, left: '50%',
                                transform: 'translateX(-50%)',
                                background: badge.color === 'blue' ? '#1677ff' :
                                  badge.color === 'red' ? '#ff4d4f' :
                                  badge.color === 'green' ? '#52c41a' :
                                  badge.color === 'orange' ? '#fa8c16' : '#722ed1',
                                color: '#fff', fontSize: 8, fontWeight: 700,
                                padding: '1px 5px', borderRadius: 6, whiteSpace: 'nowrap',
                              }}>
                                {badge.label}
                              </div>
                            )}
                          </div>

                          {/* Info */}
                          <div style={{ flex: 1, minWidth: 0, paddingTop: 2 }}>
                            <div style={{ fontSize: 11, color: '#9ca3af', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.4px', marginBottom: 2 }}>
                              {p.category}
                            </div>
                            <div style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginBottom: 3 }}>
                              {p.name}
                            </div>

                            {/* Rating stars */}
                            {p.rating && (
                              <div style={{ display: 'flex', alignItems: 'center', gap: 2, marginBottom: 3 }}>
                                {Array.from({ length: 5 }, (_, i) => (
                                  <StarFilled key={i} style={{ fontSize: 9, color: i < Math.round(p.rating) ? '#f59e0b' : '#e5e7eb' }} />
                                ))}
                                <span style={{ fontSize: 10, color: '#9ca3af' }}>{p.rating}</span>
                              </div>
                            )}

                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                              <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--text-primary)' }}>
                                ₹{price.toLocaleString('en-IN')}
                              </div>
                              {/* Score tooltip */}
                              {recScore != null && (
                                <Tooltip title={`Engine score: ${Number(recScore).toFixed(4)}\n${recReason ?? ''}`} placement="left">
                                  <span style={{ fontSize: 10, color: '#d1d5db', cursor: 'help' }}>
                                    score: {Number(recScore).toFixed(3)}
                                  </span>
                                </Tooltip>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* "View more" navigates to the category/search page */}
                  {msg.meta && msg.meta.rawCount > msg.products.length && (
                    <div
                      style={{ marginTop: 8, textAlign: 'center', fontSize: 12, color: 'var(--primary-green)', cursor: 'pointer', fontWeight: 600 }}
                      onClick={() => {
                        const cat = msg.products[0]?.category;
                        if (cat) navigate(`/?category=${cat}`);
                        setOpen(false);
                      }}
                    >
                      View all {msg.meta.rawCount} results →
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}

          {/* Loading indicator */}
          {loading && (
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
              <div style={{
                width: 28, height: 28, borderRadius: '50%',
                background: 'var(--gradient-primary)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                flexShrink: 0,
              }}>
                <RobotOutlined style={{ color: '#fff', fontSize: 13 }} />
              </div>
              <div className="chat-bubble-ai" style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 16px' }}>
                <Spin size="small" />
                <span style={{ fontSize: 13, color: '#6b7280', fontWeight: 500 }}>GOTCHU! AI is typing...</span>
              </div>
            </div>
          )}

          <div ref={bottomRef} />
        </div>
      </Drawer>
    </>
  );
};

export default ChatWidget;
