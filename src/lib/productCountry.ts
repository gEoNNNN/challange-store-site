import { decodeProductText } from "./productNormalization";

/**
 * Țara de origine a produsului, calculată din nume + brand + descriere.
 * Nu se scrie în DB: ERP-ul nu trimite țara, deci o derivăm la citire.
 *
 * Reguli, în ordine:
 * 1. markeri puternici în nume/descriere („(Japan)", „Japonia", „made in ...")
 * 2. brand cunoscut (Aftershock → US, Haribo → EU etc.)
 * 3. pentru brandurile cu ediții pe piețe (Fanta, KitKat, Monster...), și
 *    adjectivele „Japanese/Chinese/Korean" contează
 * 4. restul → Altele
 */
export type CountryRegion = "US" | "JP" | "EU" | "KR" | "CN" | "OTHER";

export const COUNTRY_LABELS: Record<CountryRegion, string> = {
  US: "SUA",
  JP: "Japonia",
  EU: "Europa",
  KR: "Coreea",
  CN: "China",
  OTHER: "Internațional",
};

export const COUNTRY_FILTERS: CountryRegion[] = ["US", "JP", "EU", "KR", "CN", "OTHER"];

const BRAND_REGIONS: Record<string, CountryRegion> = {
  // SUA
  "reese's": "US", reeses: "US", arizona: "US", "hershey's": "US", hersheys: "US",
  pringles: "US", warheads: "US", skittles: "US", nerds: "US", "sour patch kids": "US",
  airheads: "US", "kool-aid": "US", "kool aid": "US", "jolly rancher": "US", "jelly belly": "US",
  bazooka: "US", "big league chew": "US", "mike & ike": "US", "mike and ike": "US",
  "hot tamales": "US", "ice breakers": "US", trident: "US", "charleston chew": "US",
  tootsie: "US", "now & later": "US", "laffy taffy": "US", "bubble yum": "US", "pop rocks": "US",
  jones: "US", "day's": "US", days: "US", calypso: "US", prime: "US", mrbeast: "US",
  monster: "US", kraft: "US", "van holten's": "US", gupperz: "US", amos: "US",
  "candy pop": "US", "dr pepper": "US", "7up": "US", pepsi: "US", "coca-cola": "US",
  "coca cola": "US", sprite: "US", "m&m's": "US", "m&m": "US", mars: "US", snickers: "US",
  twix: "US", "milky way": "US", bounty: "US", "a&w": "US", "lay's": "US", lays: "US",
  cheetos: "US", doritos: "US", oreo: "US", "sour punch": "US", starburst: "US",
  aftershock: "US", "fruit roll-ups": "US", "fruit roll ups": "US", "fruit gushers": "US",
  blow: "US", crush: "US", rc: "US", "herr's": "US", keebler: "US", pillsbury: "US",
  "pop-tarts": "US", "jell-o": "US", peeps: "US", twizzlers: "US", redvines: "US",
  "sno-caps": "US", spongebob: "US", american: "US", sweet16: "US", flipz: "US",
  everlasting: "US", halls: "US", "kitkat": "EU", airwaves: "EU", "toast'em": "US",
  huligan: "EU",

  // Europa
  haribo: "EU", mentos: "EU", "chupa chups": "EU", nutella: "EU", kinder: "EU",
  ferrero: "EU", baileys: "EU", guinness: "EU", cadbury: "EU", maltesers: "EU",
  galaxy: "EU", aero: "EU", milkybar: "EU", "terry's": "EU", maynards: "EU",
  rowntrees: "EU", swizzels: "EU", "fox's": "EU", jacobs: "EU", chewits: "EU",
  millions: "EU", barr: "EU", "irn-bru": "EU", vimto: "EU", tango: "EU", walkers: "EU",
  lotus: "EU", toffifee: "EU", "werther's": "EU", milka: "EU", toblerone: "EU",
  lindt: "EU", katjes: "EU", bubs: "EU", "toxic waste": "EU", "zed candy": "EU",
  candy: "EU", "candy realms": "EU", "dr sweet": "EU", "dr fire": "EU", "dr sour": "EU",
  fanta: "EU", schweppes: "EU", "red bull": "EU", "mega gummies": "EU", "coney's": "EU",
  barnetts: "EU", bonds: "EU", "buchanan's": "EU", maxons: "EU", "candy can": "EU",
  malteser: "EU",

  // Japonia
  "hi-chew": "JP", hata: "JP", hatakosen: "JP", sangaria: "JP", uha: "JP", calbee: "JP",
  pocky: "JP", "hello panda": "JP", "yan yan": "JP", kasugai: "JP", meiji: "JP", morinaga: "JP",

  // Coreea
  samyang: "KR", samsam: "KR", nongshim: "KR", orion: "KR", crown: "KR", haitai: "KR",
  "market o": "KR", pepero: "KR", "choco pie": "KR", lotte: "KR",

  // China
  "wang wang": "CN", "white rabbit": "CN", "hsu fu chi": "CN", weilong: "CN",

  // Altele
  bouncibles: "OTHER", krom: "OTHER", "mogu mogu": "OTHER", bundaberg: "OTHER",
  takis: "OTHER", bebeto: "OTHER", oishi: "OTHER", altele: "OTHER", fruit: "OTHER",
  milk: "OTHER", music: "OTHER", bever: "OTHER", cooki: "OTHER", assorted: "OTHER",
  soda: "OTHER", chips: "OTHER", crackers: "OTHER", dr: "OTHER",
};

