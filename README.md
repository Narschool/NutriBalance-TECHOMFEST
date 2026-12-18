# NutriBalance

**Pendamping nutrisi personal dan kesejahteraan digital untuk mahasiswa.**  
*Makan Lebih Sehat, Rasa Lebih Tenang, Hidup Seimbang.*

Dibangun untuk **Web Application Competition TECHCOMFEST 2027** — *"CHAMPIONS OF THE DEEP: Pioneer of Ultimate Tech Core"*.

> **Prinsip Inti:** *"AI mengenali makanan dan menyusun penjelasan; data pangan terpercaya (TKPI 2020) dan kode deterministik yang menghitung gizinya."*

---

## Tautan Deployment & Akses

| Layanan | Tautan |
| --- | --- |
| **Aplikasi Live (Production)** | https://nutribalance-techomfest.vercel.app |
| **Dokumentasi API (Swagger UI)** | https://nutribalance-techomfest.vercel.app/api/v1/docs |
| **Dokumentasi API (ReDoc)** | https://nutribalance-techomfest.vercel.app/api/v1/redoc |
| **OpenAPI Schema (JSON)** | https://nutribalance-techomfest.vercel.app/api/v1/openapi.json |
| **Health Check / Readiness** | https://nutribalance-techomfest.vercel.app/health/ready |
| **Repositori GitHub** | https://github.com/Narschool/NutriBalance-TECHOMFEST |

---

## Ringkasan Fitur Utama

- **Autentikasi & Onboarding Personal (`/register`, `/login`, `/onboarding`)** — Pendaftaran akun dengan persetujuan privasi UU PDP, pengaturan profil 4 langkah (data diri & antropometri, aktivitas & gaya hidup, preferensi diet/alergi/makanan tidak disukai, serta anggaran harian).
- **Profil Gizi & Target AKG 2019** — Menghitung kebutuhan 12 zat gizi berbasis **Permenkes RI No. 28 Tahun 2019** dengan personalisasi energi menggunakan rumus **Mifflin-St Jeor** saat berat dan tinggi badan tersedia, lengkap dengan navigasi tanggal dan riwayat antropometri historis.
- **Cek Nutrisi Foto (AI Vision + TKPI 2020)** — Unggah foto makanan, identifikasi otomatis item & estimasi porsi oleh model Vision, pencocokan ke katalog TKPI 2020, lalu **koreksi dan konfirmasi manual oleh pengguna** sebelum disimpan ke jurnal makanan.
- **Rekomendasi Pemenuhan Nutrisi & Sinergi Zat Gizi** — Pemeringkatan deterministik bahan pangan lokal hemat biaya berdasarkan defisit gizi harian, alergen, preferensi, dan anggaran; dilengkapi tombol *Tidak Suka* (memberi alternatif setara), catatan sinergi (mis. zat besi + vitamin C), serta wawasan ringkas berbantuan LLM.
- **Perencana Menu Pintar** — Penyusunan menu terpisah per waktu makan (**Pagi, Siang, Malam, Camilan**) dengan **pemilih tanggal independen**, penyimpanan otomatis (*auto-save*) per slot, analisis 5 komponen utama (**Energi, Karbohidrat, Protein, Lemak, Serat**), slider anggaran per porsi, fitur *Kejutkan Saya*, dan pembuatan daftar belanja otomatis.
- **Jurnal Makanan & Progres Mingguan** — Pencatatan makan manual (termasuk input bahan kustom), edit porsi, hapus item/catatan, dan ringkasan tren asupan 7 hari.
- **Ruang Tenang & Nourish Quest** — Check-in kondisi harian non-klinis (suasana hati, tingkat stres, beban kuliah, energi, serta catatan pribadi opsional), latihan pernapasan terpandu (1–3 menit), **rekomendasi 3 menu adaptif** yang disusun LLM sesuai kondisi nyata dan di-ground ke bahan TKPI 2020 bebas alergen, pengingat lembut untuk berbagi dengan orang terpercaya, serta deteksi eskalasi darurat deterministik.
- **Belanja, Biaya & Notifikasi** — Pelacakan pengeluaran makan harian/mingguan, daftar belanja terkelola, serta notifikasi dalam aplikasi dan *opt-in* Web Notification.

---

## Arsitektur Sistem

![Arsitektur Sistem NutriBalance](docs/images/nutribalance-architecture.jpg)

NutriBalance menerapkan arsitektur **Modular Monolith** pada backend (`FastAPI`, 15 modul domain, 57 tabel relasional SQLAlchemy 2.x) yang dipasangkan dengan antarmuka **Next.js 15 App Router** sebagai *Backend-for-Frontend (BFF)*. Pendekatan ini menjaga batas tanggung jawab setiap domain tetap terpisah (mudah diuji dan diekstrak menjadi layanan terpisah di masa depan) tanpa menambah kompleksitas *microservices* yang belum diperlukan.

### 1. Empat Lapisan Utama

