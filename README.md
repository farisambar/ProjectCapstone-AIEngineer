# Daily Ingredient Usage Forecasting — Ale's Place Cipoho

**Capstone A26-CS218 · Stok Makanan Sudah Habis · Asah 2026**  
**Track:** Next-Gen AI Engineer

## 1. Ringkasan Proyek

Ale's Place Cipoho merupakan restoran yang melakukan pemeriksaan dan pencatatan stok bahan baku secara rutin. Proyek ini mengembangkan model Machine Learning untuk memperkirakan pemakaian sayuran dan bumbu segar pada hari berikutnya, sehingga hasil prediksi dapat menjadi informasi pendukung pemantauan kebutuhan bahan.

| Komponen | Keterangan |
|---|---|
| Jenis tugas | Supervised learning — regresi |
| Target | `target_pemakaian` (gram) |
| Horizon | H+1 (satu hari ke depan) |
| Cakupan | 17 bahan: 11 sayuran dan 6 bumbu segar |
| Algoritma kandidat | XGBoost dan LightGBM |
| Model final | LightGBM — Shallow Trees |
| Status | Pengembangan dan pengujian model selesai; integrasi REST API dan Generative AI belum diimplementasikan |

## 2. Dataset dan Cakupan Bahan

Dataset disediakan oleh tim Data Science (Afdha Auliya Atiq dan Hauzan Ziyadatul Khoir) berdasarkan transaksi NutaCloud 2025–2026 dan Bill of Materials (BoM) 2018. Daftar target dipilih dengan mengacu pada dokumen stok restoran **FIX WORD GUDANG BARANG, LIST SO, LIST REPACK DLL**, lalu dicocokkan dengan ID bahan di dataset dan ketersediaan histori pemakaian positif.

| File | Jumlah baris | Penggunaan |
|---|---:|---|
| `train_daily_usage.csv` | 58.765 | Fitting, validation, final training |
| `test_daily_usage.csv` | 4.991 | Evaluasi model |
| `daily_usage_full_features.csv` | 63.756 | Validasi fitur historis dan simulasi inference |
| `ingredient_burn_rate_summary.csv` | 161 | Profil deskriptif pemakaian bahan setelah evaluasi |

### Daftar Bahan Target

| ID DS | Sayuran | ID DS | Bumbu segar |
|---:|---|---:|---|
| 101 | Pakcoy Hidroponik | 7 | Bawang Bombay |
| 176 | Wortel | 9 | Bawang Putih |
| 8 | Bawang Daun | 66 | Jahe |
| 144 | Seledri | 44 | Daun Mint |
| 64 | Jagung Manis | 43 | Daun Jeruk |
| 169 | Tomat | 27 | Cengek Domba |
| 91 | Mentimun | | |
| 78 | Kol | | |
| 103 | Paprika | | |
| 143 | Selada | | |
| 84 | Lettuce | | |

Seluruh bahan menggunakan satuan gram. Daftar tersebut merupakan cakupan prediksi pemakaian harian; frekuensi pembelian masing-masing bahan belum seluruhnya terkonfirmasi.

## 3. Preprocessing

- Memeriksa identitas bahan, satuan, duplikasi, kelengkapan tanggal, dan nilai target.
- Memfilter dataset berdasarkan 17 ID bahan target.
- Memastikan fitur lag dan rolling menggunakan data sebelum hari prediksi.
- Melakukan one-hot encoding pada fitur kategorikal; mempertahankan NaN awal pada fitur lag.
- Memisahkan data berdasarkan waktu. Encoder di-fit pada fitting, lalu di-fit ulang saat final training.

| Split | Periode | Baris (17 bahan) |
|---|---|---:|
| Fitting | 1 Okt 2025 – 31 Agu 2026 | 5.695 |
| Validation | 1 – 30 Sep 2026 | 510 |
| Final training (fitting + validation) | 1 Okt 2025 – 30 Sep 2026 | 6.205 |
| Test | 1 – 31 Okt 2026 | 527 |

### Fitur Model

| Kelompok | Fitur |
|---|---|
| Identitas (3) | `id_bahan`, `kategori_vendor`, `satuan_dasar` |
| Kalender (8) | `is_store_closed`, `day_of_week`, `is_weekend`, `day_of_month`, `month`, `week_of_year`, `is_payday_window`, `is_ramadan_period` |
| Historis (6) | `lag_1`, `lag_7`, `lag_14`, `rolling_mean_7`, `rolling_std_7`, `rolling_mean_28` |