/** Branduri care au ediții pe mai multe piețe, unde „Japanese/Chinese/UK" e țara produsului. */
const EDITION_BRANDS = new Set([
  "fanta", "kitkat", "kit kat", "pepsi", "coca-cola", "coca cola", "monster", "mentos",
  "oreo", "skittles", "pringles", "lay's", "lays", "snickers", "reese's", "reeses",
  "m&m's", "m&m", "mars", "twix", "bounty", "cadbury", "haribo", "chupa chups", "hi-chew",
  "samyang", "samsam", "lotte", "arizona", "warheads", "nerds", "sour patch kids",
  "airheads", "jolly rancher", "kool-aid", "jelly belly", "cheetos", "doritos", "takis",
  "trident", "ice breakers",
]);

function normalize(value: string) {
  return decodeProductText(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

// Markeri puternici: numele țării, forma „(Japan)", „made in ...", adjective naționale.
const STRONG: [CountryRegion, RegExp][] = [
  ["JP", /\b(japonia|japonez\w*|japon)\b|\(japan\)|made in japan|imported from japan|produs japonez/],
  ["KR", /\b(coreea|coreean\w*)\b|\(korea\)|made in korea|imported from korea|produs coreean|korean/],
  ["CN", /\b(china|chinezesc\w*|chineza|chinez\w*|chinese)\b|\(china\)|made in china|imported from china|produs chinezesc/],
  ["US", /\b(usa|sua|statele unite)\b|\(us\)|\(usa\)|made in usa|imported from usa/],
  ["EU", /\b(europa|europe|european|uk|u\.k\.|united kingdom|britain|british|england|germany|german|spain|spanish|italy|italian|france|french|netherlands|dutch|holland|belgium|belgian|switzerland|swiss|poland|polish|ireland|irish|sweden|swedish|denmark|danish|norway|norwegian|finland|finnish|austria|austrian|portugal|portuguese|greece|greek)\b/],
  ["OTHER", /\b(canada|canadian|australia|australian|brazil|brazilian|mexico|mexican|india|indian|thailand|thai|philippines|filipino|turkey|turkish|new zealand)\b|\(can\)|\(brazil\)|\(india\)/],
];

// Adjective care, la brandurile cu ediții, indică piața produsului.
const WEAK: [CountryRegion, RegExp][] = [
  ["JP", /\b(japan|japanese)\b/],
  ["KR", /\b(korea|korean)\b/],
  ["CN", /\b(china|chinese)\b/],
  ["US", /\b(usa|american|america)\b/],
  ["EU", /\b(uk|british|german|italian|spanish|french|dutch|swiss|swedish|polish|irish|european)\b/],
  ["OTHER", /\b(brazilian|canadian|australian|mexican|indian|turkish|thai)\b/],
];

// Cazuri unde brandul e prea generic în DB și numele decide singur.
const NAME_OVERRIDES: [RegExp, CountryRegion][] = [
  [/\bdr\.?\s*pepper\b/, "US"],
  [/\bdr\.?\s*(sweet|fire|sour)\b/, "EU"],
  [/\bsour\s*patch\b/, "US"],
  [/\bgobstopper\b/, "US"],
  [/\bflipz\b/, "US"],
  [/\bjack\s*link/, "US"],
  [/\bpepsi\b/, "US"],
  [/\bcoca[\s-]*cola\b/, "US"],
  [/\bmonster\b/, "US"],
  [/\bchupa\s*chups\b/, "EU"],
  [/\bkit\s*kat\b/, "EU"],
  [/\boreo\b/, "US"],
  [/\bpringles\b/, "US"],
  [/\bskittles\b/, "US"],
  [/\bmentos\b/, "EU"],
  [/\bfanta\b/, "EU"],
  [/\bhi[\s-]*chew\b/, "JP"],
  [/\bramune\b/, "JP"],
  [/\bpocky\b/, "JP"],
  [/\bhello\s+panda\b/, "JP"],
  [/\byan\s+yan\b/, "JP"],
  [/\bsamyang\b|\bbuldak\b/, "KR"],
  [/\bsamsam\b/, "KR"],
  [/\bcaffe\s*bene\b/, "KR"],
  [/\bsquid\s*game\b/, "KR"],
  [/\bde\s*la\s*rosa\b/, "OTHER"],
  [/\bkandy\b/, "EU"],
  [/\blolli\s*popo\b/, "EU"],
  [/\bcrazy\s*jo\b/, "EU"],
  [/\bsweet\s*bandit\b/, "EU"],
  [/\bkoko'?s\b/, "EU"],
  [/\bbergen\b/, "EU"],
  [/\bmasala\b/, "OTHER"],
  [/\ball\s+dressed\b/, "OTHER"],
  [/\b(enchilada|adobada)\b/, "OTHER"],
  [/\bhuligan\b/, "EU"],
  [/\btoast'?em\b/, "US"],
  [/\bmega\s*marshmallow/, "US"],
  [/\bfruit\s+(roll|gusher|by the foot)/, "US"],
  [/\bchupa\s*chups\b/, "EU"],
  [/\bmogu\s*mogu\b/, "OTHER"],
  [/\bbundaberg\b/, "OTHER"],
  [/\bvan\s*holten/, "US"],
  [/\btakis\b/, "OTHER"],
  [/\bwhite\s+rabbit\b/, "CN"],
];

/** Branduri „zgomotoase" (brandul din DB e un cuvânt generic), unde numele produsului decide. */
const NOISY_BRANDS = new Set([
  "first", "bever", "music", "jack", "fruit", "milk", "cooki", "assorted", "candy",
  "dr", "chips", "soda", "crackers", "mega", "honey", "sweet", "crazy", "kandy",
  "koko's", "caffe", "squid", "chlll", "gumi",
]);

const TOY_BRANDS = new Set([
  "bouncibles", "krom", "rubik's", "gumi", "marvel", "batman", "fifa", "stitch",
]);

export function classifyProductCountry(input: {
  name: string;
  brand?: string | null;
  description?: string | null;
}): CountryRegion {
  const name = normalize(input.name);
  const brand = normalize(input.brand ?? "");
  const description = normalize(input.description ?? "");
  const text = `${name} ${description}`;

  if (TOY_BRANDS.has(brand)) return "OTHER";

  for (const [region, pattern] of STRONG) {
    if (pattern.test(text)) return region;
  }

  const brandRegion = BRAND_REGIONS[brand];

  // Brandurile cu ediții pe piețe: „Japanese", „Chinese", „UK" etc. decid produsul.
  if (EDITION_BRANDS.has(brand)) {
    for (const [region, pattern] of WEAK) {
      if (pattern.test(name) || pattern.test(description)) return region;
    }
  }

  // Branduri generice (BEVER, First, Dr...) — numele produsului decide.
  if (!brandRegion || NOISY_BRANDS.has(brand)) {
    for (const [pattern, region] of NAME_OVERRIDES) {
      if (pattern.test(name)) return region;
    }
  }

  if (brandRegion) return brandRegion;

  for (const [region, pattern] of WEAK) {
    if (pattern.test(text)) return region;
  }
  return "OTHER";
}
