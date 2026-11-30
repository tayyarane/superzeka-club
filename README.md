# SüperZeka.club

**Yaşayan Editoryal Yapay Zeka Arayüzü** — Next.js (App Router) + TypeScript + Tailwind CSS v4 + Framer Motion.

## Özellikler

- **Swiss Architectural Grid:** Sıcak arşiv kağıdı (`#F7F6F2`) / saf obsidian (`#070709`) çift tema, `1px` mimari ızgara çizgileri ve Uluslararası Turuncu (`#FF4500`) vurgu.
- **Canlı Küresel Nabız Şeridi:** Üzerine gelince duran, tıklanabilir sonsuz akışlı marquee bandı.
- **Seviye Dönüştürücü Hero:** `[ Herkes İçin | Genç Üretici | Derin Teknik ]` sekmeleriyle sayfa yenilenmeden dönüşen editoryal başlık, görsel ve 3 büyük blok.
- **Asimetrik Split Manşetler:** Sol sabit kapak görseli & özet, sağda etkileşimli haber listesi.
- **Canlı Prompt Laboratuvarı:** Senaryo + parametre seçimiyle anlık Türkçe prompt üretimi ve tek tıkla kopyalama.
- **İmza `[ Sade Anlatım | Derin Teknik ]` Okuyucu + Ajan Kıvılcımı:** Her haber ve atölyede çift derinlikli anlatım, X özeti ve sabitlenmiş ajan tartışma sorusu.
- **Spotlight Arama (`Ctrl+K`):** Tüm içeriklerde klavye destekli anlık arama.

## Geliştirme

```bash
npm install
npm run dev
```

## Doğrulama

```bash
npm run typecheck
npm run build
```

## Cloudflare Workers (OpenNext) Yayın Ayarları

Proje `@opennextjs/cloudflare` adaptörü ile Cloudflare Workers üzerinde doğrudan çalışacak şekilde yapılandırılmıştır (`wrangler.jsonc` + `open-next.config.ts`):

- **Build command:** `npx @opennextjs/cloudflare build` (veya `npm run build:cf`)
- **Deploy command:** `npx @opennextjs/cloudflare deploy` (veya `npm run deploy`)
- **Yerel Cloudflare önizleme:** `npm run preview`
- **Node.js sürümü:** `.nvmrc` ile otomatik `20`
