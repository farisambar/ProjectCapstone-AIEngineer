import test from 'node:test';
import assert from 'node:assert/strict';
import {registerInventoryInsight} from './inventoryInsight.js';
import {errorHandler} from '../http.js';
import {generateSafeInventoryInsight,generateFallbackInsight} from '../services/inventoryInsight.js';
// Route harness: mock Joi and Router, real FS HTTP helpers and real adapter/service.
const chain={pattern(){return this},custom(){return this},required(){return this}};
const Joi={string:()=>chain,object:()=>({required(){return this},validate(body){return {value:body}}})};
const row={tanggal_stok:'2026-12-09',tanggal_prediksi:'2026-12-10',id:'a',nama:'A',satuan:'gram',aktif:true,stok:500,stok_minimum:1000,stok_target:2000,ukuran_kemasan:100,prediksi_tersedia:true,jumlah_prediksi:800};
async function run({tanggal='2026-12-10',rows=[row],queryError,aiGenerator=async d=>generateFallbackInsight(d)}={}){
 let handlers; const router={post(path,...h){assert.equal(path,'/inventory-insight');handlers=h}};
 registerInventoryInsight(router,{Joi,query:async()=>{if(queryError)throw queryError;return {rows}},generate:d=>generateSafeInventoryInsight(d,{enabled:true,aiGenerator})});
 return new Promise((resolve,reject)=>{let status=200;const res={status(n){status=n;return this},json(body){resolve({status,body})}};const req={body:{tanggal}};const next=e=>e?errorHandler(e,req,res,()=>{}):handlers[1](req,res,next);try{handlers[0](req,res,next)}catch(e){reject(e)}});
}
test('success envelope',async()=>{const r=await run();assert.equal(r.status,200);assert.equal(r.body.data.source,'GENERATIVE_AI');assert.equal(r.body.data.prioritas[0].rekomendasi_belanja,1500)});
test('503 fallback envelope',async()=>{const r=await run({aiGenerator:async()=>{throw {status:503}}});assert.equal(r.status,200);assert.equal(r.body.data.fallback_reason,'AI_SERVICE_ERROR')});
test('429 fallback envelope',async()=>{const r=await run({aiGenerator:async()=>{throw {status:429}}});assert.equal(r.status,200);assert.equal(r.body.data.fallback_reason,'AI_RATE_LIMIT')});
test('wrong target date',async()=>{const r=await run({tanggal:'2026-12-11'});assert.equal(r.status,400);assert.equal(r.body.error.kode,'VALIDASI')});
test('invalid snapshot',async()=>{const r=await run({rows:[{...row,stok:null}]});assert.equal(r.status,422);assert.equal(r.body.error.kode,'ATURAN_DATA')});
test('database failure',async()=>{const r=await run({queryError:new Error('synthetic database failure')});assert.equal(r.status,500);assert.equal(r.body.error.kode,'SERVER')});
test('no priorities',async()=>{const r=await run({rows:[{...row,stok:3000}]});assert.equal(r.status,200);assert.deepEqual(r.body.data.prioritas,[])});
