/* eslint-disable @typescript-eslint/no-require-imports */
// Aplică noua clasificare pe coloana `category` (doar ea; nimic altceva nu se atinge).
// Rulare: node --env-file=.env.local scripts/apply-categories.js [--dry]
const { inferProductCategory } = require("../src/lib/productNormalization.ts");
const { createSqlClient, resolveConnectionString } = require("../src/lib/db.ts");

const dry = process.argv.includes("--dry");

(async () => {
  const sql = createSqlClient(resolveConnectionString());
  const rows = await sql`SELECT uid, name, source_name, brand, category FROM products`;

  const changes = [];
  for (const row of rows) {
    const category = inferProductCategory(row.source_name || row.name, row.brand);
    if (category !== row.category) changes.push({ uid: row.uid, from: row.category, to: category, name: row.name });
  }

  const byMove = new Map();
  for (const change of changes) {
    const key = `${change.from} -> ${change.to}`;
    byMove.set(key, (byMove.get(key) || 0) + 1);
  }

  console.log(`produse: ${rows.length} | de schimbat: ${changes.length}${dry ? " (dry-run, nu scriu)" : ""}`);
  [...byMove.entries()].sort((a, b) => b[1] - a[1]).forEach(([k, n]) => console.log("  ", k.padEnd(40), n));

  if (!dry && changes.length > 0) {
    for (let i = 0; i < changes.length; i += 100) {
      const chunk = changes.slice(i, i + 100);
      await sql.transaction((txn) =>
        chunk.map((change) => txn`UPDATE products SET category = ${change.to} WHERE uid = ${change.uid}`)
      );
    }
    const [left] = await sql`SELECT COUNT(*)::int AS n FROM products WHERE category = 'Biscuiți'`;
    console.log(`aplicat. produse rămase cu categoria Biscuiți: ${left.n}`);
  }
  process.exit(0);
})().catch((error) => { console.error("ERR", error.message); process.exit(1); });
