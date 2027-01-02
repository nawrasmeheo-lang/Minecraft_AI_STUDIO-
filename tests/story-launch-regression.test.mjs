import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

test('story launch uses the saved Gemini key and valid default endpoint/model', async () => {
  const source = await readFile(new URL('../src/studio.js', import.meta.url), 'utf8');
  assert.match(source, /if\(mode==='story'\)\{storyButton\.click\(\);return;\}/);
  assert.match(source, /endpoint:\$\('#endpoint'\)\.value\.trim\(\)\|\|nativeEndpoint/);
  assert.match(source, /model:geminiModels\(\)\[0\]/);
  assert.match(source, /key:\(await geminiKeys\(\)\)\[0\]/);
  assert.match(source, /storyButton\.type='button'/);
});

test('story generation reports progress and validates missing inputs before network work', async () => {
  const source = await readFile(new URL('../src/studio.js', import.meta.url), 'utf8');
  assert.match(source, /status\('#ai-status','جارٍ تجهيز القصة/);
  assert.match(source, /if\(!direction\.trim\(\)\)throw Error/);
  assert.match(source, /if\(!keys\.length\)throw Error/);
});
