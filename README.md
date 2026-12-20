# AI Inventory Forecasting & Insight — Ale's Place Cipoho

**Asah 2026 · A26-CS218 · Stok Dapur**

**Track:** Next-Gen AI Engineer

## 1. Ringkasan Proyek

Staf dapur Ale’s Place Cipoho memeriksa stok setiap malam dan perlu memperkirakan bahan yang akan dipakai esok hari. Stok Dapur menggabungkan prediksi pemakaian dengan stok terkini agar staf dapat mengenali risiko kekurangan sebelum menyusun daftar belanja.

| Komponen | Keterangan |
|---|---|
| Jenis tugas | Supervised learning — regresi |
| Target | `target_pemakaian` (gram) |
| Horizon | H+1 (satu hari ke depan) |
| Cakupan | 17 bahan: 11 sayuran dan 6 bumbu segar |
| Algoritma kandidat | XGBoost dan LightGBM |
| Model pada Modal | XGBoost Shallow Trees v2.1.0 |
| Status | Prediksi ML dan AI Inventory Insight telah terintegrasi di [Stok Dapur](https://stok.alesplacecipoho.web.id) |

**AI Inventory Insight** menggunakan Gemini 3.1 Flash-Lite untuk menjelaskan risiko stok dan tindakan pada maksimal 17 bahan aktif dengan prediksi H+1 tersimpan. Backend menghitung proyeksi sisa dan rekomendasi pembelian.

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

Tim memilih bahan segar yang dibeli harian, tercantum dalam daftar bahan baku 2026, dan memiliki histori pemakaian pada dataset tim Data Science. Seluruh 17 bahan menggunakan satuan gram. Dari 161 bahan pada dataset awal, 38 memiliki estimasi pemakaian nol sepanjang periode.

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
| LightGBM Global 121 (reproduksi v1) | 34.55 | 58.18 | 0.7707 | 47.59% |
| XGBoost 17 — Shallow Trees | 38.09 | 65.71 | 0.7075 | 52.48% |
| LightGBM 17 — Shallow Trees | 38.68 | 67.73 | 0.6893 | 53.29% |
| LightGBM 17 — Deep Trees | 39.40 | 69.92 | 0.6688 | 54.27% |
| LightGBM 17 — Default | 39.44 | 70.69 | 0.6615 | 54.34% |
| Seasonal Naive 7 Days | 40.92 | 73.51 | 0.6339 | 56.37% |
| XGBoost 17 — Default | 42.12 | 72.28 | 0.6461 | 58.03% |
| XGBoost 17 — Deep Trees | 43.73 | 74.02 | 0.6289 | 60.24% |
| Moving Average 7 Days | 47.12 | 83.25 | 0.5305 | 64.91% |

**Alasan pemilihan:** XGBoost — Shallow Trees memiliki WAPE validation terendah di antara kandidat khusus 17 bahan. Pembanding global 121 bahan lebih baik, tetapi cakupan deployment tetap 17 bahan.

### Hyperparameter Tuning

| Konfigurasi | `n_estimators` | `learning_rate` | `max_depth` |
|---|---:|---:|---:|
| Default | 300 | 0,05 | 6 |
| Shallow Trees | 500 | 0,03 | 4 |
| Deep Trees | 500 | 0,03 | 8 |

| Algoritma | WAPE Default | WAPE terbaik | Penurunan relatif |
|---|---:|---:|---:|
| LightGBM | 54,34% | 53,29% | 1,93% |
| XGBoost | 58,03% | 52,48% | 9,57% |

Konfigurasi XGBoost menggunakan `objective=reg:squarederror`, `tree_method=hist`, `subsample=0.8`, `colsample_bytree=0.8`, dan `n_jobs=2`.

## 5. Evaluasi Akhir

Model terpilih dilatih ulang pada data fitting dan validation, kemudian diuji pada 527 baris data Oktober 2026.

| Model | MAE ↓ | RMSE ↓ | R² ↑ | WAPE ↓ |
|---|---:|---:|---:|---:|
| LightGBM Global 121 (reproduksi v1) | 39.41 | 78.10 | 0.7586 | 44.21% |
| XGBoost 17 — Shallow Trees | 40.85 | 79.67 | 0.7488 | 45.82% |
| Seasonal Naive 7 Days | 50.92 | 95.96 | 0.6356 | 57.12% |
| Moving Average 7 Days | 60.77 | 115.53 | 0.4718 | 68.16% |

Model final mengungguli kedua baseline, tetapi WAPE pembanding global sedikit lebih rendah. Evaluasi per bahan tersedia dalam `per_ingredient_evaluation.csv`; kesalahan relatif pada beberapa bahan, terutama Selada dan Lettuce, masih tinggi.

Evaluasi dilakukan secara *rolling one-step-ahead* menggunakan histori yang tersedia hingga H−1, bukan prediksi 31 hari dari satu tanggal. Periode test juga telah digunakan pada eksperimen sebelumnya sehingga tidak merupakan pengujian independen baru.

## 6. Inference dan REST API

Model v2.1.0 disediakan melalui FastAPI dan deployment Modal. Inference tidak memerlukan training ulang. Layanan yang dilaporkan telah diuji online: `https://hazard180rb--daily-ingredient-forecast-serve.us-east.modal.run`. Akses menggunakan Modal Proxy Token (`Modal-Key`, `Modal-Secret`) dari backend saja.

| Endpoint | Fungsi |
|---|---|
| `GET /health` | Status, algoritma, versi model |
| `GET /ingredients` | 17 ID bahan yang didukung |
| `POST /predict` | Prediksi pemakaian H+1 |
| `GET /docs`, `GET /openapi.json` | Dokumentasi API |

Request `/predict` berisi `prediction_date` (YYYY-MM-DD), `is_store_closed` dan `is_ramadan_period` (0/1), serta `history` berisi tepat 476 baris (17 bahan × 28 hari sebelumnya). Setiap baris berisi `tanggal`, `id_bahan` (integer DS), `total_pemakaian` (finite, nonnegatif), `satuan_dasar` (`gram`). Histori harus lengkap tanpa duplikasi; data belum tercatat tidak boleh dianggap nol. Input invalid menghasilkan HTTP 422. Response berisi `model_version` dan `predictions` (tanggal, id_bahan, nama_bahan, satuan_dasar, predicted_usage).

Website memanggil [`POST /api/v1/prediksi/generate-ml`](https://github.com/VSaleXD/projek-asah/blob/main/backend/src/routes/prediksi.js). [Layanan forecast](https://github.com/VSaleXD/projek-asah/blob/main/backend/src/services/forecast.js) menghubungkan backend dengan Modal. Kredensial Modal hanya digunakan di server.

1. Buka [Stok Dapur](https://stok.alesplacecipoho.web.id) → **Prediksi pemakaian**. Pilih tanggal besok (WIB), lalu sesuaikan indikator restoran tutup dan Ramadan.
2. Klik **Buat prediksi ML**. Backend mengirim histori 28 hari ke XGBoost di Modal dan menyimpan estimasi pemakaian 17 bahan di PostgreSQL. Prediksi ulang memperbarui hasil untuk tanggal dan bahan yang sama.
3. Pada **Insight stok besok**, klik **Buat insight** atau **Perbarui insight**. Panel menampilkan sumber analisis, ringkasan risiko, dan tindakan untuk bahan yang perlu diperhatikan.

Lihat [panduan ML](Machine_Learning/README_FULLSTACK.md) dan [panduan GenAI](Generative_AI/README_GENAI_FULLSTACK.md).

### Unduh Model AI

Model XGBoost Shallow Trees v2.1.0:
- File: `daily_ingredient_usage_forecaster.joblib`
- [Unduh model melalui Google Drive](https://drive.google.com/drive/folders/1k0_W7P0NNoAg8fDOu9A9UR4OqeZ-rky1)

## 7. Cara Menjalankan

Langkah berikut mereproduksi eksperimen ML di Colab. Penggunaan website tidak memerlukan pelatihan ulang. Simpan hasil eksperimen terpisah dari artefak XGBoost v2.1.0 yang digunakan di Modal.

1. Buka [notebook](Machine_Learning/Daily_Ingredient_Usage_Forecasting_17_Bahan.ipynb) di Google Colab.
2. Unggah empat CSV dataset ke `/content` (tanpa ekstraksi ZIP di notebook).
3. Gunakan runtime CPU, lalu pilih **Runtime → Run all**.
4. Unduh hasil dari folder `model_artifacts_daily_17_simple/`.

Struktur repository (cache Python tidak disertakan):

```text
ProjectCapstone-AIEngineer/
├── README.md
├── .gitignore
├── Machine_Learning/
│   ├── README_FULLSTACK.md
│   ├── api.py
│   ├── deploy.py
│   ├── requirements.txt
│   ├── Daily_Ingredient_Usage_Forecasting_17_Bahan.ipynb
│   └── model_artifacts_daily_17_simple/
│       ├── daily_ingredient_usage_forecaster.joblib
│       ├── supported_ingredients.csv
│       ├── model_experiments.csv
│       ├── hyperparameter_tuning.csv
│       ├── tuning_improvement.csv
│       ├── final_model_evaluation.csv
│       ├── per_ingredient_evaluation.csv
│       ├── test_predictions.csv
│       └── batch_prediction_results.csv
└── Generative_AI/
    ├── GenAI_Inventory_Insight.ipynb
    ├── README_GENAI_FULLSTACK.md
    ├── inventoryInsight.js
    ├── inventoryInsight.test.js
    ├── inventoryInsightAdapter.js
    ├── inventoryInsightAdapter.test.js
    ├── API_CONTRACT.md
    ├── openapi.yaml
    ├── Endpoint/
    │   ├── inventoryInsight.js
    │   ├── inventoryInsight.test.js
    │   └── INTEGRASI_ENDPOINT.md
    ├── sample_request.json
    └── sample_response.json
```

Untuk deployment berikutnya (bukan langkah wajib sekarang), jalankan dari root repository dengan environment Modal yang sudah dikonfigurasi: `modal deploy Machine_Learning/deploy.py`. Struktur baru belum diuji melalui redeployment.

## 8. Sumber dan Teknologi

- [Dataset dan metadata Data for AI](https://github.com/Afdha5678/ProjectCapstone-DataScience/tree/main/tugas_mingguan/minggu-2/output/data_for_ai) dari tim Data Science.
- Referensi daftar bahan: dokumen stok restoran *FIX WORD GUDANG BARANG, LIST SO, LIST REPACK DLL*.
- Repository integrasi: [Tim Full-Stack](https://github.com/VSaleXD/projek-asah/tree/main).

Versi dependensi deployment tercatat pada [requirements.txt](Machine_Learning/requirements.txt):

| Library | Versi |
|---|---|
| pandas | 2.2.3 |
| numpy | 2.4.6 |
| scikit-learn | 1.6.1 |
| xgboost | 3.4.1 |
| lightgbm | 4.6.0 |
| joblib | 1.6.0 |
| fastapi | 0.165.1 |
| uvicorn | 0.55.0 |

Python 3.13 pada image Modal; notebook menggunakan Google Colab/Jupyter, Matplotlib dan IPython. Versi training tersimpan pada `library_versions` dalam bundle. Versi deployment di atas berasal dari file konfigurasi, bukan pemeriksaan runtime online.

## 9. Generative AI — AI Inventory Insight

Model proprietary Google Gemini `gemini-3.1-flash-lite` digunakan melalui Gemini API. Notebook menggunakan `google-genai` (constraint `>=2.34,<3`), Pydantic, pandas dan IPython. Referensi integrasi backend JavaScript menggunakan `@google/genai`.

- [Google AI Studio](https://aistudio.google.com/) dan [Gemini API documentation](https://ai.google.dev/gemini-api/docs).
- [Notebook eksperimen](Generative_AI/GenAI_Inventory_Insight.ipynb).
- [Panduan integrasi Full-Stack](Generative_AI/README_GENAI_FULLSTACK.md).
- [Kode referensi JavaScript](Generative_AI/inventoryInsight.js), structured prompt dengan few-shot examples (tertanam dalam kode JavaScript dan panduan integrasi), [sample request](Generative_AI/sample_request.json), [sample response](Generative_AI/sample_response.json).

### Alur dan batasan

Insight stok besok di website mencakup hasil XGBoost yang tersimpan untuk H+1 WIB, hingga 17 bahan dari katalog model. Backend menghitung status, prioritas, proyeksi dan rekomendasi dari stok terkini. Gemini menulis penjelasan masalah dan tindakan, dengan fallback berbasis aturan saat provider gagal. Jika hasil XGBoost belum tersedia, panel meminta staf membuat prediksi dan backend melewati panggilan Gemini.

### Evaluasi fungsional (data sintetis)

| Pengujian | Lulus / total |
|---|---:|
| Inventory scenarios | 4/5 |
| Invalid response | 6/6 |
| Large inventory | 1/1 |
| Fallback mechanism | 2/2 |
| Total | 13/14 (92,86%) |

Skenario All Safe terkendala HTTP 503 UNAVAILABLE. Pengujian 262 bahan sintetis (17 dengan prediksi, 245 tanpa prediksi) menghasilkan 31/31 prioritas. Pass rate fungsional bukan akurasi model atau jaminan bebas hallucination.

| Pengujian otomatis modul integrasi | Lulus / total |
|---|---:|
| [Service Gemini](Generative_AI/inventoryInsight.test.js) | 16/16 |
| [Adapter data](Generative_AI/inventoryInsightAdapter.test.js) | 7/7 |
| [Endpoint](Generative_AI/Endpoint/inventoryInsight.test.js) | 7/7 |
| **Total** | **30/30 (100%)** |

Pengujian Node.js menggunakan simulasi panggilan Gemini dan akses database. Hasil ini mengukur perilaku modul, terpisah dari 14 skenario sintetis di Colab dan uji penggunaan website.

### Integrasi Full-Stack

Panel memanggil [`POST /api/v1/prediksi/inventory-insight`](https://github.com/VSaleXD/projek-asah/blob/main/backend/src/routes/inventoryInsight.js) dengan tanggal besok (WIB). Jika prediksi belum tersedia, pengguna diminta membuat prediksi ML terlebih dahulu. Backend tidak memanggil Gemini pada kondisi ini.

- [API Contract](Generative_AI/API_CONTRACT.md) dan [OpenAPI](Generative_AI/openapi.yaml).
- [Adapter](Generative_AI/inventoryInsightAdapter.js) dan [route referensi](Generative_AI/Endpoint/inventoryInsight.js).
- [Panduan pemasangan](Generative_AI/README_GENAI_FULLSTACK.md), termasuk penempatan service dan route yang memiliki nama file sama.

[Panel React](https://github.com/VSaleXD/projek-asah/blob/main/src/components/InventoryInsight.jsx) menampilkan hasil dari Gemini atau analisis berbasis aturan. Tim telah mencoba kedua fitur di website setelah integrasi.

### Konfigurasi dan privasi

Simpan `GEMINI_API_KEY`, `GEMINI_MODEL` dan `GENAI_ENABLED` pada environment backend. Nilai `GENAI_ENABLED=true` mengaktifkan Gemini. Jika dinonaktifkan, sistem menggunakan aturan lokal. Batasi data yang dikirim pada informasi bahan, stok dan batas minimum, prediksi, proyeksi, status, dan rekomendasi. Riwayat transaksi, resep, harga, identitas pelanggan dan kredensial tetap di server.

## 10. Keterbatasan dan Status Proyek

- Target merupakan estimasi dari transaksi NutaCloud × BoM 2018 dengan cakupan 59% volume porsi, bukan pengukuran konsumsi fisik.
- Model memprediksi pemakaian H+1, bukan saldo stok atau jumlah pembelian; WAPE 45,82% menunjukkan kesalahan masih cukup besar.
- Model hanya mendukung 17 ID yang terdaftar dan membutuhkan histori terbaru yang konsisten dengan data training.

| Main Quest | Status |
|---|---|
| 1. Penjelasan permasalahan | Selesai |
| 2. Pengembangan model ML | Selesai |
| 3. Preprocessing | Selesai |
| 4. Dokumentasi sumber data dan library | Tercantum untuk ML, API dan GenAI |
| 5. Generative AI | AI Inventory Insight terintegrasi pada halaman Prediksi pemakaian |
| 6. Perbandingan dan pemilihan model | Selesai |
| 7. REST API bersama Full-Stack | FastAPI di Modal terhubung dengan backend Stok Dapur |

### Side Quest dan bukti

| Capaian | Bukti |
|---|---|
| Penyetelan hiperparameter | [WAPE validasi XGBoost turun relatif 9,57%](Machine_Learning/model_artifacts_daily_17_simple/tuning_improvement.csv) |
| Evaluasi data uji | [Metrik Oktober 2026](Machine_Learning/model_artifacts_daily_17_simple/final_model_evaluation.csv) |
| Prompt terstruktur dan few-shot | [Implementasi prompt](Generative_AI/inventoryInsight.js) |
| Validasi dan penanganan kegagalan | [Pengujian service](Generative_AI/inventoryInsight.test.js) |
| Dokumentasi API | [Swagger ML](Machine_Learning/README_FULLSTACK.md) dan [OpenAPI GenAI](Generative_AI/openapi.yaml) |
