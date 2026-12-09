import { describe, it } from "node:test";
import assert from "node:assert/strict";
import crypto from "crypto";
import {
  readStitchConfig,
  isStitchConfigured,
  isStitchTestMode,
  toCents,
  amountsMatch,
  stitchStatusFromLinkStatus,
  stitchPayerName,
  buildStitchRedirectUrl,
  verifyStitchWebhook,
  parseStitchWebhook,
  createStitchClient,
  type StitchConfig,
} from "./stitch.js";

const SECRET_BYTES = crypto.randomBytes(24);
const WEBHOOK_SECRET = `whsec_${SECRET_BYTES.toString("base64")}`;

function sign(id: string, timestamp: string, body: string, key: Buffer = SECRET_BYTES): string {
  return crypto.createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest("base64");
}

const FULL_ENV = {
  STITCH_CLIENT_ID: "test-958fd377-3a5d-49a0-8840-eaba11ee3c19",
  STITCH_CLIENT_SECRET: "test-secret",
  STITCH_WEBHOOK_SECRET: WEBHOOK_SECRET,
};

/** A Stitch Express payment-link record, as GET /api/v1/payment-links/:id returns it. */
function link(overrides: Record<string, unknown> = {}) {
  return {
    success: true,
    data: {
      payment: {
        id: "pl_7xQ2", paymentId: null, amount: 46550, status: "PENDING", paidAt: null,
        link: "https://express.stitch.money/DjbyqE", merchantReference: "payment-1",
        expireAt: "2026-12-09T13:00:00.000Z", ...overrides,
      },
    },
  };
}

describe("readStitchConfig / isStitchConfigured / isStitchTestMode", () => {
  it("reads the client id, secret and webhook secret from the environment", () => {
    const config = readStitchConfig(FULL_ENV);
    assert.equal(config.clientId, FULL_ENV.STITCH_CLIENT_ID);
    assert.equal(isStitchConfigured(config), true);
  });

  it("is not configured when the client id, secret or webhook secret is missing", () => {
    for (const key of Object.keys(FULL_ENV)) {
      assert.equal(isStitchConfigured(readStitchConfig({ ...FULL_ENV, [key]: "  " })), false, `${key} blank`);
    }
  });

  it("needs no bank-account details (Stitch Express pays out to the account set up with Stitch)", () => {
    assert.equal(isStitchConfigured(readStitchConfig(FULL_ENV)), true);
  });

  it("recognises test credentials by their test- prefix", () => {
    assert.equal(isStitchTestMode(readStitchConfig(FULL_ENV)), true);
    assert.equal(isStitchTestMode(readStitchConfig({ ...FULL_ENV, STITCH_CLIENT_ID: "958fd377-live" })), false);
  });
});

describe("amounts", () => {
  it("sends rands to Stitch Express as whole cents", () => {
    assert.equal(toCents(465.5), 46550);
    assert.equal(toCents(1), 100);
    assert.equal(toCents(19.999), 2000);
  });

  it("treats amounts within half a cent as equal", () => {
    assert.equal(amountsMatch(500, 500.004), true);
    assert.equal(amountsMatch(500, 499.99), false);
  });
});

describe("stitchStatusFromLinkStatus", () => {
  it("maps Stitch Express link statuses to ours", () => {
    assert.equal(stitchStatusFromLinkStatus("PAID"), "COMPLETED");
    assert.equal(stitchStatusFromLinkStatus("SETTLED"), "COMPLETED");
    assert.equal(stitchStatusFromLinkStatus("CANCELLED"), "CANCELLED");
    assert.equal(stitchStatusFromLinkStatus("EXPIRED"), "EXPIRED");
    assert.equal(stitchStatusFromLinkStatus("PENDING"), "PENDING");
    assert.equal(stitchStatusFromLinkStatus("SOMETHING_NEW"), "UNKNOWN");
    assert.equal(stitchStatusFromLinkStatus(undefined), "UNKNOWN");
  });
});

describe("stitchPayerName", () => {
  it("uses the customer's name, which Stitch requires to be 3 to 40 characters", () => {
    assert.equal(stitchPayerName("Thandi", "Mokoena"), "Thandi Mokoena");
    assert.equal(stitchPayerName("  Jo  ", ""), "WeeDeliver customer");
    assert.equal(stitchPayerName("A".repeat(30), "B".repeat(30)).length, 40);
  });
});

describe("buildStitchRedirectUrl", () => {
  it("appends the return address as redirect_url", () => {
    const url = new URL(buildStitchRedirectUrl("https://express.stitch.money/DjbyqE", "https://weedeliver.online/payment/callback"));
    assert.equal(url.origin + url.pathname, "https://express.stitch.money/DjbyqE");
    assert.equal(url.searchParams.get("redirect_url"), "https://weedeliver.online/payment/callback");
  });
});

