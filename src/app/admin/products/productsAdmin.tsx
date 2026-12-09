"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import {
  BsArrowCounterclockwise, BsBoxSeam, BsCheckCircleFill, BsGrid3X3Gap, BsImage, BsListUl, BsSearch, BsSlashCircle, BsSnow, BsX,
} from "react-icons/bs";
import { PRODUCT_TAGS } from "@/lib/productTags";
import { PRODUCT_CATEGORIES } from "@/lib/productCategories";
import styles from "../admin.module.css";

interface AdminProduct {
  uid: string;
  name: string;
  source_name: string | null;
  brand: string | null;
  category: string | null;
  price: string | number;
  promotion_price: string | number;
  effective_price: string | number;
  depot_stock: string | number;
  show_below_min_price: boolean;
  manually_hidden: boolean;
  image_url: string | null;
  has_image: boolean;
  description_length: number;
  tags: string[] | null;
}

interface SearchImage {
  url: string;
  title: string;
  source: string;
  width: number;
  height: number;
}

const PAGE_SIZE = 40;

/** Trimite tokenul de sesiune în header; cookie-ul httpOnly rămâne sursa principală. */
function authHeaders(token: string): HeadersInit {
  return token ? { authorization: `Bearer ${token}` } : {};
}

export default function AdminProducts() {
  const [authorized, setAuthorized] = useState<boolean | null>(null);
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);
  // Tokenul de sesiune merge și în header, ca fetch-urile să funcționeze peste tot.
  const [token, setToken] = useState("");

  const [items, setItems] = useState<AdminProduct[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<"visible" | "hidden">("visible");
  const [reasons, setReasons] = useState<string[]>([]);
  const [selectedBrands, setSelectedBrands] = useState<string[]>([]);
  const [categoryFilter, setCategoryFilter] = useState("");
  const [categoryUid, setCategoryUid] = useState<string | null>(null);
  const [brandOptions, setBrandOptions] = useState<{ brand: string; count: number }[]>([]);
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [priceFilter, setPriceFilter] = useState<{ min: number | null; max: number | null }>({ min: null, max: null });
  const [loading, setLoading] = useState(false);
  const [view, setView] = useState<"grid" | "list">("grid");

  const [activeUid, setActiveUid] = useState<string | null>(null);
  const [images, setImages] = useState<SearchImage[]>([]);
  const [searching, setSearching] = useState(false);
  const [savingUid, setSavingUid] = useState<string | null>(null);
  const [stockUid, setStockUid] = useState<string | null>(null);
  const [tagUid, setTagUid] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [manualHidden, setManualHidden] = useState(0);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [toast, setToast] = useState<{ text: string; ok: boolean } | null>(null);
  const [testEmail, setTestEmail] = useState("");
  const [testBusy, setTestBusy] = useState(false);
  const [testNotice, setTestNotice] = useState("");

  useEffect(() => {
    fetch("/api/admin/products?limit=1", { credentials: "same-origin" })
      .then((response) => {
        setAuthorized(response.status !== 401);
        // Cookie-ul e httpOnly: nu-l putem citi din JS, deci cerem un token de sesiune.
        if (response.status !== 401) {
          return fetch("/api/admin/session", { method: "POST", credentials: "same-origin" })
            .then((r) => (r.ok ? r.json() : null))
            .then((data) => setToken(data?.session ?? ""))
            .catch(() => {});
        }
      })
      .catch(() => setAuthorized(false));
  }, []);

  const loadProducts = useCallback(async (nextOffset: number, replace: boolean) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(nextOffset) });
      if (query) params.set("search", query);
      if (scope === "hidden") {
        params.set("scope", "hidden");
        if (reasons.length > 0) params.set("reason", reasons.join(","));
      }
      selectedBrands.forEach((brand) => params.append("brand", brand));
      if (categoryFilter) params.set("category", categoryFilter);
      if (priceFilter.min !== null) params.set("minPrice", String(priceFilter.min));
      if (priceFilter.max !== null) params.set("maxPrice", String(priceFilter.max));
      const response = await fetch(`/api/admin/products?${params}`, { headers: authHeaders(token) });
      if (response.status === 401) { setAuthorized(false); return; }
      if (!response.ok) throw new Error("Produsele nu au putut fi încărcate");
      const data = await response.json();
      setItems((prev) => (replace ? data.items : [...prev, ...data.items]));
      setTotal(data.total);
      setManualHidden(Number(data.manualHidden ?? 0));
      if (Array.isArray(data.brands)) setBrandOptions(data.brands);
    } catch {
      setToast({ text: "Nu am putut încărca produsele.", ok: false });
    } finally {
      setLoading(false);
    }
  }, [query, scope, reasons, selectedBrands, priceFilter, token, categoryFilter]);

  useEffect(() => {
    if (authorized) loadProducts(0, true);
  }, [authorized, loadProducts]);

  const active = useMemo(() => items.find((item) => item.uid === activeUid) ?? null, [items, activeUid]);

  async function login(event: React.FormEvent) {
    event.preventDefault();
    setLoggingIn(true);
    setLoginError("");
    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = await response.json();
      if (!response.ok || !data.ok) {
        setLoginError(data.error ?? "Autentificare eșuată.");
        return;
      }
      setAuthorized(true);
      setToken(data.session ?? "");
      setPassword("");
    } catch {
      setLoginError("Autentificare eșuată.");
    } finally {
      setLoggingIn(false);
    }
  }

  async function logout() {
    await fetch("/api/admin/login", { method: "DELETE" });
    setAuthorized(false);
    setToken("");
    setItems([]);
  }

  async function searchImages(product: AdminProduct) {
    setActiveUid(product.uid);
    setSearching(true);
    setImages([]);
    try {
      const response = await fetch(`/api/admin/image-search?q=${encodeURIComponent(product.source_name || product.name)}`, {
        headers: authHeaders(token),
      });
      const data = await response.json();
      if (!response.ok) {
        setToast({ text: data.error ?? "Căutarea a eșuat.", ok: false });
        return;
      }
      setImages(data.images ?? []);
    } catch {
      setToast({ text: "Căutarea a eșuat.", ok: false });
    } finally {
      setSearching(false);
    }
  }

  async function saveImage(product: AdminProduct, imageUrl: string) {
    setSavingUid(product.uid);
    try {
      const response = await fetch("/api/admin/product-image", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders(token) },
        body: JSON.stringify({ uid: product.uid, imageUrl }),
      });
      const data = await response.json();
      if (!response.ok || !data.ok) {
        setToast({ text: data.error ?? "Salvarea a eșuat.", ok: false });
        return;
      }
      setItems((prev) => prev.map((item) => (item.uid === product.uid ? { ...item, image_url: data.imageUrl, has_image: true } : item)));
      setToast({ text: "Imaginea a fost actualizată.", ok: true });
      setActiveUid(null);
    } catch {
      setToast({ text: "Salvarea a eșuat.", ok: false });
    } finally {
      setSavingUid(null);
    }
  }

  async function changeStock(product: AdminProduct, action: "hide" | "show") {
    if (action === "hide" && !window.confirm(`Scoți „${product.name}” din stoc? Rămâne ascuns pe site până îl readuci tu din „Ascunse”.`)) return;
    setStockUid(product.uid);
    try {
      const response = await fetch("/api/admin/product-stock", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders(token) },
        body: JSON.stringify({ uid: product.uid, action }),
      });
      if (response.status === 401) { setAuthorized(false); return; }
      const data = await response.json();
      if (!response.ok || !data.ok) {
        setToast({ text: data.error ?? "Actualizarea stocului a eșuat.", ok: false });
        return;
      }
      setItems((prev) => prev.filter((item) => item.uid !== product.uid));
      setTotal((prev) => Math.max(prev - 1, 0));
      if (activeUid === product.uid) setActiveUid(null);
      setToast({
        text: action === "hide" ? `„${product.name}” a fost scos din stoc.` : `„${product.name}” a fost readus pe site.`,
        ok: true,
      });
    } catch {
      setToast({ text: "Actualizarea stocului a eșuat.", ok: false });
    } finally {
      setStockUid(null);
    }
  }

  async function checkEmailConfig() {
    setTestBusy(true);
    setTestNotice("");
    try {
      const response = await fetch("/api/admin/email-check", { headers: authHeaders(token) });
      if (response.status === 401) { setAuthorized(false); return; }
      const data = await response.json();
      if (!response.ok) {
        setTestNotice(data.error ?? "Verificarea emailului a eșuat.");
        return;
      }
      const senders = (data.senders ?? [])
        .map((sender: { email?: string; active?: boolean }) => `${sender.email ?? "—"}${sender.active ? "" : " (inactiv)"}`)
        .join(", ");
      setTestNotice([
        data.keyPresent ? `Cheie Brevo: setată (${data.keyHint ?? "—"})` : "Cheie Brevo: LIPSEȘTE",
        `Expeditor: ${data.from ?? "—"}`,
        data.account ? `Cont Brevo: ${data.account.email ?? "—"}` : null,
        `Expeditor verificat: ${data.senderFound ? "DA" : "NU"}`,
        senders ? `Expeditoare: ${senders}` : null,
        data.error ? `Eroare: ${data.error}` : null,
      ].filter(Boolean).join(" · "));
    } catch {
      setTestNotice("Verificarea emailului a eșuat.");
    } finally {
      setTestBusy(false);
    }
  }

  async function sendTestNotification() {
    if (!testEmail.trim()) {
      setTestNotice("Introdu un email pentru test.");
      return;
    }
    setTestBusy(true);
    setTestNotice("");
    try {
      const response = await fetch("/api/admin/test-notification", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders(token) },
        body: JSON.stringify({ email: testEmail.trim() }),
      });
      if (response.status === 401) { setAuthorized(false); return; }
      const data = await response.json();
      if (!response.ok) {
        setTestNotice(data.error ?? "Testul nu a putut fi trimis.");
        return;
      }
      setTestNotice(
        data.ok
          ? "Test trimis: email + Telegram."
          : `Trimis parțial. ${(data.failures ?? [])
              .map((failure: { channel?: string; error?: string }) => `${failure.channel}: ${failure.error}`)
              .join(" | ")}`,
      );
    } catch {
      setTestNotice("Testul nu a putut fi trimis.");
    } finally {
      setTestBusy(false);
    }
  }

  async function changeCategory(product: AdminProduct, category: string) {
    if (category === product.category) return;
    setCategoryUid(product.uid);
    try {
      const response = await fetch("/api/admin/product-category", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders(token) },
        body: JSON.stringify({ uid: product.uid, category }),
      });
      if (response.status === 401) { setAuthorized(false); return; }
      const data = await response.json();
      if (!response.ok || !data.ok) {
        setToast({ text: data.error ?? "Categoria nu a putut fi salvată.", ok: false });
        return;
      }
      const movedOut = Boolean(categoryFilter) && data.category !== categoryFilter;
      setItems((prev) => prev
        .map((item) => (item.uid === product.uid ? { ...item, category: data.category, tags: data.tags } : item))
        .filter((item) => !(movedOut && item.uid === product.uid)));
      if (movedOut) setTotal((prev) => Math.max(prev - 1, 0));
      setToast({ text: `Categoria a fost schimbată în „${category}”.`, ok: true });
    } catch {
      setToast({ text: "Categoria nu a putut fi salvată.", ok: false });
    } finally {
      setCategoryUid(null);
    }
  }

  async function toggleTag(product: AdminProduct, tag: string, active: boolean) {
    setTagUid(product.uid);
    try {
      const response = await fetch("/api/admin/product-tags", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders(token) },
        body: JSON.stringify({ uid: product.uid, tag, active }),
      });
      if (response.status === 401) { setAuthorized(false); return; }
      const data = await response.json();
      if (!response.ok || !data.ok) {
        setToast({ text: data.error ?? "Eticheta nu a putut fi salvată.", ok: false });
        return;
      }
      setItems((prev) => prev.map((item) => (item.uid === product.uid ? { ...item, tags: data.tags } : item)));
    } catch {
      setToast({ text: "Eticheta nu a putut fi salvată.", ok: false });
    } finally {
      setTagUid(null);
    }
  }

  function toggleReason(value: string) {
    setReasons((prev) => (prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value]));
  }

  function toggleBrand(brand: string) {
    setSelectedBrands((prev) => (prev.includes(brand) ? prev.filter((item) => item !== brand) : [...prev, brand]));
  }

  function applyPrice() {
    const min = minPrice.trim() === "" ? null : Number(minPrice);
    const max = maxPrice.trim() === "" ? null : Number(maxPrice);
    setPriceFilter({
      min: min !== null && Number.isFinite(min) ? min : null,
      max: max !== null && Number.isFinite(max) ? max : null,
    });
  }

  function clearFilters() {
    setReasons([]);
    setSelectedBrands([]);
    setMinPrice("");
    setMaxPrice("");
    setPriceFilter({ min: null, max: null });
  }

  const filtersActive = reasons.length > 0 || selectedBrands.length > 0 || priceFilter.min !== null || priceFilter.max !== null;

  function hiddenReason(product: AdminProduct) {
    if (product.manually_hidden) return "scos manual din stoc";
    if (Number(product.depot_stock) <= 0) return "stoc 0 în ERP";
    return `preț ${Number(product.effective_price).toFixed(0)} lei, sub pragul de 35 lei`;
  }

  function toggleSelected(uid: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(uid)) next.delete(uid);
      else next.add(uid);
      return next;
    });
  }

  /** Scoaterea din stoc în bloc — pentru reascunderea rapidă a multor produse. */
  async function hideSelected() {
    const uids = [...selected];
    if (uids.length === 0) return;
    if (!window.confirm(`Scoți ${uids.length} produse din stoc? Rămân ascunse până le readuci tu.`)) return;
    setBulkBusy(true);
    try {
      const response = await fetch("/api/admin/product-stock", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders(token) },
        body: JSON.stringify({ uids, action: "hide" }),
      });
      if (response.status === 401) { setAuthorized(false); return; }
      const data = await response.json();
      if (!response.ok || !data.ok) {
        setToast({ text: data.error ?? "Actualizarea stocului a eșuat.", ok: false });
        return;
      }
      setItems((prev) => prev.filter((item) => !selected.has(item.uid)));
      setTotal((prev) => Math.max(prev - Number(data.count ?? uids.length), 0));
      setManualHidden((prev) => prev + Number(data.count ?? uids.length));
      setSelected(new Set());
      setToast({ text: `${data.count ?? uids.length} produse au fost scoase din stoc.`, ok: true });
    } catch {
      setToast({ text: "Actualizarea stocului a eșuat.", ok: false });
    } finally {
      setBulkBusy(false);
    }
  }

  if (authorized === null) {
    return <div className={styles.loading}>Se verifică accesul…</div>;
  }

  if (!authorized) {
    return (
      <div className={styles.loginWrap}>
        <form className={styles.loginCard} onSubmit={login}>
          <h1 className={styles.loginTitle}>Panou administrativ</h1>
          <p className={styles.loginHint}>Introdu parola de administrator.</p>
          <input
            className={styles.loginInput}
            type="password"
            placeholder="Parolă"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoFocus
          />
          {loginError && <p className={styles.loginError}>{loginError}</p>}
          <button className={styles.loginButton} type="submit" disabled={loggingIn}>
            {loggingIn ? "Se verifică…" : "Intră"}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className={styles.wrap}>
      <header className={styles.header}>
        <h1 className={styles.title}>
          <BsBoxSeam size={22} /> Produse
        </h1>
        <div className={styles.headerRight}>
          <span className={styles.total}>
            {total} {scope === "hidden" ? "produse ascunse" : "produse pe site"}
            {manualHidden > 0 && ` · ${manualHidden} scoase manual`}
          </span>
          <button className={styles.logout} onClick={logout}>Ieșire</button>
        </div>
      </header>

      <div className={styles.testPanel}>
        <span className={styles.testTitle}>Test</span>
        <input
          className={styles.testInput}
          type="email"
          placeholder="Email pentru test"
          value={testEmail}
          onChange={(event) => setTestEmail(event.target.value)}
        />
        <button className={styles.testBtn} onClick={sendTestNotification} disabled={testBusy}>
          Trimite test email + Telegram
        </button>
        <button className={styles.testBtn} onClick={checkEmailConfig} disabled={testBusy}>
          Verifică email
        </button>
        <p className={styles.testHint}>
          Trimite doar notificări de test (email + Telegram). Nu creează comandă, nu scade stoc și nu implică plată.
        </p>
        {testNotice && <p className={styles.testNotice}>{testNotice}</p>}
      </div>

      <div className={styles.toolbar}>
        <div className={styles.searchWrap}>
          <BsSearch size={16} className={styles.searchIcon} />
          <input
            className={styles.searchInput}
            placeholder="Caută produs…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") { setQuery(search.trim()); loadProducts(0, true); }
            }}
          />
          {search && (
            <button
              className={styles.clearSearch}
              onClick={() => { setSearch(""); setQuery(""); loadProducts(0, true); }}
              aria-label="Șterge căutarea"
            >
              <BsX size={14} />
            </button>
          )}
        </div>
        <button className={styles.searchBtn} onClick={() => { setQuery(search.trim()); loadProducts(0, true); }}>
          Caută
        </button>
        <select
          className={styles.categorySelect}
          value={categoryFilter}
          onChange={(event) => setCategoryFilter(event.target.value)}
          aria-label="Filtrează după categorie"
        >
          <option value="">Toate categoriile</option>
          {PRODUCT_CATEGORIES.map((category) => (
            <option key={category} value={category}>{category}</option>
          ))}
        </select>
        {scope === "visible" && (
          <>
            <button className={styles.searchBtn} onClick={() => setSelected(new Set(items.map((item) => item.uid)))}>
              Selectează tot ({items.length})
            </button>
            {selected.size > 0 && (
              <button className={styles.logout} onClick={hideSelected} disabled={bulkBusy}>
                {bulkBusy ? "Se procesează…" : `Scoate din stoc (${selected.size})`}
              </button>
            )}
          </>
        )}
        <div className={styles.viewToggle}>
          <button className={`${styles.viewBtn} ${scope === "visible" ? styles.viewBtnActive : ""}`} onClick={() => { setScope("visible"); setReasons([]); }}>
            Pe site
          </button>
          <button className={`${styles.viewBtn} ${scope === "hidden" ? styles.viewBtnActive : ""}`} onClick={() => { setScope("hidden"); setReasons([]); }}>
            Ascunse
          </button>
        </div>
        {scope === "hidden" && (
          <div className={styles.viewToggle}>
            {[
              { id: "stock", label: "Cu stoc" },
              { id: "under", label: "Sub 35 lei" },
              { id: "manual", label: "Scoase manual" },
            ].map((option) => (
              <button
                key={option.id}
                className={`${styles.viewBtn} ${reasons.includes(option.id) ? styles.viewBtnActive : ""}`}
                onClick={() => toggleReason(option.id)}
              >
                {option.label}
              </button>
            ))}
          </div>
        )}
        <div className={styles.filterRow}>
          <input
            className={styles.priceInput}
            placeholder="Preț min"
            inputMode="decimal"
            value={minPrice}
            onChange={(event) => setMinPrice(event.target.value)}
            onKeyDown={(event) => { if (event.key === "Enter") applyPrice(); }}
          />
          <span className={styles.total}>–</span>
          <input
            className={styles.priceInput}
            placeholder="Preț max"
            inputMode="decimal"
            value={maxPrice}
            onChange={(event) => setMaxPrice(event.target.value)}
            onKeyDown={(event) => { if (event.key === "Enter") applyPrice(); }}
          />
          <button className={styles.logout} onClick={applyPrice}>Aplică preț</button>
          {filtersActive && <button className={styles.logout} onClick={clearFilters}>Curăță filtrele</button>}
        </div>
        {brandOptions.length > 0 && (
          <div className={styles.brandBox}>
            {brandOptions.map(({ brand, count }) => (
              <button
                key={brand}
                className={`${styles.brandChip} ${selectedBrands.includes(brand) ? styles.brandChipActive : ""}`}
                onClick={() => toggleBrand(brand)}
              >
                {brand} ({count})
              </button>
            ))}
          </div>
        )}
        <div className={styles.viewToggle}>
          <button className={`${styles.viewBtn} ${view === "grid" ? styles.viewBtnActive : ""}`} onClick={() => setView("grid")} aria-label="Grid">
            <BsGrid3X3Gap size={16} />
          </button>
          <button className={`${styles.viewBtn} ${view === "list" ? styles.viewBtnActive : ""}`} onClick={() => setView("list")} aria-label="Listă">
            <BsListUl size={16} />
          </button>
        </div>
      </div>

      {items.length === 0 && !loading ? (
        <p className={styles.empty}>Niciun produs găsit.</p>
      ) : (
        <div className={view === "grid" ? styles.grid : styles.list}>
          {items.map((product) => (
            <article key={product.uid} className={styles.card}>
              <div className={styles.thumb}>
                {product.has_image || product.image_url ? (
                  <Image src={product.image_url ?? "/img/candypack.png"} alt={product.name} fill sizes="220px" style={{ objectFit: "contain" }} />
                ) : (
                  <span className={styles.noImage}>fără imagine</span>
                )}
              </div>
              <div className={styles.cardBody}>
                <label className={styles.cardMeta} style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                  <input type="checkbox" checked={selected.has(product.uid)} onChange={() => toggleSelected(product.uid)} />
                  selectează
                </label>
                <h2 className={styles.cardName}>{product.name}</h2>
                <p className={styles.cardMeta}>
                  {product.brand || "—"} · {Number(product.effective_price).toFixed(2)} lei · stoc {Number(product.depot_stock).toFixed(0)}
                  {product.category ? ` · ${product.category}` : ""}
                  {scope === "hidden" && ` · ${hiddenReason(product)}`}
                </p>
                <label className={styles.categoryRow}>
                  <span>Categorie</span>
                  <select
                    className={styles.categorySelect}
                    value={product.category ?? ""}
                    onChange={(event) => changeCategory(product, event.target.value)}
                    disabled={categoryUid === product.uid}
                  >
                    {product.category && !(PRODUCT_CATEGORIES as readonly string[]).includes(product.category) && (
                      <option value={product.category}>{product.category}</option>
                    )}
                    {PRODUCT_CATEGORIES.map((category) => (
                      <option key={category} value={category}>{category}</option>
                    ))}
                  </select>
                </label>
                <p className={styles.cardDesc}>
                  {product.description_length > 0 ? `${product.description_length} caractere descriere` : "fără descriere"}
                </p>
                <div className={styles.tagRow}>
                  {PRODUCT_TAGS.map((tag) => {
                    const active = product.tags?.includes(tag.id) ?? false;
                    return (
                      <button
                        key={tag.id}
                        className={`${styles.tagChip} ${active ? styles.tagChipActive : ""}`}
                        onClick={() => toggleTag(product, tag.id, !active)}
                        disabled={tagUid === product.uid}
                        aria-pressed={active}
                      >
                        <BsSnow size={12} /> {tag.label}
                      </button>
                    );
                  })}
                </div>
                <button className={styles.replaceBtn} onClick={() => searchImages(product)} disabled={searching && activeUid === product.uid}>
                  <BsImage size={15} />
                  {activeUid === product.uid && searching ? "Se caută…" : "Schimbă imaginea"}
                </button>
                {scope === "visible" ? (
                  <button className={styles.replaceBtn} onClick={() => changeStock(product, "hide")} disabled={stockUid === product.uid}>
                    <BsSlashCircle size={15} />
                    {stockUid === product.uid ? "Se actualizează…" : "Scoate din stoc"}
                  </button>
                ) : (
                  <button className={styles.replaceBtn} onClick={() => changeStock(product, "show")} disabled={stockUid === product.uid}>
                    <BsArrowCounterclockwise size={15} />
                    {stockUid === product.uid ? "Se actualizează…" : "Readu pe site"}
                  </button>
                )}
              </div>

              {activeUid === product.uid && (
                <div className={styles.picker}>
                  <div className={styles.pickerHead}>
                    <span>Imagini de pe net</span>
                    <button className={styles.pickerClose} onClick={() => { setActiveUid(null); setImages([]); }} aria-label="Închide">
                      <BsX size={15} />
                    </button>
                  </div>
                  {searching && <p className={styles.pickerLoading}>Se caută imagini…</p>}
                  {!searching && images.length === 0 && <p className={styles.pickerLoading}>Nicio imagine găsită.</p>}
                  <div className={styles.pickerGrid}>
                    {images.map((image) => (
                      <button
                        key={image.url}
                        className={styles.pickerItem}
                        onClick={() => saveImage(product, image.url)}
                        disabled={savingUid === product.uid}
                        title={image.title || image.source}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={image.url} alt={image.title || "imagine"} loading="lazy" />
                        {savingUid === product.uid && <span className={styles.saving}>Se salvează…</span>}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      {items.length < total && (
        <button className={styles.loadMore} onClick={() => loadProducts(items.length, false)} disabled={loading}>
          {loading ? "Se încarcă…" : `Încarcă mai multe (${items.length}/${total})`}
        </button>
      )}

      {toast && (
        <div className={`${styles.toast} ${toast.ok ? styles.toastOk : styles.toastErr}`}>
          <BsCheckCircleFill size={16} /> {toast.text}
          <button className={styles.toastClose} onClick={() => setToast(null)} aria-label="Închide"><BsX size={13} /></button>
        </div>
      )}
    </div>
  );
}
