# Ingredient Usage Forecasting — Ale’s Place Cipoho

**Capstone A26-CS218 · Stok Makanan Sudah Habis · Asah 2026**  
**Track:** Next-Gen AI Engineer  
**Status:** Pengembangan model ML versi MVP selesai; REST API dan Generative AI belum diimplementasikan.

## 1. Latar belakang dan permasalahan (Main Quest 1)

Ale’s Place Cipoho merupakan restoran yang telah menggunakan NutaCloud sebagai sistem kasir. Berdasarkan wawancara dengan pihak restoran dan dokumen use case, pengecekan serta pencatatan stok fisik bahan baku masih dilakukan secara manual setiap malam menggunakan kertas kerja. Riwayat penjualan juga belum dimanfaatkan secara optimal sebagai informasi pendukung pemantauan bahan baku.

Model ini dikembangkan untuk membantu memperkirakan jumlah bahan baku yang akan digunakan pada hari berikutnya berdasarkan pola historis pemakaian. Estimasi tersebut dapat menjadi informasi tambahan bagi staf saat memantau persediaan dan memahami perubahan kebutuhan operasional, tanpa menetapkan jumlah porsi harian atau memaksakan pembelian harian tertentu. Efisiensi analisis dan monitoring merupakan manfaat yang dituju, bukan dampak bisnis yang sudah terukur.

**Solusi AI:** Ingredient Usage Forecasting, yaitu supervised learning regression untuk memprediksi estimasi pemakaian bahan baku H+1 dalam gram, ml, atau pcs. Model tidak memprediksi saldo stok aktual, tidak menetapkan jumlah pembelian, dan tidak menggantikan pemeriksaan stok fisik.

## 2. Sumber data, dataset, library, dan API (Main Quest 4)

Dataset disiapkan oleh tim Data Science (Afdha Auliya Atiq dan Hauzan Ziyadatul Khoir). Sumber primer adalah transaksi NutaCloud 2025–2026 yang dipadukan dengan Bill of Materials (BoM) tahun 2018 untuk menghitung estimasi pemakaian bahan. Label sumber: `PRIMARY_NUTACLOUD_X_BOM2018_PARTIAL_59PCT`. Metadata mencatat cakupan BoM sebesar 59% volume porsi, bukan 59% jumlah bahan.

