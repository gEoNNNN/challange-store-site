/* eslint-disable @typescript-eslint/no-require-imports */
// Completează descrierile lipsă cu text căutat pe net (Serper). Scrie DOAR coloana description,
// și doar acolo unde e goală. Rulare:
//   node --env-file=.env.local scripts/fill-descriptions.js --limit=20 [--dry]
const { createSqlClient, resolveConnectionString } = require("../src/lib/db.ts");

const args = process.argv.slice(2);
const limitArg = args.find((a) => a.startsWith("--limit="));
const limit = limitArg ? Number(limitArg.split("=")[1]) : 20;
const dry = args.includes("--dry");
const apiKey = process.env.SERPER_API_KEY?.trim();

function cleanText(value) {
  return String(value ?? "")
    .replace(/&amp;/g, "&")
    .replace(/&#39;|&#039;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function searchDescription(query, name, brand) {
  const response = await fetch("https://google.serper.dev/search", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-API-KEY": apiKey },
    body: JSON.stringify({ q: query, gl: "md", hl: "ro", num: 5 }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`Serper ${response.status}: ${(await response.text()).slice(0, 120)}`);
  const data = await response.json();
  const candidates = [];
  if (data.knowledgeGraph?.description) candidates.push(data.knowledgeGraph.description);
  if (data.answerBox?.snippet) candidates.push(data.answerBox.snippet);
  if (data.answerBox?.answer) candidates.push(data.answerBox.answer);
  for (const item of data.organic ?? []) candidates.push(item.snippet ?? "");

  const junk = /\b(buy|cumpără|add to (cart|basket)|shop now|order online|free delivery|in stock|out of stock|price|preț|lei)\b|[£$€]/i;
  const blocklist = /amazon\.|ebay|aliexpress|emag|stare nou[aă]|culoare:|исполнител|wikipedia|facebook|tiktok|youtube/i;
  const foodWords = /\b(candy|candies|chocolate|gum|gummy|gummies|snack|biscuit|cookie|drink|flavou?r|sweet|sour|juice|soda|chew|jelly|lollipop|cereal|crisps|chips)\b/i;

  const nameTokens = String(`${name} ${brand || ""}`)
    .toLowerCase()
    .split(/[^a-z0-9ăâîșț]+/i)
    .filter((token) => token.length >= 4);

  for (const candidate of candidates.map(cleanText)) {
    if (candidate.length < 60 || junk.test(candidate) || blocklist.test(candidate)) continue;
    const lowered = candidate.toLowerCase();
    const matches = nameTokens.filter((token) => lowered.includes(token)).length;
    // Acceptăm doar dacă textul chiar vorbește despre produs: minim 2 cuvinte comune,
    // sau unul singur + un cuvânt care arată că e mâncare/dulce.
    if (matches >= 2 || (matches >= 1 && foodWords.test(candidate))) return candidate.slice(0, 600);
  }
  return null;
}

(async () => {
  if (!apiKey) throw new Error("SERPER_API_KEY lipsește din .env.local");
  const sql = createSqlClient(resolveConnectionString());
  const rows = await sql`
    SELECT uid, name, brand FROM products
    WHERE description IS NULL OR description = ''
    ORDER BY name
    LIMIT ${limit}
  `;
  console.log(`produse fără descriere: ${rows.length}${dry ? " (dry-run)" : ""}`);

  let filled = 0;
  let skipped = 0;
  for (const row of rows) {
    const query = [row.name, row.brand && row.brand !== "Generic" ? row.brand : ""].filter(Boolean).join(" ").trim();
    try {
      const description = await searchDescription(query, row.name, row.brand);
      if (!description) {
        skipped++;
        console.log("  -", row.name.slice(0, 46).padEnd(46), "| nimic utilizabil");
        continue;
      }
      if (!dry) {
        await sql`UPDATE products SET description = ${description} WHERE uid = ${row.uid} AND (description IS NULL OR description = '')`;
      }
      filled++;
      console.log("  +", row.name.slice(0, 46).padEnd(46), "|", description.slice(0, 60));
    } catch (error) {
      skipped++;
      console.error("  !", row.name.slice(0, 40), error instanceof Error ? error.message : error);
    }
    await new Promise((resolve) => setTimeout(resolve, 350));
  }
  console.log(`gata: completate ${filled}, sărite ${skipped}`);
  process.exit(0);
})().catch((error) => { console.error("ERR", error.message); process.exit(1); });