1. **Klien (*Client Layer*)**
   - Antarmuka web responsif (desktop & mobile) dibangun dengan **Next.js 15.5**, **React 19**, **TypeScript**, dan **Tailwind CSS 4**.
   - **Identity & Session** ditangani melalui BFF Next.js ([`frontend/src/app/api/auth/*`](frontend/src/app/api/auth/) dan [`frontend/src/lib/bff.ts`](frontend/src/lib/bff.ts)) yang menyimpan *access token* dan *refresh token* di cookie `HttpOnly`, `SameSite=Lax` (serta `Secure` otomatis pada HTTPS), dilengkapi koordinator **single-flight refresh** agar permintaan paralel saat *access token* kedaluwarsa tidak memicu *refresh token reuse* palsu.
2. **Aplikasi (*Application Layer*)**
   - **API Gateway / Edge & BFF Proxy**: Vercel Edge menangani HTTPS/TLS dan routing ([`vercel.json`](vercel.json)); Next.js route [`/api/backend/[...path]`](frontend/src/app/api/backend/%5B...path%5D/route.ts) meneruskan permintaan dari browser ke FastAPI sambil menyisipkan header `Authorization: Bearer` dari cookie `HttpOnly`.
   - **Middleware FastAPI** ([`backend/app/main.py`](backend/app/main.py), [`backend/app/core/middleware.py`](backend/app/core/middleware.py)): CORS allowlist (menolak wildcard `*` di produksi), `X-Request-ID`, batas ukuran payload (1 MB JSON, 10 MB unggahan foto), *sliding-window rate limiter* (120 req/menit umum; 15 req/menit untuk `POST /api/v1/auth/*`), serta header keamanan HTTP (`X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, HSTS di produksi, dan `Cache-Control: no-store` untuk `/auth` & `/stress`).
   - **Core API (15 modul domain di [`backend/app/modules/`](backend/app/modules/))**: `auth`, `users`, `profiles`, `akg`, `food_catalog`, `food_recognition`, `nutrition`, `food_journal`, `recommendations`, `nutrient_synergy`, `meal_planner`, `budget`, `stress_support`, `progress`, dan `notifications`.
3. **Pemrosesan AI Asinkron (*AI Pipeline Layer*)**
   - Memisahkan **inferensi AI** dari **perhitungan gizi deterministik** melalui abstraksi provider ([`backend/app/ai/providers/factory.py`](backend/app/ai/providers/factory.py)) yang mendukung `gemini`, `openai`, `anthropic`, `ollama` (lokal), dan `mock`/`template` (khusus uji/offline).
   - Validasi & normalisasi payload JSON dari model Vision dilakukan oleh [`vision_validator.py`](backend/app/ai/evaluators/vision_validator.py), diikuti pencocokan kandidat TKPI ([`food_recognition.py`](backend/app/ai/pipelines/food_recognition.py)).
   - Jalur **Input Manual** (`POST /api/v1/meals`) berdiri sendiri tanpa ketergantungan AI sebagai *fallback* utama jika pemindaian foto gagal atau pengguna memilih mencatat sendiri.
4. **Data dan Kunci (*Data & Secrets Layer*)**
   - **PostgreSQL** sebagai *single source of truth* (57 tabel terkelola via SQLAlchemy 2.x & Alembic: pengguna, sesi, token hash, consent, audit log, profil, antropometri, katalog TKPI, hasil scan, jurnal makan, rencana menu, belanja, pengeluaran, mood check-in, dan notifikasi).
   - **Private Object Storage** untuk foto makanan (tanpa URL publik; key acak `scans/{user_id}/{uuid}.{ext}` dengan retensi default 30 hari).
   - **Redis** untuk broker antrean Celery dan *rate-limit* terdistribusi (pada mode penuh/Docker).
   - **Secrets & Konfigurasi** melalui environment variables (tidak di-commit ke repositori).

### 2. Alur Data Pemindaian Foto (Langkah 1–10 pada Diagram)

| Langkah | Tahap | Penjelasan |
| --- | --- | --- |
| **1** | Unggah foto ke penyimpanan privat | Pada diagram ditunjukkan sebagai pola target *direct upload via signed URL*. Pada implementasi saat ini, foto dikirim via `POST /api/v1/food-scans` (`multipart/form-data`) agar server dapat langsung memvalidasi, menghapus EXIF, dan me-re-encode gambar sebelum menyimpannya ke storage privat. Akses baca memakai signed URL berumur pendek (300 detik). |
| **2** | Permintaan sinkron via API Gateway / BFF | Browser memanggil BFF Next.js (`/api/backend/food-scans`) dengan cookie sesi `HttpOnly`, lalu diteruskan ke Core API FastAPI melalui koneksi internal/HTTPS. |
| **3** | Enqueue ke Celery Queue | Core API menyimpan record `food_scans` & `scan_images` (mendukung `idempotency_key` untuk mencegah duplikasi) dan memanggil `dispatch_task` ke antrean Celery (`analyze_food_scan_task`). |
| **4** | Eksekusi Worker AI | Worker menjalankan validasi, timeout, retry (`task_acks_late`, soft limit 45s, hard limit 60s), dan mengambil byte gambar privat. Jika gagal, status scan ditandai gagal dan pengguna diarahkan ke fallback **Input Manual**. |
| **5** | Vision Model | Model Vision (di produksi: Gemini) mengenali nama makanan/bahan, estimasi porsi (gram), dan tingkat keyakinan (*confidence*) dalam format JSON terstruktur. |
| **6** | Pencocokan Katalog TKPI | Hasil deteksi dicocokkan terhadap katalog pangan TKPI 2020 menggunakan scoring token & alias ([`match_food_name_to_tkpi`](backend/app/ai/pipelines/food_recognition.py)). |
| **7** | Estimasi Porsi & Uncertainty | Setiap item menyimpan estimasi gram, rentang/ketidakpastian, dan daftar kandidat TKPI agar item berkeyakinan rendah tidak otomatis dikunci tanpa tinjauan pengguna. |
| **8** | Nutrition Engine (Deterministik) | [`calculate_item_nutrients`](backend/app/modules/nutrition/engine.py) menghitung `(portion_grams / 100) * nutrient_per_100g`. Nilai zat gizi yang tidak tersedia tetap disimpan sebagai `NULL` (tidak pernah diubah menjadi `0`), beserta `completeness_ratio`. |
| **9** | Hasil Sementara & Konfirmasi | Hasil scan disimpan terpisah di `food_scans` / `detected_food_items` (belum masuk asupan harian). Pengguna dapat menambah, mengubah porsi, atau mengganti item sebelum menekan konfirmasi (`POST /api/v1/food-scans/{scan_id}/confirm`). |
| **10** | Simpan Jurnal & Agregasi Harian | Setelah dikonfirmasi (atau diinput manual), data masuk ke tabel `meals` & `meal_items` yang sama, lalu agregasi harian di `daily_nutrition_summaries` diperbarui. |

*Keterangan panah pada diagram: garis penuh = alur sinkron; garis putus-putus = alur gagal / fallback; garis titik-titik = akses data.*

### 3. Kesesuaian Arsitektur Referensi vs. Implementasi Saat Ini

Demi transparansi penuh saat verifikasi teknis, tabel berikut membedakan **arsitektur referensi pada diagram** dengan kondisi aktual pada **deployment live Vercel** dan **Docker Compose**:

| Komponen di Diagram | Mode Live Serverless (Vercel) | Mode Container / Docker Compose | Status & Lokasi Kode |
| --- | --- | --- | --- |
| **Web PWA / Next.js** | Aktif sebagai web responsif (desktop & mobile) via Next.js 15.5 | Aktif di `localhost:3000` | Belum menyertakan `manifest.json` / *service worker* offline PWA ([`frontend/src/app/`](frontend/src/app/)) |
| **Identity & Session (JWT, rotation, MFA opsional)** | JWT HS256 (default 120 mnt) + refresh token 14 hari dengan rotasi & deteksi *reuse* | Sama | **MFA** bersifat opsional pada diagram dan **belum** diimplementasikan ([`backend/app/core/security.py`](backend/app/core/security.py), [`backend/app/modules/auth/service.py`](backend/app/modules/auth/service.py)) |
| **Unggah Langsung Signed URL** | Upload `multipart/form-data` ke API untuk sanitasi server-side; **baca** foto memakai HMAC-SHA256 signed URL (TTL 300 dtk) | Sama; S3 presigned URL tersedia saat `STORAGE_BACKEND=s3` | [`backend/app/modules/food_recognition/router.py`](backend/app/modules/food_recognition/router.py), [`backend/app/storage/s3.py`](backend/app/storage/s3.py) |
| **Celery Queue & Redis Broker** | **In-process fallback** (`dispatch_task` menjalankan pipeline secara sinkron karena tidak ada worker daemon Redis/Celery di Vercel free tier) | Dikonfigurasi di `docker-compose.yml` (service `redis` + `worker`); pasang paket dari root `requirements.txt` karena `backend/requirements.txt` diringkas khusus serverless | [`backend/app/tasks/celery_app.py`](backend/app/tasks/celery_app.py), [`backend/app/tasks/jobs.py`](backend/app/tasks/jobs.py) |
| **Rate Limiter (Redis)** | Otomatis fallback ke **in-memory** *sliding window* per instance serverless | Menggunakan Redis sorted set jika `REDIS_URL` aktif & paket `redis` terpasang | [`backend/app/core/rate_limit.py`](backend/app/core/rate_limit.py) |
| **Private Object Storage** | `LocalPrivateStorageProvider` di `/tmp/nutribalance_storage` (ephemeral, privat, tanpa URL publik) | MinIO S3-compatible (`STORAGE_BACKEND=s3` dengan `boto3` dari root `requirements.txt`) | [`backend/app/storage/local.py`](backend/app/storage/local.py), [`backend/app/storage/s3.py`](backend/app/storage/s3.py) |
| **PostgreSQL (RLS & Ownership Checks)** | **Neon PostgreSQL** terkelola (region `sin1`), 57 tabel | PostgreSQL 16 Alpine (`postgres:16-alpine`) | Isolasi ditegakkan di **lapisan aplikasi** via filter `user_id` & `ensure_resource_owner` (diuji unit test IDOR); **SQL Row-Level Security (RLS)** belum diaktifkan di level database |
| **Secrets Manager / KMS & Backup** | **Vercel Environment Variables** + validasi startup `validate_production_safety()`; enkripsi & backup mengikuti Neon | File `.env` lokal (di-ignore Git) | [`backend/app/core/config.py`](backend/app/core/config.py) |
| **Malware Scanner** | Sanitasi byte/Pillow aktif penuh; hook scanner memakai `NoOpMalwareScanner` | Sama; siap diganti implementasi ClamAV | [`backend/app/storage/image_sanitizer.py`](backend/app/storage/image_sanitizer.py), [`backend/app/storage/malware.py`](backend/app/storage/malware.py) |

### 4. Topologi Deployment Live (Vercel)

Dikonfigurasi di [`vercel.json`](vercel.json) dengan region **`sin1` (Singapore)** menggunakan **Vercel Services**:

- **Service `frontend`** (`root: frontend`, Next.js) — menerima `BACKEND_API_URL` melalui internal service binding ke `backend`, melayani seluruh halaman (`/(.*)`) dan BFF (`/api/auth/*`, `/api/backend/*`).
- **Service `backend`** (`root: backend`, FastAPI `app.main:app`) — melayani `/api/v1/*` dan `/health*`, terhubung ke **Neon PostgreSQL** (`DATABASE_URL`) dan **Gemini API** (`AI_VISION_PROVIDER=gemini`, `AI_EXPLANATION_PROVIDER=gemini`, model primer `gemini-3.5-flash-lite` dengan *fallback cascade* di [`gemini_provider.py`](backend/app/ai/providers/gemini_provider.py)).
- Saat *cold start* pertama pada database kosong, `_ensure_db_bootstrapped()` memakai `pg_advisory_xact_lock` untuk membuat tabel secara aman dan mengisi dataset starter `TKPI-2020-DEV-SUBSET` (62 bahan pangan, 12 zat gizi, 9 kategori) serta aturan sinergi.

### 5. Tech Stack

| Layer | Teknologi |
| --- | --- |
| **Frontend** | Next.js 15.5.25, React 19.3.1, TypeScript 5.9.3, Tailwind CSS 4.3.3, Lucide React |
| **Backend** | Python 3.12+, FastAPI, Pydantic v2, SQLAlchemy 2.x, Alembic, Uvicorn, Pillow, httpx |
| **Keamanan** | Argon2id (`argon2-cffi`, fallback `scrypt`), `python-jose` (JWT HS256), `cryptography`, HMAC-SHA256 |
| **Database** | PostgreSQL 16 / Neon PostgreSQL (SQLite untuk dev/test lokal) |
| **Queue & Cache (Opsional)** | Redis 7, Celery 5.4 (in-process fallback di serverless) |
| **Storage** | S3-compatible / MinIO (`boto3`) atau Private Local Storage |
| **AI Provider** | Abstraksi multi-provider: Gemini (aktif di produksi), OpenAI, Anthropic, Ollama (lokal), Mock/Template |
| **Hosting** | Vercel Services (`sin1`) + Neon PostgreSQL |

---

## Penggunaan AI & Kepatuhan (TECHCOMFEST 2027)

Menanggapi ketentuan **Penggunaan AI — Web Application Competition TECHCOMFEST 2027**, kami memisahkan transparansi ke dalam dua ruang lingkup: **(1) AI di dalam aplikasi saat berjalan (*runtime*)** dan **(2) AI sebagai alat bantu saat pengembangan (*development*)**.

> *Ketentuan kompetisi: Peserta diperbolehkan menggunakan AI dalam pembuatan web application dengan catatan: (1) tetap bertanggung jawab atas keamanan data pengguna; (2) memahami dan mampu menjelaskan bagian karya yang dibantu AI; (3) mampu menunjukkan dan mempertanggungjawabkan kode sumber saat verifikasi.*

### 1. Tanggung Jawab atas Keamanan & Privasi Data Pengguna

- **Minimisasi data yang dikirim ke AI eksternal (selaras UU PDP / UU No. 27 Tahun 2022):**
  - **Catatan pribadi check-in (`optional_note`) di Ruang Tenang tidak pernah dikirim ke LLM eksternal.** Teks tersebut hanya dipindai secara lokal oleh regex deterministik `_CRISIS_RE` ([`backend/app/modules/stress_support/rules.py`](backend/app/modules/stress_support/rules.py)) untuk menampilkan rujukan bantuan darurat bila diperlukan, dan dilindungi oleh unit test otomatis [`test_stress_checkin_llm_meals_grounded_allergen_safe_and_private`](backend/tests/test_api_integration.py).
  - **Foto makanan ke Vision API** hanya berisi byte gambar yang telah dibersihkan metadata **EXIF/GPS/perangkat** dan di-re-encode ulang — **tanpa** nama, email, ID pengguna, atau riwayat akun.
  - **Prompt LLM** (wawasan nutrisi & dukungan stres) hanya menerima sinyal terstruktur (skor mood/stres/energi/beban, waktu lokal, sisa target energi AKG, nama makanan yang dicatat hari ini, anggaran, preferensi diet, alergi, dan daftar bahan TKPI aman) — tanpa kredensial, email, atau catatan bebas.
- **Keamanan akun, kata sandi, dan sesi:**
  - Kebijakan kata sandi minimal 10 karakter (huruf besar, huruf kecil, angka, menolak kata sandi umum), di-hash dengan **Argon2id** (`time_cost=3`, `memory_cost=65536`, `parallelism=2`, fallback `scrypt` stdlib jika `argon2-cffi` tidak terpasang).
  - *Refresh token* opaque disimpan di database hanya sebagai hash **SHA-256** (tidak pernah plaintext). Rotasi token aktif dengan deteksi *reuse*: jika token lama dipakai ulang, seluruh *token family* dan sesi langsung dicabut (`auth.refresh_reuse_detected`).
  - Token tidak diekspos ke `localStorage`/JavaScript klien; browser hanya memegang cookie `HttpOnly` yang dikelola BFF Next.js.
  - Pengguna dapat melihat dan mencabut sesi aktif (`GET /api/v1/auth/sessions`, `DELETE /api/v1/auth/sessions/{session_id}`).
- **Isolasi data, validasi ketat, dan sanitasi:**
  - Seluruh akses data pribadi difilter berdasarkan `user_id` dan diverifikasi melalui `ensure_resource_owner` untuk mencegah BOLA/IDOR.
  - Request body divalidasi dengan `StrictModel` (`extra="forbid"`) untuk mencegah *mass assignment*; query database memakai SQLAlchemy ORM berparameter (mencegah SQL injection).
  - Sanitasi unggahan ([`image_sanitizer.py`](backend/app/storage/image_sanitizer.py)): memvalidasi format JPEG/PNG/WEBP, batas 10 MB, dimensi 64×64–8192×8192 px, batas 40 MP (*decompression bomb*), menolak prefix *polyglot* (`<html`, `<script`, `<svg`, `<?php`, `MZ`, `#!/`), dan menyimpan dengan key acak tanpa nama file asli pengguna.
  - Log terstruktur JSON ([`logging.py`](backend/app/core/logging.py)) dilengkapi `SensitiveDataFilter` yang meredaksi `password`, `token`, `access_token`, `refresh_token`, `authorization`, `cookie`, `api_key`, `secret`, `optional_note`, dan `email`, serta menyamarkan alamat IP (`mask_ip_address`).
- **Hak subjek data (UU PDP):**
  - Persetujuan privasi tercatat ([`PUT /api/v1/auth/consents`](backend/app/modules/auth/router.py)).
  - Ekspor data pribadi lengkap milik pengguna (`GET /api/v1/auth/export`).
  - Penghapusan/anonimisasi akun beserta pencabutan sesi dan penghapusan foto scan (`DELETE /api/v1/auth/account`).
- **Pengelolaan kunci API:** Seluruh panggilan AI berjalan *server-side* di FastAPI. `VISION_API_KEY`, `LLM_API_KEY`, `JWT_SECRET_KEY`, `SIGNED_URL_SECRET_KEY`, dan `DATABASE_URL` disimpan di Vercel Environment Variables (tidak pernah di-commit ke Git). Startup produksi otomatis gagal jika rahasia masih placeholder atau `< 32` karakter ([`validate_production_safety`](backend/app/core/config.py)).

### 2. Pemahaman & Pemetaan Bagian Karya yang Dibantu AI

#### A. AI di Dalam Aplikasi (*Runtime*) vs. Kode Deterministik

| Fitur / Komponen | Menggunakan AI? | Peran AI | Pengaman & Logika Deterministik | Kode Sumber |
| --- | --- | --- | --- | --- |
| **Cek Nutrisi Foto** | **Ya (Vision)** | Mengenali nama makanan/bahan, estimasi gram, & *confidence* | Validasi JSON ketat, pencocokan TKPI 2020, perhitungan gizi deterministik, wajib konfirmasi pengguna; **fail-explicit** (`AI_PROVIDER_UNAVAILABLE`) jika provider non-mock tanpa API key (tidak pernah diam-diam ke `mock`) | [`gemini_provider.py`](backend/app/ai/providers/gemini_provider.py), [`vision_validator.py`](backend/app/ai/evaluators/vision_validator.py), [`food_recognition.py`](backend/app/ai/pipelines/food_recognition.py) |
| **Wawasan Nutrisi Harian** | **Ya (LLM)** | Merangkum narasi singkat & tips praktis berbahasa Indonesia | Hanya menerima ringkasan gap/rekomendasi hasil engine deterministik; fallback ke `TemplateExplanationProvider` jika LLM gagal | [`nutrition_insight.py`](backend/app/ai/pipelines/nutrition_insight.py), [`mock.py`](backend/app/ai/providers/mock.py) |
| **Ruang Tenang — Dukungan & 3 Menu Adaptif** | **Ya (LLM)** | Menyusun pesan validasi hangat non-klinis & 3 usulan menu dari daftar bahan TKPI aman | Filter alergen & makanan tidak disukai **sebelum** prompt dan **setelah** respons AI (*defense-in-depth*); kalori & biaya dihitung ulang dari TKPI; fallback aturan Indonesia lokal; **tidak** mendiagnosis/mengklaim menyembuhkan stres | [`stress_explanation.py`](backend/app/ai/pipelines/stress_explanation.py), [`stress_support/service.py`](backend/app/modules/stress_support/service.py), [`DukunganHariIniView.tsx`](frontend/src/components/dashboard/views/tenang/DukunganHariIniView.tsx) |
| **Perhitungan Kalori & 12 Zat Gizi** | **Tidak** | — | Rumus deterministik `(gram / 100) * nilai_TKPI`; nilai kosong tetap `NULL`, bukan `0` | [`nutrition/engine.py`](backend/app/modules/nutrition/engine.py) |
| **Target AKG 2019** | **Tidak** | — | Tabel Permenkes RI No. 28 Tahun 2019 + Mifflin-St Jeor + faktor aktivitas | [`akg/rules.py`](backend/app/modules/akg/rules.py) |
| **Ranking Rekomendasi & Sinergi** | **Tidak** | — | Scoring deterministik berbasis defisit gizi, alergen, tidak disukai, anggaran, & aturan sinergi | [`recommendations/service.py`](backend/app/modules/recommendations/service.py), [`nutrient_synergy/`](backend/app/modules/nutrient_synergy/) |
| **Eskalasi Krisis Ruang Tenang** | **Tidak** | — | Pencocokan regex lokal `_CRISIS_RE` dengan daftar kontak darurat statis | [`stress_support/rules.py`](backend/app/modules/stress_support/rules.py) |
| **Auth, Jurnal, Planner, Belanja, Biaya, Notifikasi** | **Tidak** | — | 100% logika backend & frontend deterministik | [`backend/app/modules/`](backend/app/modules/) |

#### B. AI Selama Proses Pengembangan (*Development*)

- Selama pengembangan, tim menggunakan asisten AI pengkodean (Antigravity / Claude Code) secara terarah untuk mempercepat penyusunan *scaffolding* modul modular monolith, konversi layout desain UI ke komponen Next.js/TSX responsif, penulisan kasus uji awal, penelusuran & perbaikan bug (termasuk validasi input, sinkronisasi slot *meal planner*, dan *single-flight refresh*), serta penyusunan dokumentasi teknis.
- Sebanyak **12 foto ilustrasi bahan pangan** di [`frontend/public/images/foods/`](frontend/public/images/foods/) dibuat menggunakan generator gambar AI agar tampilan rekomendasi visual seragam tanpa melanggar hak cipta pihak ketiga.
- Seluruh keputusan arsitektur, alur pengguna, batasan privasi UU PDP, batasan non-klinis, integrasi ke Vercel & Neon, peninjauan kode, serta pengujian (unit test, build produksi, dan smoke test live) dikendalikan dan diverifikasi langsung oleh tim terhadap repositori ini.

### 3. Pertanggungjawaban & Peta Kode Sumber Saat Verifikasi

Untuk memudahkan juri meninjau dan memverifikasi setiap klaim secara langsung pada kode sumber:

| Aspek yang Diverifikasi | File & Bagian Kunci | Bukti / Cara Uji |
| --- | --- | --- |
| **Konfigurasi Deployment & Routing** | [`vercel.json`](vercel.json), [`docker-compose.yml`](docker-compose.yml) | Akses https://nutribalance-techomfest.vercel.app dan `/health/ready` |
| **BFF Cookie `HttpOnly` & Single-Flight Refresh** | [`frontend/src/lib/bff.ts`](frontend/src/lib/bff.ts), [`frontend/src/app/api/backend/[...path]/route.ts`](frontend/src/app/api/backend/%5B...path%5D/route.ts) | `setSessionCookies`, `refreshBackendTokens` (cek DevTools → Application → Cookies) |
| **Password Hash, JWT & Reuse Detection** | [`backend/app/core/security.py`](backend/app/core/security.py), [`backend/app/modules/auth/service.py`](backend/app/modules/auth/service.py) | `hash_password`, `test_refresh_token_reuse_revokes_family_and_session` |
| **Isolasi Pengguna (Anti-IDOR) & OWASP** | [`backend/app/core/permissions.py`](backend/app/core/permissions.py), [`backend/app/core/middleware.py`](backend/app/core/middleware.py) | Jalankan `backend/tests/test_security_owasp.py` (8 skenario: BOLA/IDOR, SQLi, mass assignment, rate limit, headers, polyglot, anti-enumerasi) |
| **Sanitasi Foto & EXIF Stripping** | [`backend/app/storage/image_sanitizer.py`](backend/app/storage/image_sanitizer.py) | `sanitize_uploaded_image`, `test_image_upload_security_rejects_polyglot_tiny_oversized_and_strips_exif` |
| **Hak UU PDP (Consent, Export, Delete)** | [`backend/app/modules/auth/router.py`](backend/app/modules/auth/router.py), [`backend/app/modules/users/export_service.py`](backend/app/modules/users/export_service.py) | Endpoint `PUT /consents`, `GET /export`, `DELETE /account` |
| **AI tidak menghitung gizi (`NULL` ≠ `0`)** | [`backend/app/modules/nutrition/engine.py`](backend/app/modules/nutrition/engine.py) | Jalankan `backend/tests/test_nutrition_unit.py` |
| **Privasi `optional_note` & Filter Alergen LLM** | [`backend/app/modules/stress_support/service.py`](backend/app/modules/stress_support/service.py), [`backend/app/ai/providers/gemini_provider.py`](backend/app/ai/providers/gemini_provider.py) | `test_stress_checkin_llm_meals_grounded_allergen_safe_and_private` di `backend/tests/test_api_integration.py` |
| **Vision Fail-Explicit & Validator** | [`backend/app/ai/providers/factory.py`](backend/app/ai/providers/factory.py), [`backend/app/ai/evaluators/vision_validator.py`](backend/app/ai/evaluators/vision_validator.py) | Jalankan `backend/tests/test_vision_providers.py` |
| **Redaksi Log Sensitif** | [`backend/app/core/logging.py`](backend/app/core/logging.py) | `SENSITIVE_KEYS`, `SensitiveDataFilter` |
| **Riwayat Pengembangan** | `git log --oneline` | Seluruh commit terdokumentasi dan dapat ditelusuri di repositori GitHub |

---

## Struktur Repositori

```text
NutriBalance-TECHOMFEST/
├── backend/
│   ├── app/
│   │   ├── main.py              # Entrypoint FastAPI, middleware, lifespan, healthcheck
│   │   ├── api/v1/router.py     # Registrasi seluruh router /api/v1
│   │   ├── core/                # config, security, permissions, middleware, logging, rate_limit, validators
│   │   ├── database/            # SQLAlchemy engine, session, base, registrasi 57 model
│   │   ├── modules/             # 15 modul domain (auth, users, profiles, akg, food_catalog, food_recognition,
│   │   │                        # nutrition, food_journal, recommendations, nutrient_synergy, meal_planner,
│   │   │                        # budget, stress_support, progress, notifications)
│   │   ├── ai/                  # providers, pipelines, prompts, schemas, evaluators
│   │   ├── storage/             # base, local, s3, image_sanitizer, malware hook
│   │   └── tasks/               # celery_app (dengan in-process fallback), jobs
│   ├── migrations/              # Skrip migrasi Alembic
│   ├── scripts/                 # seed_dev_data.py, import_tkpi.py, export_openapi.py
│   ├── tests/                   # 29 automated tests (integration, nutrition unit, security OWASP, vision)
│   ├── Dockerfile
│   └── requirements.txt         # Dependensi ringkas untuk deployment serverless (Vercel)
├── frontend/
│   ├── src/
│   │   ├── app/                 # Halaman App Router (/, /login, /register, /onboarding, /dashboard)
│   │   │                        # serta BFF API routes (/api/auth/*, /api/backend/[...path])
│   │   ├── components/          # Komponen UI & tampilan dashboard modular
│   │   └── lib/                 # api.ts, bff.ts, types.ts, food-images.ts, demo-data.ts
│   ├── public/images/           # Aset visual & 12 foto ilustrasi bahan pangan (foods/)
│   ├── Dockerfile
│   ├── next.config.ts
│   └── package.json
├── docs/                        # Dokumentasi audit, arsitektur, skema DB, API, AI, keamanan, & diagram
│   └── images/nutribalance-architecture.jpg
├── docker-compose.yml           # Stack lokal: postgres, redis, minio, api, worker, frontend
├── requirements.txt             # Dependensi penuh backend (termasuk celery, redis, boto3, pytest, ruff, mypy)
├── vercel.json                  # Konfigurasi Vercel Services (frontend + backend, region sin1)
└── .env.example                 # Template variabel lingkungan (tanpa rahasia asli)
```

---

## Menjalankan Secara Lokal

### Prasyarat
- **Node.js 20 LTS** (frontend)
- **Python 3.12+** (backend)
- **Docker** & **Docker Compose** *(opsional, untuk menjalankan PostgreSQL 16, Redis 7, MinIO, API, worker, dan frontend bersama-sama)*

### 1. Konfigurasi Environment
```bash
cp .env.example .env
```
Isi rahasia yang kuat untuk `JWT_SECRET_KEY` dan `SIGNED_URL_SECRET_KEY` (minimal 32 karakter):
```bash
openssl rand -hex 32
```
Untuk mengaktifkan inferensi AI sungguhan (bukan adapter `mock`/`template`), atur:
- `AI_VISION_PROVIDER=gemini` (atau `openai` / `anthropic` / `ollama`) dan `VISION_API_KEY`
- `AI_EXPLANATION_PROVIDER=gemini` (atau `openai`) dan `LLM_API_KEY`

### 2. Mode Lokal Tanpa Docker (Paling Cepat)

**Backend (FastAPI):**
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r ../requirements.txt   # atau -r requirements.txt jika tanpa Celery/Redis/S3

alembic upgrade head
python scripts/seed_dev_data.py
uvicorn app.main:app --reload --port 8000
```

**Frontend (Next.js):**
```bash
cd frontend
npm install
BACKEND_API_URL=http://127.0.0.1:8000 npm run dev
```
Buka `http://localhost:3000` (Swagger UI di `http://localhost:8000/api/v1/docs`).

### 3. Mode Full-Stack dengan Docker Compose
```bash
docker compose up --build
```
Layanan yang dijalankan: `postgres` (`5432`), `redis` (`6379`), `minio` (`9000`, console `9001`), `api` (`8000`), `worker` (Celery), dan `frontend` (`3000`).  
*Catatan:* Karena `backend/requirements.txt` diringkas khusus deployment serverless Vercel (tanpa `celery`, `redis`, `boto3`), pastikan paket tersebut dipasang dari root [`requirements.txt`](requirements.txt) jika ingin menjalankan container `worker` atau `STORAGE_BACKEND=s3` penuh.

### 4. Import Dataset Resmi TKPI 2020
Repositori menyertakan subset starter pengembangan berlabel `TKPI-2020-DEV-SUBSET` (**62 bahan pangan**, **12 zat gizi**, **9 kategori**). Untuk mengimpor dataset resmi Kemenkes TKPI 2020 lengkap:
```bash
cd backend
python scripts/import_tkpi.py --csv /path/to/tkpi_2020.csv --dataset-code TKPI-2020
```
Sel yang kosong atau tidak terukur (`-`, `NA`, blank) disimpan secara eksplisit sebagai SQL `NULL`, tidak pernah `0`.

---

## Pengujian & Pemeriksaan Kualitas

**Backend (29 automated tests):**
```bash
cd backend
PYTHONPATH=. python3 -m unittest discover -s tests -v
# atau dengan pytest (dari root requirements.txt):
pytest -v
ruff check app tests scripts
mypy app
```

**Frontend:**
```bash
cd frontend
npm run lint
npm run typecheck
npm run build
```

---

## Dokumentasi Tambahan

- [docs/SYSTEM_ARCHITECTURE.md](docs/SYSTEM_ARCHITECTURE.md) — Rancangan arsitektur backend & AI
- [docs/DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md) — Skema relasional PostgreSQL
- [docs/API_SPECIFICATION.md](docs/API_SPECIFICATION.md) — Spesifikasi endpoint REST `/api/v1`
- [docs/AI_PIPELINE.md](docs/AI_PIPELINE.md) — Pipeline pengenalan makanan & penjelasan AI
- [docs/SECURITY_ARCHITECTURE.md](docs/SECURITY_ARCHITECTURE.md) — Model keamanan & privasi
- [docs/SECURITY_CHECKLIST.md](docs/SECURITY_CHECKLIST.md) — Daftar periksa keamanan OWASP & UU PDP
- [docs/FRONTEND_INTEGRATION_GUIDE.md](docs/FRONTEND_INTEGRATION_GUIDE.md) — Panduan integrasi Next.js
- [docs/PROJECT_AUDIT.md](docs/PROJECT_AUDIT.md) — Audit awal proyek
- [docs/IMPLEMENTATION_ROADMAP.md](docs/IMPLEMENTATION_ROADMAP.md) — Peta jalan implementasi
- [docs/openapi.json](docs/openapi.json) — Ekspor skema OpenAPI

---

## Troubleshooting

- **502 / `AI_PROVIDER_UNAVAILABLE` saat scan foto:** Pastikan `VISION_API_KEY` terpasang dan akses jaringan keluar tersedia, atau atur `AI_VISION_PROVIDER=mock` untuk pengembangan offline. Pencatatan manual (`POST /api/v1/meals`) tetap bekerja penuh tanpa AI.
- **Koneksi database gagal:** Pastikan container `postgres` berstatus *healthy* (`docker compose ps`) dan `DATABASE_URL` sesuai dengan `.env`.
- **Unggahan ditolak (`400`/`413`):** Pastikan file berupa JPEG, PNG, atau WEBP yang valid, ukuran `< 10 MB`, dan dimensi antara `64×64` hingga `8192×8192` px.
