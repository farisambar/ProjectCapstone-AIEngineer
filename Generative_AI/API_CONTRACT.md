# API Contract — AI Inventory Insight

**A26-CS218 | Ale's Place Cipoho | Asah 2026**

Status: usulan integrasi berdasarkan `projek-asah-main (3).zip`, kode referensi route sudah tersedia di `Endpoint/inventoryInsight.js` dan telah diuji secara offline dengan mock. Belum terintegrasi atau ter-deploy pada backend FS. Kontrak insight internal tetap `3.0.0`.

## 1. Endpoint

`POST /api/v1/prediksi/inventory-insight`

Tambahkan route `/inventory-insight` pada router prediksi yang sudah terpasang di `/api/v1/prediksi`. Tidak perlu mengubah endpoint ML, tabel database, atau middleware autentikasi yang ada.

Headers: `Content-Type: application/json`, `x-kode-akses: <kode akses>` jika `KODE_AKSES` dikonfigurasi. Middleware FS saat ini melewati pemeriksaan bila env tersebut kosong; konfigurasi akses wajib diperiksa sebelum produksi. Tidak ada role-based authorization baru dalam rancangan ini.

## 2. Request

```json
{"tanggal":"2026-12-10"}
```

`tanggal` wajib string tanggal kalender valid YYYY-MM-DD, tepat H+1 menurut Asia/Jakarta pada waktu query. Contoh berlaku jika tanggal stok 2026-12-09. Gunakan Joi dan helper `validate` yang ada (stripUnknown mengikuti FS). Browser tidak mengirim angka stok atau prompt.

## 3. Alur internal

1. Middleware akses FS dan validasi Joi.
2. `loadInventoryInsightSnapshot({query}, tanggal)` dari `services/inventoryInsightAdapter.js`, menggunakan `query` dari `db.js` (parser numeric FS sudah tersedia).
3. Adapter membaca saldo terkini, bahan aktif dan baris prediksi tanggal target dalam satu query; tidak menulis database. Prediksi tersimpan dapat berasal dari DS atau ML; tidak menjamin seluruhnya XGBoost. Nol valid berbeda dari baris yang tidak ada. Tidak mendukung snapshot historis.
4. Adapter menggunakan `rekomendasiBelanja()` asli FS; `jumlah_beli` dalam satuan dasar. Untuk bahan tanpa prediksi, rekomendasi dalam insight null; rekomendasi stok saja pada fitur FS tetap tidak berubah.
5. `generateSafeInventoryInsight(snapshot)` dari `services/inventoryInsight.js` memvalidasi, mengirim allowlist data ke Gemini bila diaktifkan, memvalidasi respons dan menggunakan fallback jika perlu. UUID tidak dikirim. Status insight tambahan tidak mengganti status stok FS.
6. `res.json({data: hasil})`.

## 4. Response 200

Contoh lengkap ilustratif: lihat `sample_response.json` dan bungkus objek tersebut dalam `data`. `sample_request.json` adalah input internal service sintetis, bukan request HTTP frontend.

| Field data | Tipe / arti |
|---|---|
| tanggal_stok, tanggal_prediksi | string tanggal; saldo terkini dan H+1 |
| is_simulated | boolean; false untuk adapter database |
| model | string atau null saat fallback |
| insight_version | string, 3.0.0 |
| ringkasan | object: total_bahan, perlu_perhatian, proyeksi_aman, tanpa_prediksi (integer nonnegatif) |
| prioritas | array item risiko, urutan level menaik |
| catatan | string |
| validation_passed | boolean, true pada hasil valid |
| source | GENERATIVE_AI atau RULE_BASED |
| fallback_used | boolean |
| fallback_reason | string kode aman atau null |

Item prioritas: nama, satuan (string); stok (number, boleh negatif), stok_minimum (number nonnegatif), prediksi_tersedia (boolean), jumlah_prediksi (number nonnegatif/null), proyeksi_sisa (number/null, boleh negatif), rekomendasi_belanja (number nonnegatif/null), status_saat_ini dan status_proyeksi (AMAN, DI_BAWAH_MINIMUM, HABIS_ATAU_KURANG, TIDAK_TERSEDIA), level_prioritas (integer 1–4), tingkat_urgensi (KRITIS/PERINGATAN), masalah dan tindakan (string). Angka dan urutan berasal dari backend, bukan Gemini. Array kosong valid bila tidak ada risiko. `proyeksi_aman` hanya menghitung proyeksi yang tersedia dan aman.

