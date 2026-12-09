import { createServer } from "http";
import app from "./app.js";
import { setupSocket } from "./socket.js";
import { startAbandonedOrderSweep } from "./routes/payments.js";

// Fail fast on a missing secret instead of signing tokens with "undefined".
for (const key of ["JWT_SECRET", "JWT_REFRESH_SECRET", "DATABASE_URL"]) {
  if (!process.env[key]) {
    console.error(`[startup] ${key} is not set — refusing to start.`);
    process.exit(1);
  }
}
if (!process.env.RESEND_API_KEY) console.warn("[startup] RESEND_API_KEY is not set — no emails will be sent.");

const PORT = parseInt(process.env.PORT || "3000");

const httpServer = createServer(app);
const io = setupSocket(httpServer);

// Make io accessible from routes via app.get("io")
app.set("io", io);
startAbandonedOrderSweep(io);

httpServer.listen(PORT, () => {
  console.log(`
  🌿 WeeDeliver API Server
  ────────────────────────
  HTTP:   http://localhost:${PORT}
  WS:     ws://localhost:${PORT}
  Health: http://localhost:${PORT}/api/health
  ────────────────────────
  `);
});