Model menggunakan 17 fitur input (34 kolom setelah encoding pada eksekusi referensi). Kolom `target_pemakaian`, `total_pemakaian`, dan `estimasi_hpp` tidak digunakan sebagai X untuk mencegah kebocoran target. Ringkasan burn rate mencakup periode test sehingga tidak digunakan untuk training atau pemilihan model.

## 4. Eksperimen dan Pemilihan Model

Eksperimen membandingkan Moving Average 7 Days, Seasonal Naive 7 Days, XGBoost, dan LightGBM. Kedua algoritma diuji dengan tiga konfigurasi. LightGBM Global yang dilatih pada 121 bahan aktif juga digunakan sebagai pembanding; semua hasil pada tabel berikut dinilai pada 17 bahan yang sama.

Metrik evaluasi: MAE dan RMSE (gram), R², serta WAPE (jumlah kesalahan absolut dibagi total pemakaian aktual, dalam persen). WAPE yang lebih rendah menunjukkan kesalahan relatif agregat yang lebih kecil; R² bukan persentase akurasi.

### Hasil Validation — September 2026

| Model | MAE ↓ | RMSE ↓ | R² ↑ | WAPE ↓ |
|---|---:|---:|---:|---:|
| LightGBM Global 121 (pembanding) | 34,55 | 58,18 | 0,7707 | 47,59% |
| **LightGBM 17 — Shallow Trees** | **38,68** | **67,73** | **0,6893** | **53,29%** |
| XGBoost 17 — Shallow Trees | 39,24 | 68,59 | 0,6813 | 54,06% |
| LightGBM 17 — Deep Trees | 39,40 | 69,92 | 0,6688 | 54,27% |
| LightGBM 17 — Default | 39,44 | 70,69 | 0,6615 | 54,34% |
| XGBoost 17 — Default | 40,87 | 68,64 | 0,6808 | 56,30% |
| Seasonal Naive 7 Days | 40,92 | 73,51 | 0,6339 | 56,37% |
| XGBoost 17 — Deep Trees | 44,67 | 73,70 | 0,6320 | 61,54% |
| Moving Average 7 Days | 47,12 | 83,25 | 0,5305 | 64,91% |

**Alasan pemilihan:** LightGBM — Shallow Trees memiliki WAPE validation terendah di antara kandidat yang dilatih khusus pada 17 bahan. Model global memiliki skor lebih baik, tetapi tidak dipilih karena cakupan final proyek dibatasi pada 17 bahan.

### Hyperparameter Tuning

| Konfigurasi | `n_estimators` | `learning_rate` | `max_depth` |
|---|---:|---:|---:|
| Default | 300 | 0,05 | 6 |
| Shallow Trees | 500 | 0,03 | 4 |
| Deep Trees | 500 | 0,03 | 8 |

| Algoritma | WAPE Default | WAPE terbaik | Penurunan relatif |
|---|---:|---:|---:|
| LightGBM | 54,34% | 53,29% | 1,93% |
| XGBoost | 56,30% | 54,06% | 3,99% |

Konfigurasi final LightGBM juga menggunakan `num_leaves=16`, `subsample=0.8`, `subsample_freq=1`, `colsample_bytree=0.8`, dan `random_state=42`.

## 5. Evaluasi Akhir

Model terpilih dilatih ulang pada data fitting dan validation, kemudian diuji pada 527 baris data Oktober 2026.

| Model | MAE ↓ | RMSE ↓ | R² ↑ | WAPE ↓ |
|---|---:|---:|---:|---:|
| LightGBM Global 121 (pembanding) | 39,41 | 78,10 | 0,7586 | 44,21% |
| **LightGBM 17 — Shallow Trees** | **40,18** | **78,88** | **0,7537** | **45,07%** |
| Seasonal Naive 7 Days | 50,92 | 95,96 | 0,6356 | 57,12% |
| Moving Average 7 Days | 60,77 | 115,53 | 0,4718 | 68,16% |

Model final mengungguli kedua baseline, tetapi WAPE pembanding global sedikit lebih rendah. Evaluasi per bahan tersedia dalam `per_ingredient_evaluation.csv`; kesalahan relatif pada beberapa bahan, terutama Selada dan Lettuce, masih tinggi.

