"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import Image from "next/image";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  BsSearch, BsHeart, BsHeartFill, BsStarFill, BsStar,
  BsChevronDown, BsChevronUp, BsX, BsCart3, BsGrid3X3Gap,
  BsListUl, BsSliders, BsFunnel, BsCheckCircleFill, BsSnow,
} from "react-icons/bs";
import { useCart } from "../context/CartContext";
import { useFavorites } from "../context/FavoritesContext";
import { CATEGORIES, Product } from "./productsData";
import { COUNTRY_FILTERS } from "../../lib/productCountry";
import { useTranslations } from "../context/LanguageContext";
import Footer from "../components/Footer";
import styles from "./page.module.css";

// Pragul de 35 MDL nu se mai pune în client: serverul exclude produsele sub 35 MDL
// și le lasă să apară doar pe cele aprobate din admin. Altfel, un produs aprobat
// rămânea ascuns de filtrul implicit de preț.
const PRICE_MIN = 0;
const PRICE_MAX_DEFAULT = 4000;

const PRICE_MAX = PRICE_MAX_DEFAULT;
const PAGE_SIZE = 16;

interface ProductsResponse {
  items: Product[];
  total: number;
  hasMore: boolean;
}

interface BrandFacet {
  brand: string;
  count: number;
}

function StarRating({ rating }: { rating: number }) {
  return (
    <span className={styles.stars}>
      {[1, 2, 3, 4, 5].map((s) => (
        <span key={s} className={rating >= s ? styles.starFilled : styles.starEmpty}>
          {rating >= s ? <BsStarFill size={11} /> : <BsStar size={11} />}
        </span>
      ))}
    </span>
  );
}

function FilterSection({
  title, children, id, collapsed, toggle,
}: {
  title: string; children: React.ReactNode; id: string;
  collapsed: boolean; toggle: (id: string) => void;
}) {
  const bodyId = `filter-${id}`;

  return (
    <div className={`${styles.filterSection} ${!collapsed ? styles.filterSectionOpen : ""}`}>
      <button
        type="button"
        className={styles.filterHeader}
        onClick={() => toggle(id)}
        aria-expanded={!collapsed}
        aria-controls={bodyId}
      >
        <span>{title}</span>
        <span className={styles.filterChevron}>
          {collapsed ? <BsChevronDown size={13} /> : <BsChevronUp size={13} />}
        </span>
      </button>
      {!collapsed && <div id={bodyId} className={styles.filterBody}>{children}</div>}
    </div>
  );
}

