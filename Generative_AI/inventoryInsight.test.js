import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {generateSafeInventoryInsight,enrichInventoryStatus,generateFallbackInsight} from './inventoryInsight.js';
const sample=JSON.parse(readFileSync(new URL('./sample_request.json',import.meta.url),'utf8'));
const run=(aiGenerator,opts={})=>generateSafeInventoryInsight(structuredClone(sample),{enabled:true,aiGenerator,...opts});
const valid=async data=>generateFallbackInsight(data);
test('valid response, sorted priorities',async()=>{const r=await run(valid);assert.equal(r.source,'GENERATIVE_AI');assert.deepEqual(r.prioritas.map(x=>x.level_prioritas),[2,3,4]);});
test('disabled does not call provider',async()=>{const r=await run(()=>assert.fail('provider called'),{enabled:false});assert.equal(r.fallback_reason,'GENAI_DISABLED');});
test('invalid input rejected before provider',async()=>{const x=structuredClone(sample);x.bahan_baku[0].jumlah_prediksi=-1;await assert.rejects(generateSafeInventoryInsight(x,{enabled:true,aiGenerator:()=>assert.fail('provider called')}),{code:'INVALID_SNAPSHOT'});});
test('invalid AI response',async()=>assert.equal((await run(async()=>({prioritas:[],catatan:'x'}))).fallback_reason,'INVALID_AI_RESPONSE'));
test('timeout',async()=>assert.equal((await run(()=>new Promise(()=>{}),{timeoutMs:5})).fallback_reason,'AI_TIMEOUT'));
for(const [label,error,reason] of [['quota',{status:429},'AI_RATE_LIMIT'],['quota symbolic',{error:{status:'RESOURCE_EXHAUSTED'}},'AI_RATE_LIMIT'],['provider timeout',{status:504},'AI_TIMEOUT'],['auth',{status:403},'AI_AUTH_ERROR'],['network',{cause:{code:'ECONNRESET'}},'AI_CONNECTION_ERROR'],['unknown',{status:500},'AI_SERVICE_ERROR']])test(label,async()=>{const r=await run(async()=>{throw error});assert.equal(r.fallback_reason,reason);assert.equal(r.source,'RULE_BASED');assert.equal(r.prioritas.length,3);});
test('accept Full-Stack rounding',()=>{const x=structuredClone(sample);Object.assign(x.bahan_baku[0],{stok:1.2344,jumlah_prediksi:0.1,proyeksi_sisa:1.134});assert.doesNotThrow(()=>enrichInventoryStatus(x));});
test('reject incorrect projection',()=>{const x=structuredClone(sample);x.bahan_baku[0].proyeksi_sisa+=0.002;assert.throws(()=>enrichInventoryStatus(x),{code:'INVALID_SNAPSHOT'});});
test('zero differs from missing',()=>{const x=enrichInventoryStatus(sample).bahan_baku;assert.equal(x[3].jumlah_prediksi,0);assert.equal(x[3].prediksi_tersedia,true);assert.equal(x[4].jumlah_prediksi,null);assert.equal(x[4].status_proyeksi,'TIDAK_TERSEDIA');});

test('provider 503 fallback',async()=>{const r=await run(async()=>{throw {status:503}});assert.equal(r.fallback_reason,'AI_SERVICE_ERROR');assert.equal(r.source,'RULE_BASED');assert.equal(r.prioritas.length,3);});

test('does not call Gemini without eligible forecasts', async () => {
  const result = await generateSafeInventoryInsight({ ...sample, bahan_baku: [] }, {
    enabled: true,
    aiGenerator: async () => assert.fail('unexpected provider call'),
  });
  assert.equal(result.fallback_reason, 'NO_PREDICTIONS');
  assert.equal(result.ringkasan.total_bahan, 0);
  assert.deepEqual(result.prioritas, []);
});
