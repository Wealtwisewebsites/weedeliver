import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Package, ChevronRight } from "lucide-react";
import { formatZAR, timeAgo } from "../lib/formatters";
import { api } from "../lib/api";
import { StatusBadge } from "../components/StatusBadge";
import { useAuth } from "../context/AuthContext";
import { useAutoRefresh } from "../lib/useAutoRefresh";

const ORDERS_REFRESH_MS = 20000;
const FINISHED = ["DELIVERED", "CANCELLED"];

function OrderRow({ o, onOpen }) {
  const unpaid = o.status === "PENDING";
  return (
    <button onClick={onOpen} className="tap w-full bg-white rounded-2xl p-3.5 border border-gray-100 hover:border-green-200 transition-all text-left flex items-center gap-3 hover:shadow-md">
      <div className="w-11 h-11 rounded-xl bg-green-50 flex items-center justify-center flex-shrink-0"><Package className="w-5 h-5 text-green-600" /></div>
      <div className="flex-1 min-w-0">
        <p className="font-bold text-sm truncate">{o.dispensary?.name || "Order"} <span className="text-gray-400 font-medium">#{o.id.slice(0, 8).toUpperCase()}</span></p>
        <p className="text-xs text-gray-500 truncate">{(o.items || []).map(i => `${i.quantity}× ${i.productName}`).join(", ")}</p>
        <p className={`text-[11px] mt-0.5 ${unpaid ? "text-amber-700 font-semibold" : "text-gray-400"}`}>{unpaid ? "Payment outstanding — tap to pay" : timeAgo(o.createdAt)}</p>
      </div>
      <div className="text-right flex-shrink-0"><p className="font-bold text-sm text-green-700 mb-0.5">{formatZAR(o.total)}</p><StatusBadge status={o.status} /></div>
      <ChevronRight className="w-4 h-4 text-gray-300 flex-shrink-0" />
    </button>
  );
}

export default function CustomerDashboard() {
  const nav = useNavigate();
  const { currentUser } = useAuth();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadOrders = async () => {
    const res = await api("GET", "/orders/mine/list");
    if (res.ok && Array.isArray(res.data)) { setOrders(res.data); setError(null); }
    else if (orders.length === 0) setError("Couldn't load your orders. Check your connection and try again.");
  };

  useEffect(() => { loadOrders().finally(() => setLoading(false)); }, [currentUser?.id]);

  const active = orders.filter(o => !FINISHED.includes(o.status));
  const past = orders.filter(o => FINISHED.includes(o.status));
  // Keep in-progress orders live; stop polling once everything is delivered or cancelled.
  useAutoRefresh(loadOrders, ORDERS_REFRESH_MS, active.length > 0);

  return (
    <div className="max-w-2xl mx-auto px-3 sm:px-4 py-4 sm:py-6">
      <h1 className="text-2xl font-extrabold text-gray-900 mb-4">Hi, {currentUser?.firstName}!</h1>
      {loading && <p className="text-center text-gray-400 py-10 text-sm">Loading your orders…</p>}
      {!loading && error && <p className="text-center text-red-600 py-6 text-sm">{error}</p>}
      {!loading && !error && orders.length === 0 && (
        <div className="text-center py-12">
          <Package className="w-12 h-12 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-600 font-semibold mb-1">No orders yet</p>
          <p className="text-gray-400 text-sm mb-5">Your orders and their live progress will show here.</p>
          <button onClick={() => nav("/browse")} className="btn-primary px-6 h-12 text-sm">Browse dispensaries</button>
        </div>
      )}
      {active.length > 0 && (
        <section className="mb-6">
          <h2 className="text-sm font-bold text-gray-900 mb-2">In progress</h2>
          <div className="space-y-2">{active.map(o => <OrderRow key={o.id} o={o} onOpen={() => nav(`/order/${o.id}`)} />)}</div>
        </section>
      )}
      {past.length > 0 && (
        <section>
          <h2 className="text-sm font-bold text-gray-900 mb-2">Past orders</h2>
          <div className="space-y-2">{past.map(o => <OrderRow key={o.id} o={o} onOpen={() => nav(`/order/${o.id}`)} />)}</div>
        </section>
      )}
    </div>
  );
}
