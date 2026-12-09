# Integrasi API Prediksi Pemakaian Bahan — Full-Stack

**Capstone A26-CS218 · Ale's Place Cipoho**

Dokumen ini merupakan panduan integrasi model AI Engineer ke backend dan website Full-Stack. Model sudah berjalan di Modal; tim Full-Stack tidak perlu training ulang, menjalankan Python, atau mengunduh file `.joblib` untuk memanggil API.

## 1. Informasi Layanan

| Komponen | Keterangan |
|---|---|
| Model | XGBoost (`XGBRegressor`) |
| Versi model | `2.1.0` |
| Target | Estimasi pemakaian bahan H+1, dalam gram |
| Cakupan | 17 bahan: 11 sayuran dan 6 bumbu segar |
| Input | Histori pemakaian 28 hari kalender (476 baris) |
| Hosting | Modal Serverless, CPU |
| Base URL | `https://hazard180rb--daily-ingredient-forecast-serve.us-east.modal.run` |
| Status | `/health` dan `/predict` online telah diuji, HTTP 200 |

Alur integrasi:

```text
Database PostgreSQL → Backend Express.js → API ML Modal
                          ↓                   │
                  prediksi_pemakaian ←─────────┘
                          ↓
                    Website React
```

Model memprediksi pemakaian, bukan stok akhir atau jumlah belanja. Hasil prediksi adalah informasi pendukung, bukan jaminan kebutuhan aktual.

## 2. Autentikasi dan konfigurasi

Tambahkan variabel berikut pada environment **backend** Full-Stack (`backend/.env` untuk lokal atau pengaturan environment hosting untuk produksi):

```dotenv
ML_API_URL=https://hazard180rb--daily-ingredient-forecast-serve.us-east.modal.run
ML_MODAL_KEY=<proxy_token_id>
ML_MODAL_SECRET=<proxy_token_secret>
```

- Minta pasangan Proxy Token kepada tim AI Engineer melalui kanal privat. Token harus memiliki izin ke environment Modal `main`.
- Setiap request ke Modal menggunakan header `Modal-Key` dan `Modal-Secret`.
- Jangan menaruh kredensial pada frontend, variabel `VITE_*`, GitHub atau log. Simpan `.env` di luar version control.
- Autentikasi Modal berbeda dari `x-kode-akses` pada API Express.js Full-Stack.

## 3. Endpoint API ML

| Method | Path | Fungsi |
|---|---|---|
| GET | `/health` | Memeriksa model dan versi aktif |
| GET | `/ingredients` | Daftar ID, nama dan satuan bahan yang didukung |
| POST | `/predict` | Menghasilkan 17 prediksi sekaligus |
| GET | `/docs` | Swagger UI (dilindungi Proxy Token) |
| GET | `/openapi.json` | Spesifikasi OpenAPI (dilindungi Proxy Token) |

Contoh uji `/health` dari PowerShell, menggunakan variabel `$key` dan `$secret` yang telah diisi secara lokal:

```powershell
curl.exe -i -H "Modal-Key: $key" -H "Modal-Secret: $secret" "https://hazard180rb--daily-ingredient-forecast-serve.us-east.modal.run/health"
```

Respons yang telah diperoleh:

```json
{"status":"ok","algorithm":"XGBoost","model_version":"2.1.0","ingredient_count":17}
```

## 4. Pemetaan bahan

ID berikut adalah ID Data Science yang digunakan model, **bukan UUID PostgreSQL**. Gunakan `GET /ingredients` sebagai kontrak aktif layanan. Semua bahan harus dalam gram.

| ID DS | Nama model | Kelompok |
|---:|---|---|
| 7 | BAWANG BOMBAY | Bumbu segar |
| 8 | BAWANG DAUN | Sayuran |
| 9 | BAWANG PUTIH | Bumbu segar |
| 27 | CENGEK DOMBA | Bumbu segar |
| 43 | DAUN JERUK | Bumbu segar |
| 44 | DAUN MINT | Bumbu segar |
| 64 | JAGUNG MANIS | Sayuran |
| 66 | JAHE | Bumbu segar |
| 78 | KOL | Sayuran |
| 84 | LETTUCE | Sayuran |
| 91 | MENTIMUN | Sayuran |
| 101 | PAKCOY HIDROPONIK | Sayuran |
| 103 | PAPRIKA | Sayuran |
| 143 | SELADA | Sayuran |
| 144 | SELEDRI | Sayuran |
| 169 | TOMAT | Sayuran |
| 176 | WORTEL | Sayuran |