describe("verifyStitchWebhook", () => {
  const body = JSON.stringify({ type: "payment.paid", id: "pay_9kL1", linkId: "pl_7xQ2", status: "PAID", amount: 46550 });
  const now = 1_760_000_000;
  const timestamp = String(now);
  const id = "msg_2abc";

  it("accepts a correctly signed, fresh webhook", () => {
    assert.equal(verifyStitchWebhook(body, { id, timestamp, signature: `v1,${sign(id, timestamp, body)}` }, WEBHOOK_SECRET, now), true);
  });

  it("accepts the header when one of several signatures matches", () => {
    const signature = `v1,${sign(id, timestamp, body, crypto.randomBytes(24))} v1,${sign(id, timestamp, body)}`;
    assert.equal(verifyStitchWebhook(body, { id, timestamp, signature }, WEBHOOK_SECRET, now), true);
  });

  it("rejects a tampered body, a wrong secret and a stale or future timestamp", () => {
    const signature = `v1,${sign(id, timestamp, body)}`;
    assert.equal(verifyStitchWebhook(body.replace("46550", "100"), { id, timestamp, signature }, WEBHOOK_SECRET, now), false);
    assert.equal(verifyStitchWebhook(body, { id, timestamp, signature: `v1,${sign(id, timestamp, body, crypto.randomBytes(24))}` }, WEBHOOK_SECRET, now), false);
    assert.equal(verifyStitchWebhook(body, { id, timestamp, signature }, WEBHOOK_SECRET, now + 301), false);
    assert.equal(verifyStitchWebhook(body, { id, timestamp, signature }, WEBHOOK_SECRET, now - 301), false);
  });

  it("rejects missing headers, a missing or too-short secret and non-v1 signatures", () => {
    const sig = sign(id, timestamp, body);
    assert.equal(verifyStitchWebhook(body, { id: undefined, timestamp, signature: `v1,${sig}` }, WEBHOOK_SECRET, now), false);
    assert.equal(verifyStitchWebhook(body, { id, timestamp: undefined, signature: `v1,${sig}` }, WEBHOOK_SECRET, now), false);
    assert.equal(verifyStitchWebhook(body, { id, timestamp, signature: undefined }, WEBHOOK_SECRET, now), false);
    assert.equal(verifyStitchWebhook(body, { id, timestamp, signature: `v1,${sig}` }, "", now), false);
    assert.equal(verifyStitchWebhook(body, { id, timestamp, signature: `v2,${sig}` }, WEBHOOK_SECRET, now), false);
    const weak = crypto.randomBytes(8);
    assert.equal(verifyStitchWebhook(body, { id, timestamp, signature: `v1,${sign(id, timestamp, body, weak)}` }, `whsec_${weak.toString("base64")}`, now), false);
  });
});

describe("parseStitchWebhook", () => {
  it("reads the link, payment, reference, status and amount from a payment.paid event", () => {
    assert.deepEqual(
      parseStitchWebhook({ type: "payment.paid", id: "pay_9kL1", linkId: "pl_7xQ2", merchantReference: "payment-1", status: "PAID", amount: 46550 }),
      { linkId: "pl_7xQ2", paymentId: "pay_9kL1", merchantReference: "payment-1", status: "COMPLETED", amountRands: 465.5 },
    );
  });

  it("accepts the same event wrapped in a data envelope", () => {
    assert.equal(parseStitchWebhook({ data: { id: "pay_9kL1", linkId: "pl_7xQ2", status: "PAID", amount: 46550 } })?.linkId, "pl_7xQ2");
  });

  it("returns null when the event names neither a link nor a reference", () => {
    assert.equal(parseStitchWebhook(null), null);
    assert.equal(parseStitchWebhook("not json"), null);
    assert.equal(parseStitchWebhook({ type: "payment.paid", id: "pay_9kL1", status: "PAID" }), null);
  });
});