Fallback tetap HTTP 200, model null, source RULE_BASED, fallback_used true. Kode yang tersedia: GENAI_DISABLED, MISSING_API_KEY, EMPTY_AI_RESPONSE, INVALID_AI_RESPONSE, AI_TIMEOUT, AI_RATE_LIMIT, AI_AUTH_ERROR, AI_CONNECTION_ERROR, AI_SERVICE_ERROR (termasuk provider 503). Jangan tampilkan exception mentah.

## 5. Error HTTP

Format FS: `{"error":{"kode":"VALIDASI","pesan":"Data yang dikirim belum valid.","detail":["..."]}}`. Detail opsional, dihilangkan bila undefined.

| HTTP | kode | Kondisi |
|---|---|---|
| 400 | VALIDASI | Joi menolak request |
| 400 | VALIDASI | Adapter INVALID_TARGET_DATE (mapping pada kode referensi route) |
| 401 | TIDAK_BERHAK | Kode akses salah/hilang jika dikonfigurasi; middleware asli |
| 422 | ATURAN_DATA | INVALID_SNAPSHOT (mapping pada kode referensi route) |
| 500 | SERVER | Error tak terduga melalui errorHandler asli |

429 aplikasi dan 503 backend belum diimplementasikan khusus; jangan mengklaim tersedia. Provider 429/503 dengan snapshot valid ditangani fallback 200, bukan error HTTP frontend. Error database mengikuti errorHandler FS yang sudah ada.

## 6. Integrasi dan keamanan

Letakkan service dan adapter di `backend/src/services/`. Route menggunakan `Router`, `Joi`, `query`, `AppError`, `asyncHandler`, `validate` yang sudah dipakai FS. Kode referensi route dan test tersedia di `Endpoint/`; salin keduanya ke `backend/src/routes/` dan daftarkan `registerInventoryInsight(r, { Joi, query })` pada `routes/prediksi.js` setelah `const r = Router();`, sesuai `Endpoint/INTEGRASI_ENDPOINT.md`. Pengujian handler offline menggunakan mock Router/Joi/query dan Gemini; integrasi HTTP sungguhan masih diperlukan. Instal `@google/genai` di backend dan kunci versi melalui lockfile setelah uji live. Env: GEMINI_API_KEY, GEMINI_MODEL (default gemini-3.1-flash-lite), GENAI_ENABLED (default false). Timeout service default 45000 ms; bukan SLA dan pembatalan upstream belum terbukti.

Panggilan on-demand; cache, rate limit, deduplikasi dan cooldown masih usulan, bukan fitur yang sudah ada. Gunakan data sintetis untuk staging awal. Aktifkan Gemini hanya setelah izin pemilik dan verifikasi ketentuan pemrosesan data/kuota. Jangan kirim histori, resep, harga, supplier, pelanggan, UUID atau credential. Render teks AI sebagai teks biasa. Tidak ada pembelian otomatis.

## 7. Acceptance checklist

- [ ] Konfirmasi endpoint, H+1 dan penggunaan prediksi tersimpan bersama FS.
- [ ] Uji request valid, tanggal invalid, akses salah, snapshot invalid dan error database.
- [ ] Uji prediksi nol vs tidak tersedia, rekomendasi FS, prioritas kosong, dan fallback 503/429.
- [ ] Uji adapter pada PostgreSQL staging dan SDK Gemini live dengan data sintetis.
- [ ] Verifikasi izin, konfigurasi akses, cache/rate limit, dan UI sebelum produksi.

Bukti sebelumnya: notebook 13/14 (All Safe terkendala HTTP 503), service JS 15/15 simulasi, adapter 6/6 simulasi query dengan fungsi belanja FS, route 7/7 simulasi handler (total JavaScript 28/28 berdasarkan pengujian sebelumnya). Tidak ada bukti endpoint live atau database asli telah diuji. Kontrak ini tidak mengubah repository FS; OpenAPI dan README mendokumentasikan rancangan ini; konfirmasi kontrak bersama FS masih diperlukan.
