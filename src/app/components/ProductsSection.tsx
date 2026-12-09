"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";
import { BsChevronLeft, BsChevronRight, BsSnow } from "react-icons/bs";
import { useCart } from "../context/CartContext";
import { useTranslations } from "../context/LanguageContext";
import { Product } from "../produse/productsData";
import type { HomeProducts } from "../../lib/homeProducts";
import styles from "./ProductsSection.module.css";

const AUTO_INTERVAL = 4000;
const GAP = 16;

export default function ProductsSection({ initial }: { initial?: HomeProducts }) {
  const t = useTranslations();
  const { addToCart } = useCart();
  const [products, setProducts] = useState<Product[]>(initial?.christmas ?? []);
  const [index, setIndex] = useState(0);
  const [step, setStep] = useState(0);
  const [perView, setPerView] = useState(5);
  const [dragging, setDragging] = useState(false);
  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const pausedRef = useRef(false);
  const dirRef = useRef(1);
  const suppressClickRef = useRef(false);
  const dragRef = useRef<{ x: number; base: number; offset: number; moved: boolean } | null>(null);

  const maxIndex = Math.max(products.length - perView, 0);
  const activeIndex = Math.min(index, maxIndex);

  useEffect(() => {
    // Serverul a trimis deja lista: nu mai e nevoie de fetch la montare.
    if (initial) return;
    const controller = new AbortController();
    fetch("/api/products?tag=craciun&limit=24", { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : { items: [] }))
      .then((data: { items: Product[] }) => setProducts(data.items))
      .catch(() => {});
    return () => controller.abort();
  }, [initial]);

  const measure = useCallback(() => {
    const viewport = viewportRef.current;
    const card = viewport?.querySelector<HTMLElement>(`.${styles.card}`);
    if (!viewport || !card) return;
    const width = card.offsetWidth;
    if (width <= 0) return;
    setStep(width + GAP);
    setPerView(Math.max(1, Math.round((viewport.clientWidth + GAP) / (width + GAP))));
  }, []);

  useEffect(() => {
    measure();
    const viewport = viewportRef.current;
    if (!viewport) return;
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [measure, products.length]);

  // Autoplay doar pe desktop: pe telefon cardurile se mișcă sub deget și click-urile
  // ajung pe alt card („Adaugă în coș" părea că nu merge).
  useEffect(() => {
    if (maxIndex === 0) return;
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const timer = setInterval(() => {
      if (pausedRef.current || dragRef.current) return;
      setIndex((current) => {
        if (current >= maxIndex) dirRef.current = -1;
        else if (current <= 0) dirRef.current = 1;
        return Math.min(maxIndex, Math.max(0, current + dirRef.current));
      });
    }, AUTO_INTERVAL);
    return () => clearInterval(timer);
  }, [maxIndex]);

  const go = (delta: number) =>
    setIndex((current) => Math.min(maxIndex, Math.max(0, current + delta)));

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (maxIndex === 0 || event.button !== 0) return;
    dragRef.current = { x: event.clientX, base: activeIndex * step, offset: activeIndex * step, moved: false };
    suppressClickRef.current = false;
    setDragging(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || !trackRef.current) return;
    const dx = event.clientX - drag.x;
    if (Math.abs(dx) > 4) {
      drag.moved = true;
      suppressClickRef.current = true;
    }
    // Limitează la capete, ca trasul să nu scoată cardurile din cadru.
    drag.offset = Math.min(maxIndex * step, Math.max(0, drag.base + dx));
    trackRef.current.style.transform = `translate3d(${-drag.offset}px, 0, 0)`;
  };

  const endDrag = () => {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    setDragging(false);
    if (step > 0) {
      setIndex(Math.min(maxIndex, Math.max(0, Math.round(drag.offset / step))));
    }
    // După un drag, click-ul care urmează e anulat; dacă nu vine niciunul (atingere),
    // starea nu trebuie să rămână blocată și să înghită următorul tap.
    window.setTimeout(() => { suppressClickRef.current = false; }, 250);
  };

  const onViewportClickCapture = (event: React.MouseEvent<HTMLDivElement>) => {
    // Un drag nu trebuie să deschidă pagina produsului.
    if (suppressClickRef.current) {
      event.preventDefault();
      event.stopPropagation();
      suppressClickRef.current = false;
    }
  };

  return (
    <motion.section
      className={styles.section}
      id="produse"
      initial={{ opacity: 0 }}
      whileInView={{ opacity: 1 }}
      viewport={{ once: true, amount: 0.05 }}
      transition={{ duration: 0.5 }}
    >
      {/* Green background with wavy top edge (transparent above) */}
      <div className={styles.greenBg} aria-hidden="true" />
      <div className={styles.wave} aria-hidden="true">
        <svg viewBox="0 0 1440 100" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M0,30 C360,100 1080,100 1440,30 L1440,100 L0,100 Z" fill="#01934A" />
        </svg>
      </div>

      {/* Decorative mascot left */}
      <div className={styles.mascotWrap} aria-hidden="true">
        <Image
          src="/img/m1.png.png"
          alt=""
          width={320}
          height={480}
          className={styles.mascot}
          priority={false}
        />
      </div>

      {/* Decorative mascot right */}
      <div className={styles.mascotWrapRight} aria-hidden="true">
        <Image
          src="/img/m2.png"
          alt=""
          width={320}
          height={480}
          className={styles.mascot}
          priority={false}
        />
      </div>

      <div className={styles.inner}>
        <motion.div
          className={styles.tabsWrap}
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.6, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
        >
          <span className={styles.sectionLabel}>{t.productsSection.label}</span>
          <h2 className={styles.sectionTitle}>{t.productsSection.title} <span className={styles.sectionAccent}>{t.productsSection.titleAccent}</span></h2>
        </motion.div>

        {/* Carousel */}
        {products.length === 0 ? (
          <p className={styles.empty}>{t.productsSection.emptyChristmas}</p>
        ) : (
          <div className={styles.carouselWrap}>
            {maxIndex > 0 && (
              <button className={styles.arrow} onClick={() => go(-1)} aria-label={t.productsSection.prevAriaLabel}>
                <BsChevronLeft size={22} />
              </button>
            )}

            <div
              className={styles.viewport}
              ref={viewportRef}
              onMouseEnter={() => { pausedRef.current = true; }}
              onMouseLeave={() => { pausedRef.current = false; }}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              onClickCapture={onViewportClickCapture}
            >
              <div
                ref={trackRef}
                className={`${styles.track} ${dragging ? styles.trackDragging : ""} ${maxIndex === 0 ? styles.trackCentered : ""}`}
                style={{ transform: `translate3d(${-activeIndex * step}px, 0, 0)` }}
              >
                {products.map((p) => (
                  <div
                    key={p.uid ?? p.id}
                    className={`${styles.card} ${p.tags?.includes("craciun") ? styles.cardXmas : ""}`}
                  >
                    <Link href={`/produse/${p.uid ?? p.id}`} className={styles.cardLink}>
                      <div className={styles.cardImg}>
                        <Image
                          src={p.img}
                          alt={p.name}
                          fill
                          sizes="220px"
                          style={{ objectFit: "contain", padding: "14px" }}
                        />
                        {p.tags?.includes("craciun") && (
                          <span className={styles.xmasBadge}><BsSnow size={11} /> {t.productsPage.categoryChristmas}</span>
                        )}
                      </div>
                      <div className={styles.cardBody}>
                        <span className={styles.cardName}>{p.name}</span>
                        <span className={styles.cardPrice}>{p.price} MDL</span>
                      </div>
                    </Link>
                    <button
                      className={`${styles.cardBtn} snowCap`}
                      onPointerDown={(event) => event.stopPropagation()}
                      onClick={() => addToCart(p)}
                    >
                      {t.productsSection.addToCart}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {maxIndex > 0 && (
              <button className={styles.arrow} onClick={() => go(1)} aria-label={t.productsSection.nextAriaLabel}>
                <BsChevronRight size={22} />
              </button>
            )}
          </div>
        )}

        {/* Dots */}
        {maxIndex > 0 && (
          <div className={styles.dots}>
            {Array.from({ length: maxIndex + 1 }).map((_, i) => (
              <button
                key={i}
                className={`${styles.dot} ${activeIndex === i ? styles.dotActive : ""}`}
                onClick={() => setIndex(i)}
                aria-label={`Slide ${i + 1}`}
              />
            ))}
          </div>
        )}
      </div>
    </motion.section>
  );
}
