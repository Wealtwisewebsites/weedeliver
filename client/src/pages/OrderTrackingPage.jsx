import { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Check, Truck, CheckCircle, Navigation, Bell, XCircle, Store } from "lucide-react";
import { ORDER_FLOW, ORDER_FLOW_LABELS } from "../lib/constants";
import { formatZAR, fmtDateTime, timeAgo } from "../lib/formatters";
import { api } from "../lib/api";
import { fetchPaymentProviders } from "../lib/payments";
import { StatusBadge } from "../components/StatusBadge";
import { useAuth } from "../context/AuthContext";
import { useUI } from "../context/UIContext";
import { useAutoRefresh } from "../lib/useAutoRefresh";

const TRACKING_REFRESH_MS = 10000;
// Collection orders skip the driver steps.
const PICKUP_FLOW = ["PENDING", "CONFIRMED", "PREPARING", "READY_FOR_PICKUP", "DELIVERED"];
const PICKUP_LABELS = { ...ORDER_FLOW_LABELS, READY_FOR_PICKUP: "Ready to collect", DELIVERED: "Collected" };
const FLOW_LABELS = { ...ORDER_FLOW_LABELS, PENDING: "Order placed", CONFIRMED: "Paid & confirmed", READY_FOR_PICKUP: "Ready, waiting for a driver", DRIVER_ASSIGNED: "Driver collecting", IN_TRANSIT: "On the way" };