Evaluasi dilakukan secara *rolling one-step-ahead* menggunakan histori yang tersedia hingga H−1, bukan prediksi 31 hari dari satu tanggal. Periode test juga telah digunakan pada eksperimen sebelumnya sehingga tidak merupakan pengujian independen baru.

## 6. Inference dan Panduan Integrasi Full-Stack

### 6.1 Artefak dan kontrak input

File `model_artifacts_daily_17_simple/daily_ingredient_usage_forecaster.joblib` berisi model terlatih, encoder, daftar ID bahan, konfigurasi, fitur, dan versi dependensi. **Inference tidak membutuhkan training ulang.** Gunakan versi library sesuai `library_versions` dalam bundle (lihat bagian 8).

| Input | Ketentuan |
|---|---|
| `prediction_date` | Tanggal target (H+1), format `YYYY-MM-DD`, kalender Asia/Jakarta |
| `is_store_closed`, `is_ramadan_period` | Status untuk tanggal target: 0 atau 1 |
| `history` | DataFrame dengan 476 baris histori yang diperlukan (17 bahan × 28 hari kalender sebelum tanggal target) |

Kolom histori yang diperlukan oleh `build_inference_features()`:

| Kolom | Tipe / isi |
|---|---|
| `tanggal` | Tanggal pemakaian, dari H−28 sampai H−1 |
| `id_bahan` | Integer ID Data Science, sesuai `supported_ingredients.csv` |
| `total_pemakaian` | Angka pemakaian harian dalam gram, finite dan nonnegatif |
| `satuan_dasar` | `gram` |

Satu baris per ID bahan per tanggal. Hari tanpa pemakaian boleh bernilai 0 jika data memang lengkap; data yang belum tercatat tidak boleh dianggap nol. Nama bahan dan kategori vendor untuk model diambil dari bundle. Fungsi inference membentuk 17 fitur sebagaimana bagian 3.

### 6.2 Menyiapkan histori dari backend

Berdasarkan source code repository Full-Stack yang tersedia, tabel `bahan` menggunakan UUID, sedangkan model menggunakan ID integer Data Science.

1. Cocokkan `supported_ingredients.csv` dengan `backend/database/ds_seed/fs_seed_bahan_postgresql.csv` melalui `id_bahan_ds`, lalu petakan ke UUID aktual tabel `bahan`. Simpan mapping 17 ID dan pastikan satuan gram; jangan menganggap ID seed sebagai UUID produksi.
2. Ambil histori dari `stok_movement` dengan `tipe = 'penjualan'` dan `jumlah < 0`. Agregasikan `SUM(-jumlah)` per UUID dan tanggal untuk H−28 hingga H−1. Pastikan definisi resep dan pemakaian konsisten dengan dataset training. Jangan memasukkan pembelian atau koreksi stok opname sebagai pemakaian penjualan.
3. Bentuk histori dengan empat kolom pada bagian 6.1 dan pastikan seluruh 17 bahan memiliki 28 tanggal lengkap. Endpoint `GET /api/v1/stok/pergerakan` memiliki batas 500 baris per request dan tidak menyediakan pagination pada source yang diperiksa; agregasi langsung di backend lebih sesuai agar histori tidak terpotong.

### 6.3 Menjalankan inference tanpa training

Pada service Python, gunakan `pandas`, `numpy`, `joblib`, dan versi library model yang sesuai. Salin definisi berikut dari notebook (cukup definisi, tanpa menjalankan cell training atau pengujian):

- `CAL` dan `HIST` dari **2.2 Menentukan Fitur Input**.
- `predict()` dari **4.1 Metrik Evaluasi dan Baseline**.
- `build_inference_features()` dan `predict_batch()` dari **8.1** dan **8.2**.

Contoh uji lokal setelah definisi tersebut tersedia:

```python
import joblib
import numpy as np
import pandas as pd

bundle = joblib.load(
    'model_artifacts_daily_17_simple/daily_ingredient_usage_forecaster.joblib'
)
history = pd.read_csv('daily_usage_full_features.csv')

batch = build_inference_features(
    history, '2026-11-01',
    is_store_closed=0, is_ramadan_period=0, bundle=bundle
)
result = predict_batch(batch, bundle)
print(result)
```