export default function ProduseePage() {
  const t = useTranslations();
  const { addToCart } = useCart();
  const { toggleFavorite, isFavorite } = useFavorites();

  const SORT_OPTIONS = [
    { value: "featured",   label: t.productsPage.sortFeatured },
    { value: "price-asc",  label: t.productsPage.sortPriceAsc },
    { value: "price-desc", label: t.productsPage.sortPriceDesc },
    { value: "rating",     label: t.productsPage.sortRating },
    { value: "new",        label: t.productsPage.sortNew },
  ];

  const COUNTRY_OPTIONS = [
    { id: "", label: t.productsPage.countryAll },
    { id: "US", label: t.productsPage.countryUS },
    { id: "JP", label: t.productsPage.countryJP },
    { id: "EU", label: t.productsPage.countryEU },
    { id: "KR", label: t.productsPage.countryKR },
    { id: "CN", label: t.productsPage.countryCN },
    { id: "OTHER", label: t.productsPage.countryOther },
  ];

  const [search, setSearch]           = useState("");
  const [sortBy, setSortBy]           = useState("featured");
  const [viewMode, setViewMode]       = useState<"grid" | "list">("grid");
  const [collapsed, setCollapsed]     = useState<string[]>(["cat", "brand", "price"]);
  // Pe mobil filtrul pornește ÎNCHIS (altfel panoul acoperă produsele la intrare).
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeCategory, setActiveCategory] = useState("Toate");
  const [xmasOnly, setXmasOnly] = useState(false);
  const [countryFilter, setCountryFilter] = useState("");

  const [selCategories, setSelCategories] = useState<string[]>([]);
  const [selBrands, setSelBrands]         = useState<string[]>([]);
  const [priceRange, setPriceRange]       = useState<[number, number]>([PRICE_MIN, PRICE_MAX]);
  const [minInput, setMinInput]           = useState(String(PRICE_MIN));
  const [maxInput, setMaxInput]           = useState(String(PRICE_MAX));
  const loadMoreRef = useRef<HTMLDivElement>(null);

  // Pe desktop filtrele sunt deschise din start; pe mobil rămân închise.
  useEffect(() => {
    const media = window.matchMedia("(min-width: 961px)");
    const sync = () => setSidebarOpen(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  // Filtrele pot veni din link (cardurile din hero: /produse?category=Băuturi).
  /* eslint-disable react-hooks/set-state-in-effect -- sincronizare inițială din URL */
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const categories = params.getAll("category").filter(Boolean);
    const brands = params.getAll("brand").filter(Boolean);
    const term = params.get("search");
    const country = params.get("country")?.toUpperCase() ?? "";
    if (categories.length > 0) setSelCategories(categories);
    if (brands.length > 0) setSelBrands(brands);
    if (term) setSearch(term);
    if (COUNTRY_FILTERS.some((entry) => entry === country)) setCountryFilter(country);
    // Cardul „Vezi colecția de Crăciun" din hero: /produse?tag=craciun
    if (params.get("tag") === "craciun") {
      setXmasOnly(true);
      setActiveCategory("Toate");
      setSelCategories([]);
    }
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  const [allProducts, setAllProducts] = useState<Product[]>([]);  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [total, setTotal] = useState(0);
  const [availableBrands, setAvailableBrands] = useState<BrandFacet[]>([]);

  useEffect(() => {
    fetch("/api/products?facets=brands")
      .then((response) => response.ok ? response.json() : { brands: [] })
      .then((data: { brands: BrandFacet[] }) => setAvailableBrands(data.brands))
      .catch(() => setAvailableBrands([]));
  }, []);

  const loadProducts = useCallback(async (offset: number, append: boolean, signal?: AbortSignal) => {
    if (append) setLoadingMore(true);
    else setLoading(true);
    const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(offset), sort: sortBy });
    if (search.trim()) params.set("search", search.trim());
    selBrands.forEach((brand) => params.append("brand", brand));
    const categories = new Set(selCategories);
    if (activeCategory !== "Toate") categories.add(activeCategory);
    categories.forEach((category) => params.append("category", category));
    if (xmasOnly) params.set("tag", "craciun");
    if (countryFilter) params.set("country", countryFilter);
    params.set("minPrice", String(priceRange[0]));
    if (priceRange[1] < PRICE_MAX) params.set("maxPrice", String(priceRange[1]));

    try {
      const response = await fetch(`/api/products?${params}`, { signal });
      if (!response.ok) throw new Error("Produsele nu au putut fi încărcate");
      const data = await response.json() as ProductsResponse;
      setAllProducts((current) => append ? [...current, ...data.items] : data.items);
      setTotal(data.total);
      setHasMore(data.hasMore);
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      if (!append) setAllProducts([]);
      setHasMore(false);
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  }, [activeCategory, priceRange, search, selBrands, selCategories, sortBy, xmasOnly, countryFilter]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => loadProducts(0, false, controller.signal), search ? 300 : 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [loadProducts, search]);

  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = (name: string) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast(name);
    toastTimer.current = setTimeout(() => setToast(null), 2500);
  };

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  const toggleCollapse = (id: string) =>
    setCollapsed((p) => p.includes(id) ? p.filter((x) => x !== id) : [...p, id]);

  const toggleArr = (arr: string[], val: string, set: (v: string[]) => void) =>
    set(arr.includes(val) ? arr.filter((x) => x !== val) : [...arr, val]);

  /* ── Active filter chips ── */
  const countryLabel = COUNTRY_OPTIONS.find((option) => option.id === countryFilter)?.label;
  const chips: { label: string; clear: () => void }[] = [
    ...(countryFilter && countryLabel ? [{ label: countryLabel, clear: () => setCountryFilter("") }] : []),
    ...(xmasOnly ? [{ label: t.productsPage.categoryChristmas, clear: () => setXmasOnly(false) }] : []),
    ...selCategories.map((c) => ({ label: c, clear: () => setSelCategories((p) => p.filter((x) => x !== c)) })),
    ...selBrands.map((b)     => ({ label: b, clear: () => setSelBrands((p)     => p.filter((x) => x !== b)) })),
    ...(priceRange[0] !== PRICE_MIN || priceRange[1] !== PRICE_MAX
      ? [{ label: `${priceRange[0]}–${priceRange[1]} MDL`, clear: () => applyPrice(PRICE_MIN, PRICE_MAX) }]
      : []),
  ];

  const clearAll = () => {
    setSelCategories([]); setSelBrands([]);
    applyPrice(PRICE_MIN, PRICE_MAX);
    setActiveCategory("Toate"); setSearch("");
    setXmasOnly(false);
    setCountryFilter("");
  };

  /** Aplică prețul introdus manual, cu limite 35–4000 MDL. */
  function applyPrice(min: number, max: number) {
    const clamp = (v: number) => Math.min(PRICE_MAX, Math.max(PRICE_MIN, Number.isFinite(v) ? Math.round(v) : PRICE_MIN));
    let low = clamp(min);
    let high = clamp(max);
    if (low > high) [low, high] = [high, low];
    setPriceRange([low, high]);
    setMinInput(String(low));
    setMaxInput(String(high));
  }

  const handleAddToCart = (product: Product) => {
    addToCart(product);
    showToast(product.name);
  };

  /* ── Filtered & sorted products ── */
  const filtered = allProducts;
  const displayed = filtered;

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore && !loading && !loadingMore) {
          loadProducts(allProducts.length, true);
        }
      },
      { rootMargin: "200px" }
    );
    if (loadMoreRef.current) observer.observe(loadMoreRef.current);
    return () => observer.disconnect();
  }, [allProducts.length, hasMore, loadProducts, loading, loadingMore]);

  return (
    <>
      <div className={styles.page}>
      {/* ── Hero ── */}
      <div className={styles.heroBar}>
        <div className={styles.heroBarInner}>

          {/* Left column */}
          <div className={styles.heroLeft}>
            <motion.nav className={styles.breadcrumb} aria-label="Breadcrumb"
              initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
              <Link href="/">{t.productsPage.breadcrumbHome}</Link>
              <span>/</span>
              <span>{t.productsPage.breadcrumbProducts}</span>
            </motion.nav>

            <motion.div className={styles.heroPillRow}
              initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.06 }}>
              <span className={styles.heroPill}><BsCheckCircleFill size={11} /> 100% Original</span>
              <span className={styles.heroPill}>🌍 12 țări</span>
              <span className={styles.heroPill}>⭐ 4.9</span>
            </motion.div>

            <motion.h1 className={styles.pageTitle}
              initial={{ opacity: 0, y: 22 }} animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1], delay: 0.1 }}>
              {t.productsPage.pageTitle}
            </motion.h1>

            <motion.p className={styles.pageSubtitle}
              initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.18 }}>
              {t.productsPage.pageSubtitle.replace("{count}", String(total))}
            </motion.p>

            <motion.div className={styles.heroSearchWrap}
              initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.26 }}>
              <BsSearch className={styles.heroSearchIcon} size={17} />
              <input
                className={styles.heroSearchInput}
                placeholder={t.productsPage.searchPlaceholder}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {search && (
                <button className={styles.heroSearchClear} onClick={() => setSearch("")}>
                  <BsX size={18} />
                </button>
              )}
            </motion.div>
          </div>

          {/* Right column — bento photo grid */}
          <motion.div className={styles.heroBento}
            initial={{ opacity: 0, x: 36 }} animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1], delay: 0.18 }}>
            <div className={styles.heroBentoMain}>
              <Image src="/img/photo1.jpg" alt="Challenge Store" fill
                sizes="(max-width:900px) 100vw, 40vw" style={{ objectFit: "cover" }} priority />
              <div className={styles.heroBentoMainOverlay}>
                <span className={styles.heroBentoLabel}>Challenge Store</span>
                <span className={styles.heroBentoCity}>Chișinău, Moldova</span>
              </div>
            </div>
            <div className={styles.heroBentoSide}>
              <div className={styles.heroBentoSmall}>
                <Image src="/img/magazin-balti.jpg" alt="Challenge Store Bălți" fill
                  sizes="(max-width:900px) 50vw, 20vw" style={{ objectFit: "cover" }} />
                <span className={styles.heroBentoTag}>🚀 1000+ produse</span>
              </div>
              <div className={styles.heroBentoSmall}>
                <Image src="/img/magazin-centru.jpg" alt="Challenge Store Centru" fill
                  sizes="(max-width:900px) 50vw, 20vw" style={{ objectFit: "cover" }} />
                <span className={styles.heroBentoTag}>🌍 12 țări</span>
              </div>
            </div>
          </motion.div>

        </div>
      </div>

      {/* ── Category tabs ── */}
      <div className={styles.catBar}>
        <div className={styles.catBarInner}>
          {[
            { key: "Toate", label: t.productsPage.categoryAll },
            { key: "xmas", label: t.productsPage.categoryChristmas },
            ...CATEGORIES.map((c) => ({ key: c, label: c })),
          ].map(({ key, label }) => {
            const xmasTab = key === "xmas";
            const active = xmasTab ? xmasOnly : activeCategory === key;
            return (
              <button
                key={key}
                className={`${styles.catTab} ${xmasTab ? styles.catTabXmas : ""} ${active ? styles.catTabActive : ""}`}
                onClick={() => {
                  if (xmasTab) {
                    setXmasOnly(true);
                    setActiveCategory("Toate");
                  } else {
                    setActiveCategory(key);
                    setXmasOnly(false);
                  }
                }}
              >
                {xmasTab ? <><BsSnow size={15} /> {label}</> : label}
              </button>
            );
          })}
        </div>
        <div className={styles.countryBarInner}>
          {COUNTRY_OPTIONS.map(({ id, label }) => (
            <button
              key={id || "all"}
              className={`${styles.countryTab} ${countryFilter === id ? styles.countryTabActive : ""}`}
              onClick={() => setCountryFilter(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* ── Main layout ── */}
      <div className={`${styles.layout} ${!sidebarOpen ? styles.layoutNoSidebar : ""}`}>

        {/* SIDEBAR */}
        <aside className={`${styles.sidebar} ${!sidebarOpen ? styles.sidebarHidden : ""}`}>
          <div className={styles.sidebarHeader}>
            <span className={styles.filterIcon}><BsSliders size={16} /></span>
            <span className={styles.filterIntro}>
              <span className={styles.sidebarTitle}>{t.productsPage.filtersSidebarTitle}</span>
              <span className={styles.sidebarSubtitle}>Alege exact ce îți place</span>
            </span>
            {chips.length > 0 && (
              <button type="button" className={styles.clearAll} onClick={clearAll}>{t.productsPage.clearAll}</button>
            )}
          </div>

          <FilterSection title={t.productsPage.filterCategory} id="cat" collapsed={collapsed.includes("cat")} toggle={toggleCollapse}>
            {CATEGORIES.map((c) => (
              <label key={c} className={styles.checkRow}>
                <input type="checkbox" checked={selCategories.includes(c)}
                  onChange={() => toggleArr(selCategories, c, setSelCategories)} />
                <span>{c}</span>
              </label>
            ))}
          </FilterSection>

          <FilterSection title={t.productsPage.filterBrand} id="brand" collapsed={collapsed.includes("brand")} toggle={toggleCollapse}>
            {availableBrands.map(({ brand, count }) => (
              <label key={brand} className={styles.checkRow}>
                <input type="checkbox" checked={selBrands.includes(brand)}
                  onChange={() => toggleArr(selBrands, brand, setSelBrands)} />
                <span>{brand} ({count})</span>
              </label>
            ))}
          </FilterSection>

          <FilterSection title={t.productsPage.filterPrice} id="price" collapsed={collapsed.includes("price")} toggle={toggleCollapse}>
            <div className={styles.priceInputs}>
              <label className={styles.priceField}>
                <span>{t.productsPage.priceFrom}</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={PRICE_MIN}
                  max={PRICE_MAX}
                  value={minInput}
                  onChange={(e) => setMinInput(e.target.value)}
                  onBlur={() => applyPrice(Number(minInput), Number(maxInput))}
                  onKeyDown={(e) => { if (e.key === "Enter") applyPrice(Number(minInput), Number(maxInput)); }}
                />
              </label>
              <label className={styles.priceField}>
                <span>{t.productsPage.priceTo}</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={PRICE_MIN}
                  max={PRICE_MAX}
                  value={maxInput}
                  onChange={(e) => setMaxInput(e.target.value)}
                  onBlur={() => applyPrice(Number(minInput), Number(maxInput))}
                  onKeyDown={(e) => { if (e.key === "Enter") applyPrice(Number(minInput), Number(maxInput)); }}
                />
              </label>
            </div>
            <button
              type="button"
              className={styles.priceApply}
              onClick={() => applyPrice(Number(minInput), Number(maxInput))}
            >
              {t.productsPage.priceApply}
            </button>
            <p className={styles.priceHint}>{PRICE_MIN} – {PRICE_MAX} MDL</p>
          </FilterSection>
        </aside>

        {/* MAIN */}
        <main className={styles.main}>

          {/* Toolbar */}
          <div className={styles.toolbar}>
            <button
              className={`${styles.filterToggleBtn} ${sidebarOpen ? styles.filterToggleBtnActive : ""}`}
              onClick={() => setSidebarOpen(!sidebarOpen)}
            >
              <BsSliders size={15} />
              <span>{t.productsPage.filtersSidebarTitle}{chips.length > 0 ? ` (${chips.length})` : ""}</span>
            </button>
            <div className={styles.searchWrap}>
              <BsSearch className={styles.searchIcon} size={16} />
              <input
                className={styles.searchInput}
                placeholder={t.productsPage.searchPlaceholder}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className={styles.toolbarRight}>
              <span className={styles.countLabel}>{total} produse</span>
              <div className={styles.sortWrap}>
                <BsFunnel size={14} />
                <select className={styles.sortSelect} value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}>
                  {SORT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </div>
              <div className={styles.viewToggle}>
                <button className={`${styles.viewBtn} ${viewMode === "grid" ? styles.viewBtnActive : ""}`}
                  onClick={() => setViewMode("grid")} aria-label="Grid"><BsGrid3X3Gap size={17} /></button>
                <button className={`${styles.viewBtn} ${viewMode === "list" ? styles.viewBtnActive : ""}`}
                  onClick={() => setViewMode("list")} aria-label="List"><BsListUl size={17} /></button>
              </div>
            </div>
          </div>

          {/* Active chips */}
          {chips.length > 0 && (
            <div className={styles.chips}>
              {chips.map((chip, i) => (
                <button key={i} className={styles.chip} onClick={chip.clear}>
                  {chip.label} <BsX size={14} />
                </button>
              ))}
              <button className={styles.chipClear} onClick={clearAll}>{t.productsPage.clearAll}</button>
            </div>
          )}

          {/* Product grid/list */}
          {loading ? (
            <div className={styles.empty}>
              <div className={styles.spinner} />
              <p style={{ marginTop: 16 }}>Se încarcă produsele…</p>
            </div>
          ) : displayed.length === 0 ? (
            <div className={styles.empty}>
              <span className={styles.emptyIcon}><BsSearch size={40} /></span>
              <p>Nu am găsit produse pentru filtrele selectate.</p>
              <button className={styles.clearAll} onClick={clearAll}>{t.productsPage.clearAll}</button>
            </div>
          ) : (
            <>
              <div className={viewMode === "grid" ? styles.grid : styles.listView}>
                {displayed.map((p: Product, i: number) => (
                  <ProductCard key={p.uid ?? p.id} index={i} product={p}
                    isFav={isFavorite(p.id)}
                    onFav={() => toggleFavorite(p.id)}
                    onAddToCart={() => handleAddToCart(p)}
                    viewMode={viewMode} />
                ))}
              </div>
              {/* Infinite scroll sentinel */}
              <div ref={loadMoreRef} style={{ height: "20px", margin: "20px 0" }} />
              {loadingMore && (
                <div className={styles.loading}>
                  <div className={styles.spinner} />
                  <span>Se încarcă mai multe produse...</span>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* Toast notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            className={styles.toast}
            initial={{ opacity: 0, y: 32 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 32 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          >
            <BsCheckCircleFill size={18} />
            <span>
              <strong>{toast.length > 28 ? toast.slice(0, 28) + "…" : toast}</strong> adăugat în coș!
            </span>
          </motion.div>
        )}
      </AnimatePresence>
      </div>
      <Footer />
    </>
  );
}

function ProductCard({ product: p, isFav, onFav, onAddToCart, viewMode, index }: {
  product: Product; isFav: boolean; onFav: () => void;
  onAddToCart: () => void; viewMode: "grid" | "list"; index: number;
}) {
  const t = useTranslations();
  const discount = p.originalPrice
    ? Math.round((1 - p.price / p.originalPrice) * 100) : null;
  const isXmas = p.tags?.includes("craciun") ?? false;

  return (
    <motion.div
      className={`${viewMode === "grid" ? styles.card : styles.cardList} ${isXmas ? styles.cardXmas : ""}`}
      initial={{ opacity: 0, y: 26 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.42, delay: (index % 8) * 0.06, ease: [0.22, 1, 0.36, 1] }}
      whileHover={{ y: -6 }}
    >
      <Link href={`/produse/${p.uid ?? p.id}`} className={styles.cardImgWrap}>
        {discount && <span className={styles.discountBadge}>-{discount}%</span>}
        {p.isNew && <span className={styles.newBadge}>NOU</span>}
        <Image src={p.img} alt={p.name} fill
          sizes="(max-width: 480px) 100vw, (max-width: 768px) 50vw, (max-width: 1280px) 33vw, 360px"
          style={{ objectFit: "contain" }} className={styles.cardImg} />
        <button className={styles.favBtn} onClick={(e) => { e.preventDefault(); onFav(); }} aria-label="Favorite">
          {isFav ? <BsHeartFill size={16} color="#FF6FAF" /> : <BsHeart size={16} />}
        </button>
        {isXmas && <span className={styles.xmasBadge}><BsSnow size={11} /> {t.productsPage.categoryChristmas}</span>}
      </Link>
      <div className={styles.cardBody}>
        <span className={styles.cardBrand}>{p.brand}</span>
        <Link href={`/produse/${p.uid ?? p.id}`} className={styles.cardNameLink}>
        <h3 className={styles.cardName}>{p.name}</h3>
        </Link>
        <p className={styles.cardDesc}>{p.description}</p>
        <div className={styles.cardRating}>
          <StarRating rating={Math.round(p.rating)} />
          <span className={styles.ratingNum}>{p.rating}</span>
          <span className={styles.reviewCount}>({p.reviews})</span>
        </div>
        <div className={styles.cardFooter}>
          <div className={styles.priceWrap}>
            <span className={styles.price}>{p.price} MDL</span>
            {p.originalPrice && <span className={styles.oldPrice}>{p.originalPrice} MDL</span>}
          </div>
          <button className={`${styles.addBtn} snowCap`} onClick={onAddToCart}>
            <BsCart3 size={15} />
            <span>{t.productsPage.addToCart}</span>
          </button>
        </div>
      </div>
    </motion.div>
  );
}

