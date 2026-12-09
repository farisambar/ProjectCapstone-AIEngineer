# Integrasi endpoint (draft)
Salin inventoryInsight.js dari paket ini ke backend/src/routes/inventoryInsight.js (berbeda dari service bernama sama). Salin file test ke direktori routes yang sama. Service dan adapter sebelumnya berada di backend/src/services/.

Pada routes/prediksi.js, tambahkan import:
```js
import { registerInventoryInsight } from './inventoryInsight.js';
```
Setelah `const r = Router();`, tambahkan:
```js
registerInventoryInsight(r, { Joi, query });
```
Jangan mengganti router lama. Middleware akses app.js tetap berlaku. Jalankan `node --test src/routes/inventoryInsight.test.js` dari backend. Test memakai mock Router/Joi/query dan Gemini, tetapi helper HTTP FS, adapter, service dan fungsi belanja asli. Bukan uji HTTP sungguhan. Uji Express/Joi, autentikasi, PostgreSQL dan Gemini live masih diperlukan. Jangan aktifkan GENAI_ENABLED sebelum izin data.
