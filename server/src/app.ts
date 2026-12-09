import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import authRoutes from "./routes/auth.js";
import dispensaryRoutes from "./routes/dispensaries.js";
import productRoutes from "./routes/products.js";
import orderRoutes from "./routes/orders.js";
import membershipRoutes from "./routes/memberships.js";
import paymentRoutes from "./routes/payments.js";
import trackingRoutes from "./routes/tracking.js";
import adminRoutes from "./routes/admin.js";
import driverRoutes from "./routes/drivers.js";
import { isAllowedOrigin } from "./origins.js";

const app = express();

// Security headers
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("X-XSS-Protection", "1; mode=block");
  next();
});

// Render (and Vercel) sit in front of us as a proxy. Without this every visitor shares the proxy's
// IP, so the rate limit below would be one bucket for the whole site.
app.set("trust proxy", 1);

// CORS — the allow-list lives in origins.ts (shared with the socket server).
app.use(cors({
  origin: (origin, cb) => cb(null, !origin || isAllowedOrigin(origin)),
  credentials: true,
}));

// Simple per-IP rate limiting. Mobile networks put many phones behind one IP, so the general limit
// is generous; sign-in and password reset get a much tighter one against password guessing.
const GENERAL_LIMIT_PER_MIN = 300;
const AUTH_LIMIT_PER_10_MIN = 30;
const AUTH_PATHS = ["/api/v1/auth/login", "/api/v1/auth/register", "/api/v1/auth/forgot-password", "/api/v1/auth/reset-password"];
const rateLimitMap = new Map<string, { count: number; reset: number }>();

function overLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(key);
  if (!entry || now > entry.reset) {
    rateLimitMap.set(key, { count: 1, reset: now + windowMs });
    return false;
  }
  entry.count++;
  return entry.count > limit;
}

app.use((req, res, next) => {
  if (req.path.includes("/webhook")) return next(); // payment providers retry; never throttle them
  const ip = req.ip || req.socket.remoteAddress || "unknown";
  if (req.method === "POST" && AUTH_PATHS.includes(req.path) && overLimit(`auth:${ip}`, AUTH_LIMIT_PER_10_MIN, 10 * 60000)) {
    return res.status(429).json({ error: "Too many attempts. Please wait a few minutes and try again." });
  }
  if (overLimit(ip, GENERAL_LIMIT_PER_MIN, 60000)) {
    return res.status(429).json({ error: "Too many requests. Please try again in a minute." });
  }
  next();
});
// Clean up rate limit map every 5 minutes
setInterval(() => { const now = Date.now(); rateLimitMap.forEach((v, k) => { if (now > v.reset) rateLimitMap.delete(k); }); }, 300000);

// Save raw body for webhook HMAC verification BEFORE json parsing consumes the stream
app.use(express.json({
  limit: "10mb",
  verify: (req: any, _res, buf) => {
    if (req.path?.includes("/webhook")) {
      req.rawBody = buf.toString("utf8");
    }
  },
}));
app.use(cookieParser());

// Health check
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString(), env: process.env.NODE_ENV });
});

// API routes
app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/dispensaries", dispensaryRoutes);
app.use("/api/v1/products", productRoutes);
app.use("/api/v1/orders", orderRoutes);
app.use("/api/v1/memberships", membershipRoutes);
app.use("/api/v1/payments", paymentRoutes);
app.use("/api/v1/tracking", trackingRoutes);
app.use("/api/v1/admin", adminRoutes);
app.use("/api/v1/drivers", driverRoutes);

// Error handler
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error("Unhandled error:", err);
  res.status(500).json({ error: "Internal server error" });
});

export default app;
