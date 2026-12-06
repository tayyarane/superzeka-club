# SÜPERZEKA.CLUB — NEWSROOM MASTER SPEC (TEK GERÇEK PROJE DEFTERİ)

> **Durum:** Kalıcı Yayın Anayasası (12 Ajanlı Tam Yayın Merkezi — Faz 1 Aktif)  
> **Vizyon:** TIME ve The Economist disiplinine sahip, sıfır gürültülü, kanıta dayalı, %100 otonom Türkçe yapay zeka ve teknoloji yayın organı.

---

## 1. Kırmızı Çizgiler ve Canlı Veritabanı Kontratı

Bu kurallar hiçbir güncellemede bozulmaz:

1. **Kadro Koruma Kuralı:** Çekirdek 12 ajandan (`kaan`, `kerem`, `arda`, `defne`, `mert`, `selin`, `tarik`, `emre`, `zeynep`, `ipek`, `ece`, `bora`) hiçbiri silinmez.
2. **Kapak Görseli Kolonu:** `articles.cover_image` tek gerçek kapak kolonu olarak kullanılır (asla `cover_image_url` yazılmaz). Kaynak atfı `articles.cover_caption` kolonunda tutulur.
3. **Kaynaklar Şeması:** `sources` tablosunda `beat` (`NOT NULL`, 6 kanonik anahtar) ve `desk` (Türkçe masa adı) kolonları her zaman birlikte ve senkron tutulur.
4. **Tek Patron Kuralı (Zamanlama):** Otonom tarama ve üretim zamanlaması **yalnızca GitHub Actions** (`.github/workflows/autonomous-cron.yml` → `scripts/newsroom-runner.ts`) üzerinden yürür. Cloudflare Worker cron (`wrangler.jsonc` / `custom-worker.mjs`) kalıcı olarak kapalıdır; saat başı zombi `scan_sources` üretimi yasaktır.
5. **Güvenli Token İzolasyonu:** X OAuth 2.0 (PKCE) tokenları yalnızca RLS korumalı, `service_role` erişimli `integration_tokens` tablosunda tutulur.
6. **Telif & Görsel Hijyeni:** Üçüncü parti basın sitelerinden (TechCrunch, The Verge, Wired, Ars Technica vb.) asla görsel alınmaz. Görsel üretim promptlarında asla hex renk kodu, harf, rakam veya marka adı geçmez.

---

## 2. 12 Ajanlık Tam Yayın Kadrosu

| # | Slug | İsim | Birim / Masa | `beat` Anahtarı | Birincil / Yedek Model |
| :-: | :--- | :--- | :--- | :--- | :--- |
| 1 | `kaan` | **Kaan** | Genel Yayın Yönetmeni (Sabah Seçki & Akşam Baskı Onayı) | `editorial` | `openai/gpt-4o` / `gemini-2.5-flash` |
| 2 | `kerem` | **Kerem** | Saha & Belge Araştırma Şefi | `research` | `gemini-2.5-flash` (Google Search Grounding) / `gemini-2.0-flash` |
| 3 | `defne` | **Defne** | Modeller & Kod Masası | `models_code` | `anthropic/claude-sonnet-5` / `openai/gpt-4o` |
| 4 | `mert` | **Mert** | Medya & Üretim Masası | `media_prod` | `anthropic/claude-sonnet-5` / `openai/gpt-4o` |
| 5 | `selin` | **Selin** | Bilim, Sağlık & Eğitim Masası | `science_edu` | `anthropic/claude-sonnet-5` / `openai/gpt-4o` |
| 6 | `tarik` | **Tarık** | Ekonomi, Ekosistem & Dizin Masası | `economy_eco` | `anthropic/claude-sonnet-5` / `openai/gpt-4o` |
| 7 | `emre` | **Emre** | Donanım, Robotik & Fiziksel AI Masası | `hardware_robotics` | `anthropic/claude-sonnet-5` / `openai/gpt-4o` |
| 8 | `zeynep` | **Zeynep** | Politika, Güvenlik, Telif & Toplum Masası | `policy_society` | `anthropic/claude-sonnet-5` / `openai/gpt-4o` |
| 9 | `arda` | **Arda** | Doğrulama (Fact-Check) Denetçisi | `fact_check` | `openai/gpt-4o` / `gemini-2.5-flash` |
| 10 | `ipek` | **İpek** | Görsel Yönetmen (Hibrit Medya) | `visuals` | `gemini-2.5-flash-image` / `google/gemini-2.5-flash-image` |
| 11 | `ece` | **Ece** | Sosyal Medya & Dağıtım Direktörü | `distribution` | `gemini-2.5-flash` / `openai/gpt-4o-mini` |
| 12 | `bora` | **Bora** | Analitik & Büyüme Direktörü | `growth` | `gemini-2.5-flash` / `openai/gpt-4o-mini` |

