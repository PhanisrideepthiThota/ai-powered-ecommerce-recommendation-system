import axios from 'axios';

// ── Configuration ────────────────────────────────────────────────────────────
const API_BASE_URL = 'http://localhost:8081/api';
const AI_BASE_URL  = 'http://localhost:8000/api/v1'; // Corrected with v1 prefix

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// ── Safe Interceptor ────────────────────────────────────────────────────────
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  if (config.url && config.url.includes('localhost:8080')) {
    config.url = config.url.replace('8080', '8081');
  }

  return config;
}, (error) => {
  return Promise.reject(error);
});

// ── Response Interceptor ────────────────────────────────────────────────────
api.interceptors.response.use(
  (response) => {
    return response;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// ── Auth APIs ───────────────────────────────────────────────────────────────
export const login = (data) => api.post('/auth/login', data);
export const register = (data) => api.post('/auth/register', data);

// ── Recommendation APIs (Aligned with FastAPI app/routers/recommendations.py) ──
export const getHomeRecommendations = (userId) => 
  axios.get(`${AI_BASE_URL}/recommend?user_id=${userId || 1}`);

export const getSimilarProducts = (id, n = 8) => 
  axios.get(`${AI_BASE_URL}/similar?item_id=${id}&top_n=${n}`);

export const searchProducts = (q, n = 20) => 
  axios.get(`${AI_BASE_URL}/search?query=${q}&top_n=${n}`);

export const getCategoryRecommendations = (cat, userId) => 
  axios.get(`${AI_BASE_URL}/recommend?category=${cat}&user_id=${userId || 1}`);

export const getProductById = (id) => 
  axios.get(`${AI_BASE_URL}/product/${id}`);

// ── Wishlist APIs ────────────────────────────────────────────────────────────
export const getMyWishlists = () => api.get('/wishlists/my');
export const createWishlist = (data) => api.post('/wishlists', data);
export const toggleWishlistVisibility = (id) => api.put(`/wishlists/${id}/visibility`);

export const addWishlistItem = (listId, product) => {
  const payload = {
    id: product.item_id || product.itemId || product.id,
    title: product.name || product.title,
    price: product.price,
    image: product.image || product.imageUrl,
    category: product.category,
    description: product.description || ''
  };
  return api.post(`/wishlists/${listId}/items`, payload);
};

export const removeWishlistItem = (itemId) => api.delete(`/wishlists/items/${itemId}`);

// ── Public Wishlist & Gifts ─────────────────────────────────────────────────
export const getPublicWishlist = (token) => api.get(`/wishlists/public/${token}`);
export const reserveGift = (itemId) => api.post(`/wishlists/items/${itemId}/reserve`);

// ── Payment & Checkout ─────────────────────────────────────────────────────
export const createRazorpayOrder = (amount, items) => 
  api.post('/orders/create', { amount, items });

export const verifyPayment = (orderId, razorpayOrderId, razorpayPaymentId, razorpaySignature) => 
  api.post('/orders/verify', { orderId, razorpayOrderId, razorpayPaymentId, razorpaySignature });

// ── Chat (Spring Boot + Gemini orchestration) ───────────────────────────────
export const sendChatMessage = (message, userId) => 
  api.post('/chat', { message, userId: userId || null });

export default api;
