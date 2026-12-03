"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { BsArrowClockwise, BsGraphUp } from "react-icons/bs";
import styles from "../admin.module.css";

interface Analytics {
  erp: { total: number; inStock: number; newInErp: number; notInDb: number; removedFromErp: number };
  site: {
    total: number;
    visible: number;
    newInWindow: number;
    hiddenManual: number;
    hiddenByStock: number;
    hiddenByPrice: number;
    missingDescriptions: number;
    missingImages: number;
  };
  sync: { cacheAgeSeconds: number | null; cursor: number; lastUpdate: string | null };
  days: number;
  missingTotal: number;
  newProducts: {
    uid: string; name: string; firstSeen: string; createdInErp: string | null;
    erpRemain: number; price: number; stock: number; inDb: boolean; hidden: boolean; onSite: boolean;
  }[];
  missingFromSite: { uid: string; name: string; erpRemain: number; price: number; stock: number; reason: string }[];
}

const cardStyle: React.CSSProperties = {
  background: "#fff",
  border: "1px solid #e5eae7",
  borderRadius: 14,
  padding: "14px 16px",
  minWidth: 150,
  flex: "1 1 150px",
};
const labelStyle: React.CSSProperties = { color: "#6b7280", fontSize: 13, margin: 0 };
const valueStyle: React.CSSProperties = { fontSize: 24, fontWeight: 700, margin: "4px 0 0" };
const thStyle: React.CSSProperties = { textAlign: "left", padding: "8px 10px", fontSize: 13, color: "#6b7280", borderBottom: "1px solid #e5eae7" };
const tdStyle: React.CSSProperties = { padding: "8px 10px", fontSize: 13, borderBottom: "1px solid #f1f4f2" };

function Stat({ label, value, hint }: { label: string; value: number | string; hint?: string }) {
  return (
    <div style={cardStyle}>
      <p style={labelStyle}>{label}</p>
      <p style={valueStyle}>{value}</p>
      {hint && <p style={{ ...labelStyle, fontSize: 12 }}>{hint}</p>}
    </div>
  );
}

