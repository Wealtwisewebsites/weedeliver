import { createContext, useContext, useState, useCallback, useEffect, useRef } from "react";
import { useAuth } from "./AuthContext";

const CartContext = createContext();
export const useCart = () => useContext(CartContext);

// The cart survives refreshes: it's saved on this device, one cart per account (plus one for guests).
const GUEST = "guest";
const storageKey = (owner) => `wd_cart:${owner}`;
const CART_MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000; // stale carts (old prices/stock) are dropped after 3 days

function readCart(owner) {
  try {
    const raw = localStorage.getItem(storageKey(owner));
    if (!raw) return [];
    const saved = JSON.parse(raw);
    if (!saved || !Array.isArray(saved.items) || Date.now() - (saved.savedAt || 0) > CART_MAX_AGE_MS) return [];
    return saved.items.filter(i => i && i.id && i.dispensaryId && Number(i.quantity) > 0);
  } catch {
    return [];
  }
}

function writeCart(owner, items) {
  try {
    if (items.length === 0) localStorage.removeItem(storageKey(owner));
    else localStorage.setItem(storageKey(owner), JSON.stringify({ items, savedAt: Date.now() }));
  } catch { /* storage full or blocked (private mode) — the cart still works for this visit */ }
}

export function CartProvider({ children }) {
  const { currentUser, authLoading } = useAuth();
  const owner = currentUser?.id || GUEST;
  // The cart and the account it belongs to travel together, so a save can never land in the wrong account.
  const [state, setState] = useState(() => ({ owner: GUEST, items: readCart(GUEST) }));
  const prevOwner = useRef(GUEST);

  // Switch carts when the signed-in account changes (sign in, sign out, switch account).
  useEffect(() => {
    if (authLoading || owner === prevOwner.current) return;
    const from = prevOwner.current;
    prevOwner.current = owner;
    setState(prev => {
      const saved = readCart(owner);
      // Signing in at checkout: bring the guest's cart along if this account has nothing saved.
      if (from === GUEST && owner !== GUEST && saved.length === 0 && prev.items.length > 0) {
        writeCart(GUEST, []);
        return { owner, items: prev.items };
      }
      return { owner, items: saved };
    });
  }, [owner, authLoading]);

  useEffect(() => { writeCart(state.owner, state.items); }, [state]);

  // Keep several open tabs in sync.
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === storageKey(state.owner)) setState(s => ({ owner: s.owner, items: readCart(s.owner) }));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [state.owner]);

  const setItems = useCallback((fn) => setState(s => ({ owner: s.owner, items: fn(s.items) })), []);

  const addToCart = useCallback((product) => {
    setItems(prev => {
      if (prev.length > 0 && prev[0].dispensaryId !== product.dispensaryId) return [{ ...product, quantity: 1 }];
      const ex = prev.find(i => i.id === product.id);
      if (ex) return prev.map(i => i.id === product.id ? { ...i, quantity: i.quantity + 1 } : i);
      return [...prev, { ...product, quantity: 1 }];
    });
  }, [setItems]);

  const removeFromCart = useCallback((id) => setItems(prev => prev.filter(i => i.id !== id)), [setItems]);

  const updateCartQty = useCallback((id, qty) => {
    if (qty <= 0) return removeFromCart(id);
    setItems(prev => prev.map(i => i.id === id ? { ...i, quantity: qty } : i));
  }, [removeFromCart, setItems]);

  const clearCart = useCallback(() => setItems(() => []), [setItems]);

  const cart = state.items;
  const cartTotal = cart.reduce((s, i) => s + i.price * i.quantity, 0);

  return (
    <CartContext.Provider value={{ cart, addToCart, removeFromCart, updateCartQty, clearCart, cartTotal }}>
      {children}
    </CartContext.Provider>
  );
}
