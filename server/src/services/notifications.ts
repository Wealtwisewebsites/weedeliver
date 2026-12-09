// Transactional email via Resend (https://resend.com).
// All sends are best-effort and never throw — a failed email must not break signups or orders.
const RESEND_API_KEY = process.env.RESEND_API_KEY;
const EMAIL_FROM = process.env.EMAIL_FROM || "WeeDeliver <onboarding@resend.dev>";
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "weedeliver014@gmail.com";
const APP_URL = process.env.CLIENT_URL && /^https?:\/\//.test(process.env.CLIENT_URL.trim())
  ? process.env.CLIENT_URL.trim().replace(/\/+$/, "")
  : "https://www.weedeliver.online";

const ZAR = (n: number | string) => `R${Number(n || 0).toFixed(2)}`;

// Names, addresses and notes are typed by users — escape them so nobody can inject markup into our emails.
const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const orderRef = (id: string) => `#${id.slice(0, 8).toUpperCase()}`;

/** What the admin dashboard's system check reports about email delivery. */
export function emailConfigStatus() {
  const sender = EMAIL_FROM;
  return {
    configured: Boolean(RESEND_API_KEY),
    sender,
    // Resend's shared test sender only delivers to the Resend account owner — real customers never get those emails.
    usingTestSender: /@resend\.dev>?\s*$/i.test(sender),
    adminEmail: ADMIN_EMAIL,
    appUrl: APP_URL,
  };
}

// Branded HTML shell.
function wrap(heading: string, bodyHtml: string, cta?: { label: string; url: string }): string {
  return `
  <div style="margin:0;padding:24px;background:#f3f4f6;font-family:'Segoe UI',Arial,sans-serif;">
    <div style="max-width:520px;margin:0 auto;background:#fff;border-radius:16px;overflow:hidden;border:1px solid #e5e7eb;">
      <div style="background:linear-gradient(135deg,#0a2e12,#1A7A2E);padding:24px 28px;">
        <span style="color:#fff;font-size:22px;font-weight:800;letter-spacing:-0.5px;">WEE<span style="color:#4ade80;">D</span>eliver</span>
      </div>
      <div style="padding:28px;">
        <h1 style="margin:0 0 12px;font-size:20px;color:#111827;">${heading}</h1>
        <div style="font-size:14px;line-height:1.6;color:#374151;">${bodyHtml}</div>
        ${cta ? `<a href="${cta.url}" style="display:inline-block;margin-top:20px;background:#1A7A2E;color:#fff;text-decoration:none;font-weight:700;font-size:14px;padding:11px 22px;border-radius:9999px;">${cta.label}</a>` : ""}
      </div>
      <div style="padding:16px 28px;border-top:1px solid #f3f4f6;color:#9ca3af;font-size:11px;">
        WeeDeliver — South Africa's cannabis delivery platform. For adults 18+ only.
      </div>
    </div>
  </div>`;
}

async function sendEmail(to: string, subject: string, html: string): Promise<boolean> {
  if (!RESEND_API_KEY) { console.warn("[email] RESEND_API_KEY not set — skipped:", subject); return false; }
  if (!to) return false;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: EMAIL_FROM, to: [to], subject, html }),
    });
    if (!res.ok) {
      console.error("[email] failed", res.status, subject, (await res.text().catch(() => "")).slice(0, 200));
      return false;
    }
    return true;
  } catch (err) {
    console.error("[email] error", subject, err);
    return false;
  }
}

const KIND_LABEL: Record<string, string> = { dispensary: "dispensary", driver: "driver" };

// ─── Public helpers (fire-and-forget from route handlers) ───

export function notifyCustomerWelcome(to: string, firstName: string) {
  return sendEmail(to, "Welcome to WeeDeliver 🌿",
    wrap(`Welcome, ${esc(firstName) || "there"}!`,
      `Thanks for signing up to WeeDeliver. You're all set to browse verified dispensaries and get premium cannabis delivered to your door.`,
      { label: "Start browsing", url: `${APP_URL}/browse` }));
}

export function notifyApplicationReceived(to: string, firstName: string, kind: "dispensary" | "driver") {
  const k = KIND_LABEL[kind];
  return sendEmail(to, `We've received your ${k} application`,
    wrap(`Thanks, ${esc(firstName) || "there"}!`,
      `We've received your application to join WeeDeliver as a ${k}. Our team is reviewing it now — you'll get an email the moment a decision is made. ${kind === "dispensary" ? "In the meantime you can finish setting up your storefront and products." : ""}`));
}

