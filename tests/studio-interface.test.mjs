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
 assert.match(workspace,/button\.setAttribute\('aria-pressed',String\(key===id\)\)/);
});

test('studio refresh includes responsive docks and reduced-motion support',async()=>{
 const css=await read('src/studio-ui.css');
 const base=await read('src/styles.css');
 assert.match(css,/@media\s*\(max-width:800px\)/);
 assert.match(css,/@media\s*\(prefers-reduced-motion:reduce\)/);
 assert.match(base,/\.camera-shelf/);
 assert.match(base,/\.workspace-tabs button\[aria-pressed=true\]/);
});


test('world editor exposes undoable duplicate and delete actions with safe shortcuts',async()=>{
 const workspace=await read('src/core/Workspace.js');
 const studio=await read('src/studio.js');
 const commands=await read('src/core/SceneEditingTools.js');
 assert.match(workspace,/createSceneEditingCommands/);
 assert.match(workspace,/sceneCommands\.duplicate\(selected\)/);
 assert.match(workspace,/sceneCommands\.remove\(selected\)/);
 assert.match(workspace,/e\.ctrlKey\|\|e\.metaKey/);
 assert.match(workspace,/e\.target\.closest\?\.\('\[contenteditable="true"\]'\)/);
 assert.match(studio,/scene,root,camera,renderer/);
 assert.match(studio,/selectObject:selectSceneObject/);
 assert.match(commands,/type: 'scene:duplicate'/);
 assert.match(commands,/type: 'scene:delete'/);
});

test('world editor clears inspector and gizmo selection after deleting an object',async()=>{
 const studio=await read('src/studio.js');
 assert.match(studio,/function selectSceneObject\(object\)\{if\(!object\)\{selectedObject=null;workspace\?\.attach\(null\)/);
 assert.match(studio,/visibilityInput\.disabled=true/);
 assert.match(studio,/\$\('#apply-transform'\)\.disabled=true/);
});


test('world editor supports deselection, hierarchy navigation, and transform locking',async()=>{
 const workspace=await read('src/core/Workspace.js');
 const commands=await read('src/core/SceneEditingTools.js');
 assert.match(workspace,/إلغاء التحديد/);
 assert.match(workspace,/تحديد العنصر الأب/);
 assert.match(workspace,/تحديد أول عنصر فرعي/);
 assert.match(workspace,/sceneCommands\.setTransformLocked\(selected\)/);
 assert.match(workspace,/store\.removeEventListener\('change',syncGizmoSelection\)/);
 assert.match(commands,/type: 'scene:transform-lock'/);
 assert.match(commands,/object\.userData\.transformLocked = locked/);
});


test('quick modeler exposes adjustable architectural presets',async()=>{
 const modeler=await read('src/core/SimpleModeler.js');
 const presets=await read('src/core/ModelPresets.js');
 for(const value of ['sphere','cylinder','stairs','wall','roof','arch','pillar'])assert.ok(modeler.includes("'"+value+"'"));
 for(const label of ['العرض','الارتفاع','العمق'])assert.ok(modeler.includes(label));
 assert.match(modeler,/createModelPreset/);
 assert.match(presets,/export function createModelPreset/);
});


test('quick modeler releases cancelled draft resources and stale selection',async()=>{
 const modeler=await read('src/core/SimpleModeler.js');
 assert.match(modeler,/selectedMesh=null;\}\);/);
 assert.ok(modeler.includes('for(const material of [].concat(o.material||[]))material?.dispose();'));
});

test('asset library preview and diagnostic panels are visible and responsive',async()=>{
 const css=await read('src/styles.css');
 assert.match(css,/\.asset-workbench \.asset-preview\{display:block!important/);
 assert.match(css,/\.asset-workbench pre\{display:block!important/);
 assert.match(css,/\.asset-workbench \.asset-catalog-cards button\[aria-pressed=true\]/);
});
test('asset workbench updates selected motion cards when dropdown changes',async()=>{
 const workbench=await read('src/core/AssetWorkbench.js');
 assert.match(workbench,/motions\.addEventListener\('change',renderCards\)/);
});

test('animation timeline exposes accessible scrubbing, range playback and key navigation',async()=>{
 const s=await read('src/studio.js'),css=await read('src/styles.css');
 assert.match(s,/playbackFrameInRange/);
 assert.match(s,/aria-label','مؤشر خط الزمن'/);
 assert.match(s,/الانتقال إلى المفتاح السابق/);
 assert.match(s,/تعيين البداية/);
 assert.match(s,/ذهاب وإياب/);
 assert.match(s,/event\.code==='Space'/);
 assert.match(css,/\.timeline-playhead/);
 assert.match(css,/\.playback-edit-tools/);
});

test('live studio connects layered animation runtime to frame evaluation', async () => {
  const source = await readFile(new URL('../src/studio.js', import.meta.url), 'utf8');
  assert.match(source, /import \{blendPoseLayers,createAnimationTransition,createAnimationEventTrack,transitionWeight\} from '\.\/core\/AnimationMixer\.js'/);
  assert.match(source, /applyLayeredAnimation\(o,frame\)/);
  assert.match(source, /window\.__mcStudioAnimation=Object\.freeze/);
  assert.match(source, /setLayerWeight\(object,id,weight/);
  assert.match(source, /setEvents\(object,events\)/);
});
