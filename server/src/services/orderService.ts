import prisma from "../prisma.js";
import { z } from "zod";
import { isDispensaryOpen } from "../utils.js";

const createOrderSchema = z.object({
  dispensaryId: z.string().uuid(),
  fulfillmentType: z.enum(["DELIVERY", "PICKUP"]).optional().default("DELIVERY"),
  deliveryAddress: z.string().optional(),
  deliveryLat: z.number().optional(),
  deliveryLng: z.number().optional(),
  specialInstructions: z.string().optional(),
  items: z.array(z.object({
    productId: z.string().uuid(),
    quantity: z.number().int().min(1),
  })).min(1),
});

// Allowed status transitions. READY_FOR_PICKUP → DELIVERED covers customer collection (pickup orders).
const TRANSITIONS: Record<string, string[]> = {
  PENDING: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["PREPARING", "CANCELLED"],
  PREPARING: ["READY_FOR_PICKUP", "CANCELLED"],
  READY_FOR_PICKUP: ["DRIVER_ASSIGNED", "DELIVERED", "CANCELLED"],
  DRIVER_ASSIGNED: ["IN_TRANSIT", "CANCELLED"],
  IN_TRANSIT: ["DELIVERED", "CANCELLED"],
};

export async function createOrder(customerId: string, data: unknown) {
  const parsed = createOrderSchema.parse(data);

  // Verify membership
  const membership = await prisma.membership.findUnique({
    where: { userId_dispensaryId: { userId: customerId, dispensaryId: parsed.dispensaryId } },
  });
  if (!membership || membership.status !== "ACTIVE") {
    throw Object.assign(new Error("Active membership required"), { code: "MEMBERSHIP_REQUIRED", dispensaryId: parsed.dispensaryId });
  }

  // Verify dispensary is active and approved
  const dispensary = await prisma.dispensary.findUnique({ where: { id: parsed.dispensaryId } });
  if (!dispensary || !dispensary.isApproved || !dispensary.isActive) {
    throw new Error("Dispensary not available");
  }

  // Check trading hours — dispensary must be open
  if (!isDispensaryOpen(dispensary.operatingHours)) {
    throw new Error("This dispensary is currently closed and not accepting orders.");
  }

  // Fulfilment: delivery needs an address + fee; pickup is free and collected at the store.
  const isPickup = parsed.fulfillmentType === "PICKUP";
  if (!isPickup && (!parsed.deliveryAddress || !parsed.deliveryAddress.trim())) {
    throw new Error("Delivery address is required");
  }
  const resolvedAddress = isPickup
    ? `Collect at ${dispensary.name} — ${dispensary.address}`
    : parsed.deliveryAddress!.trim();

  // Fetch products and calculate totals
  const productIds = parsed.items.map(i => i.productId);
  const products = await prisma.product.findMany({
    where: { id: { in: productIds }, dispensaryId: parsed.dispensaryId, isActive: true },
  });

  if (products.length !== productIds.length) throw new Error("Some products not found or inactive");

  const itemsWithPrices = parsed.items.map(item => {
    const product = products.find(p => p.id === item.productId)!;
    if (product.stock < item.quantity) throw new Error(`${product.name} — insufficient stock`);
    return { productId: item.productId, quantity: item.quantity, unitPrice: product.price, productName: product.name };
  });

  const subtotal = itemsWithPrices.reduce((sum, i) => sum + Number(i.unitPrice) * i.quantity, 0);
  const deliveryFee = isPickup ? 0 : Number(dispensary.deliveryFee);
  const total = subtotal + deliveryFee;

  if (subtotal < Number(dispensary.minimumOrder)) {
    throw new Error(`Minimum order is R${dispensary.minimumOrder}`);
  }

  // Create order + items in transaction
  const order = await prisma.$transaction(async (tx) => {
    const newOrder = await tx.order.create({
      data: {
        customerId,
        dispensaryId: parsed.dispensaryId,
        membershipId: membership.id,
        status: "PENDING",
        fulfillmentType: parsed.fulfillmentType,
        deliveryAddress: resolvedAddress,
        deliveryLat: parsed.deliveryLat,
        deliveryLng: parsed.deliveryLng,
        subtotal,
        deliveryFee,
        total,
        specialInstructions: parsed.specialInstructions,
        items: {
          create: itemsWithPrices.map(i => ({
            productId: i.productId,
            quantity: i.quantity,
            unitPrice: i.unitPrice,
            productName: i.productName,
          })),
        },
      },
      include: { items: true, dispensary: { select: { name: true } }, customer: { select: { firstName: true, lastName: true } } },
    });

    // Reduce stock — conditionally, so two shoppers checking out the last unit at once can't both get it.
    for (const item of itemsWithPrices) {
      const taken = await tx.product.updateMany({
        where: { id: item.productId, stock: { gte: item.quantity } },
        data: { stock: { decrement: item.quantity } },
      });
      if (taken.count === 0) throw new Error(`${item.productName} just sold out — please update your cart`);
    }

    return newOrder;
  });

  return order;
}