export function notifyApproved(to: string, firstName: string, kind: "dispensary" | "driver") {
  const isDisp = kind === "dispensary";
  return sendEmail(to, `You're approved on WeeDeliver! 🎉`,
    wrap(`You're approved, ${esc(firstName) || "there"}!`,
      isDisp
        ? `Great news — your dispensary has been approved and is now live on WeeDeliver. Customers can find you and place orders right away.`
        : `Great news — your driver application has been approved. You can now go online and start accepting deliveries.`,
      { label: isDisp ? "Open your dashboard" : "Start delivering", url: `${APP_URL}/login` }));
}

export function notifyAdminNewApplication(kind: "dispensary" | "driver", name: string, email: string, extra = "") {
  const k = KIND_LABEL[kind];
  return sendEmail(ADMIN_EMAIL, `New ${k} application: ${name.slice(0, 80)}`,
    wrap(`New ${k} application`,
      `<b>${esc(name)}</b> (${esc(email)}) has applied to join as a ${k}.${extra ? `<br/>${esc(extra)}` : ""}<br/><br/>Review their application in the admin dashboard.`,
      { label: "Review now", url: `${APP_URL}/dashboard/admin` }));
}

export interface OrderEmailData {
  id: string;
  total: number | string;
  deliveryAddress: string;
  fulfillmentType?: string;
  specialInstructions?: string | null;
  wasPaid?: boolean;
  items: { productName: string; quantity: number }[];
}

const itemLines = (order: OrderEmailData) => order.items.map(i => `${i.quantity}× ${esc(i.productName)}`).join("<br/>");

// Sent once payment has gone through — never for unpaid orders.
export function notifyOrderCustomer(to: string, firstName: string, dispensaryName: string, order: OrderEmailData) {
  const pickup = order.fulfillmentType === "PICKUP";
  return sendEmail(to, `Order confirmed — ${orderRef(order.id)}`,
    wrap(`Order confirmed, ${esc(firstName) || "there"}!`,
      `Your payment went through and <b>${esc(dispensaryName)}</b> has your order.<br/><br/>
       <b>Items</b><br/>${itemLines(order)}<br/><br/>
       <b>Total paid:</b> ${ZAR(order.total)}<br/>
       <b>${pickup ? "Collect from" : "Delivering to"}:</b> ${esc(order.deliveryAddress)}<br/><br/>
       ${pickup ? "We'll email you as soon as it's ready to collect." : "We'll email you when your order is on its way."}`,
      { label: "Track your order", url: `${APP_URL}/order/${order.id}` }));
}

export function notifyOrderDispensary(to: string, dispensaryName: string, customerName: string, order: OrderEmailData) {
  const pickup = order.fulfillmentType === "PICKUP";
  return sendEmail(to, `New paid order — ${orderRef(order.id)}`,
    wrap(`New order for ${esc(dispensaryName)} 🛎️`,
      `<b>${esc(customerName)}</b> has placed and paid for an order${pickup ? " for <b>collection</b>" : ""}.<br/><br/>
       <b>Items</b><br/>${itemLines(order)}<br/><br/>
       <b>Total:</b> ${ZAR(order.total)}<br/>
       <b>${pickup ? "Collection" : "Deliver to"}:</b> ${esc(order.deliveryAddress)}<br/>
       ${order.specialInstructions ? `<b>Notes:</b> ${esc(order.specialInstructions)}<br/>` : ""}<br/>
       Open your dashboard and tap <b>Start preparing</b>.`,
      { label: "Open dashboard", url: `${APP_URL}/dashboard/dispensary` }));
}