---

## 3. 7 Birimli Yayın Akışı ve Masalar Arası Teslim Sözleşmesi

```text
[Birim 1] İstihbarat & Gündem
  scan_sources (6 Masa Kaynak Radarı + Bora 6-Masa Denge Brifingi)
  └─► fact_check (Arda Ön Sinyal Eleme)
  └─► editor_select (Kaan Sabah Masası — 7.5/10 Eşik + 6 Masa Denge Brifingi)
        Teslim Çıktısı: Haber Brifingi (Pitch)
        │
        ▼
[Birim 2] Saha & Belge Araştırması (`research_topic` — Kerem)
  1-Adım Birincil Kaynak Takibi + Paywall/Çöp Filtresi + Gemini Google Search Grounding
        Teslim Çıktısı: 5 Kutulu Kilitli Dossier
          • box1_facts_chronology       (Ham gerçekler & kronoloji)
          • box2_verified_numbers       (Doğrulanmış sayılar veya kilitli "VERİ YOK")
          • box3_mechanism_constraints  (Teknik/stratejik mekanizma & kısıtlar)
          • box4_primary_links          (Paywallsız birincil URL havuzu)
          • box5_official_media         (Yalnızca birincil kaynak telifsiz görseller)
        Durdurma Yetkisi (Kill Switch): Doğrulanmış içerik + grounding < 600 karakter
        veya yalnızca paywall/çöp ise haber yazılmadan öldürülür.
        │
        ▼
[Birim 3] İhtisas Yazarları (`write_article` — 6 Masa Yazarı)
  Defne / Mert / Selin / Tarık / Emre / Zeynep (DB tam system_prompt + agent_rules)
        Teslim Çıktısı: İki Katmanlı Taslak + Dizin Adayı
          • 01 Sade Anlatım (220–320 kelime, 0 jargon, 1 günlük benzetme, 3 maddelik "## Özetle Ne Değişti?")
          • 02 Derin Analiz (550–850 kelime, 0 tekrar; box2 != "VERİ YOK" ise Markdown tablo,
            box2 == "VERİ YOK" ise ASLA tablo yok; "## İşin Mutfağı", "## Eksik / Risk / Maliyet",
            birincil görsel + "*Kaynak: ...*", 1–2 iç link, "## Birincil Kaynaklar")
        Kural: Kerem'in Kilitli Dossier'ı dışından tek sayı veya iddia eklenemez.
        │
        ▼
[Birim 4] Doğrulama Masası (`post_fact_check` — Arda, Bağımsız LLM Çağrısı)
  Girdi: Kesintisiz Tam Taslak + Kerem'in 5 Kutulu Dossier'ı
        Teslim Çıktısı: T1–T2 Raporu
          • T1_zero_hallucination (PASS/FAIL + birebir alıntı)
          • T2_table_honesty      (PASS/FAIL + kanıt)
        Durdurma Yetkisi: Tek uydurma veri/sayı = FAIL.
        │
        ▼
[Birim 5] Yazı İşleri & Baskı Onayı (`editor_review` — Kaan Akşam Masası, Bağımsız LLM Çağrısı)
  Girdi: Kesintisiz Tam Taslak + Masa Profili + Arda T1–T2 Raporu + İç Link Aday Sayısı
        Teslim Çıktısı: K1–K6 Siyah-Beyaz Baskı Cetveli
          • K1_layer_separation        (Kırmızı Çizgi)
          • K2_simple_structure_jargon (Kırmızı Çizgi)
          • K3_cliche_hygiene          (Kırmızı Çizgi — copy-edit ile onarılabilir)
          • K4_desk_fingerprint        (Masa sorgulama ekseni & imza kuralı)
          • K5_concrete_critique       (Somut Eksik/Risk/Maliyet)
          • K6_seo_packaging           (Somut başlık, 130–165 krk spot, iç link — copy-edit ile onarılabilir)
        Karar Kuralı:
          ├── T1–T2 ve K1–K6 Tümü PASS ──────────────────────────────► [Birim 6]
          ├── T1/T2/K1/K2/K4/K5 FAIL (ilk tur, revision_count = 0)
          │     └─► Cerrahi Revizyon (write_article'a TAM önceki makale + yalnız FAIL satırları)
          ├── Revizyon sonrası T1 FAIL ──► KESİN DURDUR (status='draft', dağıtım yok)
          └── Revizyon sonrası T1 & T2 PASS ama yalnız K3/K6 FAIL
                └─► Kaan `copy_edit_patch` ile yerinde düzeltip ─────► [Birim 6]
        │
        ▼
[Birim 6] Görsel & Medya Yönetimi (`generate_cover_image` — İpek)
  1) Kerem `box5_official_media` içinde doğrulanmış birincil görsel varsa Supabase Storage'a aynala + atıf yaz.
  2) Yoksa 6 masa motifinden sıcak gün ışığı / keten krem / traverten / terakota 16:9 kapak üret (0 hex, 0 metin).
        │
        ▼
[Birim 7] SEO, Büyüme & Dağıtım (`generate_distribution` — Ece + Bora)
  NewsArticle JSON-LD, pgvector + SQL fallback iç linkleme, Otonom Dizin adayı,
  X çift görsel kirliliğini engelleyen yapılandırılabilir `x_post_format`
  (varsayılan `single_image_clean_reply`, günlük kota `8`), LinkedIn, Haftalık Z Raporu.
```

