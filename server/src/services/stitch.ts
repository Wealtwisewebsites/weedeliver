import crypto from "crypto";

// ─── Stitch Express (express.stitch.money) payment links ───
// REST API: POST /api/v1/token for a bearer token, POST /api/v1/payment-links to create a hosted
// payment link (amount in cents), GET /api/v1/payment-links/:id for its status. The customer is sent
// to the link with ?redirect_url=<a registered return address>; Stitch sends them back with
// `reference` (our merchantReference) and `payment_id`. A Svix-signed `payment.paid` webhook is the
// source of truth. Credentials starting with "test-" are test mode; payouts go to the bank account
// set up in the Stitch Express dashboard, so no bank details are sent here.

const BASE_URL = "https://express.stitch.money";
const TOKEN_SCOPE = "client_paymentrequest";
const TOKEN_FALLBACK_LIFETIME_MS = 15 * 60 * 1000;
const TOKEN_REFRESH_MARGIN_MS = 60_000;
const HTTP_TIMEOUT_MS = 10_000;
const WEBHOOK_TOLERANCE_SECONDS = 5 * 60;
/** A real Svix signing key is 24+ random bytes; anything shorter is a misconfiguration. */
const MIN_WEBHOOK_KEY_BYTES = 16;
const AMOUNT_TOLERANCE_RANDS = 0.005;
const PAYER_NAME_MIN = 3;
const PAYER_NAME_MAX = 40;
const FALLBACK_PAYER_NAME = "WeeDeliver customer";

export type StitchPaymentStatus = "COMPLETED" | "CANCELLED" | "EXPIRED" | "PENDING" | "UNKNOWN";

export interface StitchConfig {
  clientId: string;
  clientSecret: string;
  webhookSecret: string;
}

export interface StitchPaymentLinkInput {
  amountRands: number;
  /** Our payment id: 1–50 letters, digits, spaces or hyphens (a UUID fits). */
  merchantReference: string;
  payerName: string;
  payerEmail?: string;
  expiresAt: Date;
}

export interface StitchPaymentLink {
  id: string;
  link: string;
}

export interface StitchPaymentResult {
  status: StitchPaymentStatus;
  amountRands: number | null;
  merchantReference: string | null;
}

export interface StitchWebhookEvent extends StitchPaymentResult {
  linkId: string | null;
  paymentId: string | null;
}

export interface StitchWebhookHeaders {
  id: string | undefined;
  timestamp: string | undefined;
  signature: string | undefined;
}

type Env = Record<string, string | undefined>;

export function readStitchConfig(env: Env = process.env): StitchConfig {
  const value = (key: string) => (env[key] || "").trim();
  return {
    clientId: value("STITCH_CLIENT_ID"),
    clientSecret: value("STITCH_CLIENT_SECRET"),
    webhookSecret: value("STITCH_WEBHOOK_SECRET"),
  };
}

/**
 * True when Stitch can take payments end to end: API credentials plus the webhook secret —
 * without it a payer who closes the tab would be charged but never confirmed.
 */
export function isStitchConfigured(config: StitchConfig): boolean {
  return Boolean(config.clientId && config.clientSecret && config.webhookSecret);
}

export function isStitchTestMode(config: StitchConfig): boolean {
  return config.clientId.startsWith("test-");
}

export function toCents(rands: number): number {
  return Math.round(rands * 100);
}

export function amountsMatch(a: number, b: number): boolean {
  return Math.abs(a - b) < AMOUNT_TOLERANCE_RANDS;
}

export function stitchStatusFromLinkStatus(status: string | undefined): StitchPaymentStatus {
  switch (status) {
    case "PAID":
    case "SETTLED": return "COMPLETED";
    case "CANCELLED": return "CANCELLED";
    case "EXPIRED": return "EXPIRED";
    case "PENDING": return "PENDING";
    default: return "UNKNOWN";
  }
}