export default function AdminAnalytics() {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<Analytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/analytics?days=${days}`, { cache: "no-store" });
      if (response.status === 401) {
        setError("Sesiune expirată. Intră din nou din pagina Produse.");
        return;
      }
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error ?? "Statisticile nu au putut fi încărcate.");
        return;
      }
      setData(payload as Analytics);
    } catch {
      setError("Statisticile nu au putut fi încărcate.");
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => { load(); }, [load]);

  const cacheAge = data?.sync.cacheAgeSeconds;
  const cacheText = cacheAge === null || cacheAge === undefined
    ? "—"
    : cacheAge < 90 ? `${Math.round(cacheAge)} sec` : `${Math.round(cacheAge / 60)} min`;

  return (
    <div className={styles.wrap}>
      <header className={styles.header}>
        <h1 className={styles.title}>
          <BsGraphUp size={22} /> Analitics
        </h1>
        <div className={styles.headerRight}>
          <button className={styles.logout} onClick={() => load()} disabled={loading}>
            <BsArrowClockwise size={14} /> {loading ? "Se încarcă…" : "Reîncarcă"}
          </button>
        </div>
      </header>

      <div className={styles.toolbar}>
        <div className={styles.viewToggle}>
          {[7, 30, 90].map((option) => (
            <button
              key={option}
              className={`${styles.viewBtn} ${days === option ? styles.viewBtnActive : ""}`}
              onClick={() => setDays(option)}
            >
              {option} zile
            </button>
          ))}
        </div>
        <span className={styles.total}>
          ERP actualizat acum {cacheText} · cursor {data?.sync.cursor ?? 0}
          {data?.sync.lastUpdate ? ` · ultimul sync ${new Date(data.sync.lastUpdate).toLocaleString("ro-MD")}` : ""}
        </span>
      </div>

      {error && <p className={styles.empty}>{error} <Link href="/admin/products">Mergi la Produse</Link></p>}

      {data && (
        <>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 18 }}>
            <Stat label="Produse în ERP" value={data.erp.total} hint={`${data.erp.inStock} cu stoc în program`} />
            <Stat label="Pe site" value={data.site.visible} hint="vizibile acum" />
            <Stat label="Scoase manual" value={data.site.hiddenManual} hint="ascunse de admin" />
            <Stat label="În ERP, nu pe site" value={data.missingTotal} hint="cu stoc în program" />
            <Stat label={`Noi în ${data.days} zile`} value={data.site.newInWindow} hint="intrate în baza noastră" />
            <Stat label="Fără descriere" value={data.site.missingDescriptions} />
            <Stat label="Fără imagine" value={data.site.missingImages} />
            <Stat label="În DB, nu în ERP" value={data.erp.removedFromErp} hint="scoase din programă" />
          </div>

          <h2 className={styles.cardName} style={{ margin: "18px 0 8px" }}>
            Produse noi în baza noastră (ultimele {data.days} zile)
          </h2>
          <p style={{ ...labelStyle, marginTop: -4, marginBottom: 10 }}>
            Data primei apariții în DB, nu data din ERP. În ERP apar {data.erp.newInErp} produse create în aceeași perioadă.
          </p>
          {data.newProducts.length === 0 ? (
            <p className={styles.empty}>
              Niciun produs nou în baza noastră în ultimele {data.days} zile. De acum înainte, fiecare produs
              care intră în DB primește data primei apariții și apare aici.
            </p>
          ) : (
            <div style={{ overflowX: "auto", background: "#fff", border: "1px solid #e5eae7", borderRadius: 14 }}>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr>
                    <th style={thStyle}>Prima apariție</th>
                    <th style={thStyle}>Produs</th>
                    <th style={thStyle}>Creat în ERP</th>
                    <th style={thStyle}>Stoc ERP</th>
                    <th style={thStyle}>Preț</th>
                    <th style={thStyle}>Stoc site</th>
                    <th style={thStyle}>Stare</th>
                  </tr>
                </thead>
                <tbody>
                  {data.newProducts.map((product) => (
                    <tr key={product.uid}>
                      <td style={tdStyle}>{new Date(product.firstSeen).toLocaleDateString("ro-MD")}</td>
                      <td style={tdStyle}>{product.name}</td>
                      <td style={tdStyle}>{product.createdInErp ? new Date(product.createdInErp).toLocaleDateString("ro-MD") : "—"}</td>
                      <td style={tdStyle}>{product.erpRemain}</td>
                      <td style={tdStyle}>{product.price.toFixed(2)}</td>
                      <td style={tdStyle}>{product.stock}</td>
                      <td style={{ ...tdStyle, color: product.onSite ? "#01934a" : "#b45309", fontWeight: 600 }}>
                        {product.onSite ? "pe site" : product.hidden ? "scos manual" : "ascuns (stoc/preț)"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <h2 className={styles.cardName} style={{ margin: "22px 0 8px" }}>
            În ERP cu stoc, dar nu pe site
          </h2>
          {data.missingFromSite.length === 0 ? (
            <p className={styles.empty}>Toate produsele cu stoc din ERP sunt pe site.</p>
          ) : (
            <div style={{ overflowX: "auto", background: "#fff", border: "1px solid #e5eae7", borderRadius: 14 }}>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr>
                    <th style={thStyle}>Produs</th>
                    <th style={thStyle}>Stoc ERP</th>
                    <th style={thStyle}>Stoc site</th>
                    <th style={thStyle}>Preț</th>
                    <th style={thStyle}>Motiv</th>
                  </tr>
                </thead>
                <tbody>
                  {data.missingFromSite.map((product) => (
                    <tr key={product.uid}>
                      <td style={tdStyle}>{product.name}</td>
                      <td style={tdStyle}>{product.erpRemain}</td>
                      <td style={tdStyle}>{product.stock}</td>
                      <td style={tdStyle}>{product.price.toFixed(2)}</td>
                      <td style={tdStyle}>{product.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
