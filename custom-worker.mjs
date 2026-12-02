import nextHandler from "./.open-next/worker.js";

const CRON_MAX_TICKS = 18;

const customWorker = {
  fetch: nextHandler.fetch,

  async scheduled(controller, env, ctx) {
    const runAutonomousCycle = async () => {
      const cronSecret =
        typeof env?.CRON_SECRET === "string" ? env.CRON_SECRET.trim() : "";

      const headers = {
        "Content-Type": "application/json",
        "x-cloudflare-cron": controller?.cron || "0 */2 * * *",
        ...(cronSecret
          ? {
              Authorization: `Bearer ${cronSecret}`,
              "x-cron-secret": cronSecret,
            }
          : {}),
      };

      const callInternal = (path) => {
        const req = new Request(`https://superzeka.club${path}`, {
          method: "POST",
          headers,
        });
        return nextHandler.fetch(req, env, ctx);
      };

      // 1) Admin panelindeki "Otonom Cron: AKTİF / DURAKLATILDI" durumunu kontrol et ve taramayı başlat
      const startRes = await callInternal("/api/admin/pipeline/cron");
      const startJson = await startRes.json().catch(() => ({}));

      if (!startRes.ok || startJson?.skipped) {
        console.log(
          "[superzeka-cron] Otonom akış atlandı:",
          startJson?.reason || startJson?.error || `HTTP ${startRes.status}`
        );
        return;
      }

      // 2) Tarama -> Arda -> Kaan -> Muhabir -> İpek -> Ece kuyruğunu sırayla işle
      let remaining =
        typeof startJson?.remainingPending === "number"
          ? startJson.remainingPending
          : 1;

      for (let step = 0; step < CRON_MAX_TICKS && remaining > 0; step += 1) {
        const tickRes = await callInternal("/api/admin/pipeline/tick");
        const tickJson = await tickRes.json().catch(() => ({}));

        if (tickJson?.status === "idle") break;
        remaining =
          typeof tickJson?.remainingPending === "number"
            ? tickJson.remainingPending
            : 0;
      }
    };

    ctx.waitUntil(runAutonomousCycle());
  },
};

export default customWorker;