Buat mapping tetap `id_bahan_ds → bahan.id` menggunakan `backend/database/ds_seed/fs_seed_bahan_postgresql.csv` dan master bahan aktual. Kolom `id_bahan_ds` tersedia pada CSV seed, tetapi belum terdapat dalam schema `bahan` pada migration yang diperiksa.

Periksa alias nama pada website, misalnya `Letuce`, `Pakcoy Hidrofonik`, dan `Salada`. Pastikan masing-masing benar-benar menunjuk bahan yang sama, aktif, berbeda UUID satu sama lain, serta memiliki satuan gram. Jangan menebak UUID atau menggabungkan bahan yang berbeda.

## 5. Menyiapkan histori dari database

Sumber yang tersedia pada backend adalah `stok_movement` dengan `tipe = 'penjualan'`. Route penjualan mencatat konsumsi dari jumlah menu terjual × resep, dengan jumlah movement negatif. Agregasikan `-jumlah` per bahan per tanggal, bukan saldo stok, pembelian, koreksi, atau barang terbuang.

Untuk tanggal target `2026-11-01`, ambil `2026-10-04` sampai `2026-10-31` (inklusif). Gunakan kalender Asia/Jakarta. Sebelum membentuk input:

- Pastikan 28 hari sudah selesai dicatat. Hari tanpa konsumsi yang **terkonfirmasi** diisi 0; hari dengan data belum tersedia tidak boleh dianggap 0.
- Pastikan resep, satuan dan definisi pemakaian konsisten dengan training. Route penjualan mempunyai `buffer_pct`; histori dengan buffer tambahan tidak langsung setara target training. Jika buffer pernah dipakai, siapkan konsumsi tanpa buffer dari data transaksi dan resep historis yang relevan.
- Jangan menggunakan nilai `opname_item.jumlah_aktual`, burn rate rata-rata, atau prediksi sebelumnya untuk menggantikan histori pemakaian.
- Gunakan query agregasi langsung di backend; `GET /api/v1/stok/pergerakan` dibatasi 500 movement mentah per request dan dapat memotong histori.

Contoh SQL PostgreSQL (parameter `$1` = tanggal prediksi, `$2` = JSON mapping array berisi 17 objek `{"id_bahan":7,"bahan_id":"UUID-aktual"}`, dst.):

```sql
WITH mapping AS (
  SELECT * FROM jsonb_to_recordset($2::jsonb)
    AS x(id_bahan int, bahan_id uuid)
), kalender AS (
  SELECT ($1::date - n) AS tanggal
  FROM generate_series(1, 28) AS g(n)
)
SELECT k.tanggal::text AS tanggal, m.id_bahan,
       COALESCE(SUM(-s.jumlah), 0)::float8 AS total_pemakaian,
       'gram' AS satuan_dasar
FROM mapping m CROSS JOIN kalender k
LEFT JOIN stok_movement s ON s.bahan_id = m.bahan_id
  AND s.tanggal = k.tanggal AND s.tipe = 'penjualan' AND s.jumlah < 0
GROUP BY k.tanggal, m.id_bahan
ORDER BY m.id_bahan, k.tanggal;
```

Query ini hanya boleh digunakan setelah kelengkapan histori, mapping dan satuan telah diverifikasi. `COALESCE` membentuk nol untuk hari tanpa movement; SQL ini sendiri tidak membuktikan data penjualan lengkap. Database produksi belum diperiksa langsung.

## 6. Kontrak `POST /predict`

Header: `Content-Type: application/json` beserta dua header autentikasi Modal.

| Field | Tipe | Aturan |
|---|---|---|
| `prediction_date` | string | Tanggal target `YYYY-MM-DD` |
| `is_store_closed` | integer | 0 = buka, 1 = tutup pada hari target |
| `is_ramadan_period` | integer | 0 = bukan Ramadan, 1 = Ramadan pada hari target |
| `history` | array | Tepat 476 objek, 17 ID × 28 tanggal sebelum target |
| `history[].tanggal` | string | `YYYY-MM-DD` |
| `history[].id_bahan` | integer | ID DS yang didukung |
| `history[].total_pemakaian` | number | Gram, nilai finite dan nonnegatif |
| `history[].satuan_dasar` | string | `gram` |

Contoh struktur request (hanya potongan satu baris, **bukan request lengkap**):

```json
{
  "prediction_date": "2026-11-01",
  "is_store_closed": 0,
  "is_ramadan_period": 0,
  "history": [
    {"tanggal":"2026-10-04","id_bahan":7,"total_pemakaian":100,"satuan_dasar":"gram"}
  ]
}
```

