// Side effects of an order changing state: live socket events and emails.
// Everything here is best-effort — a failed email or socket emit must never fail the request.
import prisma from "../prisma.js";
import {
  notifyOrderCustomer,
  notifyOrderDispensary,
  notifyOrderStatusCustomer,
  notifyDriversNewDelivery,
  notifyAdminRefundNeeded,
  type OrderEmailData,
} from "./notifications.js";

type IO = { to: (room: string) => { emit: (event: string, payload: unknown) => void } } | undefined;

async function loadOrder(orderId: string) {
  return prisma.order.findUnique({
    where: { id: orderId },
    include: {
      items: true,
      dispensary: { select: { id: true, name: true, user: { select: { email: true } } } },
      customer: { select: { email: true, firstName: true, lastName: true } },
    },
  });
}

type LoadedOrder = NonNullable<Awaited<ReturnType<typeof loadOrder>>>;

function emailData(order: LoadedOrder, extra: Partial<OrderEmailData> = {}): OrderEmailData {
  return {
    id: order.id,
    total: Number(order.total),
    deliveryAddress: order.deliveryAddress,
    fulfillmentType: order.fulfillmentType,
    specialInstructions: order.specialInstructions,
    items: order.items.map((i) => ({ productName: i.productName, quantity: i.quantity })),
    ...extra,
  };
}

function logFailure(what: string) {
  return (err: unknown) => console.error(`[orderEvents] ${what} failed`, err instanceof Error ? err.message : err);
}

/** Payment went through: the order is now CONFIRMED and real. Tell the dispensary and the customer. */
export function onOrderPaid(orderId: string, io: IO) {
  loadOrder(orderId).then(async (order) => {
    if (!order) return;
    const summary = { id: order.id, status: order.status, dispensaryId: order.dispensaryId };
    io?.to(`dispensary:${order.dispensaryId}`).emit("new_order", summary);
    io?.to(`order:${order.id}`).emit("order_status", { orderId: order.id, status: order.status });
    io?.to("admin").emit("order_update", summary);

    const data = emailData(order);
    await Promise.all([
      notifyOrderCustomer(order.customer.email, order.customer.firstName, order.dispensary.name, data),
      order.dispensary.user?.email
        ? notifyOrderDispensary(order.dispensary.user.email, order.dispensary.name, `${order.customer.firstName} ${order.customer.lastName}`, data)
        : Promise.resolve(false),
    ]);
  }).catch(logFailure("onOrderPaid"));
}

/** An order moved to a new status through the dashboard (dispensary, driver, customer or admin). */
export function onOrderStatusChanged(orderId: string, previousStatus: string, actorRole: string, io: IO) {
  loadOrder(orderId).then(async (order) => {
    if (!order) return;
    const summary = { id: order.id, status: order.status, dispensaryId: order.dispensaryId };
    io?.to(`order:${order.id}`).emit("order_status", { orderId: order.id, status: order.status });
    io?.to(`dispensary:${order.dispensaryId}`).emit("order_update", summary);
    io?.to("admin").emit("order_update", summary);

    const wasPaid = previousStatus !== "PENDING";
    const data = emailData(order, { wasPaid });
    const jobs: Promise<unknown>[] = [];

    // No email needed when an unpaid order is cancelled — nothing was charged.
    const cancelledUnpaid = order.status === "CANCELLED" && !wasPaid;
    if (!cancelledUnpaid) {
      jobs.push(notifyOrderStatusCustomer(order.customer.email, order.status, order.dispensary.name, data));
    }
    if (order.status === "CANCELLED" && wasPaid) {
      const by = actorRole === "DISPENSARY" ? "the dispensary" : actorRole === "ADMIN" ? "an admin" : `the ${actorRole.toLowerCase()}`;
      jobs.push(notifyAdminRefundNeeded(data, order.dispensary.name, order.customer.email, `It was cancelled by ${by} after the customer paid.`));
    }
    if (order.status === "READY_FOR_PICKUP" && order.fulfillmentType === "DELIVERY") {
      io?.to("drivers").emit("new_delivery", summary);
      const drivers = await prisma.driver.findMany({ where: { status: "APPROVED" }, select: { user: { select: { email: true } } } });
      const emails = drivers.map((d) => d.user?.email).filter((e): e is string => !!e);
      jobs.push(notifyDriversNewDelivery(emails, order.dispensary.name, { ...data, deliveryFee: Number(order.deliveryFee) }));
    }
    await Promise.all(jobs);
  }).catch(logFailure("onOrderStatusChanged"));
}
