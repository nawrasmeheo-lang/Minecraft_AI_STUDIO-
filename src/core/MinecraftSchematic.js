import * as THREE from 'three';

const BLOCKS={grass_block:'minecraft:grass_block',dirt:'minecraft:dirt',sand:'minecraft:sand',water:'minecraft:water',stone:'minecraft:stone',oak_log:'minecraft:oak_log',oak_leaves:'minecraft:oak_leaves',oak_planks:'minecraft:oak_planks',cobblestone:'minecraft:cobblestone',glowstone:'minecraft:glowstone',poppy:'minecraft:poppy',oak_fence:'minecraft:oak_fence',moss_block:'minecraft:moss_block',snow_block:'minecraft:snow_block',spruce_log:'minecraft:spruce_log',spruce_leaves:'minecraft:spruce_leaves',cactus:'minecraft:cactus'};
const MAX_VOLUME=1048576;
function writer(){const bytes=[];return {bytes,byte(v){bytes.push(v&255);},short(v){this.byte(v>>>8);this.byte(v);},int(v){this.byte(v>>>24);this.byte(v>>>16);this.byte(v>>>8);this.byte(v);},raw(data){for(const b of data)bytes.push(b);},string(value){const data=new TextEncoder().encode(value);this.short(data.length);this.raw(data);},result(){return new Uint8Array(bytes);}};}
function named(w,type,name){w.byte(type);w.string(name);}
function tagInt(w,name,value){named(w,3,name);w.int(value);}
function tagShort(w,name,value){named(w,2,name);w.short(value);}
function tagIntArray(w,name,values){named(w,11,name);w.int(values.length);for(const v of values)w.int(v);}
function tagByteArray(w,name,values){named(w,7,name);w.int(values.length);w.raw(values);}
function tagCompound(w,name,write){named(w,10,name);write();w.byte(0);}
function tagList(w,name,type,count){named(w,9,name);w.byte(type);w.int(count);}
function varint(value,out){let n=value>>>0;while(n>127){out.push((n&127)|128);n>>>=7;}out.push(n);}
export function normalizeSchematicBlocks(blocks){
 if(!Array.isArray(blocks)||!blocks.length||blocks.length>MAX_VOLUME)throw Error('World is empty or exceeds the schematic block limit.');
 const map=new Map();
 for(const block of blocks){if(!block||!Object.hasOwn(BLOCKS,block.asset)||!Array.isArray(block.position)||block.position.length!==3||!block.position.every(Number.isFinite))throw Error('World contains an unsupported block.');const p=block.position.map(Math.round);if(p.some(v=>Math.abs(v)>32767))throw Error('World coordinates exceed schematic limits.');map.set(p.join(','),{asset:BLOCKS[block.asset],position:p});}
 if(!map.size)throw Error('World has no exportable blocks.');
 const positions=[...map.values()],min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];for(const item of positions)for(let i=0;i<3;i++){min[i]=Math.min(min[i],item.position[i]);max[i]=Math.max(max[i],item.position[i]);}const size=max.map((v,i)=>v-min[i]+1),volume=size[0]*size[1]*size[2];
 if(size.some(v=>v>32767)||volume>MAX_VOLUME)throw Error('World is too large for a single schematic (maximum 1,048,576 cells).');
 return {positions,min,max,size,volume};
}
export function collectVoxelBlocks(group){
 if(!group?.traverse)throw Error('Generated world group is required.');
 group.updateMatrixWorld(true);const blocks=[],instance=new THREE.Matrix4(),world=new THREE.Matrix4(),position=new THREE.Vector3();
 group.traverse(object=>{
  if(!object.isInstancedMesh)return;
  const asset=object.name;
  if(!Object.hasOwn(BLOCKS,asset))return;
  for(let i=0;i<object.count;i++){object.getMatrixAt(i,instance);world.multiplyMatrices(object.matrixWorld,instance);position.setFromMatrixPosition(world);blocks.push({asset,position:position.toArray().map(Math.round)});}
 });
 return blocks;
}
export async function encodeSchematic(blocks,{dataVersion=3465}={}){
 if(!Number.isInteger(dataVersion)||dataVersion<1)throw Error('Invalid Minecraft data version.');
 const world=normalizeSchematicBlocks(blocks),palette=new Map([['minecraft:air',0]]);
 for(const block of world.positions)if(!palette.has(block.asset))palette.set(block.asset,palette.size);
 const encoded=[];const cells=new Uint32Array(world.volume);
 for(const block of world.positions){const [x,y,z]=block.position.map((v,i)=>v-world.min[i]),index=(y*world.size[2]+z)*world.size[0]+x;cells[index]=palette.get(block.asset);}
 for(const value of cells)varint(value,encoded);
 const w=writer();
 w.byte(10);w.string('Schematic');
 tagInt(w,'Version',2);tagInt(w,'DataVersion',dataVersion);
 tagShort(w,'Width',world.size[0]);tagShort(w,'Height',world.size[1]);tagShort(w,'Length',world.size[2]);
 tagIntArray(w,'Offset',world.min);
 tagCompound(w,'Metadata',()=>{});
 tagCompound(w,'Blocks',()=>{
  tagCompound(w,'Palette',()=>{for(const [name,index] of palette)tagInt(w,name,index);});
  tagInt(w,'PaletteMax',palette.size);tagByteArray(w,'Data',encoded);tagList(w,'BlockEntities',10,0);
 });
 tagList(w,'Entities',10,0);w.byte(0);
 if(typeof CompressionStream!=='function')throw Error('GZIP compression is unavailable in this browser.');
 const compressed=new Blob([w.result()]).stream().pipeThrough(new CompressionStream('gzip'));
 return new Blob([await new Response(compressed).arrayBuffer()],{type:'application/octet-stream'});
}
