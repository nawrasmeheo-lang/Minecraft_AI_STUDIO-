import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
test('studio exposes explicit cloud and local motion choices',async()=>{const s=await readFile(new URL('../src/studio.js',import.meta.url),'utf8');assert.ok(s.includes("['cloud','Gemini: استخدم الذكاء المرتبط']"));assert.ok(s.includes("motionProvider.value==='local'||(motionProvider.value==='auto'&&Boolean(plan))"));assert.ok(s.includes('مسار كاميرا Gemini موجود بالفعل'));});
