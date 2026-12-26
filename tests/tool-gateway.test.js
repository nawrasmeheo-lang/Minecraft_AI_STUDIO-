import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createGateway} from '../src/core/ToolGateway.js';
test('gateway rejects unsupported and nonfinite operations before mutation',async()=>{
 const o=new THREE.Object3D(),store={registry:{objects:new Map([[o.uuid,o]])},fps:24};
 let frame=0,writes=0;
 const bus={execute:async c=>{writes++;c.execute();}};
 const call=createGateway({store,bus,setFrame:f=>frame=f,getFrame:()=>frame});
 await assert.rejects(call({name:'delete_everything'}));
 await assert.rejects(call({name:'set_transform',arguments:{id:o.uuid,position:[NaN,0,0]}}));
 assert.equal(writes,0);
 await call({name:'set_transform',arguments:{id:o.uuid,position:[1,2,3]}});
 assert.deepEqual(o.position.toArray(),[1,2,3]);
 await call({name:'set_current_frame',arguments:{frame:12}});
 assert.equal((await call({name:'get_timeline_state'})).frame,12);
});
