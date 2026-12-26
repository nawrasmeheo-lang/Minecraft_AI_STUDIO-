import test from 'node:test';
import assert from 'node:assert/strict';
import {performanceReport,scanPageSize,yieldToUI} from '../src/core/Performance.js';
test('synthetic scan scheduling benchmark',async()=>{
 const samples=[];let processed=0;
 for(let i=0;i<64;i++){const start=performance.now();processed+=scanPageSize(100);await yieldToUI();samples.push(performance.now()-start);}
 const report=performanceReport(samples);
 assert.equal(processed,2048);assert.equal(report.count,64);assert.ok(report.p95>=0);
 console.log(JSON.stringify({workload:'2048 synthetic entries',...report}));
});
