import { randomUUID } from "node:crypto";

/**
 * Trimite comanda confirmată în programul magazinului (WebExportService / eservicii.md),
 * ca să apară la vânzări și să fie pregătită de acolo.
 *
 * Nu atinge stocul și nu scrie nimic în baza noastră: doar un POST către ERP.
 * Aceleași credențiale ca sync-ul de produse.
 */
const SE_URL =
  process.env.ESERVICII_BASE?.trim().replace(/\/$/, "") ||
  "https://eservicii.md/WebExportService/1025600025386/json";
const AUTH = "Basic " + Buffer.from("CGCAPITAL:1;7\\/6#Gv&").toString("base64");

export interface ShopOrderLine {
  productUid: string;
  quantity: number;
  lineNumber: number;
}

export interface ShopOrder {
  id: string;
  code: string;
  customerName: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  comment: string;
  shipping: number;
  total: number;
  items: ShopOrderLine[];
}

// Deduplicare pe proces: ERP-ul primește același Order.Uid (id-ul comenzii),
// ca o eventuală retrimitere de pe altă instanță să poată fi recunoscută.
const sentOrders = new Set<string>();

type SaveFastOrderResponse = {
  ErrorCode?: number;
  ErrorMessage?: string | null;
  Order?: { Code?: string | null } | null;
};

/**
 * DataContractJsonSerializer (.NET) cere datele ca `/Date(ms+offset)/`.
 * Fără `DateValid`, ERP-ul crapă la insert (dată din anul 1) și răspunde
 * 200 cu body gol, fără să salveze comanda.
 */
function toDotNetDate(date: Date) {
  let offset = "+0200";
  try {
    const name = new Intl.DateTimeFormat("en-US", {
      timeZone: "Europe/Chisinau",
      timeZoneName: "shortOffset",
    })
      .formatToParts(date)
      .find((part) => part.type === "timeZoneName")?.value;
    const match = name?.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);
    if (match) offset = `${match[1]}${match[2].padStart(2, "0")}${match[3] ?? "00"}`;
  } catch {
    // Păstrăm +0200 (iarna în Moldova).
  }
  return `/Date(${date.getTime()}${offset})/`;
}

/** ERP-ul preferă telefonul în format internațional; site-ul acceptă și format local. */
function normalizePhone(phone: string) {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("373") && digits.length === 11) return `+${digits}`;
  if (digits.startsWith("0") && digits.length === 9) return `+373${digits.slice(1)}`;
  if (digits.length === 8) return `+373${digits}`;
  return phone;
}

export async function sendOrderToShop(order: ShopOrder): Promise<boolean> {
  if (sentOrders.has(order.id)) return true;

  const phone = normalizePhone(order.phone);
  // ERP-ul respinge (200 cu body gol) comentariile cu linii noi sau prea lungi.
  // Totul pe un rând, sub 160 de caractere; datele complete sunt în câmpurile ERP.
  const comment = [
    `Comandă online ${order.code}`,
    order.customerName,
    phone,
    `${order.address}, ${order.city}`,
    `Total ${order.total.toFixed(2)} MDL`,
    `Livrare ${order.shipping.toFixed(2)} MDL`,
    `Email ${order.email}`,
    ...(order.comment ? [`Notă: ${order.comment}`] : []),
  ]
    .join(" | ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 160);

  const payload = {
    Order: {
      Uid: order.id,
      Comment: comment,
      DateValid: toDotNetDate(new Date()),
      DeliveryAddress: `${order.address}, ${order.city}`,
      PhoneNumber: phone,
      Lines: order.items.map((item) => ({
        AssortimentUid: item.productUid,
        Count: item.quantity,
        LineNumber: item.lineNumber,
        Uid: randomUUID(),
      })),
    },
  };

  try {
    const response = await fetch(`${SE_URL}/SaveFastOrder`, {
      method: "POST",
      headers: {
        Authorization: AUTH,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8_000),
    });

    const text = await response.text();
    let data: SaveFastOrderResponse | null = null;
    try {
      data = JSON.parse(text) as SaveFastOrderResponse;
    } catch {
      // Serviciul poate răspunde XML dacă formatul nu e acceptat.
    }

    if (!response.ok) {
      console.error(`[eservicii] Comanda ${order.code}: HTTP ${response.status} — ${text.slice(0, 300)}`);
      return false;
    }
    if (!text.trim()) {
      // Body gol = ERP-ul a eșuat înainte să salveze (nu e succes).
      console.error(`[eservicii] Comanda ${order.code}: răspuns gol de la ERP, comanda NU a fost salvată.`);
      return false;
    }
    if (typeof data?.ErrorCode === "number" && data.ErrorCode !== 0) {
      console.error(`[eservicii] Comanda ${order.code}: ${data.ErrorCode} — ${data.ErrorMessage ?? "fără mesaj"}`);
      return false;
    }

    sentOrders.add(order.id);
    console.log(
      `[eservicii] Comanda ${order.code} a fost trimisă în magazin` +
        (data?.Order?.Code ? ` (cod ERP ${data.Order.Code})` : ""),
    );
    return true;
  } catch (error) {
    console.error(
      `[eservicii] Comanda ${order.code} nu a putut fi trimisă:`,
      error instanceof Error ? error.message : error,
    );
    return false;
  }
}
