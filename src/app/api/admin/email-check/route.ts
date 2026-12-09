import { NextRequest, NextResponse } from "next/server";
import { isAdminSessionValid } from "@/lib/adminAuth";

export const dynamic = "force-dynamic";

type BrevoAccount = { email?: string; companyName?: string; plan?: { type?: string }[] };
type BrevoSender = { email?: string; active?: boolean };

/** Verifică din serverul de producție cheia Brevo și expeditorul configurat. */
export async function GET(req: NextRequest) {
  if (!isAdminSessionValid(req)) {
    return NextResponse.json({ error: "Neautentificat." }, { status: 401 });
  }

  const key = process.env.BREVO_API_KEY?.trim();
  const from = process.env.ORDER_FROM_EMAIL?.trim();
  const name = process.env.ORDER_FROM_NAME?.trim();
  const result = {
    keyPresent: Boolean(key),
    // Primele/ultimele caractere, ca să compari cheia din producție cu cea locală.
    keyHint: key ? `${key.slice(0, 6)}…${key.slice(-4)}` : null,
    from: from ?? null,
    name: name ?? null,
    account: null as BrevoAccount | null,
    senders: [] as BrevoSender[],
    senderFound: false,
    error: null as string | null,
  };

  if (!key) {
    result.error = "BREVO_API_KEY lipsește din environment.";
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  }

  try {
    const headers = { "api-key": key, accept: "application/json" };
    const [accountRes, sendersRes] = await Promise.all([
      fetch("https://api.brevo.com/v3/account", {
        headers,
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      }),
      fetch("https://api.brevo.com/v3/senders", {
        headers,
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      }),
    ]);

    const accountText = await accountRes.text();
    const sendersText = await sendersRes.text();

    if (!accountRes.ok) {
      result.error = `Brevo account HTTP ${accountRes.status}: ${accountText.slice(0, 200)}`;
    } else {
      try {
        result.account = JSON.parse(accountText) as BrevoAccount;
      } catch {
        result.error = "Răspuns Brevo account invalid.";
      }
    }

    if (!sendersRes.ok) {
      result.error = result.error ?? `Brevo senders HTTP ${sendersRes.status}: ${sendersText.slice(0, 200)}`;
    } else {
      try {
        const parsed = JSON.parse(sendersText) as { senders?: BrevoSender[] };
        result.senders = parsed.senders ?? [];
        result.senderFound = result.senders.some((sender) => sender.email === from && sender.active);
      } catch {
        result.error = result.error ?? "Răspuns Brevo senders invalid.";
      }
    }
  } catch (error) {
    result.error = error instanceof Error ? error.message : "Verificarea Brevo a eșuat.";
  }

  return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
}
