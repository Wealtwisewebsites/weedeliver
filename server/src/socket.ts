import { Server as HttpServer } from "http";
import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import prisma from "./prisma.js";
import { isAllowedOrigin } from "./origins.js";

export function setupSocket(httpServer: HttpServer) {
  const io = new Server(httpServer, {
    cors: {
      // Same allow-list as the REST API, so weedeliver.online, www. and previews all connect.
      origin: (origin, cb) => cb(null, !origin || isAllowedOrigin(origin)),
      methods: ["GET", "POST"],
      credentials: true,
    },
  });

  // Auth middleware for socket connections
  io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error("No token"));
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET!) as { userId: string };
      const user = await prisma.user.findUnique({ where: { id: decoded.userId }, select: { id: true, role: true } });
      if (!user) return next(new Error("Invalid token"));
      socket.data.userId = user.id;
      socket.data.role = user.role;
      next();
    } catch {
      next(new Error("Invalid token"));
    }
  });

  io.on("connection", (socket) => {
    console.log(`Socket connected: ${socket.data.userId}`);

    // Rooms carry customer names and addresses, so every join is checked against who the user is.
    const { userId, role } = socket.data as { userId: string; role: string };

    socket.on("join_order", async (orderId: string) => {
      if (typeof orderId !== "string") return;
      const order = await prisma.order.findUnique({
        where: { id: orderId },
        select: { customerId: true, driverId: true, dispensary: { select: { userId: true } } },
      }).catch(() => null);
      if (order && (role === "ADMIN" || order.customerId === userId || order.driverId === userId || order.dispensary.userId === userId)) {
        socket.join(`order:${orderId}`);
      }
    });

    socket.on("join_dispensary", async (dispensaryId: string) => {
      if (typeof dispensaryId !== "string") return;
      const disp = await prisma.dispensary.findUnique({ where: { id: dispensaryId }, select: { userId: true } }).catch(() => null);
      if (disp && (role === "ADMIN" || disp.userId === userId)) socket.join(`dispensary:${dispensaryId}`);
    });

    socket.on("join_drivers", () => {
      if (role === "DRIVER") socket.join("drivers");
    });

    socket.on("join_admin", () => {
      if (role === "ADMIN") socket.join("admin");
    });

    // Driver location updates — only the driver assigned to that order may broadcast to it.
    socket.on("driver_location", async (data: { lat: number; lng: number; orderId?: string }) => {
      if (role !== "DRIVER" || !data?.orderId || typeof data.lat !== "number" || typeof data.lng !== "number") return;
      const order = await prisma.order.findUnique({ where: { id: data.orderId }, select: { driverId: true } }).catch(() => null);
      if (order?.driverId !== userId) return;
      io.to(`order:${data.orderId}`).emit("driver_location", { lat: data.lat, lng: data.lng, driverId: userId });
    });

    socket.on("disconnect", () => {
      console.log(`Socket disconnected: ${socket.data.userId}`);
    });
  });

  return io;
}
