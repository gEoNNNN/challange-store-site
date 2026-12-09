"use client";
import Image from "next/image";
import Link from "next/link";
import { useTranslations } from "../context/LanguageContext";
import styles from "../page.module.css";

const category = (name: string) => `/produse?category=${encodeURIComponent(name)}`;

export default function HeroSection() {
  const t = useTranslations();

  const cards = [
    {
      label: t.hero.cardSweets,
      img: "/img/dulciuri.png",
      href: `${category("Bomboane")}&category=${encodeURIComponent("Ciocolată")}&category=${encodeURIComponent("Gumă & Jeleuri")}`,
    },
    {
      label: t.hero.cardSnacks,
      img: "/img/snacks.png",
      href: category("Snacks & Chips"),
    },
    {
      label: t.hero.cardDrinks,
      img: "/img/bauturi.png",
      href: category("Băuturi"),
    },
    {
      label: t.hero.cardGifts,
      img: "/img/cadouri.png",
      href: "/cadouri",
    },
  ];

  return (
    <section className={styles.hero}>
      {/* Imaginea umple tot hero-ul, textul stă peste ea. */}
      <div className={styles.heroPanel}>
        {/* Copie blurată care umple tot panoul, sub imaginea clară. */}
        <Image
          src="/img/hero.jpg"
          alt=""
          aria-hidden="true"
          fill
          sizes="100vw"
          className={styles.heroBackdrop}
        />
        <Image
          src="/img/hero.jpg"
          alt={t.hero.titleLine3}
          fill
          sizes="100vw"
          className={styles.heroImg}
          priority
        />
        <div className={styles.heroText}>
          <h1>
            {t.hero.titleLine1}
            <br />
            {t.hero.titleLine2} <span className={styles.heroAccent}>{t.hero.titleLine3}</span>
          </h1>
          <p>{t.hero.desc}</p>
          <Link className={styles.heroCta} href="/produse?tag=craciun">
            {t.hero.ctaBuy} <span aria-hidden="true">→</span>
          </Link>
        </div>
      </div>

      <nav className={styles.heroCards} aria-label={t.hero.cardSweets}>
        {cards.map((card) => (
          <Link key={card.href} href={card.href} className={styles.heroCard}>
            <span className={styles.heroCardImg}>
              <Image src={card.img} alt={card.label} fill sizes="(max-width: 700px) 50vw, 25vw" className={styles.heroCardImgEl} />
            </span>
            <span className={styles.heroCardLabel}>{card.label}</span>
          </Link>
        ))}
      </nav>
    </section>
  );
}
