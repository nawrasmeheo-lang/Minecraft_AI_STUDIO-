import test from 'node:test';
import assert from 'node:assert/strict';
import {ProjectStore,CommandBus,SetTransformCommand,snapshotCommand,sceneInsertionCommand} from '../src/core/StudioState.js';
const v=(x=0,y=0,z=0)=>({x,y,z,toArray(){return [this.x,this.y,this.z]},fromArray(a){[this.x,this.y,this.z]=a},set(...a){this.fromArray(a)}});
const object=()=>({position:v(),rotation:v(),scale:v(1,1,1),userData:{},updateMatrixWorld(){}});
test('serialized transform undo redo and duplicate IDs',async()=>{const store=new ProjectStore(),o=object();store.registry.register('a',o);assert.throws(()=>store.registry.register('a',o));const bus=new CommandBus(store,{limit:2});const cmd=SetTransformCommand.deserialize(new SetTransformCommand('a',{position:[1,2,3]}).serialize());await bus.execute(cmd);assert.deepEqual(o.position.toArray(),[1,2,3]);await bus.undo();assert.deepEqual(o.position.toArray(),[0,0,0]);await bus.redo();assert.deepEqual(o.position.toArray(),[1,2,3]);});
test('failed command rolls back and does not enter history',async()=>{const store=new ProjectStore(),bus=new CommandBus(store);let n=0;await assert.rejects(bus.execute({execute(){n=1;throw Error('failure')},undo(){n=0}}));assert.equal(n,0);assert.equal(await bus.undo(),false);});
test('adapter snapshot restores transforms and keys',async()=>{const store=new ProjectStore(),bus=new CommandBus(store),o=object();await bus.execute(snapshotCommand('pose',[o],()=>{o.rotation.set(1,2,3);o.userData.aiKeys=[{frame:2}];}));await bus.undo();assert.deepEqual(o.rotation.toArray(),[0,0,0]);assert.equal(o.userData.aiKeys,undefined);await bus.redo();assert.deepEqual(o.rotation.toArray(),[1,2,3]);assert.deepEqual(o.userData.aiKeys,[{frame:2}]);});
test('commands are serialized and bounded',async()=>{const store=new ProjectStore(),bus=new CommandBus(store,{limit:1});let n=0;const command=()=>({async execute(){const old=n;await Promise.resolve();n=old+1},undo(){n--}});await Promise.all([bus.execute(command()),bus.execute(command())]);assert.equal(n,2);await bus.undo();assert.equal(n,1);assert.equal(await bus.undo(),false);});

test('scene insertion undo and redo preserve identity',async()=>{const store=new ProjectStore(),bus=new CommandBus(store),registry=new Map(),children=[];const root={children,add(node){if(!children.includes(node))children.push(node);node.parent=this;},remove(node){const i=children.indexOf(node);if(i>=0)children.splice(i,1);node.parent=null;}};const node={removeFromParent(){this.parent?.remove(this);}};let calls=0;const cmd=sceneInsertionCommand('insert',root,registry,()=>{calls++;root.add(node);registry.set('n',node);return 'ok';});assert.equal(await bus.execute(cmd),'ok');assert.equal(registry.get('n'),node);await bus.undo();assert.equal(children.length,0);assert.equal(registry.size,0);await bus.redo();assert.equal(children[0],node);assert.equal(calls,1);});
test('partial insertion failure rolls back',async()=>{const store=new ProjectStore(),bus=new CommandBus(store),registry=new Map(),children=[];const root={children,add(node){children.push(node);node.parent=this;},remove(node){children.splice(children.indexOf(node),1);node.parent=null;}};const node={removeFromParent(){this.parent?.remove(this);}};await assert.rejects(bus.execute(sceneInsertionCommand('insert',root,registry,()=>{root.add(node);registry.set('n',node);throw Error('failed');})));assert.equal(children.length,0);assert.equal(registry.size,0);});

test('failed redo rolls back partial mutation and remains retryable',async()=>{
 const store=new ProjectStore(),bus=new CommandBus(store);let value=0,runs=0;
 const command={execute(){runs++;value=1;if(runs===2)throw Error('redo failure');},undo(){value=0;}};
 await bus.execute(command);await bus.undo();assert.equal(value,0);
 await assert.rejects(bus.redo(),/redo failure/);assert.equal(value,0);
 assert.equal(await bus.redo(),true);assert.equal(value,1);
});
