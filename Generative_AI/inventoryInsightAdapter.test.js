import test from 'node:test';
import assert from 'node:assert/strict';
import {loadInventoryInsightSnapshot} from './inventoryInsightAdapter.js';
import { ML_INGREDIENTS, ML_PREDICTION_VERSION } from './forecast.js';
const base={tanggal_stok:'2026-12-09',tanggal_prediksi:'2026-12-10',id:'a',nama:'A',satuan:'gram',aktif:true,stok:500,stok_minimum:1000,stok_target:2000,ukuran_kemasan:100, prediksi_tersedia:true,jumlah_prediksi:800};
const db=rows=>({query:async()=>({rows})});
const load=rows=>loadInventoryInsightSnapshot(db(rows),'2026-12-10');
test('uses FS purchase rule and strips UUID',async()=>{const x=(await load([base])).bahan_baku[0];assert.equal(x.rekomendasi_belanja,1500);assert.equal(x.proyeksi_sisa,-300);assert.equal('id' in x,false);});
test('zero forecast remains a valid forecast', async () => {
  const { bahan_baku: [item] } = await load([{ ...base, jumlah_prediksi: 0 }]);
  assert.equal(item.jumlah_prediksi, 0);
  assert.equal(item.prediksi_tersedia, true);
});
test('reject other date',async()=>assert.rejects(loadInventoryInsightSnapshot(db([base]),'2026-12-11'),{code:'INVALID_TARGET_DATE'}));
test('reject null stock',async()=>assert.rejects(load([{...base,stok:null}]),{code:'INVALID_SNAPSHOT'}));
test('reject duplicate',async()=>assert.rejects(load([base,base]),{code:'INVALID_SNAPSHOT'}));
test('empty active inventory',async()=>assert.deepEqual((await load([{...base,id:null}])).bahan_baku,[]));

test('queries the forecast catalogue and version for H+1', async () => {
  await loadInventoryInsightSnapshot({ query: async (sql, params) => {
    assert.match(sql, /p\.tanggal = k\.hari \+ 1 and p\.model_versi = \$1/);
    assert.match(sql, /upper\(b\.nama\) = any\(\$2::text\[\]\)/);
    assert.deepEqual(params, [ML_PREDICTION_VERSION, ML_INGREDIENTS.map(({ nama }) => nama)]);
    return { rows: [base] };
  } }, '2026-12-10');
});
