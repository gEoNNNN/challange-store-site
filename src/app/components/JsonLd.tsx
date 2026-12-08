import { SITE_URL, SITE_NAME, COMPANY, SOCIALS, STORES } from "../../lib/site";

export default function JsonLd() {
  const data = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "GroceryStore",
        "@id": `${SITE_URL}/#store`,
        name: SITE_NAME,
        legalName: COMPANY.legalName,
        url: SITE_URL,
        logo: `${SITE_URL}/img/icon-512.png`,
        image: `${SITE_URL}/og-image.png`,
        description:
          "Magazin de dulciuri exotice, snacks-uri și băuturi importate în Chișinău, Moldova: Lay's, Nerds, Reese's, Arizona, Oreo și alte branduri internaționale din SUA, Japonia, Coreea și Europa.",
        telephone: COMPANY.phone,
        email: COMPANY.email,
        taxID: COMPANY.idno,
        currenciesAccepted: "MDL",
        paymentAccepted: "Card bancar, MIA QR",
        priceRange: "35–500 MDL",
        address: {
          "@type": "PostalAddress",
          streetAddress: STORES[0].address.split(",")[0],
          addressLocality: COMPANY.city,
          addressCountry: COMPANY.countryCode,
        },
        geo: {
          "@type": "GeoCoordinates",
          latitude: COMPANY.latitude,
          longitude: COMPANY.longitude,
        },
        areaServed: {
          "@type": "Country",
          name: "Moldova",
        },
        sameAs: [SOCIALS.instagram, SOCIALS.tiktok, SOCIALS.facebook],
        hasOfferCatalog: {
          "@type": "OfferCatalog",
          name: "Dulciuri și snacks-uri importate",
          itemListElement: [
            { "@type": "OfferCatalog", name: "Snacks & Chips" },
            { "@type": "OfferCatalog", name: "Ciocolată" },
            { "@type": "OfferCatalog", name: "Bomboane" },
            { "@type": "OfferCatalog", name: "Băuturi" },
            { "@type": "OfferCatalog", name: "Biscuiți" },
            { "@type": "OfferCatalog", name: "Gumă & Jeleuri" },
          ],
        },
      },
      ...STORES.map((store, index) => ({
        "@type": "Store",
        "@id": `${SITE_URL}/#store-${index + 1}`,
        name: store.name,
        address: {
          "@type": "PostalAddress",
          streetAddress: store.address.split(",")[0],
          addressLocality: store.name.includes("Bălți") ? "Bălți" : COMPANY.city,
          addressCountry: COMPANY.countryCode,
        },
        telephone: COMPANY.phone,
        url: SITE_URL,
        parentOrganization: { "@id": `${SITE_URL}/#store` },
      })),
      {
        "@type": "WebSite",
        "@id": `${SITE_URL}/#website`,
        url: SITE_URL,
        name: SITE_NAME,
        publisher: { "@id": `${SITE_URL}/#store` },
        inLanguage: ["ro-MD", "ru-MD", "en"],
      },
    ],
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}
