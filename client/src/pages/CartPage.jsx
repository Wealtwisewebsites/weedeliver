import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { ShoppingCart, Store, Leaf, Minus, Plus, Trash2 } from "lucide-react";
import { formatZAR } from "../lib/formatters";
import { api } from "../lib/api";
import { DISPENSARIES } from "../lib/mockData";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";

export default function CartPage() {
  const nav = useNavigate();
  const { currentUser } = useAuth();
  const { cart, updateCartQty, removeFromCart, cartTotal } = useCart();
  const [cartDispensary, setCartDispensary] = useState(null);

  useEffect(() => {
    if (cart.length === 0) { setCartDispensary(null); return; }
    api("GET", "/dispensaries").then(res => {
      const disps = res.ok && res.data ? res.data : DISPENSARIES;
      setCartDispensary(disps.find(d => d.id === cart[0].dispensaryId) || null);
    });
  }, [cart.length > 0 ? cart[0].dispensaryId : null]);

  if (cart.length === 0) return (
    <div className="max-w-md mx-auto px-4 py-16 text-center">
      <div className="w-16 h-16 rounded-full bg-gray-100 flex items-center justify-center mx-auto mb-4"><ShoppingCart className="w-7 h-7 text-gray-400" /></div>
      <h2 className="text-lg font-bold text-gray-900 mb-1">Your cart is empty</h2>
      <p className="text-sm text-gray-500 mb-5">Add something from a dispensary to get started.</p>
      <button onClick={() => nav("/browse")} className="btn-primary px-6 h-11 text-sm">Browse dispensaries</button>
    </div>
  );

  const deliveryFee = Number(cartDispensary?.deliveryFee || 0);
  return (
    <div className="max-w-2xl mx-auto px-3 sm:px-4 py-5">
      <h1 className="text-2xl font-bold text-gray-900 mb-1" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>Your cart</h1>
      {cartDispensary && <p className="text-sm text-gray-500 mb-4 flex items-center gap-1.5"><Store className="w-4 h-4" />From {cartDispensary.name}</p>}

      <div className="bg-white rounded-2xl border border-gray-100 divide-y divide-gray-100 mb-4">{cart.map(item => (
        <div key={item.id} className="p-3 flex items-center gap-3">
          <div className="w-14 h-14 rounded-xl bg-gray-50 overflow-hidden flex items-center justify-center flex-shrink-0">{item.imageUrl ? <img src={item.imageUrl} alt="" className="w-full h-full object-cover" /> : <Leaf className="w-6 h-6 text-green-200" />}</div>
          <div className="flex-1 min-w-0">
            <h3 className="font-semibold text-sm text-gray-900 truncate">{item.name}</h3>
            <p className="text-sm text-gray-500">{formatZAR(item.price)}</p>
          </div>
          <div className="flex items-center rounded-full border border-gray-200 h-9">
            {item.quantity === 1
              ? <button onClick={() => removeFromCart(item.id)} aria-label={`Remove ${item.name}`} className="tap w-9 h-9 flex items-center justify-center text-gray-700"><Trash2 className="w-4 h-4" /></button>
              : <button onClick={() => updateCartQty(item.id, item.quantity - 1)} aria-label="Decrease quantity" className="tap w-9 h-9 flex items-center justify-center text-gray-700"><Minus className="w-4 h-4" /></button>}
            <span className="w-6 text-center font-semibold text-sm">{item.quantity}</span>
            <button onClick={() => updateCartQty(item.id, item.quantity + 1)} aria-label="Increase quantity" className="tap w-9 h-9 flex items-center justify-center text-gray-700"><Plus className="w-4 h-4" /></button>
          </div>
        </div>
      ))}</div>

      <div className="bg-white rounded-2xl border border-gray-100 p-4 space-y-2.5">
        <div className="flex justify-between text-sm"><span className="text-gray-500">Subtotal</span><span className="font-medium text-gray-900">{formatZAR(cartTotal)}</span></div>
        <div className="flex justify-between text-sm"><span className="text-gray-500">Delivery</span><span className="font-medium text-gray-900">{formatZAR(deliveryFee)}</span></div>
        <div className="flex justify-between pt-2.5 border-t border-gray-100"><span className="font-bold text-gray-900">Total</span><span className="font-bold text-gray-900">{formatZAR(cartTotal + deliveryFee)}</span></div>
      </div>
      <button onClick={() => currentUser ? nav("/checkout") : nav("/login")} className="btn-primary w-full h-14 mt-4 text-base">Go to checkout</button>
      <button onClick={() => nav(cartDispensary ? `/dispensary/${cartDispensary.slug}` : "/browse")} className="w-full h-11 mt-1 text-sm font-semibold text-gray-600 hover:text-gray-900">Add more items</button>
    </div>
  );
}
