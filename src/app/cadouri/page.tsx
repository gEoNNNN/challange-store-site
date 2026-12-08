import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "Cutii cadou de Crăciun",
  description: "Cutii cadou cu dulciuri importate, pregătite pentru Crăciun. În curând pe Challenge Store.",
  alternates: { canonical: "/cadouri" },
};

export default function GiftsPage() {
  return (
    <section className={styles.wrap}>
      <div className={styles.panel}>
        <div className={styles.text}>
          <span className={styles.badge}>În curând</span>
          <h1>
            Cutii cadou
            <br />
            <span className={styles.accent}>de Crăciun</span>
          </h1>
          <p>
            Pregătim cutii cadou cu dulciuri importate — Reese&apos;s, KitKat, Nerds, Terry&apos;s și altele.
            Le poți comanda online în curând, cu livrare în Chișinău.
          </p>
          <div className={styles.actions}>
            <Link className={styles.primary} href="/produse">
              Vezi dulciurile →
            </Link>
            <Link className={styles.secondary} href="/produse?category=B%C4%83uturi">
              Băuturi
            </Link>
          </div>
        </div>

        <div className={styles.media}>
          <Image
            src="/img/cadouri.png"
            alt="Cutii cadou cu dulciuri"
            fill
            sizes="(max-width: 960px) 100vw, 46vw"
            className={styles.img}
            priority
          />
        </div>
      </div>
    </section>
  );
}