const TIMESTAMP_FIELD: Record<string, string> = {
  CONFIRMED: "confirmedAt", PREPARING: "preparingAt", READY_FOR_PICKUP: "readyAt",
  DRIVER_ASSIGNED: "driverAssignedAt", IN_TRANSIT: "inTransitAt",
  DELIVERED: "deliveredAt", CANCELLED: "cancelledAt",
};

type OrderRow = { status: string; customerId: string; driverId: string | null; fulfillmentType: string; dispensary: { userId: string } };

/**
 * Who may move an order to which status. Payment is the only way an order becomes CONFIRMED, so a
 * dispensary can never start on (or a driver collect) an order nobody has paid for.
 */
export function assertAllowed(order: OrderRow, newStatus: string, userId: string, role: string) {
  if (role === "ADMIN") return;
  const deny = (msg: string): never => { throw Object.assign(new Error(msg), { statusCode: 403 }); };

  if (role === "CUSTOMER") {
    if (order.customerId !== userId) deny("Not your order");
    if (newStatus !== "CANCELLED") deny("Customers can only cancel orders");
    if (order.status !== "PENDING") deny("This order is already paid — please contact support to cancel it.");
    return;
  }
  if (role === "DISPENSARY") {
    if (order.dispensary.userId !== userId) deny("This order belongs to another dispensary");
    if (newStatus === "PREPARING" || newStatus === "READY_FOR_PICKUP") return;
    if (newStatus === "DELIVERED" && order.fulfillmentType === "PICKUP") return;
    if (newStatus === "CANCELLED" && order.status !== "PENDING") return;
    deny(newStatus === "CONFIRMED" ? "Orders are confirmed automatically once the customer pays." : "Not permitted for a dispensary");
  }
  if (role === "DRIVER") {
    if (newStatus === "DRIVER_ASSIGNED") {
      if (order.fulfillmentType !== "DELIVERY") deny("This order is for collection, not delivery");
      if (order.driverId) deny("Another driver already accepted this delivery");
      return;
    }
    if (order.driverId !== userId) deny("This delivery is assigned to another driver");
    if (newStatus === "IN_TRANSIT" || newStatus === "DELIVERED") return;
    deny("Drivers can't cancel orders — contact the dispensary");
  }
  deny("Not permitted");
}