Contoh ini memakai data historis hingga 31 Oktober 2026, dengan asumsi restoran buka dan bukan Ramadan pada tanggal target. Untuk produksi, ganti `history`, tanggal target dan kedua flag dengan data aktual sesuai bagian 6.1–6.2. Tidak perlu memakai CSV training pada setiap inference.

Output aktual contoh uji lokal (sebagian, dibulatkan dua desimal):

| tanggal | id_bahan | nama_bahan | satuan_dasar | predicted_usage |
|---|---:|---|---|---:|
| 2026-11-01 | 7 | BAWANG BOMBAY | gram | 150,61 |
| 2026-11-01 | 8 | BAWANG DAUN | gram | 243,22 |
| 2026-11-01 | 9 | BAWANG PUTIH | gram | 224,39 |

Output lengkap berisi 17 baris. Notebook menguji reload model, konsistensi fitur, batch prediction, serta penolakan ID tidak didukung, satuan salah, dan histori tidak lengkap.

### 6.4 Mengirim hasil ke website

Backend Full-Stack telah memiliki endpoint penerima `POST /api/v1/prediksi` pada `backend/src/routes/prediksi.js`. Endpoint ini **menerima hasil prediksi**, bukan menjalankan model ML. Kontraknya:

| Output model | Field API Full-Stack |
|---|---|
| `tanggal` | `tanggal` (YYYY-MM-DD) |
| `id_bahan` | `bahan_id` (UUID hasil mapping) |
| `predicted_usage` | `jumlah_prediksi` (gram, nonnegatif) |
| `bundle['model_version']` | `model_versi` (di level payload) |

Contoh payload berikut menggunakan alternatif `nama_bahan` yang juga diterima endpoint (nama harus cocok dengan master database; UUID lebih disarankan):

```json
{
  "model_versi": "ae-daily17-2.1.0",
  "data": [
    {
      "tanggal": "2026-11-01",
      "nama_bahan": "BAWANG BOMBAY",
      "jumlah_prediksi": 150.608
    }
  ]
}
```

Untuk uji pengiriman melalui CSV, backend menyediakan `backend/scripts/push_prediksi_api.py`. Siapkan file dari hasil inference:

```python
# uuid_map: dict {id_bahan_ds: UUID aktual database}, disediakan backend
api_rows = result.assign(bahan_id=result['id_bahan'].map(uuid_map))
assert api_rows['bahan_id'].notna().all(), 'Mapping UUID belum lengkap'
api_rows['tanggal'] = pd.to_datetime(api_rows['tanggal']).dt.strftime('%Y-%m-%d')
api_rows = api_rows.rename(columns={'predicted_usage': 'jumlah_prediksi'})
api_rows[['tanggal', 'bahan_id', 'jumlah_prediksi']].to_csv(
    'forecast_for_api.csv', index=False
)
```

Dari root repository Full-Stack, setelah file CSV tersedia, contoh perintah untuk **environment pengujian lokal**:

```bash
python backend/scripts/push_prediksi_api.py --api-url http://localhost:3000/api/v1 --mode csv --csv forecast_for_api.csv --model-versi ae-daily17-2.1.0
```

Jika autentikasi staf diaktifkan, gunakan header `x-kode-akses` atau argumen `--kode-akses` dengan nilai dari konfigurasi tim. Respons sukses adalah HTTP 201; hasil dapat diperiksa dengan `GET /api/v1/prediksi?tanggal=YYYY-MM-DD`. Endpoint melakukan upsert berdasarkan tanggal dan UUID sehingga pengiriman ulang dapat mengganti prediksi sebelumnya; lakukan pengujian di lokal/staging terlebih dahulu.

### 6.5 Pembagian integrasi dan status

- AI Engineer: menyediakan model, pembentukan fitur, validasi input, inference, dan REST API Python untuk menjalankan prediksi.
- Full-Stack: menyiapkan histori, mapping UUID, memanggil layanan AI, menyimpan hasil, dan menampilkan prediksi pada website.
- Model hanya mendukung 17 bahan. Bahan lain tidak boleh dianggap memiliki prediksi ML bernilai nol. Jika memakai baseline untuk bahan lain, tampilkan sumber prediksinya secara terpisah.