---

## 4. 6 İhtisas Masası ve Zanaat Standartları

| `beat` Anahtarı | Türkçe Masa Etiketi | Muhabir | Sorgulama Ekseni |
| :--- | :--- | :--- | :--- |
| `models_code` | Modeller & Kod | **Defne** | Mimari kırılma vs ölçekleme, eval sızıntısı, açık ağırlık/lisans, çıkarım maliyeti |
| `media_prod` | Medya & Üretim | **Mert** | Gerçek stüdyo iş akışı, karakter/ışık/kurgu tutarlılığı, ticari telif riski |
| `science_edu` | Bilim, Sağlık & Eğitim | **Selin** | Hakemli dergi vs preprint, deney tasarımı/kontrol grubu, tekrarlanabilirlik |
| `economy_eco` | Ekonomi, Ekosistem & Dizin | **Tarık** | Birim ekonomi, dağıtım kanalı & rekabet hendeği (moat), etkilenen somut rakip |
| `hardware_robotics` | Donanım, Robotik & Fiziksel AI | **Emre** | Watt, VRAM/bant genişliği, pil/soğutma, aktüatör, tedarik zinciri & saha yükü |
| `policy_society` | Politika, Güvenlik, Telif & Toplum | **Zeynep** | Bağlayıcı yaptırım vs gönüllü beyan, hukuki açık kapı/gri alan, toplumsal emsal |

---

## 5. Tek Haberlik Laboratuvar Testi

Tam otomasyonu tetiklemeden tek bir URL ile **Kerem → Yazar → Arda (T1–T2) → Kaan (K1–K6 + Cerrahi Revizyon / Copy-Edit) → İpek** zincirini doğrulamak için:

```bash
npm run newsroom:test-single -- --url "<HABER_URL>" --desk "<beat|auto>"
```

Çıktı yalnızca `status: 'draft'` olarak Supabase'e kaydedilir ve X'te paylaşılmaz.

---

## 6. Faz 1 vs Faz 2 Yol Haritası

### Faz 1 — Aktif ve Kilitli
- [x] 12 Ajanlı Kadro (`kaan`, `kerem`, `arda`, `defne`, `mert`, `selin`, `tarik`, `emre`, `zeynep`, `ipek`, `ece`, `bora`) ve 6 İhtisas Masası.
- [x] Kerem 5 Kutulu Kilitli Dossier, Paywall/Çöp Filtresi, Gemini Grounding (`gemini-2.5-flash` → `gemini-2.0-flash`) ve `<600` karakter Kill Switch.
- [x] Bağımsız Arda (`T1–T2`) + Bağımsız Kaan (`K1–K6` Siyah-Beyaz Baskı Cetveli + Cerrahi Revizyon + `copy_edit_patch`).
- [x] Bora 6 Masa Denge Motoru (`site_settings.bora_latest_brief` → Kaan Sabah Masası).
- [x] İpek Hibrit 6-Masa Görsel Motoru ve Ece X Çift Görsel Kirliliği Temizliği (`x_post_format`, kota `8`).
- [x] Tek Patron Zamanlama (Cloudflare Worker cron kapalı, yalnızca GitHub Actions).
- [x] `npm run newsroom:test-single` Altın Örnek laboratuvar scripti.

### Faz 2 — Planlanan Genişlemeler
- [ ] **X Premium Format Seçici:** Ece'nin yoğunluk skoruna göre *Tekil Kanca + Temiz Yanıt*, *X Premium Uzun Form* veya *Veri Thread* seçimi.
- [ ] **Instagram 4:5 Carousel Motoru:** Onaylı dosyalardan İpek + Ece ortak 1080×1350 kaydırmalı bilgi serileri.
- [ ] **Kapalı Çevrim Haftalık Öğrenme:** Bora'nın okunma, yer imi ve tıklama analizlerinden `agent_rules` önerileri üretmesi.
