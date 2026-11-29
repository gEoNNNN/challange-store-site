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
 * Comenzile sunt active. Pentru o oprire temporară, schimbă valoarea în `false`
 * (nu depinde de variabile de mediu, ca să nu rămână blocat din greșeală).
 */
export function ordersEnabled(): boolean {
  return true;
}
