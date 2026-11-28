import { useCallback, useEffect, useMemo, useState } from 'react';
import { CartContext } from './contexts';

const STORAGE_KEY = 'utsav_cart_v1';

function readStoredCart() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function CartProvider({ children }) {
  const [items, setItems] = useState(readStoredCart);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      return;
    }
  }, [items]);

  const addItem = useCallback((listing, qty = 1) => {
    setItems((current) => {
      const existing = current.find((i) => i.listingId === listing.id);
      if (existing) return current.map((i) => (i.listingId === listing.id ? { ...i, qty: i.qty + qty } : i));
      return [
        ...current,
        {
          listingId: listing.id,
          title: listing.title,
          image: listing.image,
          pricePerDay: listing.pricePerDay,
          bulkPricing: listing.bulkPricing ?? [],
          depositPerUnit: listing.depositPerUnit,
          maxQty: listing.quantity,
          qty,
        },
      ];
    });
  }, []);

  const setQty = useCallback((listingId, qty) => {
    setItems((current) =>
      qty <= 0
        ? current.filter((i) => i.listingId !== listingId)
        : current.map((i) => (i.listingId === listingId ? { ...i, qty } : i)),
    );
  }, []);

  const clear = useCallback(() => setItems([]), []);

  const value = useMemo(
    () => ({
      items,
      addItem,
      setQty,
      clear,
      count: items.reduce((sum, i) => sum + i.qty, 0),
    }),
    [items, addItem, setQty, clear],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}
