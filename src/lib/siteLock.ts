/**
 * Pre-launch access control helpers.
 *
 * The password gate itself lives in `src/proxy.ts` (HTTP Basic Auth, enforced before any
 * route renders). These helpers let the rest of the app react to the same state:
 * robots/sitemap/metadata back off while the site is locked, and the order API refuses
 * writes while orders are closed.
 */

/**
 * Site-ul este public. Blocarea se activează doar dacă `SITE_LOCK_ENABLED=true`
 * (și atunci e nevoie și de `SITE_LOCK_PASSWORD`), ca la lansare să fie deschis
 * fără să depindă de variabile rămase în Vercel.
 */
export function isSiteLocked(): boolean {
  return process.env.SITE_LOCK_ENABLED?.trim().toLowerCase() === "true"
    && Boolean(process.env.SITE_LOCK_PASSWORD?.trim());
}

/**
 * Comenzile sunt OPRITE implicit. Se deschid cu `ORDERS_ENABLED=true` în environment
 * (Vercel) — citită la runtime, deci nu e nevoie de modificări de cod.
 * Catalogul rămâne vizibil; doar plasarea comenzilor este blocată.
 */
export function ordersEnabled(): boolean {
  return process.env.ORDERS_ENABLED?.trim().toLowerCase() === "true";
}
