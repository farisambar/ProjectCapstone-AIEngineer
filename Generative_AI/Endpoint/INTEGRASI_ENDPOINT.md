# Endpoint Insight stok besok

`POST /api/v1/prediksi/inventory-insight` sudah terdaftar pada router prediksi Stok Dapur. Middleware akses website berlaku. Body hanya memuat `tanggal` untuk besok menurut WIB.

| Sumber di Generative_AI | Tujuan di backend/src |
|---|---|
| Endpoint/inventoryInsight.js | routes/inventoryInsight.js |
| inventoryInsight.js | services/inventoryInsight.js |
| inventoryInsightAdapter.js | services/inventoryInsightAdapter.js |

Adapter menggunakan katalog dan versi XGBoost dari `services/forecast.js` serta rekomendasi dari `domain/stok.js`. Router memanggil `registerInventoryInsight(r, { Joi, query })` satu kali. Hindari registrasi ganda.

[Kontrak HTTP](../API_CONTRACT.md) · [OpenAPI](../openapi.yaml) · [Cara menjalankan tes di backend](../README_GENAI_FULLSTACK.md#16-struktur-integrasi-dan-reproduksi-pengujian)
