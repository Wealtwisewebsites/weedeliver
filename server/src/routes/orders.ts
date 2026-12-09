import { Router, Request, Response } from "express";
import { authenticate } from "../middleware/auth.js";
import { requireRole, requireAge } from "../middleware/guards.js";
import * as orderService from "../services/orderService.js";
import { onOrderStatusChanged } from "../services/orderEvents.js";
import prisma from "../prisma.js";

const router = Router();

const errorStatus = (err: any, fallback = 400) => (typeof err?.statusCode === "number" ? err.statusCode : fallback);

// Place order (customer). The order starts PENDING and unpaid — the dispensary and the customer are
// only notified once payment confirms it (payments.ts → onOrderPaid).
router.post("/", authenticate, requireRole("CUSTOMER"), requireAge, async (req: Request, res: Response) => {
  try {
    const order = await orderService.createOrder(req.user!.id, req.body);
    res.status(201).json(order);
  } catch (err: any) {
    const status = err.code === "MEMBERSHIP_REQUIRED" ? 403 : 400;
    res.status(status).json({ error: err.message, requiresMembership: err.code === "MEMBERSHIP_REQUIRED", dispensaryId: err.dispensaryId });
  }
});

// Get order by ID — customer, owning dispensary, assigned driver or admin.
router.get("/:id", authenticate, async (req: Request, res: Response) => {
  try {
    const order = await orderService.getOrder(req.params.id);
    if (!order) return res.status(404).json({ error: "Not found" });
    const u = req.user!;
    const canSee = u.role === "ADMIN" || order.customerId === u.id || order.driverId === u.id || order.dispensary?.userId === u.id;
    if (!canSee) return res.status(403).json({ error: "Forbidden" });
    const { userId: _owner, ...dispensary } = order.dispensary;
    res.json({ ...order, dispensary });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// Customer's orders
router.get("/mine/list", authenticate, requireRole("CUSTOMER"), async (req: Request, res: Response) => {
  try {
    const orders = await orderService.getCustomerOrders(req.user!.id);
    res.json(orders);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// Dispensary's orders — only the owner (or an admin) may list them.
router.get("/dispensary/:dispensaryId", authenticate, requireRole("DISPENSARY", "ADMIN"), async (req: Request, res: Response) => {
  try {
    if (req.user!.role !== "ADMIN") {
      const disp = await prisma.dispensary.findUnique({ where: { id: req.params.dispensaryId }, select: { userId: true } });
      if (!disp || disp.userId !== req.user!.id) return res.status(403).json({ error: "Not your dispensary" });
    }
    const orders = await orderService.getDispensaryOrders(req.params.dispensaryId);
    res.json(orders);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// Available deliveries — approved drivers only (the list includes customer addresses).
router.get("/driver/available", authenticate, requireRole("DRIVER"), async (req: Request, res: Response) => {
  try {
    const driver = await prisma.driver.findUnique({ where: { userId: req.user!.id }, select: { status: true } });
    if (driver?.status !== "APPROVED") return res.json([]);
    const orders = await orderService.getAvailableDeliveries();
    res.json(orders);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// A driver's own deliveries (active + completed) — powers the Active & Earnings tabs
router.get("/driver/mine", authenticate, requireRole("DRIVER"), async (req: Request, res: Response) => {
  try {
    const orders = await orderService.getDriverOrders(req.user!.id);
    res.json(orders);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

async function changeStatus(req: Request, res: Response, status: string) {
  try {
    const order = await orderService.updateOrderStatus(req.params.id, status, req.user!.id, req.user!.role);
    onOrderStatusChanged(order.id, order.previousStatus, req.user!.role, req.app.get("io"));
    res.json(order);
  } catch (err: any) { res.status(errorStatus(err)).json({ error: err.message }); }
}

// Update order status (who may do what is enforced in orderService.updateOrderStatus)
router.put("/:id/status", authenticate, async (req: Request, res: Response) => {
  const { status } = req.body || {};
  if (typeof status !== "string" || !status) return res.status(400).json({ error: "status required" });
  return changeStatus(req, res, status);
});

// Accept delivery (driver) — only approved drivers.
router.post("/:id/accept-delivery", authenticate, requireRole("DRIVER"), async (req: Request, res: Response) => {
  const driver = await prisma.driver.findUnique({ where: { userId: req.user!.id } }).catch(() => null);
  if (!driver || driver.status !== "APPROVED") {
    return res.status(403).json({ error: "Your driver application must be approved before you can accept deliveries." });
  }
  return changeStatus(req, res, "DRIVER_ASSIGNED");
});

// Cancel order
router.post("/:id/cancel", authenticate, (req: Request, res: Response) => changeStatus(req, res, "CANCELLED"));

export default router;
