import {test} from 'node:test';
import assert from 'node:assert/strict';
import {directorAssets,compactCatalog} from '../src/core/DirectorAssets.js';
test('selects relevant assets without returning full catalog',()=>{
 const paths=Array.from({length:1000},(_,i)=>'assets/block/item_'+i+'.json');
 paths.push('assets/block/oak_door.json');
 const result=directorAssets(paths,'open the oak door',{limit:80});
 assert.deepEqual(result.names,['oak_door']);
 assert.equal(result.resolve('oak_door'),'assets/block/oak_door.json');
});
test('ambiguous names are not advertised',()=>{
 const paths=['a/door.json','b/door.json','c/stone.json'];
 const result=directorAssets(paths,'door stone');
 assert.deepEqual(result.names,['stone']);
 assert.throws(()=>result.resolve('door'));
});
test('required resources survive selection',()=>{
 const paths=['a/door.json','a/stone.json'];
 const result=directorAssets(paths,'door',{limit:1,required:['a/stone.json']});
 assert.deepEqual(result.names,['stone']);
 assert.throws(()=>directorAssets(paths,'door',{required:['missing']}));
});
test('compact catalog accepts bare names and Arabic tokens',()=>{
 assert.deepEqual(compactCatalog(['بيت خشبي','باب حديدي','شجرة'], 'باب حديدي',2),['باب حديدي']);
});
