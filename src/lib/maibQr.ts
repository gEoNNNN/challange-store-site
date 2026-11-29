import { createHash, timingSafeEqual } from "node:crypto";

/**
 * MIA QR API (maib): plată prin cod QR generat dinamic.
 * Documentație: https://docs.maibmerchants.md/mia-qr-api
 *
 * Folosește aceleași credențiale ca checkout-ul (`MAIB_CLIENT_ID` / `MAIB_CLIENT_SECRET`)
 * și același `MAIB_BASE_URL` (implicit sandbox).
 */

const DEFAULT_BASE_URL = "https://sandbox.maibmerchants.md";

interface MaibEnvelope<T> {
  result: T | null;
  ok: boolean;
  errors?: { errorCode?: string; errorMessage?: string; message?: string }[] | null;
}

interface MaibToken {
  accessToken: string;
  expiresIn: number;
  tokenType: string;
}

export class MaibQrError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = "MaibQrError";
  }
}

function qrConfig() {
  const clientId = process.env.MAIB_CLIENT_ID?.trim();
  const clientSecret = process.env.MAIB_CLIENT_SECRET?.trim();
  const baseUrl = (process.env.MAIB_BASE_URL?.trim() || DEFAULT_BASE_URL).replace(/\/+$/, "");
  if (!clientId || !clientSecret) throw new MaibQrError("Credențialele maib lipsesc.", 503);
  return { clientId, clientSecret, baseUrl };
}

let cachedToken: { authorization: string; expiresAt: number } | null = null;

async function readEnvelope<T>(response: Response) {
  const body = (await response.json().catch(() => null)) as MaibEnvelope<T> | null;
  if (!response.ok || !body?.ok || !body.result) {
    const providerMessage =
      body?.errors?.[0]?.errorMessage || body?.errors?.[0]?.message || "Cererea către maib a eșuat.";
    throw new MaibQrError(providerMessage, response.status);
  }
  return body.result;
}

async function authorization(force = false) {
  if (!force && cachedToken && cachedToken.expiresAt > Date.now() + 30_000) return cachedToken.authorization;
  const { clientId, clientSecret, baseUrl } = qrConfig();
  const response = await fetch(`${baseUrl}/v2/auth/token`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ clientId, clientSecret }),
    cache: "no-store",
  });
  const token = await readEnvelope<MaibToken>(response);
  cachedToken = {
    authorization: `${token.tokenType || "Bearer"} ${token.accessToken}`,
    expiresAt: Date.now() + Math.max(0, Number(token.expiresIn) || 0) * 1000,
  };
  return cachedToken.authorization;
}

async function request<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  const { baseUrl } = qrConfig();
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      accept: "application/json",
      ...(init.body ? { "content-type": "application/json" } : {}),
      ...init.headers,
      authorization: await authorization(),
    },
    cache: "no-store",
  });
  if (response.status === 401 && retry) {
    cachedToken = null;
    return request<T>(path, init, false);
  }
  return readEnvelope<T>(response);
}

export interface CreateMaibQrInput {
  orderId: string;
  amount: number;
  description: string;
  callbackUrl: string;
  expiresInMinutes?: number;
}

export interface MaibQrCreated {
  qrId: string;
  url: string;
  expiresAt: string;
}

/** Creează un QR dinamic, cu sumă fixă, valabil `expiresInMinutes` (implicit 15). */
export async function createMaibQr(input: CreateMaibQrInput) {
  const expiresAt = new Date(Date.now() + (input.expiresInMinutes ?? 15) * 60 * 1000).toISOString();
  return request<MaibQrCreated>("/v2/mia/qr", {
    method: "POST",
    body: JSON.stringify({
      type: "Dynamic",
      expiresAt,
      amountType: "Fixed",
      amount: Number(input.amount.toFixed(2)),
      currency: "MDL",
      description: input.description.slice(0, 500),
      orderId: input.orderId,
      callbackUrl: input.callbackUrl,
    }),
  });
}

export interface MaibQrDetails {
  qrId: string;
  orderId?: string | null;
  status: "Active" | "Inactive" | "Expired" | "Paid" | "Cancelled";
  amount?: number;
  currency?: string;
  expiresAt?: string;
}

export async function getMaibQr(qrId: string) {
  return request<MaibQrDetails>(`/v2/mia/qr/${encodeURIComponent(qrId)}`);
}

/**
 * Semnătura webhook-ului MIA QR: valorile din `result`, sortate alfabetic după cheie,
 * unite cu `:`, plus `:<signature key>`, apoi SHA-256 base64.
 */
export function verifyMaibQrSignature(result: Record<string, unknown>, signature: string) {
  const key = process.env.MAIB_SIGNATURE_KEY?.trim();
  if (!key || !signature) return false;
  const values = Object.keys(result)
    .filter((name) => name !== "signature")
    .sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()))
    .map((name) => {
      const value = result[name];
      if (value === null || value === undefined) return "";
      if (name === "amount" || name === "commission") return Number(value).toFixed(2);
      return String(value);
    })
    .filter((value) => value.trim() !== "");
  const expected = createHash("sha256")
    .update(`${values.join(":")}:${key}`, "utf8")
    .digest("base64");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature.trim());
  return a.length === b.length && timingSafeEqual(a, b);
}