Backend harus mengirim seluruh 476 baris unik. API menyiapkan fitur kalender, lag, rolling features dan preprocessing secara internal; Full-Stack tidak perlu membuat 17 fitur model secara manual. Flag kalender target harus mengikuti kondisi restoran, bukan selalu 0. Untuk hari tutup, jangan menganggap model pasti menghasilkan nol; tangani status tutup sesuai kebijakan aplikasi.

Contoh respons aktual online (tiga dari 17 baris, dibulatkan untuk dokumentasi):

```json
{
  "model_version": "2.1.0",
  "predictions": [
    {"tanggal":"2026-11-01","id_bahan":7,"nama_bahan":"BAWANG BOMBAY","satuan_dasar":"gram","predicted_usage":158.3760376},
    {"tanggal":"2026-11-01","id_bahan":101,"nama_bahan":"PAKCOY HIDROPONIK","satuan_dasar":"gram","predicted_usage":754.8446045},
    {"tanggal":"2026-11-01","id_bahan":176,"nama_bahan":"WORTEL","satuan_dasar":"gram","predicted_usage":977.6144409}
  ]
}
```

Tanggal tersebut hanya contoh uji menggunakan dataset historis, bukan prediksi untuk hari ini.

## 7. Implementasi pada backend Express.js

Buat `backend/src/services/forecast.js`. Contoh berikut menerima payload lengkap dari tahap 5–6 serta mapping terverifikasi. Node.js 20+ mendukung `fetch` tanpa library tambahan.

```javascript
export async function requestForecast(payload, mapping) {
  const uuidById = new Map(mapping.map(m => [m.id_bahan, m.bahan_id]));
  if (uuidById.size !== 17 || new Set(uuidById.values()).size !== 17 ||
      mapping.length !== 17 || payload.history.length !== 476) {
    throw new Error('Mapping atau histori belum lengkap');
  }

  const { ML_API_URL, ML_MODAL_KEY, ML_MODAL_SECRET } = process.env;
  if (!ML_API_URL || !ML_MODAL_KEY || !ML_MODAL_SECRET) {
    throw new Error('Konfigurasi API ML belum tersedia');
  }

  const res = await fetch(`${ML_API_URL}/predict`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Modal-Key': ML_MODAL_KEY,
      'Modal-Secret': ML_MODAL_SECRET,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(120_000),
  });
  if (!res.ok) throw new Error(`API ML gagal: HTTP ${res.status}`);

  const result = await res.json();
  const rows = result.predictions;
  if (result.model_version !== '2.1.0' || !Array.isArray(rows) ||
      rows.length !== 17 || new Set(rows.map(p => p.id_bahan)).size !== 17 ||
      rows.some(p => !uuidById.get(p.id_bahan) ||
        p.tanggal !== payload.prediction_date || p.satuan_dasar !== 'gram' ||
        !Number.isFinite(p.predicted_usage) || p.predicted_usage < 0)) {
    throw new Error('Respons prediksi tidak sesuai kontrak');
  }

  return {
    model_versi: `ae-daily17-${result.model_version}`,
    data: rows.map(p => ({
      tanggal: p.tanggal,
      bahan_id: uuidById.get(p.id_bahan),
      jumlah_prediksi: p.predicted_usage,
    })),
  };
}
```

Gunakan hasil `requestForecast(payload, mapping)` sebagai body endpoint **Full-Stack yang sudah ada**, `POST /api/v1/prediksi`. Sertakan `x-kode-akses` jika `KODE_AKSES` diaktifkan. Contoh bentuk body yang dikembalikan fungsi (satu baris ilustrasi):

```json
{
  "model_versi": "ae-daily17-2.1.0",
  "data": [
    {"tanggal":"2026-11-01","bahan_id":"UUID-aktual-bawang-bombay","jumlah_prediksi":158.3760376}
  ]
}
```

Kirim 17 baris sekaligus, dengan UUID nyata. Route akan melakukan upsert ke `prediksi_pemakaian` (primary key `tanggal, bahan_id`), membulatkan hingga tiga desimal, dan mengembalikan HTTP `201` dengan `data.diterima = 17`. Alternatifnya, gunakan service penyimpanan yang sama di dalam backend tanpa HTTP ke server sendiri.

Tambahkan route/trigger backend untuk mengatur pengambilan histori → panggil `requestForecast` → simpan hasil. Route otomatis ML tersebut **belum ada** pada ZIP Full-Stack yang diperiksa. Endpoint `/api/v1/prediksi/generate` yang ada sekarang adalah baseline Data Science, bukan pemanggil model Modal.

## 8. Implementasi website dan hemat kuota

