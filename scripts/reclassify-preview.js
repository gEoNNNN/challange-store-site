/* eslint-disable @typescript-eslint/no-require-imports */
// Analiză read-only: propune o categorie corectă pentru fiecare produs, după nume,
// brand, ambalaj și descriere. NU scrie în baza de date — doar raportează și scrie un CSV.
// Rulare: node --env-file=.env.local scripts/reclassify-preview.js
const fs = require("fs");
const path = require("path");
const { createSqlClient, resolveConnectionString } = require("../src/lib/db.ts");

const MEDIA = require("../src/lib/productMedia.json");

const CATEGORIES = ["Instant & Ramen", "Ciocolată", "Gumă & Jeleuri", "Snacks & Chips", "Biscuiți", "Băuturi", "Bomboane"];

const DRINK_BRANDS = /^(coca[\s-]?cola|pepsi|fanta|sprite|7up|dr\.?\s*pepper|vimto|bundaberg|arizona|calypso|mogu\s*mogu|monster|red\s*bull|prime|tango|jones|quenched|x2|a&w|aw\b|day'?s|hata|caffe\s*bene|cinnabon|bumble|madam\s*hong)\b/i;

function score(text, patterns, weight) {
  let s = 0;
  for (const re of patterns) if (re.test(text)) s += weight;
  return s;
}

const HOMOGLYPHS = { а:"a", б:"b", в:"v", г:"g", д:"d", е:"e", ж:"zh", з:"z", и:"i", й:"y", к:"k", л:"l", м:"m", н:"n", о:"o", п:"p", р:"p", с:"c", т:"t", у:"y", ф:"f", х:"h", ц:"ts", ч:"ch", ш:"sh", щ:"sch", ъ:"", ы:"y", ь:"", э:"e", ю:"yu", я:"ya", ё:"e", і:"i", ї:"i", є:"e", ґ:"g" };

function normalize(value) {
  let text = String(value || "")
    .replace(/&amp;/gi, "&")
    .replace(/&(?:#39|apos);/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&nbsp;/gi, " ")
    .replace(/[\u2010\u2011\u2012\u2013]/g, "-")
    .toLowerCase();
  // OCR-ul ERP-ului scrie „п” chirilic sau „l” în loc de „I” (ex. „lce-Tea”, „Popcorп”).
  text = [...text].map((ch) => HOMOGLYPHS[ch] ?? ch).join("");
  text = text.replace(/\blce\b/g, "ice").replace(/\blced\b/g, "iced");
  return text;
}

/** Categoria propusă, prin punctaj pe semnale (nu primul match, ca în codul actual). */
function proposeCategory(name, brand, description) {
  const text = ` ${normalize(name)} `;
  const desc = normalize(description).slice(0, 400);
  const scores = Object.fromEntries(CATEGORIES.map((c) => [c, 0]));

  // Ambalaj: volum => băutură; greutate => mâncare/dulce.
  const hasVolume = /\b\d+(?:[.,]\d+)?\s*(?:ml|cl|l)\b/.test(text);
  const hasWeight = /\b\d+(?:[.,]\d+)?\s*(?:g|gr|kg)\b/.test(text);
  if (hasVolume) scores["Băuturi"] += 5;
  if (hasWeight && !hasVolume) {
    scores["Bomboane"] += 1;
    scores["Gumă & Jeleuri"] += 1;
    scores["Snacks & Chips"] += 1;
    scores["Ciocolată"] += 1;
  }

  scores["Băuturi"] += score(text, [
    /\b(cola|soda|sodas?|lemonades?|limonad|juices?|suc|nectars?|drinks?|băutur|beverages?|energy|energizant|hydration|water|apă|sparkling|tonic|mojito|slush|smoothies?|frappes?|root\s*beers?|ginger\s*ales?)\b/,
    /\b(fanta|sprite|pepsi|7up|coca[- ]?cola|arizona|calypso|bundaberg|mogu\s*mogu|vimto|dr\.?\s*pepper|red\s*bull|prime|tango|jones|quenched|x2)\b/,
    // mărci care sunt doar băuturi, chiar dacă numele produsului nu spune „drink”
    /\b(day'?s\s+(?:grape|orange|pineapple|apple|lemon|cherry|peach|strawberry)|hata|caffe\s*bene|cinnabon|bumble|madam\s*hong)\b/,
    /\bmonster\s+energy\b/,
  ], 3);
  // „tea/coffee/latte" singure nu înseamnă băutură (ex. „bubble tea gummies", „coffee chocolate").
  if (/\b(iced\s+tea|ice[- ]tea|black\s+tea|green\s+tea|ceai|tea\b|coffee|latte|mocha|cappuccino|bubble\s+tea)\b/.test(text) && !/\b(gumm|jelly|chocolate|ciocolat|cookie|biscuit|cake|wax)\b/.test(text)) {
    scores["Băuturi"] += 3;
  }
  if (DRINK_BRANDS.test(String(brand || ""))) scores["Băuturi"] += 3;

  scores["Ciocolată"] += score(text, [
    /\b(chocolate|ciocolat|choco|cocoa|cacao|pralines?|pralin|truffles?|trufe|ganache|nutella|kinder|snickers|twix|kit\s*kat|bounty|mars\b|milky\s*way|maltesers?|toblerone|cadbury|hershey|reese|ferrero|lindt|after\s*eight|m&m|aero\b|banoffi|fudge)\b/,
  ], 2);

  scores["Gumă & Jeleuri"] += score(text, [
    /\b(gummies?|gummy|jellies?|jelly|jeleu|peelerz|haribo|marshmallows?|bezele|licorice|liquorice|chews?|chewy|taffy|bubble\s*gums?|gums?|gumă|jelly\s*beans|belts?)\b/,
  ], 2);

  // Bomboane = dulciuri „hard”: bomboane, pastile, sugarii, popping candy, ceară — nu doar
  // categoria reziduală, ci o categorie reală, cu cuvintele ei.
  scores["Bomboane"] += score(text, [
    /\b(candy|sweets|bonbons?|bomboane|pastille|drops?|lollipops?|lollies?|popping|fizzy|sherbet|sours?|supersour|wax|dip(?:s|&licks?))\b/,
  ], 2);

  scores["Snacks & Chips"] += score(text, [
    /\b(chips?|chipsuri|crisps?|pringles|lay'?s|lays|cheetos|doritos|takis|cheez[\s-]*its?|popcor|pretzels?|nuts?|peanuts?|pistachios?|cashews?|nachos|tortilla|snacks?|jerky|seaweed|stripz)\b/,
  ], 2);

  scores["Biscuiți"] += score(text, [
    /\b(biscuits?|biscuiți|cookies?|oreo|wafers?|waffles?|toast'?em|pop[\s-]*tarts?|cakes?|croissants?|crackers?|brownies?|donuts?|muffins?)\b/,
  ], 2);

  scores["Instant & Ramen"] += score(text, [
    /\b(ramen|noodles?|buldak|tangle|udon|yakisoba|instant\s*pasta|pasta)\b/,
  ], 3);

  // Descrierea dă doar un mic avantaj (textul e generic de brand).
  if (desc) {
    if (/\b(chips|crisps|snack)\b/.test(desc)) scores["Snacks & Chips"] += 1;
    if (/\b(chocolate|ciocolat)\b/.test(desc)) scores["Ciocolată"] += 1;
    if (/\b(gummy|jelly|bomboane)\b/.test(desc)) scores["Gumă & Jeleuri"] += 1;
  }

  // Bomboane rămâne doar dacă nu s-a găsit nimic mai bun.
  const hasAnySignal = CATEGORIES.some((category) => category !== "Bomboane" && scores[category] > 0);

  let best = "Bomboane";
  let bestScore = hasAnySignal ? -1 : 0;
  for (const category of CATEGORIES) {
    if (scores[category] > bestScore) {
      best = category;
      bestScore = scores[category];
    }
  }
  return { category: best, scores };
}

(async () => {
  const sql = createSqlClient(resolveConnectionString());
  const rows = await sql`SELECT uid, name, source_name, brand, category, description FROM products ORDER BY name`;
  const changes = [];
  const matrix = new Map();
  const distribution = new Map();

  for (const row of rows) {
    const media = MEDIA[row.uid] || {};
    const { category, scores } = proposeCategory(row.name, row.brand, media.description || row.description);
    distribution.set(category, (distribution.get(category) || 0) + 1);
    if (category !== row.category) {
      const key = `${row.category} → ${category}`;
      matrix.set(key, (matrix.get(key) || 0) + 1);
      changes.push({
        uid: row.uid,
        nume: row.name,
        brand: row.brand || "",
        categorie_actuala: row.category,
        categorie_propusa: category,
        scor: JSON.stringify(scores),
      });
    }
  }

  const outDir = path.join(process.cwd(), "..", "backups");
  fs.mkdirSync(outDir, { recursive: true });
  const stamp = new Date().toISOString().slice(0, 10);
  const csvPath = path.join(outDir, `reclasificare-${stamp}.csv`);
  const header = "uid;nume;brand;categorie_actuala;categorie_propusa;scoruri";
  fs.writeFileSync(csvPath, [header, ...changes.map((c) => [c.uid, c.nume, c.brand, c.categorie_actuala, c.categorie_propusa, c.scor].join(";"))].join("\n"));

  console.log("produse:", rows.length, "| ar fi schimbate:", changes.length);
  console.log("\ndistribuția propusă:");
  [...distribution.entries()].sort((a, b) => b[1] - a[1]).forEach(([c, n]) => console.log("  ", c.padEnd(16), n));
  console.log("\ntrecerea actuală → propusă:");
  [...matrix.entries()].sort((a, b) => b[1] - a[1]).forEach(([k, n]) => console.log("  ", k.padEnd(42), n));
  console.log("\nexemple (primele 25):");
  changes.slice(0, 25).forEach((c) => console.log("  ", c.nume.slice(0, 52).padEnd(52), "|", c.categorie_actuala, "→", c.categorie_propusa));
  console.log("\nCSV:", csvPath);
  process.exit(0);
})().catch((e) => { console.error("ERR", e.message); process.exit(1); });

module.exports = { proposeCategory, normalize, CATEGORIES };
