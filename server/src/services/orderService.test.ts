import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { assertAllowed } from "./orderService.js";

const CUSTOMER = "cust-1";
const OWNER = "owner-1";
const DRIVER = "drv-1";

const order = (over: Partial<Parameters<typeof assertAllowed>[0]> = {}) => ({
  status: "PENDING",
  customerId: CUSTOMER,
  driverId: null as string | null,
  fulfillmentType: "DELIVERY",
  dispensary: { userId: OWNER },
  ...over,
});

const allowed = (...args: Parameters<typeof assertAllowed>) => assert.doesNotThrow(() => assertAllowed(...args));
const denied = (...args: Parameters<typeof assertAllowed>) => assert.throws(() => assertAllowed(...args));

describe("order permissions", () => {
  it("never lets a dispensary confirm an unpaid order — only payment does that", () => {
    denied(order(), "CONFIRMED", OWNER, "DISPENSARY");
  });

  it("lets the owning dispensary prepare and ready its paid orders", () => {
    allowed(order({ status: "CONFIRMED" }), "PREPARING", OWNER, "DISPENSARY");
    allowed(order({ status: "PREPARING" }), "READY_FOR_PICKUP", OWNER, "DISPENSARY");
  });

  it("blocks a dispensary from touching another dispensary's order", () => {
    denied(order({ status: "CONFIRMED" }), "PREPARING", "someone-else", "DISPENSARY");
    denied(order({ status: "CONFIRMED" }), "CANCELLED", "someone-else", "DISPENSARY");
  });

  it("lets a dispensary mark pickup orders collected, but not delivery orders", () => {
    allowed(order({ status: "READY_FOR_PICKUP", fulfillmentType: "PICKUP" }), "DELIVERED", OWNER, "DISPENSARY");
    denied(order({ status: "READY_FOR_PICKUP" }), "DELIVERED", OWNER, "DISPENSARY");
  });

  it("lets a customer cancel only their own unpaid order", () => {
    allowed(order(), "CANCELLED", CUSTOMER, "CUSTOMER");
    denied(order(), "CANCELLED", "other-customer", "CUSTOMER");
    denied(order({ status: "CONFIRMED" }), "CANCELLED", CUSTOMER, "CUSTOMER");
    denied(order({ status: "CONFIRMED" }), "PREPARING", CUSTOMER, "CUSTOMER");
  });

  it("lets a driver accept an unassigned delivery but not a pickup or a taken one", () => {
    allowed(order({ status: "READY_FOR_PICKUP" }), "DRIVER_ASSIGNED", DRIVER, "DRIVER");
    denied(order({ status: "READY_FOR_PICKUP", fulfillmentType: "PICKUP" }), "DRIVER_ASSIGNED", DRIVER, "DRIVER");
    denied(order({ status: "READY_FOR_PICKUP", driverId: "other-driver" }), "DRIVER_ASSIGNED", DRIVER, "DRIVER");
  });

  it("lets only the assigned driver move a delivery along, and never cancel it", () => {
    allowed(order({ status: "DRIVER_ASSIGNED", driverId: DRIVER }), "IN_TRANSIT", DRIVER, "DRIVER");
    allowed(order({ status: "IN_TRANSIT", driverId: DRIVER }), "DELIVERED", DRIVER, "DRIVER");
    denied(order({ status: "IN_TRANSIT", driverId: "other-driver" }), "DELIVERED", DRIVER, "DRIVER");
    denied(order({ status: "IN_TRANSIT", driverId: DRIVER }), "CANCELLED", DRIVER, "DRIVER");
  });

  it("lets an admin do anything", () => {
    allowed(order(), "CONFIRMED", "admin-1", "ADMIN");
    allowed(order({ status: "IN_TRANSIT" }), "CANCELLED", "admin-1", "ADMIN");
  });
});