describe("createStitchClient", () => {
  const config: StitchConfig = readStitchConfig(FULL_ENV);

  /** Responses are `{ status?, body }` per API call, in order; the token call is answered separately. */
  function fakeFetch(responses: { status?: number; body: unknown }[], tokenStatus = 200) {
    const calls: { url: string; init: RequestInit }[] = [];
    let tokens = 0;
    const impl = async (url: string | URL | Request, init: RequestInit = {}): Promise<Response> => {
      calls.push({ url: String(url), init });
      if (String(url).endsWith("/api/v1/token")) {
        tokens += 1;
        const body = tokenStatus === 200
          ? { success: true, data: { accessToken: `tok-${tokens}` } }
          : { success: false, generalErrors: ["Invalid client credentials"], fieldErrors: {} };
        return new Response(JSON.stringify(body), { status: tokenStatus });
      }
      const next = responses.shift() ?? { body: {} };
      return new Response(JSON.stringify(next.body), { status: next.status ?? 200 });
    };
    return { calls, impl: impl as typeof fetch };
  }

  it("creates a payment link in cents with the payer, reference and expiry", async () => {
    const { calls, impl } = fakeFetch([{ body: link() }]);
    const client = createStitchClient(config, impl);
    const result = await client.createPaymentLink({
      amountRands: 465.5,
      merchantReference: "payment-1",
      payerName: "Thandi Mokoena",
      payerEmail: "buyer@example.com",
      expiresAt: new Date("2026-12-09T13:00:00.000Z"),
    });
    assert.deepEqual(result, { id: "pl_7xQ2", link: "https://express.stitch.money/DjbyqE" });

    assert.equal(calls[0].url, "https://express.stitch.money/api/v1/token");
    assert.deepEqual(JSON.parse(String(calls[0].init.body)), { clientId: FULL_ENV.STITCH_CLIENT_ID, clientSecret: "test-secret", scope: "client_paymentrequest" });

    assert.equal(calls[1].url, "https://express.stitch.money/api/v1/payment-links");
    assert.equal(calls[1].init.method, "POST");
    assert.equal((calls[1].init.headers as Record<string, string>).Authorization, "Bearer tok-1");
    assert.deepEqual(JSON.parse(String(calls[1].init.body)), {
      amount: 46550, merchantReference: "payment-1", payerName: "Thandi Mokoena",
      payerEmailAddress: "buyer@example.com", expiresAt: "2026-12-09T13:00:00.000Z",
    });
  });

  it("reads a link's status, paid amount in rands and reference", async () => {
    const { calls, impl } = fakeFetch([{ body: link({ status: "PAID", paymentId: "pay_9kL1" }) }]);
    const client = createStitchClient(config, impl);
    assert.deepEqual(await client.getPaymentLink("pl_7xQ2"), { status: "COMPLETED", amountRands: 465.5, merchantReference: "payment-1" });
    assert.equal(calls[1].url, "https://express.stitch.money/api/v1/payment-links/pl_7xQ2");
  });

  it("reuses the token, shares one token request between concurrent calls, and times out every call", async () => {
    const { calls, impl } = fakeFetch([{ body: link() }, { body: link() }, { body: link() }]);
    const client = createStitchClient(config, impl);
    await Promise.all([client.getPaymentLink("a"), client.getPaymentLink("b")]);
    await client.getPaymentLink("c");
    assert.equal(calls.filter(c => c.url.endsWith("/api/v1/token")).length, 1);
    for (const call of calls) assert.ok(call.init.signal instanceof AbortSignal, `${call.url} has no timeout`);
  });

  it("fetches a fresh token and retries once when Stitch answers 401", async () => {
    const { calls, impl } = fakeFetch([{ status: 401, body: { success: false } }, { body: link() }]);
    const client = createStitchClient(config, impl);
    assert.equal((await client.getPaymentLink("pl_7xQ2")).status, "PENDING");
    assert.equal(calls.filter(c => c.url.endsWith("/api/v1/token")).length, 2);
    assert.equal((calls.at(-1)!.init.headers as Record<string, string>).Authorization, "Bearer tok-2");
  });

  it("reports Stitch's own words when it refuses a request", async () => {
    const { impl } = fakeFetch([{ status: 400, body: { success: false, generalErrors: [], fieldErrors: { payerName: ["must be between 3 and 40 characters"] } } }]);
    const client = createStitchClient(config, impl);
    await assert.rejects(
      () => client.createPaymentLink({ amountRands: 1, merchantReference: "p", payerName: "Jo", expiresAt: new Date() }),
      /payerName: must be between 3 and 40 characters/,
    );
  });

  it("reports refused credentials clearly", async () => {
    const { impl } = fakeFetch([], 401);
    const client = createStitchClient(config, impl);
    await assert.rejects(() => client.getPaymentLink("pl_7xQ2"), /refused the client ID and secret \(HTTP 401\): Invalid client credentials/);
  });

  it("registers a return address, treating 'already registered' as success", async () => {
    const { calls, impl } = fakeFetch([
      { body: { success: true, data: {} } },
      { status: 400, body: { success: false, generalErrors: ["Redirect URL already exists"], fieldErrors: {} } },
    ]);
    const client = createStitchClient(config, impl);
    await client.registerRedirectUrl("https://weedeliver.online/payment/callback");
    await client.registerRedirectUrl("https://weedeliver.online/payment/callback");
    assert.equal(calls[1].url, "https://express.stitch.money/api/v1/redirect-urls");
    assert.deepEqual(JSON.parse(String(calls[1].init.body)), { redirectUrl: "https://weedeliver.online/payment/callback" });
  });
});
