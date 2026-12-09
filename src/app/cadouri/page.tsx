import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "Cutii cadou de Crăciun — în curând",
  description: "Cutii cadou cu dulciuri importate, pregătite pentru Crăciun. În curând pe Challenge Store.",
  alternates: { canonical: "/cadouri" },
};

export default function GiftsPage() {
  return (
    <section className={styles.wrap}>
      <div className={styles.inner}>
        <div className={styles.media}>
          <span className={styles.glow} aria-hidden="true" />
          <Image
            src="/img/cadouri.png"
            alt="Cutii cadou cu dulciuri"
            width={520}
            height={390}
            className={styles.img}
            priority
          />
        </div>

        <span className={styles.badge}>În curând</span>
        <h1 className={styles.title}>
          Cutii cadou <span className={styles.accent}>de Crăciun</span>
        </h1>
        <p className={styles.text}>
          Pregătim cutii cadou cu dulciuri importate — Reese&apos;s, KitKat, Nerds, Terry&apos;s și altele.
          Se pot comanda online în curând, cu livrare în Chișinău.
        </p>

        <div className={styles.actions}>
          <Link className={styles.primary} href="/produse">
            Vezi dulciurile →
          </Link>
          <Link className={styles.secondary} href="/">
            Înapoi la magazin
          </Link>
        </div>
      </div>
    </section>
  );
}
