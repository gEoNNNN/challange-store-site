# Panoul administrativ

## Ce este

`/admin/products` — listează produsele exact ca pe site și permite **schimbarea imaginii**, **scoaterea
din stoc** și, din fila **„Ascunse"**, **readucerea pe site**.

Comutatorul din toolbar are două filtre, identice cu regula din `/api/products`:

- **Pe site** — `depot_stock > 0` și preț ≥ 35 MDL (sau produs aprobat manual);
- **Ascunse** — restul: stoc 0 în ERP, preț sub 35 MDL, sau scos manual din stoc.

Butonul **„Readu pe site"** (`POST /api/admin/product-stock` cu `action: "show"`) reface stocul din
referința `stock_hidden_baseline` și setează `show_below_min_price = TRUE`, ca produsul să apară și
sub pragul de 35 MDL. Un produs cu 0 în ERP nu poate fi readus (răspunde 409) — apare singur când
sync-ul aduce stoc.

A **ascundere** se salvează în tabelul `hidden_products` (`uid`, `hidden_at`, `stock_before`) — sync-ul
nu scrie niciodată în el, deci produsele ascunse nu se pot pierde, orice s-ar întâmpla cu rândul din
`products`. „Readu pe site" șterge rândul și reface stocul din `stock_before`.

Sync-ul folosește **doar depozitul central** (Teatrului) pentru stoc; marfa din celelalte magazine nu
se vinde online. Produsele care există în ERP dar nu încă în baza noastră se adaugă la fiecare rulare,
imediat (nu așteaptă cursorul), cu descriere și imagine căutate pe net.

## Analitics (`/admin/analytics`)

Compară ERP-ul (din cache-ul sync-ului) cu site-ul: câte produse sunt în programă, câte sunt pe site,
câte sunt ascunse manual / din lipsă de stoc / din pragul de 35 MDL, produsele noi în ultimele 7/30/90
zile (după `DateCreated` din ERP) și lista „în ERP cu stoc, dar nu pe site" cu motivul fiecăruia.

Fluxul butonului „Schimbă imaginea”:

1. se caută automat cu **Serper Images** (`SERPER_API_KEY`), folosind numele de la furnizor;
2. se afișează 10–12 rezultate; alegi unul;
3. imaginea aleasă se descarcă, se optimizează (webp, max 1200 px) și se urcă pe **R2**;
4. `products.image_url` se actualizează în DB cu URL-ul nou → apare imediat pe site.

Nu se salvează nimic până când alegi tu o imagine.

## Configurare

Variabile de mediu necesare (Vercel → Settings → Environment Variables):

| Variabilă | De unde o găsești | Rol |
| --- | --- | --- |
| `ADMIN_PASSWORD` | o alegi tu | parola panoului `/admin` (separată de parola site-ului) |
| `SERPER_API_KEY` | serper.dev | căutarea de imagini |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_PUBLIC_URL` | `.env.local` | upload-ul imaginilor |
| `SITE_LOCK_USER`, `SITE_LOCK_PASSWORD` | `.env.local` | parola site-ului; API-ul admin o acceptă și pe aceasta |

Fără `ADMIN_PASSWORD`, `/admin` răspunde 503 cu un mesaj explicit.

## Local

```bash
npm run dev
# http://localhost:3000/admin/products
```

Parola din `.env.local`: `ADMIN_PASSWORD=challenge-admin-2026` (schimb-o).

## Utilitar offline (fără panou)

```bash
node --env-file=.env.local scripts/repair-product-images.js --check
node --env-file=.env.local scripts/repair-product-images.js --apply
```

Găsește singur imagini lipsă sau greșite și le mută pe R2, folosind aceeași cheie Serper.