Panduan ini merupakan rancangan integrasi berdasarkan source code Full-Stack dalam `projek-asah-main.zip` (schema `backend/migrations/0001_init.sql`, route `backend/src/routes/stok.js` dan `backend/src/routes/prediksi.js`, serta script pengirim CSV). **REST API Python, koneksi produksi, dan pengujian end-to-end website belum diimplementasikan.** Contoh inference lokal telah diuji; contoh pengiriman tidak dijalankan ke server.

## 7. Cara Menjalankan

1. Buka [notebook](Daily_Ingredient_Usage_Forecasting_17_Bahan.ipynb) di Google Colab.
2. Unggah empat CSV dataset ke `/content` (tanpa ekstraksi ZIP di notebook).
3. Gunakan runtime CPU, lalu pilih **Runtime → Run all**.
4. Unduh hasil dari folder `model_artifacts_daily_17_simple/`.

Struktur file dokumentasi dan output yang dihasilkan:

```text
README.md
Daily_Ingredient_Usage_Forecasting_17_Bahan.ipynb
model_artifacts_daily_17_simple/
├── daily_ingredient_usage_forecaster.joblib
├── supported_ingredients.csv
├── model_experiments.csv
├── hyperparameter_tuning.csv
├── tuning_improvement.csv
├── final_model_evaluation.csv
├── per_ingredient_evaluation.csv
├── test_predictions.csv
└── batch_prediction_results.csv
```

## 8. Sumber dan Teknologi

- Dataset dan metadata: [Tim Data Science](https://github.com/Afdha5678/ProjectCapstone-DataScience/tree/main), `METADATA_DATASET_AI.md`.
- Referensi daftar bahan: dokumen stok restoran *FIX WORD GUDANG BARANG, LIST SO, LIST REPACK DLL*.
- Repository integrasi: [Tim Full-Stack](https://github.com/VSaleXD/projek-asah/tree/main).

| Library / tool | Fungsi | Versi referensi |
|---|---|---|
| [Python](https://www.python.org/) | Bahasa pemrograman | 3.13.5 |
| [Pandas](https://pandas.pydata.org/docs/) | Manipulasi data | 2.2.3 |
| [NumPy](https://numpy.org/doc/) | Komputasi numerik | 2.3.5 |
| [Scikit-learn](https://scikit-learn.org/stable/) | Encoding dan metrik | 1.8.0 |
| [XGBoost](https://xgboost.readthedocs.io/) | Model regresi | 3.1.3 |
| [LightGBM](https://lightgbm.readthedocs.io/) | Model regresi | 4.6.0 |
| [Matplotlib](https://matplotlib.org/stable/) | Visualisasi | 3.10.8 |
| [Joblib](https://joblib.readthedocs.io/) | Penyimpanan model | 1.5.3 |
| [Google Colab](https://colab.research.google.com/) / [Jupyter](https://jupyter.org/) | Notebook | — |
| [IPython](https://ipython.readthedocs.io/) | Menampilkan tabel notebook | — |

Notebook juga menggunakan standard library Python `pathlib` dan `importlib.metadata`. Versi enam dependensi utama dicatat dalam bundle model. Gunakan versi yang kompatibel saat inference. Hasil dapat sedikit berbeda antar versi library/runtime. Tidak ada API eksternal yang dipanggil pada tahap modeling.

## 9. Keterbatasan dan Status Proyek

- Target merupakan estimasi dari transaksi NutaCloud × BoM 2018 dengan cakupan 59% volume porsi, bukan pengukuran konsumsi fisik.
- Model memprediksi pemakaian H+1, bukan saldo stok atau jumlah pembelian; WAPE 45,07% menunjukkan kesalahan masih cukup besar.
- Model hanya mendukung 17 ID yang terdaftar dan membutuhkan histori terbaru yang konsisten dengan data training.

| Main Quest | Status |
|---|---|
| 1. Penjelasan permasalahan | Selesai |
| 2. Pengembangan model ML | Selesai |
| 3. Preprocessing | Selesai |
| 4. Dokumentasi sumber data dan library | Selesai untuk tahap modeling |
| 5. Generative AI | Belum diimplementasikan |
| 6. Perbandingan dan pemilihan model | Selesai |
| 7. REST API bersama Full-Stack | Belum diimplementasikan |

Side Quest modeling yang dikerjakan: hyperparameter tuning dan evaluasi data uji. Class balancing tidak diterapkan karena tugas ini merupakan regresi.
