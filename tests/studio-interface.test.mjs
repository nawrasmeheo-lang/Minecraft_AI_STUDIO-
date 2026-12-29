import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');

test('studio loads its dedicated visual refresh after the base stylesheet',async()=>{
 const html=await read('index.html');
 assert.match(html,/href="\/src\/styles\.css"/);
 assert.match(html,/href="\/src\/studio-ui\.css"/);
 assert.ok(html.indexOf('/src/styles.css')<html.indexOf('/src/studio-ui.css'));
});

test('studio interface keeps a balanced viewport profile by default',async()=>{
 const workspace=await read('src/core/Workspace.js');
 assert.match(workspace,/localStorage\.getItem\('studio-quality'\)\|\|'balanced'/);
 assert.match(workspace,/quality\.value='balanced'/);
 assert.match(workspace,/aria-pressed',String\(id==='perspective'\)/);
});

test('studio refresh includes responsive docks and reduced-motion support',async()=>{
 const css=await read('src/studio-ui.css');
 assert.match(css,/@media \(max-width:800px\)/);
 assert.match(css,/@media \(prefers-reduced-motion:reduce\)/);
 assert.match(css,/\.camera-shelf/);
 assert.match(css,/\.workspace-tabs button\[aria-pressed=true\]/);
});