export default function OrderTrackingPage() {
  const nav = useNavigate();
  const { orderId } = useParams();
  const { currentUser } = useAuth();
  const { notify, notifications } = useUI();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState(null);
  const [cancelling, setCancelling] = useState(false);

  const fetchOrder = () => api("GET", `/orders/${orderId}`).then(res => {
    if (res.ok && res.data) setOrder(res.data);
    return res;
  });

  useEffect(() => {
    fetchOrder().then(() => setLoading(false));
  }, [orderId]);

  // Live progress: keep checking until the order is finished.
  const isFinished = order && ["DELIVERED", "CANCELLED"].includes(order.status);
  useAutoRefresh(fetchOrder, TRACKING_REFRESH_MS, Boolean(order) && !isFinished);

  if (loading) return <div className="p-8 text-center text-gray-400">Loading...</div>;
  if (!order) return <div className="p-8 text-center">Order not found</div>;

  const isPickup = order.fulfillmentType === "PICKUP";
  const flow = isPickup ? PICKUP_FLOW : ORDER_FLOW;
  const labels = isPickup ? PICKUP_LABELS : FLOW_LABELS;
  const si = flow.indexOf(order.status);
  const isCancelled = order.status === "CANCELLED";
  const dispensaryName = order.dispensary?.name || order.dispensaryName || "";
  const notifs = notifications.filter(n => n.orderId === order.id && n.targetRole === "CUSTOMER").slice(0, 5);

  const cancelUnpaid = async () => {
    if (!window.confirm("Cancel this order? You haven't been charged.")) return;
    setCancelling(true);
    const res = await api("POST", `/orders/${order.id}/cancel`);
    if (res.ok) { notify("Order cancelled"); await fetchOrder(); }
    else notify(res.data?.error || "Couldn't cancel the order — please try again.", "error");
    setCancelling(false);
  };

  return (
    <div className="max-w-2xl mx-auto px-3 sm:px-4 py-4 sm:py-6">
      <button onClick={() => nav("/dashboard/customer")} className="flex items-center gap-1 text-gray-500 text-xs sm:text-sm mb-2 sm:mb-3"><ArrowLeft className="w-4 h-4" /> Dashboard</button>
      <div className="flex items-center justify-between mb-2 sm:mb-3"><h1 className="text-lg sm:text-xl font-black" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>#{order.id.slice(0,8).toUpperCase()}</h1><StatusBadge status={order.status} /></div>
      <div className="h-28 sm:h-36 rounded-xl sm:rounded-2xl bg-gradient-to-br from-green-50 to-emerald-50 flex items-center justify-center border border-green-200 mb-3 relative">
        {isCancelled ? <XCircle className="w-10 h-10 text-red-500" /> : order.status === "IN_TRANSIT" ? <Truck className="w-10 h-10 text-green-600 animate-bounce" /> : order.status === "DELIVERED" ? <CheckCircle className="w-10 h-10 text-green-600" /> : isPickup ? <Store className="w-8 h-8 text-green-600" /> : <Navigation className="w-8 h-8 text-green-600" />}
      </div>
      {/* An order is created before the customer is sent to the payment provider, so a failed or
          abandoned payment leaves it sitting here PENDING. Without this they had no way to pay. */}
      {order.status === "PENDING" && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-3">
          <p className="font-bold text-sm text-amber-900 mb-0.5">Payment outstanding</p>
          <p className="text-[11px] text-amber-700 mb-3">This order is placed but not paid for yet. The dispensary only starts preparing it once payment goes through.</p>
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] text-amber-700">Amount due</span>
            <span className="font-black text-amber-900">{formatZAR(order.total)}</span>
          </div>
          <button
            onClick={async () => {
              setPaying(true); setPayError(null);
              const [provider] = await fetchPaymentProviders();
              if (!provider) { setPayError("Online payment is unavailable right now. Please try again shortly."); setPaying(false); return; }
              const res = await api("POST", "/payments/initiate", { orderId: order.id, provider });
              if (res.ok && res.data?.redirectUrl) { window.location.href = res.data.redirectUrl; return; }
              setPayError(res.data?.error || "Couldn't start the payment. Please try again in a moment.");
              setPaying(false);
            }}
            disabled={paying}
            className={`btn-primary w-full h-12 text-sm rounded-xl ${paying ? "cursor-wait" : ""}`}
          >{paying ? "Opening secure checkout…" : "Pay now"}</button>
          {payError && <p className="text-[11px] text-red-600 mt-2">{payError}</p>}
          <button onClick={cancelUnpaid} disabled={cancelling} className="w-full mt-2 py-2 text-xs font-semibold text-amber-800 underline">{cancelling ? "Cancelling…" : "Cancel this order"}</button>
        </div>
      )}
      {isCancelled && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 mb-3">
          <p className="font-bold text-sm text-red-800 mb-0.5">This order was cancelled</p>
          <p className="text-[11px] text-red-700">{order.confirmedAt ? "You paid for this order, so you'll be refunded. We've emailed you the details." : "You weren't charged for this order."}</p>
        </div>
      )}
      {notifs.length > 0 && <div className="mb-3 space-y-1">{notifs.slice(0, 3).map(n => <div key={n.id} className="bg-green-50 border border-green-200 rounded-lg px-3 py-1.5 text-[11px] text-green-800 flex items-center gap-2"><Bell className="w-3 h-3 flex-shrink-0" /><span className="flex-1">{n.msg}</span><span className="text-green-500 ml-auto whitespace-nowrap">{timeAgo(n.time)}</span></div>)}</div>}
      {!isCancelled && <div className="bg-white rounded-xl p-4 border mb-3">
        <div className="flex items-center justify-between mb-3"><h3 className="font-bold text-sm">Progress</h3>{!isFinished && <span className="text-[10px] text-gray-400">Updates automatically</span>}</div>
        {flow.map((s, i) => (
          <div key={s} className="flex items-start gap-2.5">
            <div className="flex flex-col items-center"><div className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold ${i < si ? "bg-green-600 text-white" : i === si ? "bg-green-600 text-white ring-3 ring-green-100" : "bg-gray-100 text-gray-400"}`}>{i <= si ? <Check className="w-3 h-3" /> : i + 1}</div>{i < flow.length - 1 && <div className={`w-0.5 h-4 ${i < si ? "bg-green-600" : "bg-gray-200"}`} />}</div>
            <p className={`text-xs font-semibold pt-0.5 pb-1.5 ${i <= si ? "text-gray-900" : "text-gray-400"}`}>{labels[s]}</p>
          </div>
        ))}
      </div>}
      <div className="bg-white rounded-xl p-4 border">
        <p className="text-xs text-gray-500 mb-2">{dispensaryName} · {fmtDateTime(order.createdAt)}</p>
        {(order.items || []).map((i, x) => <div key={x} className="flex justify-between text-sm py-0.5"><span className="text-gray-600">{i.quantity}x {i.productName}</span><span>{formatZAR(i.unitPrice * i.quantity)}</span></div>)}
        {Number(order.deliveryFee) > 0 && <div className="flex justify-between text-sm py-0.5"><span className="text-gray-600">Delivery</span><span>{formatZAR(order.deliveryFee)}</span></div>}
        <hr className="my-2" /><div className="flex justify-between font-bold text-sm"><span>Total</span><span className="text-green-700">{formatZAR(order.total)}</span></div>
        <p className="text-xs text-gray-500 mt-2">{isPickup ? "Collect from" : "Delivering to"}: {order.deliveryAddress}</p>
        {order.driver?.firstName && <p className="text-xs text-gray-500 mt-1">Driver: {order.driver.firstName}</p>}
      </div>

    </div>
  );
}