const STATUS_EMAIL: Record<string, (o: OrderEmailData, shop: string) => { subject: string; heading: string; body: string } | null> = {
  READY_FOR_PICKUP: (o, shop) => o.fulfillmentType === "PICKUP"
    ? { subject: `Ready to collect — ${orderRef(o.id)}`, heading: "Your order is ready to collect 🛍️", body: `Your order from <b>${esc(shop)}</b> is packed and waiting for you.<br/><br/><b>Collect from:</b> ${esc(o.deliveryAddress)}<br/><br/>Bring your ID — you must be 18 or older.` }
    : null,
  DRIVER_ASSIGNED: (o, shop) => ({ subject: `Driver assigned — ${orderRef(o.id)}`, heading: "A driver is collecting your order 🛵", body: `A driver is on the way to <b>${esc(shop)}</b> to collect your order.` }),
  IN_TRANSIT: (o) => ({ subject: `On its way — ${orderRef(o.id)}`, heading: "Your order is on its way 🛵", body: `Your driver has your order and is heading to <b>${esc(o.deliveryAddress)}</b>.<br/><br/>Please have your ID ready — you must be 18 or older to receive it.` }),
  DELIVERED: (o, shop) => o.fulfillmentType === "PICKUP"
    ? { subject: `Collected — ${orderRef(o.id)}`, heading: "Enjoy! 🌿", body: `Your order from <b>${esc(shop)}</b> has been collected. Thanks for using WeeDeliver.` }
    : { subject: `Delivered — ${orderRef(o.id)}`, heading: "Delivered. Enjoy! 🌿", body: `Your order from <b>${esc(shop)}</b> has been delivered. Thanks for using WeeDeliver.` },
  CANCELLED: (o, shop) => ({ subject: `Order cancelled — ${orderRef(o.id)}`, heading: "Your order was cancelled", body: `Your order from <b>${esc(shop)}</b> has been cancelled.${o.wasPaid ? "<br/><br/>You paid for this order, so our team will refund you. If you have questions, just reply to this email." : ""}` }),
};

/** Email the customer when their order moves to a stage they care about. */
export function notifyOrderStatusCustomer(to: string, status: string, dispensaryName: string, order: OrderEmailData) {
  const build = STATUS_EMAIL[status];
  const content = build ? build(order, dispensaryName) : null;
  if (!content) return Promise.resolve(false);
  return sendEmail(to, content.subject, wrap(content.heading, content.body, { label: "View your order", url: `${APP_URL}/order/${order.id}` }));
}

/** Tell the admin a paid order was cancelled so the customer gets refunded. */
/** `reason` is a full sentence, e.g. "It was cancelled by the dispensary after payment." */
export function notifyAdminRefundNeeded(order: OrderEmailData, dispensaryName: string, customerEmail: string, reason: string) {
  return sendEmail(ADMIN_EMAIL, `Refund needed — ${orderRef(order.id)}`,
    wrap("A customer needs a refund",
      `Order <b>${orderRef(order.id)}</b> from <b>${esc(dispensaryName)}</b>: ${esc(reason)}<br/><br/>
       <b>Amount to refund:</b> ${ZAR(order.total)}<br/><b>Customer:</b> ${esc(customerEmail)}<br/><br/>Refund it from your Stitch dashboard.`,
      { label: "Open admin", url: `${APP_URL}/dashboard/admin` }));
}

export function notifyPasswordReset(to: string, firstName: string, token: string) {
  const resetUrl = `${APP_URL}/reset-password?token=${encodeURIComponent(token)}`;
  return sendEmail(to, "Reset your WeeDeliver password",
    wrap(`Hi ${esc(firstName) || "there"},`,
      `Someone asked to reset the password for your WeeDeliver account. Tap the button below to choose a new one. The link works for 1 hour.<br/><br/>If this wasn't you, you can ignore this email — your password stays the same.`,
      { label: "Choose a new password", url: resetUrl }));
}

export function sendTestEmail(to: string) {
  return sendEmail(to, "WeeDeliver test email ✅",
    wrap("Email is working", `This is a test from your WeeDeliver admin dashboard. If you're reading this, customers will receive order and account emails too.`));
}

// Notify approved drivers that a delivery is up for grabs (fired when an order is ready for pickup).
export async function notifyDriversNewDelivery(driverEmails: string[], dispensaryName: string, order: OrderEmailData & { deliveryFee?: number | string }) {
  const uniq = [...new Set((driverEmails || []).filter(Boolean))];
  const fee = order.deliveryFee != null ? ZAR(order.deliveryFee) : "";
  await Promise.all(uniq.map((to) =>
    sendEmail(to, `New delivery available — #${order.id.slice(0, 8).toUpperCase()}`,
      wrap(`A new delivery is available 🛵`,
        `<b>${esc(dispensaryName)}</b> has an order ready for pickup.<br/><br/>
         <b>Deliver to:</b> ${esc(order.deliveryAddress)}<br/>
         ${fee ? `<b>Your fee:</b> ${fee}<br/>` : ""}<br/>
         Open your dashboard and go online to accept it before another driver does.`,
        { label: "Accept delivery", url: `${APP_URL}/dashboard/driver` }))
  ));
}
