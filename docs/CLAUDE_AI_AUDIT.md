# Audit AI Food Recognition — NutriBalance

**Tanggal:** 2026-12-15/16
**Ruang lingkup:** `backend/app/ai/**`, `backend/app/modules/food_recognition/**`, konfigurasi `backend/.env`, pemetaan TKPI, dan tampilan hasil scan frontend.

## 1. Penyebab fallback ke MockVisionProvider

`backend/.env` sebelumnya **tidak ada**, sehingga `Settings` selalu memakai
default `AI_VISION_PROVIDER="mock"`. Factory `get_vision_provider()` kemudian
selalu mengembalikan `MockVisionProvider` — yang mengembalikan daftar statis
*“Nasi Putih, Tempe Kedelai Goreng, Bayam Rebus”* untuk foto apa pun yang
tidak seragam. Inilah akar masalah yang dilaporkan.

Selain itu, factory lama menelan ketiadaan kunci secara diam-diam
(`if provider == "mock" or not settings.VISION_API_KEY: return Mock...`),
sehingga kegagalan konfigurasi tidak pernah terlihat.

## 2. Perbaikan yang diterapkan

| Area | Sebelum | Sesudah |
|---|---|---|
| `factory.py` | Kunci hilang → mock diam-diam | Provider non-mock tanpa kunci → `AIProviderError("AI_PROVIDER_UNAVAILABLE", ...)` dengan instruksi perbaikan; mock hanya bila `AI_VISION_PROVIDER=mock` eksplisit |
| Timeout | 20 detik (foto asli sering timeout) | 60 detik (cloud), ≥120 detik (Ollama lokal) |
| Retry | Tidak ada | `http_utils.post_json_with_retry`: 1× retry untuk timeout/5xx/429, pemetaan 401/403 ke pesan kredensial yang jelas |
| Parsing JSON | Hanya `json.loads` langsung | Validator mengekstrak JSON dari blok markdown/preamble (format khas model lokal), tetap menolak payload tidak valid & prompt-injection |
| Anthropic | Mengambil `content[0]["text"]` | Mengambil blok teks pertama yang ada (blok `thinking` dilewati) |
| Gemini/OpenAI | `max_tokens` kecil, teks user Inggris | `max_tokens` 1500, `temperature` 0.2, instruksi per-komponen dalam Bahasa Indonesia |

## 3. Provider baru: Ollama Vision lokal

Kunci `ANTHROPIC_API_KEY` yang tersedia di environment **terbukti tidak valid**
(HTTP 401 `invalid x-api-key`, diverifikasi langsung ke `GET /v1/models`).
Karena itu dipasang jalur vision lokal yang benar-benar menganalisis piksel:

- Biner resmi Ollama v0.40.22 (`ollama.com/download`), server di `http://localhost:11434`.
- Model `llava:7b` (≈4,7 GB) — VLM lokal, tanpa API key, tanpa mengirim foto ke pihak ketiga.
- `OllamaVisionProvider` baru memakai `POST /api/chat` dengan `format: "json"`,
  prompt sistem yang sama, dan validator yang sama.

> Foto makanan tidak meninggalkan perangkat saat memakai Ollama — selaras
> dengan prinsip privasi data pribadi (UU No. 27 Tahun 2022).

## 4. Pemetaan TKPI — tidak memaksa kecocokan

- Ambang auto-match baru `AUTO_MATCH_MIN_SCORE = 0.72`: hanya kandidat dengan
  skor ≥ 0,72 yang otomatis dipadankan. Kandidat lemah tetap ditampilkan
  sebagai opsi koreksi, dan `detected_name` asli AI **tidak pernah diubah**.
- Item tanpa padanan yakin masuk status `needs_review` dengan peringatan
  Bahasa Indonesia yang menyebut nama asli deteksinya.
- Sinonim lazim ditambahkan sebagai ekspansi pencarian kandidat
  (mis. “Telur Mata Sapi” → “Telur Ceplok”, “Ayam Goreng” → “Ayam Goreng Kampung”).
- Pangan pendamping piring campuran ditambahkan ke seed TKPI dev:
  Tomat Segar, Mentimun Segar, Kerupuk Putih, Sambal Terasi, Wortel Segar
  (DEV-TKPI-056…060), dengan nilai tak tersedia tetap `NULL`.

## 5. Konfigurasi aktif

`backend/.env` kini berisi (nilai rahasia tidak dicetak dalam laporan ini):

```
AI_VISION_PROVIDER=ollama
OLLAMA_HOST=http://localhost:11434
OLLAMA_VISION_MODEL=llava:7b
AI_REQUEST_TIMEOUT_SECONDS=60
```

Untuk memakai cloud sebagai gantinya, cukup ubah menjadi
`AI_VISION_PROVIDER=anthropic|openai|gemini` dan isi `VISION_API_KEY` yang valid.

## 6. Verifikasi

- Tes unit/integrasi backend: **24/24 lulus**, termasuk tes regresi baru
  `tests/test_vision_providers.py` (gagal-eksplisit-tanpa-kunci, parsing blok
  non-teks Anthropic, JSON markdown/preamble, ambang auto-match).
- `npm run typecheck` frontend: bersih.
- Uji langsung `POST /api/v1/food-scans` dengan foto asli
  `frontend/public/images/hero-bowl.jpg`:
  - `provider_name = ollama`, `model_version = llava:7b` (non-mock, terbukti
    dari respons API) — model benar-benar menerima piksel foto.
  - Pada sesi CPU ini, generasi JSON penuh untuk foto tersebut melampaui
    batas respons internal server Ollama (HTTP 500 setelah 5–10 menit;
    tercatat satu inferensi nyata selesai dengan HTTP 200 dalam 6m20s pada
    log server). Karena itu respons scan tercatat `failed` dengan
    `failure_reason` yang jujur — **bukan** hasil mock/statis.
  - Perbaikan latensi lanjutan yang disarankan: jalankan Ollama dengan GPU
    Metal aktif penuh, atau gunakan provider cloud (`anthropic`/`gemini`/
    `openai`) dengan `VISION_API_KEY` yang valid — kode providernya sudah
    diperbaiki dan siap pakai tanpa perubahan lain.
