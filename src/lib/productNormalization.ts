const CYRILLIC_HOMOGLYPHS: Record<string, string> = {
  А: "A", В: "B", С: "C", Е: "E", Н: "H", І: "I", К: "K", М: "M", О: "O", Р: "P", Т: "T", Х: "X", У: "Y",
  а: "a", с: "c", е: "e", і: "i", о: "o", р: "p", х: "x", у: "y", Ь: "b", ь: "b",
};

const BRAND_RULES = [
  [/^candy\s+(?:pop\s+)?m\s*&\s*m(?:['’]s)?\b/i, "Candy Pop"],
  [/^candy\s+(?:pop\s+)?twix\b/i, "Candy Pop"],
  [/^candy\s+can\b/i, "Candy Can"],
  [/^jelly\s+bean\s+factory\b/i, "The Jelly Bean Factory"],
  [/^mega\s+gummies\b/i, "Mega Gummies"],
  [/^pop\s+rocks\b/i, "Pop Rocks"],
  [/^sour\s+candy\s+paradise\b/i, "Sour Candy Paradise"],
  [/^sweet\s*16\b/i, "Sweet16"],
  [/^the\s+jelly\s+bean\s+factory\b/i, "The Jelly Bean Factory"],
  [/^big\s+league\s+chew\b/i, "Big League Chew"],
  [/^brain\s+blasterz\b/i, "Brain Blasterz"],
  [/^bubble\s+yum\b/i, "Bubble Yum"],
  [/^candy\s+pop\b/i, "Candy Pop"],
  [/^charleston\s+chew\b/i, "Charleston Chew"],
  [/^chupa\s+chups\b/i, "Chupa Chups"],
  [/^coca[\s-]+cola\b/i, "Coca-Cola"],
  [/^day['’]?s\s+soda\b/i, "Day's"],
  [/^din\s+don\b/i, "Din Don"],
  [/^dr\s+sour\b/i, "Dr Sour"],
  [/^goetze['’]?s\b/i, "Goetze's"],
  [/^hata(?:kosen)?\s+ramune\b/i, "HATA"],
  [/^hot\s+tamales\b/i, "Hot Tamales"],
  [/^ice\s+breakers\b/i, "Ice Breakers"],
  [/^international\s+delight\b/i, "International Delight"],
  [/^jelly\s+belly\b/i, "Jelly Belly"],
  [/^jolly\s+rancher\b/i, "Jolly Rancher"],
  [/^juicy\s+drop\b/i, "Juicy Drop"],
  [/^kit\s*kat\b/i, "KitKat"],
  [/^kool[\s-]+aid\b/i, "Kool-Aid"],
  [/^laffy\s+taffy\b/i, "Laffy Taffy"],
  [/^like\s+home\b/i, "Like Home"],
  [/^madam\s+hong\b/i, "Madam Hong"],
  [/^mike\s*(?:&|and)\s*ike\b/i, "Mike & Ike"],
  [/^mogu\s+mogu\b/i, "Mogu Mogu"],
  [/^now\s*(?:&|and)\s*later\b/i, "Now & Later"],
  [/^rip\s+rolls?\b/i, "Rip Rolls"],
  [/^sour\s+patch\s+kids\b/i, "Sour Patch Kids"],
  [/^sour\s+punch\b/i, "Sour Punch"],
  [/^toxic\s+waste\b/i, "Toxic Waste"],
  [/^van\s+holten['’]?s\b/i, "Van Holten's"],
  [/^zed\s+candy\b/i, "Zed Candy"],
  [/^7up\b/i, "7UP"],
  [/^a\s*&\s*w\b/i, "A&W"],
  [/^aero\b/i, "Aero"],
  [/^aftershocks?\b/i, "Aftershock"],
  [/^airheads\b/i, "Airheads"],
  [/^amos\b/i, "Amos"],
  [/^arizz?ona\b/i, "AriZona"],
  [/^baileys\b/i, "Baileys"],
  [/^barnetts\b/i, "Barnetts"],
  [/^batman\b/i, "Batman"],
  [/^bazooka\b/i, "Bazooka"],
  [/^bebeto\b/i, "Bebeto"],
  [/^bonds\b/i, "Bonds"],
  [/^bouncibles\b/i, "Bouncibles"],
  [/^bubs\b/i, "Bubs"],
  [/^buchanan['’]?s\b/i, "Buchanan's"],
  [/^bundaberg\b/i, "Bundaberg"],
  [/^butterfinger\b/i, "Butterfinger"],
  [/^cadbury(?:['’]s)?\b/i, "Cadbury"],
  [/^calypso\b/i, "Calypso"],
  [/^cheetos\b/i, "Cheetos"],
  [/^cheez[\s-]*it\b/i, "Cheez-It"],
  [/^chewits\b/i, "Chewits"],
  [/^chookiz\b/i, "Chookiz"],
  [/^doritos\b/i, "Doritos"],
  [/^fanta\b/i, "Fanta"],
  [/^goldfish\b/i, "Goldfish"],
  [/^haribo\b/i, "Haribo"],
  [/^hershey['’]?s\b/i, "Hershey's"],
  [/^hi[\s-]*chew\b/i, "Hi-Chew"],
  [/^jones\b/i, "Jones"],
  [/^krom\b/i, "KROM"],
  [/^lays?\b/i, "Lay's"],
  [/^marukawa\b/i, "Marukawa"],
  [/^mentos\b/i, "Mentos"],
  [/^monster\b/i, "Monster"],
  [/^mr\.?\s*beast\b/i, "MrBeast"],
  [/^nerds\b/i, "Nerds"],
  [/^oreo\b/i, "Oreo"],
  [/^pepsi\b/i, "Pepsi"],
  [/^pringles\b/i, "Pringles"],
  [/^prime\b/i, "PRIME"],
  [/^reese['’]?s\b/i, "Reese's"],
  [/^samyang\b/i, "Samyang"],
  [/^skittles\b/i, "Skittles"],
  [/^snickers\b/i, "Snickers"],
  [/^sweet16\b/i, "Sweet16"],
  [/^takis\b/i, "Takis"],
  [/^tango\b/i, "Tango"],
  [/^toast['’]?em\b/i, "Toast'em"],
  [/^tootsie\b/i, "Tootsie"],
  [/^trident\b/i, "Trident"],
  [/^twix\b/i, "Twix"],
  [/^vimto\b/i, "Vimto"],
  [/^warheads\b/i, "Warheads"],
] as const;

export function decodeProductText(value: string) {
  let result = value;
  for (let i = 0; i < 3; i++) {
    const decoded = result
      .replace(/&amp;/gi, "&")
      .replace(/&quot;/gi, '"')
      .replace(/&(?:apos|#39);/gi, "'")
      .replace(/&nbsp;/gi, " ")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
      .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)));
    if (decoded === result) break;
    result = decoded;
  }
  return [...result].map((char) => CYRILLIC_HOMOGLYPHS[char] ?? char).join("");
}

function removePackaging(value: string) {
  return value
    .replace(/\([^)]*(?:\d+(?:[.,]\d+)?\s*(?:mg|g|kg|ml|cl|l|oz)\b|\d+\s*[x×х]|[x×х]\s*\d+)[^)]*\)/gi, " ")
    .replace(/\b\d+(?:[.,]\d+)?\s*(?:mg|kg|ml|cl|oz)\b/gi, " ")
    .replace(/\b\d+(?:[.,]\d+)?\s*g\b/gi, " ")
    .replace(/\b\d+(?:[.,]\d+)?\s*l\b/gi, " ")
    .replace(/\b(?:\d+\s*[x×х]\s*){1,3}\d+(?:[.,]\d+)?\s*(?:mg|g|gr|kg|ml|cl|l|oz)\b\.?/gi, " ")
    .replace(/\b\d+\s*(?:x|×|х)\s*\d*\b/gi, " ")
    .replace(/\b\d+\s*(?:pack|pk|ct|buc)\.?\b/gi, " ")
    .replace(/\b\d+\s*p\b/gi, " ")
    .replace(/\b(?:master\s+carton|multipack|case|inner)\b/gi, " ");
}

function matchingBrandRule(value: string) {
  return BRAND_RULES.find(([pattern]) => pattern.test(value));
}

export function normalizeProductName(sourceName: string) {
  let name = decodeProductText(sourceName)
    .replace(/\S*�\S*/g, " ");
  name = removePackaging(name)
    .replace(/\(\s*\)/g, " ")
    .replace(/\s*[-–—]+\s*$/g, "")
    .replace(/\s+([,.)])/g, "$1")
    .replace(/[\s,;.\-–—]+$/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  const rule = matchingBrandRule(name);
  if (rule) name = name.replace(rule[0], rule[1]);
  return name;
}

const CATEGORY_ORDER = ["Instant & Ramen", "Ciocolată", "Gumă & Jeleuri", "Snacks & Chips", "Băuturi", "Bomboane"];

const CATEGORY_HOMOGLYPHS: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ж: "zh", з: "z", и: "i", й: "y", к: "k", л: "l",
  м: "m", н: "n", о: "o", п: "p", р: "p", с: "c", т: "t", у: "y", ф: "f", х: "h", ц: "ts", ч: "ch",
  ш: "sh", щ: "sch", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya", ё: "e", і: "i", ї: "i", є: "e", ґ: "g",
};

const DRINK_BRANDS =
  /^(coca[\s-]?cola|pepsi|fanta|sprite|7up|dr\.?\s*pepper|vimto|bundaberg|arizona|calypso|mogu\s*mogu|monster|red\s*bull|prime|tango|jones|quenched|x2|a&w|aw\b|day'?s|hata|caffe\s*bene|cinnabon|bumble|madam\s*hong)\b/i;

/** Text normalizat pentru clasificare: fără entități HTML, fără homoglife chirilice/OCR. */
function normalizeForCategory(value: string) {
  const text = decodeProductText(value)
    .replace(/[\u2010\u2011\u2012\u2013]/g, "-")
    .toLowerCase();
  return [...text].map((char) => CATEGORY_HOMOGLYPHS[char] ?? char).join("")
    .replace(/\blce\b/g, "ice")
    .replace(/\blced\b/g, "iced");
}

/**
 * Categoria se decide prin punctaj pe mai multe semnale (nume + brand), nu pe prima
 * potrivire — altfel „Coffee and Caramel Milk Chocolate" ajungea la băuturi.
 * Nu există categoria „Biscuiți": biscuiții merg la Ciocolată dacă au ciocolată în
 * nume, altfel la Snacks & Chips.
 */
export function inferProductCategory(sourceName: string, suppliedBrand?: string | null) {
  const text = ` ${normalizeForCategory(sourceName)} `;
  const brand = String(suppliedBrand ?? "");
  const scores: Record<string, number> = {
    "Instant & Ramen": 0,
    "Ciocolată": 0,
    "Gumă & Jeleuri": 0,
    "Snacks & Chips": 0,
    "Băuturi": 0,
    "Bomboane": 0,
  };
  const count = (patterns: RegExp[]) => patterns.filter((re) => re.test(text)).length;

  if (/\b\d+(?:[.,]\d+)?\s*(?:ml|cl|l)\b/.test(text)) scores["Băuturi"] += 5;

  scores["Băuturi"] += 3 * count([
    /\b(cola|sodas?|lemonades?|juices?|nectars?|drinks?|băutur|beverages?|energy|energizant|hydration|water|apă|sparkling|tonic|mojito|slush|smoothies?|frappes?|root\s*beers?|ginger\s*ales?)\b/,
    /\b(fanta|sprite|pepsi|7up|coca[- ]?cola|arizona|calypso|bundaberg|mogu\s*mogu|vimto|dr\.?\s*pepper|red\s*bull|prime|tango|jones|quenched|x2)\b/,
    /\b(day'?s\s+(?:grape|orange|pineapple|apple|lemon|cherry|peach|strawberry)|hata|caffe\s*bene|cinnabon|bumble|madam\s*hong)\b/,
  ]);
  if (
    /\b(iced\s+tea|ice[- ]tea|black\s+tea|green\s+tea|ceai|tea\b|coffee|latte|mocha|cappuccino|bubble\s+tea)\b/.test(text) &&
    !/\b(gumm|jelly|chocolate|ciocolat|cookie|biscuit|cake|wax)\b/.test(text)
  ) {
    scores["Băuturi"] += 3;
  }
  if (DRINK_BRANDS.test(brand)) scores["Băuturi"] += 3;

  scores["Ciocolată"] += 2 * count([
    /\b(chocolate|ciocolat|choco|cocoa|cacao|pralines?|pralin|truffles?|trufe|ganache|nutella|kinder|snickers|twix|kit\s*kat|bounty|mars\b|milky\s*way|maltesers?|toblerone|cadbury|hershey|reese|ferrero|lindt|after\s*eight|m&m|aero\b|fudge)\b/,
  ]);

  scores["Gumă & Jeleuri"] += 2 * count([
    /\b(gummies?|gummy|jellies?|jelly|jeleu|peelerz|haribo|marshmallows?|bezele|licorice|liquorice|chews?|chewy|taffy|bubble\s*gums?|gums?|gumă|jelly\s*beans|belts?)\b/,
  ]);

  scores["Bomboane"] += 2 * count([
    /\b(candy|sweets|bonbons?|bomboane|pastille|drops?|lollipops?|lollies?|popping|fizzy|sherbet|sours?|supersour|wax|dip(?:s|&licks?))\b/,
  ]);

  scores["Snacks & Chips"] += 2 * count([
    /\b(chips?|chipsuri|crisps?|pringles|lay'?s|lays|cheetos|doritos|takis|cheez[\s-]*its?|popcor|pretzels?|nuts?|peanuts?|pistachios?|cashews?|nachos|tortilla|snacks?|jerky|seaweed|stripz|crackers?)\b/,
  ]);

  scores["Instant & Ramen"] += 3 * count([
    /\b(ramen|noodles?|buldak|tangle|udon|yakisoba|instant\s*pasta|pasta)\b/,
  ]);

  // Biscuiții nu mai au categorie proprie.
  const biscuitScore = 2 * count([
    /\b(biscuits?|biscuiți|cookies?|oreo|wafers?|waffles?|toast'?em|pop[\s-]*tarts?|cakes?|croissants?|brownies?|donuts?|muffins?)\b/,
  ]);

  const winner = CATEGORY_ORDER.reduce((best, category) =>
    scores[category] > scores[best] ? category : best
  );
  const hasOtherSignal = CATEGORY_ORDER.some((category) => scores[category] > 0);

  if (biscuitScore > 0 && biscuitScore >= scores[winner]) {
    return scores["Ciocolată"] > 0 ? "Ciocolată" : "Snacks & Chips";
  }
  return hasOtherSignal ? winner : "Bomboane";
}

export function inferProductBrand(sourceName: string, suppliedBrand?: string | null) {
  const cleanName = normalizeProductName(sourceName);
  const fromName = matchingBrandRule(cleanName);
  if (fromName) return fromName[1];

  const cleanBrand = suppliedBrand ? decodeProductText(suppliedBrand).trim() : "";
  if (cleanBrand && !/^generic$/i.test(cleanBrand)) {
    const fromSupplied = matchingBrandRule(cleanBrand);
    return fromSupplied?.[1] ?? cleanBrand;
  }

  const firstToken = cleanName.match(/^[A-Za-zÀ-ÿ0-9][A-Za-zÀ-ÿ0-9'’&.+-]*/)?.[0];
  if (!firstToken || firstToken.length < 2) return "Altele";
  if (/^[A-Z0-9&.+-]+$/.test(firstToken) && firstToken.length <= 7) return firstToken;
  return firstToken.charAt(0).toUpperCase() + firstToken.slice(1).toLowerCase();
}
