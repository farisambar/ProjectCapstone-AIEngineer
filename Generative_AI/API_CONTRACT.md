# API Contract — AI Inventory Insight

**A26-CS218 | Ale's Place Cipoho | Asah 2026**

Kontrak internal 3.0.0. Fitur terintegrasi di halaman Prediksi pemakaian pada aplikasi Stok Dapur.

## 1. Endpoint

`POST /api/v1/prediksi/inventory-insight`

Router prediksi mendaftarkan `/inventory-insight` di bawah `/api/v1/prediksi` dan menggunakan middleware akses website.

Headers: `Content-Type: application/json`, `x-kode-akses: <kode akses>` jika `KODE_AKSES` dikonfigurasi. Middleware FS saat ini melewati pemeriksaan bila env tersebut kosong; konfigurasi akses wajib diperiksa sebelum produksi. Tidak ada role-based authorization baru dalam rancangan ini.

## 2. Request

```json
{"tanggal":"2026-12-10"}
```

`tanggal` wajib string tanggal kalender valid YYYY-MM-DD, tepat H+1 menurut Asia/Jakarta pada waktu query. Contoh berlaku jika tanggal stok 2026-12-09. Gunakan Joi dan helper `validate` yang ada (stripUnknown mengikuti FS). Browser tidak mengirim angka stok atau prompt.

## 3. Alur internal

1. Middleware akses FS dan validasi Joi.
2. `loadInventoryInsightSnapshot({query}, tanggal)` dari `services/inventoryInsightAdapter.js`, menggunakan `query` dari `db.js` (parser numeric FS sudah tersedia).
3. Adapter membaca saldo terkini untuk bahan aktif dalam katalog model yang memiliki prediksi XGBoost versi aktif untuk H+1 WIB. Prediksi nol tetap valid. Query hanya membaca database.
4. Adapter menggunakan fungsi rekomendasi belanja Full-Stack untuk menghitung `jumlah_beli` dalam satuan dasar.
5. `generateSafeInventoryInsight(snapshot)` dari `services/inventoryInsight.js` memvalidasi, mengirim allowlist data ke Gemini bila diaktifkan, memvalidasi respons dan menggunakan fallback jika perlu. UUID tidak dikirim. Status insight tambahan tidak mengganti status stok FS.
6. `res.json({data: hasil})`.

## 4. Response 200

`sample_request.json` dan `sample_response.json` adalah fixture sintetis untuk service internal, termasuk kasus data tanpa prediksi. Endpoint website hanya menerima tanggal dan mengirim bahan yang memiliki hasil XGBoost.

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

Fallback tetap HTTP 200, model null, source RULE_BASED, fallback_used true. Kode yang tersedia: NO_PREDICTIONS, GENAI_DISABLED, MISSING_API_KEY, EMPTY_AI_RESPONSE, INVALID_AI_RESPONSE, AI_TIMEOUT, AI_RATE_LIMIT, AI_AUTH_ERROR, AI_CONNECTION_ERROR, AI_SERVICE_ERROR (termasuk provider 503). Jangan tampilkan exception mentah.

Ketika tidak ada hasil XGBoost yang memenuhi cakupan, endpoint mengembalikan HTTP 200 dengan ringkasan nol, prioritas kosong dan `fallback_reason: NO_PREDICTIONS`. Gemini dilewati.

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

Lihat [pemetaan modul dan pengujian](README_GENAI_FULLSTACK.md#16-struktur-integrasi-dan-reproduksi-pengujian). Backend menggunakan `@google/genai`, `GEMINI_API_KEY`, `GEMINI_MODEL` dan `GENAI_ENABLED`. Kunci hanya disimpan di server.

Panggilan on-demand; cache, rate limit, deduplikasi dan cooldown masih usulan, bukan fitur yang sudah ada. Gunakan data sintetis untuk staging awal. Aktifkan Gemini hanya setelah izin pemilik dan verifikasi ketentuan pemrosesan data/kuota. Jangan kirim histori, resep, harga, supplier, pelanggan, UUID atau credential. Render teks AI sebagai teks biasa. Tidak ada pembelian otomatis.
## 7. Hasil pengujian

Sebanyak 30/30 tes modul lulus pada salinan backend Stok Dapur (16 service, 7 adapter, 7 route). Tes memakai simulasi database dan Gemini. Pengujian sintetis terpisah di Colab menghasilkan 13/14 skenario berhasil. Skenario All Safe mengalami HTTP 503 dari provider.
