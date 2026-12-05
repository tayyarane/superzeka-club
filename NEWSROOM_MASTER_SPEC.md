# SÜPERZEKA.CLUB — NEWSROOM MASTER SPEC (ANAYASA)

> **Durum:** Kalıcı Mimari & Editoryal Standart (Faz 1 Aktif)  
> **Vizyon:** TIME dergisi disiplinine sahip, %100 otonom, gürültüsüz, kanıta dayalı Türkçe yapay zeka ve teknoloji yayın organı.

---

## 1. Misyon ve Yayın Disiplini

SüperZeka.club bir "RSS özetleyici" veya "PR çeviri sitesi" değildir. Her dosya şu dört temel ilkeye uyar:

1. **Birincil Kaynak Önceliği:** İkincil teknoloji basınının yüzeysel özetleriyle yetinilmez; proje ana sitesi, GitHub deposu, arXiv/alphaXiv makalesi, Hugging Face kartı ve resmi laboratuvar blogları doğrudan okunur.
2. **Sıfır Dolgu, Sıfır Hype:** Gündemde 7.5/10 eşiğinin üzerinde gerçek değer yoksa haber üretilmez. Klişe başlıklar (`Yeni Bir Dönem`, `... Dönemi`, `Dönem Başlıyor`, `Çığır Açan`) ve çeviri Türkçesi (`form faktörü`, `oyun değiştirici`, `paradigma kayması`) kesinlikle yasaktır.
3. **İki Gerçek Okuma Katmanı:** Her haberde **01 Sade Anlatım** (250–350 kelime, sıfır gereksiz jargon, günlük hayattan 1 somut benzetme + 3 maddelik *Özetle Ne Değişti?*) ile **02 Derin Analiz** (550–900 kelime, tekrar yok, Markdown veri tablosu + *İşin Mutfağı* + *Eksik / Risk / Maliyet* + *Birincil Kaynaklar* + otomatik iç linkler) yapısal olarak birbirinden ayrılır.
4. **Telif ve Görsel Hijyen:** Üçüncü parti haber sitelerinden (TechCrunch, The Verge, Wired, Ars Technica vb.) asla görsel alınmaz. Kapaklarda yalnızca birincil kaynakların resmi lansman/grafik görselleri (Supabase Storage'a aynalanarak + kaynak atfıyla) veya İpek'in sıcak editoryal 16:9 özgün illüstrasyonları kullanılır.

---

## 2. Canlı Veritabanı ve Çalışma Ortamı Kontratı

Bu kontrat hiçbir güncellemede bozulmaz:

- **Kapak Görseli Kolonu:** `articles.cover_image` (asla `cover_image_url` kullanılmaz). Kaynak atfı `articles.cover_caption` kolonunda tutulur.
- **Kaynaklar Şeması:** `sources` tablosunda `beat` (`NOT NULL`) ve `desk` kolonları birlikte korunur.
- **Kuyruk & Meta Veri:** `pipeline_jobs.payload`, `pipeline_jobs.result` ve `articles.agent_meta` JSONB alanları boru hattı verisi, `ResearchDossier` ve GYY değerlendirme kayıtları için kullanılır.
- **Entegrasyon Güvenliği:** X OAuth 2.0 (PKCE) tokenları yalnızca RLS korumalı, `service_role` erişimli `integration_tokens` tablosunda tutulur.
- **Çalışma Ortamı:** Otonom motor doğrudan GitHub Actions üzerinde Node.js / `tsx` (`scripts/newsroom-runner.ts`) ile çalışır; yalnızca mevcut `GEMINI_API_KEY` ve `OPENROUTER_API_KEY` anahtarlarını kullanır (ek ücretli arama/görsel API'si gerektirmez).

---

## 3. Tam Otonom Boru Hattı Mimarisi (8 Adım)

```text
scan_sources (70+ Kaynak Radarı + Kümeleme + pgvector Dedup)
     │
     ▼
fact_check (Arda — Doğrulama & PR/Gürültü Eleme)
     │
     ▼
editor_select (Kaan GYY — 7.5/10 Kalite Eşiği, 0–4 Haber)
     │
     ▼
research_topic (Araştırma Masası — 1-Adım Birincil Kaynak Takibi + Gemini Grounding + Resmi Medya)
     │
     ▼
write_article (Masa Muhabirleri — Ayrı Ses + Sade/Derin Ayrımı + pgvector İç Link + Dizin Adayı)
     │
     ▼
editor_review (Kaan GYY Son Onay Kapısı — 0–100 Puanlama)
     ├── ≥ 80 Puan ──────────────────────────────────────┐
     ├── < 80 Puan (ilk tur, revision_count = 0)         │
     │      └─► write_article (maks 1 otomatik revizyon) │
     └── < 80 Puan (revizyon sonrası, revision_count = 1)│
            └─► status = 'draft' (siteyi kirletme, dur)  │
                                                         ▼
generate_cover_image (İpek Hibrit Medya — Resmi Birincil Görsel Aynalama veya Sıcak 16:9 İllüstrasyon)
     │
     ▼
generate_distribution (Ece — X Link-Cezasız Kanca + Yanıt, LinkedIn, Bülten Spotu | Faz 2: Instagram)
```

---

## 4. Ajan Kadrosu ve Masa Sesleri

| Ajan | Görev / Masa | Ses ve Sorumluluk |
| :--- | :--- | :--- |
| **Arda** | Doğrulama (`fact_check`) | PR şişirmesini, klik tuzağını ve yapay zeka dışı gürültüyü eler. |
| **Kaan (GYY)** | Seçki & Son Onay (`editor_select`, `editor_review`) | 7.5/10 gündem seçkisi yapar; yazılan her dosyayı `ResearchDossier` ile kıyaslayıp 0–100 puanlar. |
| **Araştırma Masası** | Birincil Kaynak & Grounding (`research_topic`) | Kaynak HTML'den GitHub/arXiv/alphaXiv/HF/proje/YouTube linklerini izler, Gemini Google Search Grounding ile benchmark & kısıtları çıkarır. |
| **Defne** | Modeller & Kod (`models_code`) | Kıdemli, şüpheci ML mühendisi: mimari fark, benchmark geçerliliği, açık kaynak ağırlıkları, çıkarım maliyeti. |
| **Tarık** | Ekonomi & Dizin (`economy_eco`) | Birim ekonomi, dağıtım kanalı, rekabet hendeği (moat), fiyatlama ve pazar etkisi analisti. |
| **Selin** | Bilim & Eğitim (`science_edu`) | Hakemli kanıt, deney tasarımı, tekrarlanabilirlik ve akademik sınırlılık odaklı bilim muhabiri. |
| **Mert** | Medya & Üretim (`media_prod`) | Yaratıcı iş akışı, üretim hızı, telif hakkı ve gerçek stüdyo pratiği uzmanı. |
| **İpek** | Hibrit Görsel (`generate_cover_image`) | Birincil resmi lansman görseli varsa Supabase Storage'a aynalar; yoksa sıcak krem/bej/terakota 16:9 dergi kapağı üretir (sıfır hex kodu, sıfır metin). |
| **Ece** | Dağıtım (`generate_distribution`) | Link-cezasız X ana kancası (≤220 krk, 0 emoji/hashtag/link) + URL yanıtı, LinkedIn metni, Haftalık Z Raporu spotu. Günlük X kotası varsayılan `8` (`site_settings` ile ayarlanabilir). |

---

## 5. SEO, Hafıza ve Ekosistem Entegrasyonu

- **Otomatik İç Linkleme (`pgvector`):** `write_article` sırasında `0.55–0.84` benzerlik aralığındaki 1–2 yayındaki SüperZeka.club makalesi bağlama eklenir ve Derin Analiz içinde doğal Markdown iç linki (`[Başlık](/nabiz/slug)`) kurulur.
- **Yapısal Veri:** Tüm `/nabiz/[slug]` sayfaları Google Rich Results uyumlu `NewsArticle` JSON-LD şeması, canonical URL, Open Graph (`16:9` kapak) ve `summary_large_image` X Card metadata'sı üretir.
- **Otonom Dizin Beslemesi:** Haberde somut yeni bir AI aracı/modeli/platformu tanıtılıyorsa, `tools` tablosuna duplicate kontrolüyle `status: 'draft'` aday kartı olarak bırakılır (non-blocking).

---

## 6. Faz 1 vs Faz 2 Yol Haritası

### Faz 1 — Aktif ve Canlı
- [x] Native GitHub Actions v2 motoru (`scripts/newsroom-runner.ts`), 70+ kaynaklı 5 katmanlı radar ve Sıfır Zombi Reaper.
- [x] `research_topic` Web Taramalı Araştırma Ajanı (`src/lib/researcher.ts`: 1-adım birincil kaynak takibi + Gemini Google Search Grounding + telif uyumlu resmi medya çıkarımı).
- [x] 4 ayrı masa muhabiri sesi ve yapısal **Sade Anlatım (250–350w)** / **Derin Analiz (550–900w)** ayrımı.
- [x] `editor_review` Kaan (GYY) 0–100 kalite kapısı ve maksimum 1 otomatik revizyon döngüsü (`revision_count = 1`).
- [x] İpek Hibrit Görsel Motoru (resmi birincil görsel aynalama + sıfır hex kodlu sıcak editoryal 16:9 üretim).
- [x] `pgvector` otomatik iç linkleme, `NewsArticle` JSON-LD yapısal veri, otonom Dizin aday kaydı ve günlük X kotasının `8`'e yükseltilmesi.

### Faz 2 — Planlanan Genişlemeler
- [ ] **X Premium Format Seçici:** Ece'nin haberin yoğunluğuna göre otomatik olarak *Tekil Kanca + Yanıt*, *Uzun Form Analiz (X Premium Long-form)* veya *4–6 Kartlı Veri Thread* formatını seçmesi.
- [ ] **Instagram 4:5 Carousel Motoru:** İpek + Ece ortak hattıyla yüksek puanlı (≥90) dosyalardan 5–7 slaytlık İsviçre ızgaralı 4:5 (`1080×1350`) görsel carousel paketleri üretilmesi.
- [ ] **Haftalık Analitik Geri Besleme Döngüsü:** `articles.views`, X tıklama/yer imi oranları ve bülten açılma metriklerini haftalık özetleyip Kaan'ın seçim ağırlıklarına (`editor_select`) ve muhabir geri bildirim kurallarına (`agent_rules`) otomatik yansıtan kapalı çevrim öğrenme katmanı.
