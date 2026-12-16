import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import AppLayout from './components/layout/AppLayout';
import Home from './pages/Home';
import ProductDetails from './pages/ProductDetails';
import Wishlist from './pages/Wishlist';
import PublicWishlist from './pages/PublicWishlist';
import Checkout from './pages/Checkout';
import Login from './pages/Auth/Login';
import Register from './pages/Auth/Register';

import Cart from './pages/Cart';
import Profile from './pages/Profile';

function App() {
  return (
    <AuthProvider>
      <Router>
        <AppLayout>
          <Routes>
            <Route path="/"                         element={<Home />} />
            <Route path="/product/:id"              element={<ProductDetails />} />
            <Route path="/wishlist"                 element={<Wishlist />} />
            <Route path="/wishlist/public/:token"   element={<PublicWishlist />} />
            <Route path="/checkout"                 element={<Checkout />} />
            <Route path="/login"                    element={<Login />} />
            <Route path="/signup"                   element={<Register />} />
            <Route path="/register"                 element={<Register />} />
            <Route path="/cart"                     element={<Cart />} />
            <Route path="/profile"                  element={<Profile />} />
          </Routes>
        </AppLayout>
      </Router>
    </AuthProvider>
  );
}

export default App;
