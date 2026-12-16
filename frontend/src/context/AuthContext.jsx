import React, { createContext, useState, useContext, useEffect } from 'react';
import { login as apiLogin, register as apiRegister } from '../services/api';

const AuthContext = createContext();

const readStoredUser = (storedToken) => {
  if (!storedToken) return null;
  try {
    return JSON.parse(localStorage.getItem('gotchu_user')) || { email: 'user@example.com' };
  } catch (err) {
    console.error('Auth Restore Error:', err);
    return { email: 'user@example.com' };
  }
};

export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(() => localStorage.getItem('token'));
  const [user, setUser] = useState(() => readStoredUser(localStorage.getItem('token')));

  useEffect(() => {
    setUser(readStoredUser(token));
  }, [token]);

  const login = async (email, password) => {
    const res = await apiLogin({ email, password });
    
    const newToken = res.data.token;
    const userData = { 
      id: res.data.userId, 
      email, 
      name: res.data.name || email.split('@')[0] 
    };
    
    // Clear old user's cart so the new user starts with a fresh empty cart
    localStorage.removeItem('gotchu_cart');
    localStorage.setItem('token', newToken);
    localStorage.setItem('gotchu_user', JSON.stringify(userData));
    setToken(newToken);
    setUser(userData);
    
    // Dispatch cart update event to sync UI elements (cart badge, cart view)
    window.dispatchEvent(new Event('cart_updated'));
    
    return res.data;
  };

  const register = async (userData) => {
    // Backend returns String "User registered successfully"
    const res = await apiRegister(userData);
    return res.data;
  };

  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('gotchu_user');
    localStorage.removeItem('gotchu_cart'); // Clear cart on sign out
    setToken(null);
    setUser(null);
    
    // Dispatch cart update event to sync UI elements
    window.dispatchEvent(new Event('cart_updated'));
  };

  return (
    <AuthContext.Provider value={{ user, token, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