- [Repositori dataset tim Data Science](https://github.com/Afdha5678/ProjectCapstone-DataScience/tree/main/tugas_mingguan/minggu-2/output/data_for_ai)

| File dataset | Baris | Periode / fungsi |
|---|---:|---|
| `train_daily_usage.csv` | 58.765 | 1 Okt 2025–30 Sep 2026; training dan validation |
| `test_daily_usage.csv` | 4.991 | 1–31 Okt 2026; hold-out testing |
| `daily_usage_full_features.csv` | 63.756 | 1 Okt 2025–31 Okt 2026; data lengkap dan simulasi histori inference |
| `ingredient_burn_rate_summary.csv` | 161 | Ringkasan pemakaian pada 395 hari operasional; dimuat sebagai referensi, bukan fitur model |

Dataset utama berisi 27 kolom, 396 hari kalender, dan 161 item. Data bersifat internal; publikasi CSV mentah harus mengikuti izin pemilik data.

### Library dan tools yang digunakan

| Library / tool | Fungsi | Sumber |
|---|---|---|
| Python | Bahasa pemrograman | [python.org](https://www.python.org/) |
| Pandas | Manipulasi data | [Dokumentasi](https://pandas.pydata.org/docs/) |
| NumPy | Operasi numerik | [Dokumentasi](https://numpy.org/doc/) |
| Scikit-learn | Encoding, preprocessing, clone model, metrik | [Dokumentasi](https://scikit-learn.org/stable/) |
| XGBoost | Algoritma regresi | [Dokumentasi](https://xgboost.readthedocs.io/) |
| LightGBM | Algoritma regresi | [Dokumentasi](https://lightgbm.readthedocs.io/) |
| Matplotlib | Visualisasi | [Dokumentasi](https://matplotlib.org/stable/) |
| Seaborn | Visualisasi perbandingan | [Dokumentasi](https://seaborn.pydata.org/) |
| Joblib | Serialisasi dan reload model | [Dokumentasi](https://joblib.readthedocs.io/) |
| Google Colab / Jupyter | Lingkungan notebook | [Colab](https://colab.research.google.com/) / [Jupyter](https://jupyter.org/) |
| Python standard library (`pathlib`, `time`, `shutil`, `importlib.metadata`) | Path, benchmark, arsip, versi dependensi | [Dokumentasi](https://docs.python.org/3/library/) |

Versi enam dependensi utama dicatat otomatis dalam `library_versions` pada model bundle. Untuk deployment gunakan versi kompatibel dengan artefak yang dihasilkan. Tidak ada API data publik, REST API, atau API Generative AI eksternal yang dipanggil dalam tahap modeling ini; NutaCloud merupakan sumber dataset yang diolah oleh tim Data Science, bukan layanan yang dipanggil langsung oleh notebook.

## 3. Model dan preprocessing (Main Quest 2 & 3)

### Cakupan model dan pembagian waktu

Dari 161 item, dipilih 121 bahan pangan (`is_packaging == 0`) yang memiliki jumlah pemakaian positif pada data fitting. Sebanyak 38 item memiliki pemakaian nol pada periode dataset menurut metadata; dua item kemasan dengan histori positif juga tidak termasuk cakupan model. Filtering bukan penetapan frekuensi pembelian aktual.

| Split | Periode | Baris setelah filtering | Fungsi |
|---|---|---:|---|
| Fitting | 1 Okt 2025–31 Agu 2026 | 40.535 | Training kandidat |
| Validation | 1–30 Sep 2026 | 3.630 | Pemilihan model |
| Hold-out test | 1–31 Okt 2026 | 3.751 | Evaluasi akhir model awal |
| Final training (fitting + validation) | 1 Okt 2025–30 Sep 2026 | 44.165 | Training ulang model terpilih |

### Fitur dan target

| Kelompok | Kolom |
|---|---|
| Identitas (3) | `id_bahan`, `kategori_vendor`, `satuan_dasar` |
| Kalender (8) | `is_store_closed`, `day_of_week`, `is_weekend`, `day_of_month`, `month`, `week_of_year`, `is_payday_window`, `is_ramadan_period` |
| Historis (6) | `lag_1`, `lag_7`, `lag_14`, `rolling_mean_7`, `rolling_std_7`, `rolling_mean_28` |
| Target (y) | `target_pemakaian` |

Preprocessing mencakup validasi tipe data, tanggal, duplikasi, dan target; filtering berdasarkan fitting; feature selection; OneHotEncoder dengan `handle_unknown='ignore'` pada fitur kategorikal; dan pemeliharaan NaN awal fitur lag yang dapat ditangani algoritma berbasis pohon. Jumlah fitur menjadi 146 setelah encoding pada eksperimen asli. Kolom `total_pemakaian`, `target_pemakaian`, dan `estimasi_hpp` tidak digunakan sebagai X untuk menghindari kebocoran target. Harga dan ukuran kemasan tidak dipakai. Ringkasan burn rate yang mencakup periode test tidak digunakan untuk training. Preprocessor di-fit pada fitting, lalu di-fit kembali pada seluruh final training; validation/test hanya ditransformasi sesuai tahapnya.

Fitur historis menggunakan data hingga H−1, termasuk ketika memprediksi setiap tanggal dalam periode test. Evaluasi adalah rolling one-step-ahead dengan histori yang telah tersedia, bukan forecast 31 hari dari satu tanggal cutoff.

## 4. Perbandingan model dan alasan pemilihan (Main Quest 6)

Eksperimen membandingkan XGBoost dan LightGBM baik global (semua satuan) maupun unit-based (satu kelompok satuan) dengan dua baseline: Moving Average 7 Days (`rolling_mean_7`) dan Seasonal Naive 7 Days (`lag_7`). Seluruh model dievaluasi pada data validation September yang sama. Seed = 42. Konfigurasi awal kedua algoritma memakai 300 estimator, learning rate 0,05, max depth 6, subsample 0,8 dan colsample_bytree 0,8; LightGBM memakai 31 leaves. Detail kode tersedia dalam notebook.

Metrik: MAE, RMSE, R², serta WAPE = total absolute error / total absolute actual × 100%. MAE/RMSE tidak digabung lintas satuan; WAPE digunakan sebagai kriteria utama. R² bukan persentase akurasi. Rata-rata WAPE antar satuan memberi bobot sama untuk tiga kelompok, bukan rata-rata per bahan.

### Hasil validation (September 2026)

| Satuan | Model | MAE ↓ | RMSE ↓ | R² ↑ | WAPE ↓ |
|---|---|---:|---:|---:|---:|
| gram | LightGBM Global | 49.1497 | 136.3290 | 0.7415 | 50.34% |
| gram | LightGBM Unit-Based | 50.1994 | 132.2706 | 0.7567 | 51.41% |
| gram | XGBoost Global | 51.3370 | 140.9389 | 0.7237 | 52.58% |
| gram | XGBoost Unit-Based | 52.5064 | 148.6901 | 0.6925 | 53.77% |
| gram | Seasonal Naive 7 Days | 58.2046 | 150.1373 | 0.6865 | 59.61% |
| gram | Moving Average 7 Days | 62.3175 | 166.9033 | 0.6126 | 63.82% |
| ml | XGBoost Global | 131.2573 | 368.9467 | 0.7407 | 48.34% |
| ml | LightGBM Global | 135.6260 | 392.1467 | 0.7071 | 49.95% |
| ml | LightGBM Unit-Based | 136.8318 | 376.8729 | 0.7295 | 50.39% |
| ml | XGBoost Unit-Based | 142.7572 | 394.7802 | 0.7031 | 52.58% |
| ml | Seasonal Naive 7 Days | 155.2087 | 408.5412 | 0.6821 | 57.16% |
| ml | Moving Average 7 Days | 170.2686 | 433.8932 | 0.6414 | 62.71% |
| pcs | LightGBM Unit-Based | 1.6036 | 2.4006 | 0.5896 | 71.70% |
| pcs | Seasonal Naive 7 Days | 1.7614 | 2.9549 | 0.3781 | 78.76% |
| pcs | Moving Average 7 Days | 1.8118 | 2.8842 | 0.4075 | 81.01% |
| pcs | XGBoost Unit-Based | 1.8810 | 3.0308 | 0.3458 | 84.11% |
| pcs | XGBoost Global | 3.7594 | 4.7476 | -0.6053 | 168.10% |
| pcs | LightGBM Global | 5.9445 | 6.6857 | -2.1836 | 265.80% |

### Model final yang dipilih

| Satuan | Jumlah bahan | Model | Alasan berdasarkan validation |
|---|---:|---|---|
| gram | 86 | LightGBM Global | WAPE terendah (50,34%) |
| ml | 22 | XGBoost Global | WAPE terendah (48,34%) |
| pcs | 13 | LightGBM Unit-Based | WAPE terendah (71,70%); pemisahan satuan memperbaiki kesalahan global yang tinggi |

Model final terdiri dari tiga estimator dengan routing berdasarkan `satuan_dasar`, tetapi berfungsi sebagai satu fitur forecasting. Model gram dan ml dilatih pada seluruh bahan terpilih, sedangkan model pcs hanya dilatih pada bahan pcs. Ketiga model dilatih ulang pada final training sebelum pengujian Oktober.

### Hasil hold-out testing (Oktober 2026; Side Quest)

| Satuan | Model | MAE ↓ | RMSE ↓ | R² ↑ | WAPE ↓ |
|---|---|---:|---:|---:|---:|
| gram | LightGBM Global (final) | 59.4454 | 175.7504 | 0.7612 | 50.22% |
| gram | Seasonal Naive 7 Days | 75.5810 | 225.3610 | 0.6074 | 63.85% |
| gram | Moving Average 7 Days | 82.4758 | 248.6618 | 0.5220 | 69.68% |
| ml | XGBoost Global (final) | 173.7027 | 515.9405 | 0.6890 | 55.05% |
| ml | Moving Average 7 Days | 211.8069 | 630.4622 | 0.5356 | 67.12% |
| ml | Seasonal Naive 7 Days | 215.5505 | 661.2453 | 0.4891 | 68.31% |
| pcs | LightGBM Unit-Based (final) | 1.5441 | 2.6880 | 0.6767 | 56.60% |
| pcs | Seasonal Naive 7 Days | 1.8193 | 3.2155 | 0.5373 | 66.68% |
| pcs | Moving Average 7 Days | 1.9705 | 3.5371 | 0.4401 | 72.23% |

Model final mengalahkan kedua baseline pada WAPE di seluruh satuan. Mean Unit WAPE final = 53,95%, sedangkan Moving Average 7 Days = 69,67% (penurunan relatif sekitar 22,56%). Nilai kesalahan masih cukup besar; hasil ini bukan bukti bahwa model akurat untuk seluruh kebutuhan aktual restoran.

## 5. Side Quest: peningkatan kinerja dan hyperparameter tuning

Setelah evaluasi model awal, eksperimen lanjutan dilakukan pada fitting dan validation September (bukan untuk memilih ulang berdasarkan skor Oktober). Tiga konfigurasi dibandingkan: Default (300 estimator, learning rate 0,05, depth 6), Shallow Trees (500, 0,03, 4), dan Deep Trees (500, 0,03, 8). Untuk LightGBM, jumlah leaves dibatasi sesuai depth.

| Satuan | Default WAPE | Shallow WAPE | Deep WAPE | Konfigurasi terbaik | Penurunan relatif |
|---|---:|---:|---:|---|---:|
| gram | 50.3350% | 50.3772% | 51.0937% | Default | 0.00% |
| ml | 48.3407% | 47.7154% | 48.0757% | Shallow Trees | 1.29% |
| pcs | 71.7018% | 69.0552% | 73.0568% | Shallow Trees | 3.69% |

Shallow Trees memperbaiki WAPE validation untuk ml dan pcs, tetapi tidak untuk gram. Konfigurasi awal yang sudah menjalani hold-out testing dipertahankan sebagai model MVP. Hasil tuning hanya merupakan eksperimen tambahan; periode hold-out baru diperlukan untuk menguji secara independen kandidat tuning sebelum mengganti model final. Class balancing tidak diterapkan karena tugas ini regresi, bukan klasifikasi.

## 6. Inference dan artefak model

Model bundle memuat ketiga estimator, preprocessor, 17 fitur input, nama fitur setelah encoding, daftar ID bahan, target, horizon prediksi, model version, dan versi dependensi. Inference cukup menggunakan `transform()` dan `predict()` tanpa training ulang.

Sistem perlu menyediakan master bahan (`id_bahan`, `kategori_vendor`, `satuan_dasar`), tanggal target beserta status operasional/Ramadan, serta histori estimasi pemakaian per bahan untuk 28 hari kalender terakhir. `is_weekend` mengikuti definisi DS (Jumat–Minggu); `is_payday_window` mencakup tanggal 25 ke atas atau tanggal 1–5. Input stok aktual, jumlah restock, dan harga beli bukan fitur model.

Pengujian pada notebook asli menunjukkan reload consistency dan feature consistency lulus. Batch inference tanggal 1 November 2026 menghasilkan 121 prediksi (86 gram, 22 ml, 13 pcs), seluruh ID unik, hasil finite dan nonnegatif. Waktu tercatat 27,11 ms pada satu eksekusi Colab CPU, mencakup encoding dan inferensi model, tidak termasuk pengambilan data, pembuatan fitur, jaringan atau API. Belum ada data aktual untuk tanggal simulasi tersebut, sehingga ini bukan evaluasi akurasi tambahan.

### Cara menjalankan

1. Buka `Ingredient_Usage_Forecasting_Ales_Place.ipynb` di Google Colab dengan runtime CPU.
2. Unggah empat CSV dataset ke `/content` (atau folder kerja Jupyter lokal); simpan metadata sebagai referensi.
3. Jalankan bagian 1–8 secara berurutan untuk menghasilkan model dan evaluasi. Bagian 9 adalah lampiran pengujian batch inference; bagian 10 membuat ZIP artefak.
4. Unduh file ZIP dan CSV hasil batch bila diperlukan. Jalankan ulang pada environment dengan versi library yang sesuai untuk membandingkan hasil secara konsisten.

### File keluaran

```text
model_artifacts/
├── ingredient_usage_forecaster.joblib
├── final_model_evaluation.csv
├── model_experiments.csv
├── hyperparameter_tuning.csv
├── tuning_improvement.csv
├── test_predictions.csv
└── supported_ingredients.csv
model_artifacts.zip
batch_prediction_results.csv  # jika bagian batch dijalankan
```

Sumber angka evaluasi README: output notebook asli `Untitled5 (9).ipynb` dan CSV dalam `model_artifacts (1).zip`. Notebook yang dirapikan disiapkan untuk dijalankan ulang; perbedaan versi library dan runtime dapat menghasilkan perbedaan angka atau waktu.

## 7. Keterbatasan dan batasan penggunaan

- Target adalah estimasi pemakaian berdasarkan transaksi dan BoM 2018 yang hanya mencakup 59% volume porsi. Model tidak mempelajari pemakaian fisik secara langsung, pemborosan, maupun saldo gudang.
- WAPE pengujian masih sekitar 50–57%. Prediksi sebaiknya menjadi informasi pendukung, bukan instruksi pembelian atau keputusan otomatis. Manfaat produktivitas, pengurangan biaya dan stockout belum divalidasi dalam operasional.
- Data historis berakhir pada 31 Oktober 2026. Inference berkelanjutan membutuhkan sumber pemakaian baru setiap hari yang definisinya konsisten dengan training, serta jadwal operasional yang benar.
- Model hanya mendukung ID bahan terpilih. Kategori vendor baru dapat ditransformasi dengan encoder yang mengabaikan kategori tak dikenal, tetapi kualitas prediksinya belum diuji. Bahan atau satuan baru tidak otomatis didukung.
- Komputasi CPU cukup untuk pengujian awal, namun kebutuhan RAM dan latency server tujuan belum diukur. Jangan memuat file joblib dari sumber yang tidak dipercaya.

## 8. Status Main Quest

| No. | Persyaratan | Status |
|---|---|---|
| 1 | Menjelaskan masalah pada README | Terdokumentasi pada bagian 1 |
| 2 | Model sesuai data tim DS | Selesai: model terlatih |
| 3 | Preprocessing sebelum modeling | Selesai: bagian 3 dan notebook |
| 4 | Sumber data, library dan API | Terdokumentasi pada bagian 2 |
| 5 | Fitur Generative AI proprietary API | Belum dikerjakan |
| 6 | Perbandingan minimal dua model dan alasan pemilihan | Terdokumentasi pada bagian 4 |
| 7 | REST API serving bersama tim Full-Stack | Belum dikerjakan |

README ini mendokumentasikan tahap modeling; poin 1, 4 dan 6 perlu dimasukkan ke repositori pengumpulan. Setelah integrasi diselesaikan, perbarui daftar API, cara menjalankan layanan, serta bukti pengujian. Side Quest yang telah didokumentasikan: peningkatan performa dan hold-out testing. Side Quest integrasi ditunda sampai diskusi tim.
