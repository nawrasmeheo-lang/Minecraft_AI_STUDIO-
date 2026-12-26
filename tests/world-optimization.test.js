import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {chunkWorld,optimizeInstances} from '../src/core/EditorExtras.js';
test('large static geometry preserves triangle count after chunking',()=>{
 const world=new THREE.Group(),g=new THREE.BufferGeometry();
 const data=[];for(let i=0;i<1200;i++)data.push(i%2?64:0,0,0,i%2?65:1,0,0,i%2?64:0,1,0);
 g.setAttribute('position',new THREE.Float32BufferAttribute(data,3));world.add(new THREE.Mesh(g,new THREE.MeshBasicMaterial()));
 const before=g.getAttribute('position').count;assert.equal(chunkWorld(world,32),2);
 let after=0;world.traverse(o=>{if(o.isMesh)after+=o.geometry.getAttribute('position').count;});assert.equal(after,before);
});
test('shared geometry batches without changing world bounds',()=>{
 const w=new THREE.Group(),g=new THREE.BoxGeometry(),m=new THREE.MeshBasicMaterial();
 for(let i=0;i<4;i++){const o=new THREE.Mesh(g,m);o.position.x=i*2;w.add(o);}
 const before=new THREE.Box3().setFromObject(w);assert.equal(optimizeInstances(w),3);
 const after=new THREE.Box3().setFromObject(w);assert.deepEqual(after.min.toArray(),before.min.toArray());assert.deepEqual(after.max.toArray(),before.max.toArray());
});
