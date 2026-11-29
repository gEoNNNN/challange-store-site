// Acceptă și `NEXT_SITE_URL` (fără prefix PUBLIC), ca să funcționeze indiferent cum e numită în Vercel.
export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
  process.env.NEXT_SITE_URL?.trim() ||
  "https://challengestore.md";

export const SITE_NAME = "Challenge Store";

export const SOCIALS = {
  instagram: "https://www.instagram.com/challengestore_/",
  tiktok: "https://www.tiktok.com/@challenge.store8",
  facebook: "https://www.facebook.com/profile.php?id=61578558947439&locale=ro_RO",
} as const;

/** Magazinele fizice, în ordinea în care apar pe site. */
export const STORES = [
  {
    name: "Challenge Store — Centru",
    address: "Stradela Teatrului 3, Chișinău, Republica Moldova",
  },
  {
    name: "Challenge Store — Port Mall (et. 4)",
    address: "Strada Mihai Sadoveanu 42/6, MD-2075, Chișinău, Republica Moldova",
  },
  {
    name: "Challenge Store — Evi Mall Bălți",
    address: "str. Nicolae Iorga 1, Bălți, Republica Moldova",
  },
] as const;

export const COMPANY = {
  legalName: "CG CAPITAL TRADING S.R.L.",
  idno: "1025600025386",
  phone: "067524390",
  email: "contact@challengestore.md",
  city: "Chișinău",
  country: "Moldova",
  legalAddress: "mun. Chișinău, Republica Moldova",
  countryCode: "MD",
  latitude: 47.0105,
  longitude: 28.8638,
};
