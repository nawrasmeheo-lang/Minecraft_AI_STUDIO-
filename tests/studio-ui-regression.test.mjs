import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
test('settings cancel is a non-submit button with a bound handler',async()=>{
 const html=await read('index.html'),js=await read('src/studio.js');
 assert.match(html,/id="settings-cancel"[^>]*type="button"/);
 assert.match(js,/\$\('#settings-cancel'\)\.onclick=\(\)=>settings\.close\(\)/);
});
test('asset pagination guards stale responses and closes completed scans',async()=>{
 const js=await read('src/studio.js'),html=await read('index.html');
 assert.match(js,/generation!==scanGeneration\|\|scanId!==id/);
 assert.match(js,/if\(scanId==null\|\|scanBusy\)return/);
 assert.match(html,/<button(?=[^>]*\\bid="more")(?=[^>]*\\bhidden)[^>]*>/);
});
