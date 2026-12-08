import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Challenge Store — Dulciuri importate",
    short_name: "Challenge Store",
    description:
      "Dulciuri exotice, snacks-uri și băuturi importate în Chișinău, Moldova. Livrare în 24h în Chișinău.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#01934A",
    icons: [
      { src: "/img/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/img/icon-512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/img/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