/** Stitch Express requires a payer name of 3 to 40 characters. */
export function stitchPayerName(firstName: string, lastName: string): string {
  const name = `${firstName} ${lastName}`.replace(/\s+/g, " ").trim();
  if (name.length < PAYER_NAME_MIN) return FALLBACK_PAYER_NAME;
  return name.slice(0, PAYER_NAME_MAX).trim();
}

/** The customer returns to `redirectUrl` (which must be registered with Stitch, without a query string). */
export function buildStitchRedirectUrl(paymentLink: string, redirectUrl: string): string {
  const url = new URL(paymentLink);
  url.searchParams.set("redirect_url", redirectUrl);
  return url.toString();
}

/**
 * Verify a Svix-signed Stitch webhook: HMAC-SHA256 over `${svix-id}.${svix-timestamp}.${rawBody}`,
 * keyed with the base64 part of the `whsec_` secret, compared against each `v1,<sig>` in the header.
 */
export function verifyStitchWebhook(
  rawBody: string,
  headers: StitchWebhookHeaders,
  secret: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): boolean {
  const { id, timestamp, signature } = headers;
  if (!secret || !id || !timestamp || !signature) return false;

  const sentAt = Number(timestamp);
  if (!Number.isFinite(sentAt) || Math.abs(nowSeconds - sentAt) > WEBHOOK_TOLERANCE_SECONDS) return false;

  const key = Buffer.from(secret.startsWith("whsec_") ? secret.slice("whsec_".length) : secret, "base64");
  if (key.length < MIN_WEBHOOK_KEY_BYTES) return false;
  const expected = crypto.createHmac("sha256", key).update(`${id}.${timestamp}.${rawBody}`).digest();

  return signature.split(" ").some(entry => {
    const [version, value] = entry.split(",");
    if (version !== "v1" || !value) return false;
    const given = Buffer.from(value, "base64");
    return given.length === expected.length && crypto.timingSafeEqual(given, expected);
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}

function centsToRands(value: unknown): number | null {
  const cents = Number(value);
  return value !== null && value !== undefined && Number.isFinite(cents) ? cents / 100 : null;
}

/** Extract a `payment.paid` event (flat, or wrapped in `data`); null when it names no link or reference. */
export function parseStitchWebhook(body: unknown): StitchWebhookEvent | null {
  if (!isRecord(body)) return null;
  const event = body.status === undefined && isRecord(body.data) ? body.data : body;
  const linkId = text(event.linkId);
  const merchantReference = text(event.merchantReference);
  if (!linkId && !merchantReference) return null;
  return {
    linkId,
    paymentId: text(event.id),
    merchantReference,
    status: stitchStatusFromLinkStatus(text(event.status) ?? undefined),
    amountRands: centsToRands(event.amount),
  };
}

/** Stitch Express errors arrive as `{ generalErrors: [...], fieldErrors: { field: [...] } }`. */
function describeErrors(body: unknown): string {
  if (!isRecord(body)) return "";
  const words: string[] = [];
  for (const e of Array.isArray(body.generalErrors) ? body.generalErrors : []) if (text(e)) words.push(e as string);
  if (isRecord(body.fieldErrors)) {
    for (const [field, errors] of Object.entries(body.fieldErrors)) {
      for (const e of Array.isArray(errors) ? errors : []) if (text(e)) words.push(`${field}: ${e}`);
    }
  }
  if (words.length === 0 && text(body.message)) words.push(body.message as string);
  return words.join("; ");
}

/** Token lifetime from the JWT's `exp` claim, falling back to 15 minutes. */
function tokenExpiry(token: string): number {
  const payload = token.split(".")[1];
  try {
    const claims: unknown = JSON.parse(Buffer.from(payload ?? "", "base64url").toString("utf8"));
    if (isRecord(claims) && typeof claims.exp === "number" && claims.exp * 1000 > Date.now()) return claims.exp * 1000;
  } catch { /* not a JWT — use the fallback */ }
  return Date.now() + TOKEN_FALLBACK_LIFETIME_MS;
}

export interface StitchClient {
  createPaymentLink(input: StitchPaymentLinkInput): Promise<StitchPaymentLink>;
  getPaymentLink(id: string): Promise<StitchPaymentResult>;
  registerRedirectUrl(url: string): Promise<void>;
}

/** Stitch Express API client with its own cached bearer token. */
export function createStitchClient(config: StitchConfig, fetchImpl: typeof fetch = fetch): StitchClient {
  let token: { value: string; expiresAt: number } | null = null;
  let tokenInFlight: Promise<string> | null = null;

  async function fetchToken(): Promise<string> {
    const res = await fetchImpl(`${BASE_URL}/api/v1/token`, {
      method: "POST",
      signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ clientId: config.clientId, clientSecret: config.clientSecret, scope: TOKEN_SCOPE }),
    });
    const body: unknown = await res.json().catch(() => ({}));
    const value = isRecord(body) && isRecord(body.data) ? text(body.data.accessToken) : null;
    if (!res.ok || !value) {
      const why = describeErrors(body);
      throw new Error(`Stitch Express refused the client ID and secret (HTTP ${res.status})${why ? `: ${why}` : ""}`);
    }
    token = { value, expiresAt: tokenExpiry(value) };
    return value;
  }

  function getToken(renew: boolean): Promise<string> {
    if (!renew && token && Date.now() < token.expiresAt - TOKEN_REFRESH_MARGIN_MS) return Promise.resolve(token.value);
    if (renew) token = null;
    // Concurrent callers (webhook + return-page verify) share one token request.
    tokenInFlight ??= fetchToken().finally(() => { tokenInFlight = null; });
    return tokenInFlight;
  }

  async function call(method: string, path: string, body?: unknown): Promise<{ status: number; body: unknown }> {
    const send = async (bearer: string) => {
      const res = await fetchImpl(`${BASE_URL}${path}`, {
        method,
        signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
        headers: {
          Authorization: `Bearer ${bearer}`,
          Accept: "application/json",
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      return { status: res.status, body: (await res.json().catch(() => ({}))) as unknown };
    };
    const first = await send(await getToken(false));
    // The token ran out between asking and using it: ask once more.
    return first.status === 401 ? send(await getToken(true)) : first;
  }

  function paymentRecord(reply: { status: number; body: unknown }, what: string): Record<string, unknown> {
    const record = isRecord(reply.body) && isRecord(reply.body.data) && isRecord(reply.body.data.payment)
      ? reply.body.data.payment : null;
    if (reply.status < 200 || reply.status >= 300 || !record) {
      const why = describeErrors(reply.body);
      throw new Error(`Stitch Express could not ${what} (HTTP ${reply.status})${why ? `: ${why}` : ""}`);
    }
    return record;
  }

  return {
    async createPaymentLink(input) {
      const reply = await call("POST", "/api/v1/payment-links", {
        amount: toCents(input.amountRands),
        merchantReference: input.merchantReference,
        payerName: input.payerName,
        ...(input.payerEmail ? { payerEmailAddress: input.payerEmail } : {}),
        expiresAt: input.expiresAt.toISOString(),
      });
      const record = paymentRecord(reply, "create the payment link");
      const id = text(record.id);
      const link = text(record.link);
      if (!id || !link) throw new Error("Stitch Express did not return a payment link");
      return { id, link };
    },

    async getPaymentLink(id) {
      const record = paymentRecord(await call("GET", `/api/v1/payment-links/${encodeURIComponent(id)}`), "read the payment link");
      return {
        status: stitchStatusFromLinkStatus(text(record.status) ?? undefined),
        amountRands: centsToRands(record.amount),
        merchantReference: text(record.merchantReference),
      };
    },

    async registerRedirectUrl(url) {
      const reply = await call("POST", "/api/v1/redirect-urls", { redirectUrl: url });
      if (reply.status >= 200 && reply.status < 300) return;
      const why = describeErrors(reply.body);
      if (/already/i.test(why)) return;
      throw new Error(`Stitch Express could not register the return address (HTTP ${reply.status})${why ? `: ${why}` : ""}`);
    },
  };
}
