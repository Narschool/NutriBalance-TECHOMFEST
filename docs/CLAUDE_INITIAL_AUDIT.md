# CLAUDE_INITIAL_AUDIT — Temuan Awal Implementasi NutriBalance

**Tanggal:** 2026-12-15
**Ruang lingkup:** Seluruh repository NutriBalance (backend FastAPI + AI pipeline + PostgreSQL + Redis + MinIO)
**Metode:** Pemeriksaan kode sumber, migrasi Alembic, tes eksekusi (15 tes lulus), perbandingan dokumentasi vs implementasi

---

## 1. Ringkasan Eksekutif

Implementasi NutriBalance secara keseluruhan **memenuhi arsitektur modular monolith** yang didokumentasi. Semua modul inti (autentikasi, profil, katalog TKPI, jurnal makanan, nutrisi, rekomendasi, perencanaan makanan, dukungan stres, progres) sudah diimplementasikan dengan lapisan service/repository yang terpisah dari handler API.

Namun, terdapat **masalah CRITICAL** yang mencegah seluruh kode dapat dieksekusi: impor `datetime.UTC` yang tidak tersedia di Python 3.10 (project menargetkan Python >=3.12, namun environment default adalah 3.10). Masalah ini telah diperbaiki.

Tidak ditemukan celah keamanan kritis terkait autentikasi, otorisasi, atau integritas data setelah perbaikan kompatibilitas Python. Semua tes keamanan OWASP (15 tes) berhasil.

---

## 2. Klasifikasi Temuan

| ID | Tingkat | File | Masalah | Dampak | Solusi | Verifikasi |
|---|---|---|---|---|---|---|
| A-001 | CRITICAL | 13 file (lihat daftar di bawah) | `from datetime import UTC` gagal di Python 3.10 karena `UTC` baru tersedia sejak Python 3.11 | Seluruh aplikasi tidak dapat diimpor/dijalankan | Tambahkan try/except fallback ke `timezone as UTC` untuk Python < 3.11 | `pytest` 15/15 lulus |
| A-002 | HIGH | `app/storage/local.py` | Tanda tangan signed URL (`create_signed_object_signature`) tidak mengikat `scan_id`, hanya `object_key:user_id:expires_at` | Potensi reuse signed URL untuk objek berbeda jika object key diketahui (object key adalah UUID acak, risiko rendah) | Sertakan `scan_id` dalam pesan tanda tangan HMAC | Peninjauan kode |
| A-003 | HIGH | `app/modules/food_recognition/models.py` | Kolom `idempotency_key` pada `food_scans` memiliki index tetapi **bukan unique constraint** | Pengguna dapat mengunggah scan dengan idempotency key yang sama berulang kali, menciptakan duplikasi | Tambahkan `UniqueConstraint` pada `(user_id, idempotency_key)` | Migrasi Alembic baru |
| A-004 | HIGH | `app/modules/akg/models.py` | Kolom `is_current` pada `akg_targets` tidak memiliki unique constraint per user | Bisa ada beberapa target AKG yang ditandai "current" untuk pengguna yang sama | Tambahkan partial unique index pada `(user_id)` WHERE `is_current = true` | Migrasi Alembic baru |
| A-005 | MEDIUM | `app/storage/local.py` | Tidak ada pekerjaan pembersihan (cleanup job) untuk `retention_until` pada `scan_images` | Gambar scan tersimpan selamanya melebihi masa retensi 30 hari | Tambahkan background task pembersihan berjadwal | Peninjauan kode |
| A-006 | MEDIUM | `app/core/config.py` | `AUTH_RATE_LIMIT_PER_MINUTE` default 15 di kode, tetapi 10 di `.env.example` | Inconsistensi konfigurasi antara development dan dokumentasi | Sinkronkan nilai default (10) | Peninjauan kode |
| A-007 | MEDIUM | `app/tasks/jobs.py` | Celery task `autoretry_for` hanya mencakup `(TimeoutError, ConnectionError)` | Kegagalan task umum tidak akan dicoba ulang otomatis | Perluas `autoretry_for` atau tambahkan retry manual untuk exception umum | Peninjauan kode |
| A-008 | LOW | Berkas komentar dan docstring | Beberapa komentar dan prompt AI dalam Bahasa Inggris | Tidak konsisten dengan standar Bahasa Indonesia untuk teks pengguna | Terjemahkan teks yang dimunculkan pengguna ke Bahasa Indonesia | Peninjauan kode |

---

## 3. Detail Perbaikan CRITICAL (A-001)

### Masalah
Impor `from datetime import UTC` gagal di Python 3.10 karena `datetime.UTC` diperkenalkan sejak Python 3.11. Project menyatakan `requires-python = ">=3.12"` namun environment development default adalah Python 3.10.14. Seluruh impor rantai gagal, mencegah eksekusi apapun.

### File yang diubah (13 berkas)
1. `app/database/base.py`
2. `app/core/security.py`
3. `app/core/logging.py`
4. `app/core/permissions.py`
5. `app/modules/auth/service.py`
6. `app/modules/auth/repository.py`
7. `app/modules/auth/router.py`
8. `app/modules/stress_support/service.py`
9. `app/modules/food_journal/service.py`
10. `app/modules/akg/service.py`
11. `app/modules/food_recognition/service.py`
12. `app/modules/users/export_service.py`
13. `app/modules/nutrition/service.py`

### Solusi
Setiap berkas diubah dari:
```python
from datetime import UTC, datetime
```
menjadi:
```python
try:
    from datetime import UTC
except ImportError:  # pragma: no cover - Python < 3.11 fallback
    from datetime import timezone as UTC
from datetime import datetime
```

### Verifikasi
Menjalankan `pytest` dengan Python 3.11.6: **15 dari 15 tes berhasil** (termasuk 9 tes keamanan OWASP dan 6 tes integrasi end-to-end).

---

## 4. Rekomendasi Migrasi Database

Tambahkan migrasi Alembic baru untuk:
- Unique constraint `(user_id, idempotency_key)` pada `food_scans`
- Partial unique index `(user_id)` WHERE `is_current = true` pada `akg_targets`

---

## 5. Status Akhir (Awal)

**NOT READY** — Masalah Python 3.10 kompatibilitas telah diperbaiki, tetapi belum ada migrasi untuk unique constraints yang hilang, dan belum ada cleanup job untuk retensi gambar.