- Jalankan prediksi satu kali setelah penjualan hari H selesai tercatat, untuk H+1, atau lewat tombol staf yang terotorisasi. Jangan inference otomatis setiap refresh halaman atau untuk setiap bahan.
- Cek hasil tersimpan dahulu untuk tanggal dan versi model yang sama; gunakan kembali hasil tersebut. Cegah klik ganda/request paralel dan jangan melakukan retry tanpa batas.
- Website membaca `GET /api/v1/prediksi?tanggal=YYYY-MM-DD` (hasil per bahan, termasuk `model_versi`) atau ringkasan `GET /api/v1/prediksi/ringkasan?tanggal=YYYY-MM-DD`.
- Tampilkan nama bahan, estimasi pemakaian, satuan gram, tanggal, dan sumber model. Untuk bahan di luar 17 ID tampilkan “Tidak tersedia prediksi ML”, bukan 0 gram. Jika baseline DS digunakan, bedakan sumbernya. Pertahankan `timpa_model_lain: false` saat generate baseline agar hasil ML tidak tertimpa.
- Catatan source code: `repo.js` saat ini menggunakan `COALESCE(..., 0)` untuk prediksi yang belum ada. Gunakan keberadaan baris pada tabel prediksi dan `model_versi` untuk membedakan prediksi nol yang valid dari data tidak tersedia. Sesuaikan ringkasan/UI sebelum menampilkan status ML.
- Stok fisik dan proses belanja tetap dikelola website; jangan menyamakan `predicted_usage` dengan jumlah yang harus dibeli.

Status akun Modal per 4 Desember 2026: Starter, kredit dan usage limit $1/bulan, dashboard menampilkan total spend $0.00. Angka tampilan dapat dibulatkan; ini bukan bukti komputasi tidak memakai kredit. Tidak perlu menambahkan metode pembayaran. Jika kuota habis, layanan dapat tidak tersedia. Simpan dan tampilkan prediksi terakhir dengan tanggal yang benar, serta tandai bila prediksi baru gagal.

## 9. Penanganan error dan checklist integrasi

| Kondisi | Tindakan backend |
|---|---|
| HTTP 401 / 403 | Periksa Proxy Token dan izin `main`; jangan menonaktifkan autentikasi |
| HTTP 422 | Periksa tanggal, 476 baris, ID, satuan, duplikasi, serta nilai pemakaian |
| HTTP 429 / 5xx / timeout | Tampilkan layanan tidak tersedia sementara; cek kuota/log; jangan simpan prediksi palsu |
| HTTP 200 | Validasi 17 hasil sebelum menyimpan |
| HTTP 201 dari Express | Periksa jumlah baris yang diterima dan hasil baca ulang |

- [x] Deployment model XGBoost v2.1.0 ke Modal.
- [x] Uji online `/health` dan `/predict` menggunakan Proxy Token.
- [x] Hasil online untuk 17 bahan identik dengan pengujian Colab.
- [x] Penolakan histori kosong (422) diuji di Colab.
- [ ] Mapping UUID dan satuan aktual pada database produksi.
- [ ] Verifikasi histori 28 hari pada database website.
- [ ] Integrasi pemanggilan API, penyimpanan, dan UI di Full-Stack.
- [ ] Uji end-to-end pada staging/website produksi.

## 10. Referensi

- [Repository AI Engineer](https://github.com/farisambar/ProjectCapstone-AIEngineer) — [Machine_Learning](./), berisi `api.py`, `deploy.py`, `requirements.txt`, dan `model_artifacts_daily_17_simple/`.
- [Repository Full-Stack](https://github.com/VSaleXD/projek-asah) — `backend/migrations/0001_init.sql`, `backend/src/routes/penjualan.js`, `backend/src/routes/stok.js`, `backend/src/routes/prediksi.js`, `backend/src/repo.js`, `backend/database/ds_seed/fs_seed_bahan_postgresql.csv`.
- [Repository Data Science](https://github.com/Afdha5678/ProjectCapstone-DataScience) — dataset dan metadata estimasi pemakaian dari penjualan × BoM 2018.
- [Dokumentasi autentikasi Modal](https://modal.com/docs/guide/webhook-proxy-auth).

Panduan backend didasarkan pada source code ZIP Full-Stack yang tersedia dan file API AI Engineer, bukan pemeriksaan database produksi. Contoh integrasi JavaScript merupakan rancangan untuk diimplementasikan tim Full-Stack; belum dijalankan terhadap backend produksi. Model aktual telah diuji online melalui Google Colab. Hasil evaluasi XGBoost tersedia pada [final_model_evaluation.csv](model_artifacts_daily_17_simple/final_model_evaluation.csv); kesesuaian artefak dengan bobot deployment online belum diverifikasi ulang. Jangan memakai metrik LightGBM sebagai metrik XGBoost.