export async function updateOrderStatus(orderId: string, newStatus: string, userId: string, userRole: string) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { dispensary: { select: { userId: true } }, items: { select: { productId: true, quantity: true } } },
  });
  if (!order) throw Object.assign(new Error("Order not found"), { statusCode: 404 });

  const allowed = TRANSITIONS[order.status];
  if (!allowed || !allowed.includes(newStatus)) {
    throw new Error(`Cannot move this order from ${order.status.replace(/_/g, " ").toLowerCase()} to ${newStatus.replace(/_/g, " ").toLowerCase()}`);
  }
  assertAllowed(order, newStatus, userId, userRole);
  // Accepting a delivery exposes the customer's address and phone — approved drivers only, whichever endpoint is used.
  if (newStatus === "DRIVER_ASSIGNED" && userRole === "DRIVER") {
    const driver = await prisma.driver.findUnique({ where: { userId }, select: { status: true } });
    if (driver?.status !== "APPROVED") {
      throw Object.assign(new Error("Your driver application must be approved before you can accept deliveries."), { statusCode: 403 });
    }
  }

  const data: Record<string, unknown> = { status: newStatus };
  if (TIMESTAMP_FIELD[newStatus]) data[TIMESTAMP_FIELD[newStatus]] = new Date();
  if (newStatus === "DRIVER_ASSIGNED") data.driverId = userId;

  const updated = await prisma.$transaction(async (tx) => {
    // Conditional on the status we validated against, so two people acting at once (e.g. two drivers
    // accepting the same delivery) can't both win.
    const moved = await tx.order.updateMany({
      where: { id: orderId, status: order.status, ...(newStatus === "DRIVER_ASSIGNED" ? { driverId: null } : {}) },
      data,
    });
    if (moved.count === 0) throw Object.assign(new Error("This order was just updated by someone else — refresh and try again."), { statusCode: 409 });

    // A cancelled order puts its stock back on the shelf.
    if (newStatus === "CANCELLED") {
      for (const item of order.items) {
        await tx.product.update({ where: { id: item.productId }, data: { stock: { increment: item.quantity } } });
      }
    }
    if (newStatus === "DELIVERED" && order.driverId) {
      await tx.driver.update({
        where: { userId: order.driverId },
        data: { totalDeliveries: { increment: 1 }, totalEarnings: { increment: Number(order.deliveryFee) } },
      });
    }
    return tx.order.findUniqueOrThrow({
      where: { id: orderId },
      include: {
        items: true,
        dispensary: { select: { id: true, name: true } },
        customer: { select: { id: true, firstName: true, lastName: true } },
        driver: { select: { firstName: true } },
      },
    });
  });

  return { ...updated, previousStatus: order.status };
}

/**
 * Unpaid orders hold stock. Payment links expire after an hour, so an order still unpaid after
 * STALE_AFTER_MS is abandoned: cancel it and release its stock.
 */
export async function cancelAbandonedOrders(staleAfterMs: number, isStillPayable?: (orderId: string) => Promise<boolean>) {
  const stale = await prisma.order.findMany({
    where: { status: "PENDING", createdAt: { lt: new Date(Date.now() - staleAfterMs) } },
    select: { id: true, items: { select: { productId: true, quantity: true } } },
    take: 50,
  });
  let cancelled = 0;
  for (const o of stale) {
    if (isStillPayable && await isStillPayable(o.id)) continue;
    await prisma.$transaction(async (tx) => {
      const moved = await tx.order.updateMany({ where: { id: o.id, status: "PENDING" }, data: { status: "CANCELLED", cancelledAt: new Date() } });
      if (moved.count === 0) return;
      for (const item of o.items) {
        await tx.product.update({ where: { id: item.productId }, data: { stock: { increment: item.quantity } } });
      }
      cancelled++;
    });
  }
  return cancelled;
}

export async function getOrder(orderId: string) {
  return prisma.order.findUnique({
    where: { id: orderId },
    include: {
      items: true,
      dispensary: { select: { id: true, name: true, slug: true, logoUrl: true, userId: true, address: true } },
      customer: { select: { id: true, firstName: true, lastName: true } },
      driver: { select: { firstName: true } },
      tracking: true,
    },
  });
}

export async function getCustomerOrders(customerId: string) {
  return prisma.order.findMany({
    where: { customerId },
    include: { items: true, dispensary: { select: { name: true, slug: true } } },
    orderBy: { createdAt: "desc" },
  });
}

// Dispensaries only see paid orders — unpaid checkouts (and ones abandoned before payment) aren't theirs to act on.
export async function getDispensaryOrders(dispensaryId: string) {
  return prisma.order.findMany({
    where: { dispensaryId, status: { not: "PENDING" }, NOT: { status: "CANCELLED", confirmedAt: null } },
    include: {
      items: true,
      customer: { select: { firstName: true, lastName: true, phone: true } },
      driver: { select: { firstName: true } },
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function getAvailableDeliveries() {
  return prisma.order.findMany({
    where: { status: "READY_FOR_PICKUP", fulfillmentType: "DELIVERY" },
    include: {
      items: true,
      dispensary: { select: { name: true, address: true, lat: true, lng: true } },
    },
    orderBy: { createdAt: "asc" },
  });
}

// A driver's own deliveries (assigned, in transit, completed) — powers the Active & Earnings tabs.
export async function getDriverOrders(driverId: string) {
  return prisma.order.findMany({
    where: { driverId },
    include: {
      items: true,
      dispensary: { select: { name: true, address: true } },
      customer: { select: { firstName: true, phone: true } },
    },
    orderBy: { createdAt: "desc" },
  });
}
