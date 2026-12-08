"use client";

import type { CSSProperties } from "react";
import { usePathname } from "next/navigation";
import styles from "./Snowfall.module.css";

const FLAKES = 60;

// Fulgi generați din index (nu Math.random), ca HTML-ul de pe server să
// corespundă cu cel din browser și să nu apară erori de hidratare.
const flakes = Array.from({ length: FLAKES }, (_, i) => {
  const size = 4 + (i % 3);
  return {
    left: `${(i * 137) % 100}%`,
    width: `${size}px`,
    height: `${size}px`,
    opacity: 0.5 + (i % 5) * 0.1,
    animationDuration: `${9 + ((i * 3) % 9)}s`,
    animationDelay: `${-((i * 1.7) % 18)}s`,
    "--drift": `${(i % 2 ? 1 : -1) * (8 + (i % 4) * 7)}px`,
  } as CSSProperties;
});

export default function Snowfall() {
  const pathname = usePathname();

  // Panoul de admin rămâne curat.
  if (pathname?.startsWith("/admin")) return null;

  return (
    <div className={styles.snow} aria-hidden="true">
      {flakes.map((style, i) => (
        <span key={i} className={styles.flake} style={style} />
      ))}
    </div>
  );
}
