import nextHandler from "./.open-next/worker.js";

/**
 * Tek Patron Kuralı:
 * Otonom zamanlama yalnızca GitHub Actions (`.github/workflows/autonomous-cron.yml`)
 * üzerinden yürür. Cloudflare Workers `scheduled()` handler'ı kalıcı olarak no-op
 * bırakılmıştır; saat başı zombi `scan_sources` üretimi kesin olarak kapalıdır.
 */
const customWorker = {
  fetch: nextHandler.fetch,

  async scheduled(_controller, _env, _ctx) {
    // Kalıcı no-op: zamanlama tek patronu GitHub Actions'tır.
    return;
  },
};

export default customWorker;
