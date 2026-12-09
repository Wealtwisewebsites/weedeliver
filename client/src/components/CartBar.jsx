import { useLocation, useNavigate } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { formatZAR } from "../lib/formatters";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";

/** Pages that already show the order (or aren't for shopping) don't get the floating cart bar. */
const HIDDEN_ON = ["/cart", "/checkout", "/payment", "/order", "/login", "/reset-password", "/dashboard"];

/** Floating "View cart" bar, like delivery apps show while you shop. */
export default function CartBar() {
  const nav = useNavigate();
  const { pathname } = useLocation();
  const { currentUser } = useAuth();
  const { cart, cartTotal } = useCart();

  const isShopper = !currentUser || currentUser.role === "CUSTOMER";
  if (!isShopper || cart.length === 0 || HIDDEN_ON.some(p => pathname.startsWith(p))) return null;

  const count = cart.reduce((s, i) => s + i.quantity, 0);
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 px-3 pointer-events-none" style={{ paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom, 0px))" }}>
      <button
        onClick={() => nav("/cart")}
        className="btn-primary pointer-events-auto w-full max-w-md mx-auto flex h-14 px-4 shadow-xl shadow-green-900/20"
      >
        <span className="flex items-center justify-center min-w-[28px] h-7 px-1.5 rounded-full bg-white/20 text-sm">{count}</span>
        <span className="flex-1 text-left text-[15px]">View cart</span>
        <span className="text-[15px]">{formatZAR(cartTotal)}</span>
        <ChevronRight className="w-4 h-4 -mr-1 opacity-80" />
      </button>
    </div>
  );
}
