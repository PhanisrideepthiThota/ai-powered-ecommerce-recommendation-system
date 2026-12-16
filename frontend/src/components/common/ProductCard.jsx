import React, { useState, useEffect, useCallback } from 'react';
import { Button, Rate, notification, Typography } from 'antd';
import { HeartOutlined, HeartFilled } from '@ant-design/icons';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { getMyWishlists, createWishlist, addWishlistItem, removeWishlistItem } from '../../services/api';

const { Text } = Typography;

const PLACEHOLDER_IMAGE = "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyMDAiIGhlaWdodD0iMjAwIiB2aWV3Qm94PSIwIDAgMjAwIDIwMCI+PHJlY3Qgd2lkdGg9IjIwMCIgaGVpZ2h0PSIyMDAiIGZpbGw9IiNmOGZhZmMiLz48dGV4dCB4PSI1MCUiIHk9IjUwJSIgZG9taW5hbnQtYmFzZWxpbmU9Im1pZGRsZSIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZm9udC1mYW1pbHk9InNhbnMtc2VyaWYiIGZvbnQtc2l6ZT0iMTgiIGZpbGw9IiMyMkM1NUUiIGZvbnQtd2VpZ2h0PSJib2xkIj5HT1RDSFUhPC90ZXh0Pjwvc3ZnPg==";

const ProductCard = ({ product }) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [wishlisted, setWishlisted] = useState(false);
  const [wishlistItemId, setWishlistItemId] = useState(null);
  const [wishlistBusy, setWishlistBusy] = useState(false);

  const rawId = product?.item_id ?? product?.itemId ?? product?.id;
  const itemId = rawId ? parseInt(String(rawId).split('.')[0], 10) : null;
  const name = product?.name ?? product?.title ?? '—';
  const price = Number(product?.price ?? 0);
  const image = product?.image ?? product?.imageUrl ?? PLACEHOLDER_IMAGE;

  const syncWishlistState = useCallback(async () => {
    if (!user || !itemId || !localStorage.getItem('token')) {
      setWishlisted(false);
      setWishlistItemId(null);
      return;
    }
    try {
      const res = await getMyWishlists();
      const list = res.data?.[0];
      const match = list?.items?.find((i) => String(i.product?.id) === String(itemId));
      setWishlisted(!!match);
      setWishlistItemId(match?.id ?? null);
    } catch {
      setWishlisted(false);
      setWishlistItemId(null);
    }
  }, [user, itemId]);

  useEffect(() => {
    syncWishlistState();
    window.addEventListener('wishlist_updated', syncWishlistState);
    return () => window.removeEventListener('wishlist_updated', syncWishlistState);
  }, [syncWishlistState]);

  if (!product) return null;

  const handleWishlist = async (e) => {
    e.stopPropagation();
    if (!user) {
      notification.warning({ message: 'Please sign in to save items' });
      navigate('/login');
      return;
    }
    if (wishlistBusy) return;
    setWishlistBusy(true);
    try {
      if (wishlisted && wishlistItemId) {
        await removeWishlistItem(wishlistItemId);
        setWishlisted(false);
        setWishlistItemId(null);
        window.dispatchEvent(new Event('wishlist_updated'));
        notification.success({ message: 'Removed from Wishlist', placement: 'bottomRight' });
        return;
      }

      let listId;
      const res = await getMyWishlists();
      if (res.data?.length > 0) listId = res.data[0].id;
      else {
        const createRes = await createWishlist({ name: 'My Wishlist', public: false });
        listId = createRes.data.id;
      }

      const addRes = await addWishlistItem(listId, { ...product, id: itemId, title: name, price, image });
      setWishlisted(true);
      if (addRes.data?.id) setWishlistItemId(addRes.data.id);
      window.dispatchEvent(new Event('wishlist_updated'));
      notification.success({ message: 'Saved to Wishlist', placement: 'bottomRight' });
    } catch (err) {
      notification.error({ message: err.response?.data?.error || 'Could not update wishlist' });
      syncWishlistState();
    } finally {
      setWishlistBusy(false);
    }
  };

  const handleCart = (e) => {
    e.stopPropagation();
    const existingCart = JSON.parse(localStorage.getItem('gotchu_cart') || '[]');
    const existingItem = existingCart.find((i) => String(i.itemId) === String(itemId));
    if (existingItem) existingItem.quantity += 1;
    else existingCart.push({ itemId, name, price, quantity: 1, category: product.category, image });
    localStorage.setItem('gotchu_cart', JSON.stringify(existingCart));
    window.dispatchEvent(new Event('cart_updated'));
    notification.success({ message: 'Added to Cart', placement: 'bottomRight' });
  };

  return (
    <div className="saas-card">
      <Link to={itemId ? `/product/${itemId}` : '#'} style={{ textDecoration: 'none', color: 'inherit', display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
        <div className="card-image-container">
          <img src={image} alt={name} loading="lazy" onError={(e) => { e.currentTarget.src = PLACEHOLDER_IMAGE; }} />
        </div>
        <div className="card-title-text" title={name}>{name}</div>
        <div style={{ marginBottom: 4 }}><Rate disabled defaultValue={4.5} style={{ fontSize: 12, color: 'var(--primary-green)' }} /></div>
        <div style={{ marginTop: 'auto', marginBottom: 8 }}>
          <Text strong style={{ fontSize: 18 }}><span style={{ fontSize: 11, verticalAlign: 'super', marginRight: 2 }}>₹</span>{price.toLocaleString('en-IN')}</Text>
        </div>
      </Link>
      <Button type="text" icon={wishlisted ? <HeartFilled style={{ color: 'var(--primary-green)' }} /> : <HeartOutlined />} onClick={handleWishlist} loading={wishlistBusy}
        style={{ position: 'absolute', top: 10, right: 10, background: 'rgba(255,255,255,0.8)', borderRadius: '50%', width: 36, height: 36 }} />
      <Button className="btn-prime" block onClick={handleCart} style={{ marginTop: 8 }}>Add to cart</Button>
    </div>
  );
};

export default ProductCard;