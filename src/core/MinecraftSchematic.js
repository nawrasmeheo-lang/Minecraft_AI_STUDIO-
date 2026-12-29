import * as THREE from 'three';

const BLOCKS={grass_block:'minecraft:grass_block',dirt:'minecraft:dirt',coarse_dirt:'minecraft:coarse_dirt',podzol:'minecraft:podzol',sand:'minecraft:sand',red_sand:'minecraft:red_sand',sandstone:'minecraft:sandstone',stone:'minecraft:stone',cobblestone:'minecraft:cobblestone',mossy_cobblestone:'minecraft:mossy_cobblestone',stone_bricks:'minecraft:stone_bricks',bricks:'minecraft:bricks',deepslate:'minecraft:deepslate',cobbled_deepslate:'minecraft:cobbled_deepslate',water:'minecraft:water',oak_log:'minecraft:oak_log',spruce_log:'minecraft:spruce_log',birch_log:'minecraft:birch_log',jungle_log:'minecraft:jungle_log',acacia_log:'minecraft:acacia_log',dark_oak_log:'minecraft:dark_oak_log',mangrove_log:'minecraft:mangrove_log',cherry_log:'minecraft:cherry_log',oak_leaves:'minecraft:oak_leaves',spruce_leaves:'minecraft:spruce_leaves',birch_leaves:'minecraft:birch_leaves',jungle_leaves:'minecraft:jungle_leaves',acacia_leaves:'minecraft:acacia_leaves',dark_oak_leaves:'minecraft:dark_oak_leaves',mangrove_leaves:'minecraft:mangrove_leaves',cherry_leaves:'minecraft:cherry_leaves',oak_planks:'minecraft:oak_planks',spruce_planks:'minecraft:spruce_planks',birch_planks:'minecraft:birch_planks',jungle_planks:'minecraft:jungle_planks',acacia_planks:'minecraft:acacia_planks',dark_oak_planks:'minecraft:dark_oak_planks',mangrove_planks:'minecraft:mangrove_planks',cherry_planks:'minecraft:cherry_planks',glass:'minecraft:glass',white_stained_glass:'minecraft:white_stained_glass',glowstone:'minecraft:glowstone',sea_lantern:'minecraft:sea_lantern',lantern:'minecraft:lantern',torch:'minecraft:torch',redstone_lamp:'minecraft:redstone_lamp',poppy:'minecraft:poppy',dandelion:'minecraft:dandelion',oak_fence:'minecraft:oak_fence',moss_block:'minecraft:moss_block',mossy_stone_bricks:'minecraft:mossy_stone_bricks',snow_block:'minecraft:snow_block',ice:'minecraft:ice',packed_ice:'minecraft:packed_ice',blue_ice:'minecraft:blue_ice',cactus:'minecraft:cactus',clay:'minecraft:clay',terracotta:'minecraft:terracotta'};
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

const BLOCK_NAMES=Object.fromEntries(Object.entries(BLOCKS).map(([name,id])=>[id,name]));
class NBTReader{
 constructor(bytes){this.bytes=bytes;this.offset=0;}
 need(n){if(!Number.isSafeInteger(n)||n<0||this.offset+n>this.bytes.length)throw Error('Truncated or invalid schematic NBT.');}
 byte(){this.need(1);return this.bytes[this.offset++];}
 short(){this.need(2);const v=(this.bytes[this.offset]<<8)|this.bytes[this.offset+1];this.offset+=2;return v>32767?v-65536:v;}
 int(){this.need(4);const v=(this.bytes[this.offset]*0x1000000)+(this.bytes[this.offset+1]<<16)+(this.bytes[this.offset+2]<<8)+this.bytes[this.offset+3];this.offset+=4;return v|0;}
 string(){const n=this.byte()*256+this.byte();this.need(n);const value=new TextDecoder().decode(this.bytes.subarray(this.offset,this.offset+n));this.offset+=n;return value;}
 payload(type,depth=0){
  if(depth>16)throw Error('Schematic NBT nesting limit.');
  if(type===1)return this.byte()<<24>>24;
  if(type===2)return this.short();
  if(type===3)return this.int();
  if(type===4){this.need(8);const v=new DataView(this.bytes.buffer,this.bytes.byteOffset+this.offset,8).getBigInt64(0,false);this.offset+=8;return Number(v);}
  if(type===5){this.need(4);const v=new DataView(this.bytes.buffer,this.bytes.byteOffset+this.offset,4).getFloat32(0,false);this.offset+=4;return v;}
  if(type===6){this.need(8);const v=new DataView(this.bytes.buffer,this.bytes.byteOffset+this.offset,8).getFloat64(0,false);this.offset+=8;return v;}
  if(type===7){const n=this.int();if(n<0||n>1048576)throw Error('Invalid NBT byte array length.');this.need(n);const v=this.bytes.slice(this.offset,this.offset+n);this.offset+=n;return v;}
  if(type===8)return this.string();
  if(type===9){const child=this.byte(),n=this.int();if(n<0||n>1048576||child>12)throw Error('Invalid NBT list.');const list=[];for(let i=0;i<n;i++)list.push(this.payload(child,depth+1));return list;}
  if(type===10){const out={};while(true){const child=this.byte();if(child===0)break;if(child>12)throw Error('Unknown NBT tag.');const name=this.string();if(Object.hasOwn(out,name))throw Error('Duplicate NBT tag.');out[name]=this.payload(child,depth+1);}return out;}
  if(type===11){const n=this.int();if(n<0||n>1048576)throw Error('Invalid NBT int array length.');const v=[];for(let i=0;i<n;i++)v.push(this.int());return v;}
  if(type===12){const n=this.int();if(n<0||n>1048576)throw Error('Invalid NBT long array length.');const v=[];for(let i=0;i<n;i++){this.need(8);v.push(new DataView(this.bytes.buffer,this.bytes.byteOffset+this.offset,8).getBigInt64(0,false));this.offset+=8;}return v;}
  throw Error('Unsupported NBT tag type.');
 }
}
function decodeVarints(bytes,count){
 const values=new Uint32Array(count);let cursor=0;
 for(let i=0;i<count;i++){let value=0,shift=0,done=false;while(cursor<bytes.length&&shift<=28){const b=bytes[cursor++];value|=(b&127)<<shift;if(!(b&128)){done=true;break;}shift+=7;}if(!done)throw Error('Invalid schematic block palette data.');values[i]=value>>>0;}
 if(cursor!==bytes.length)throw Error('Unexpected trailing schematic palette bytes.');
 return values;
}
export async function decodeSchematic(input){
 if(typeof DecompressionStream!=='function')throw Error('GZIP decompression is unavailable in this browser.');
 const blob=input instanceof Blob?input:new Blob([input]);if(blob.size<10||blob.size>32*1024*1024)throw Error('Schematic file size is invalid.');
 const stream=blob.stream().pipeThrough(new DecompressionStream('gzip'));
 const reader=stream.getReader(),chunks=[];let total=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>32*1024*1024)throw Error('Decompressed schematic exceeds 32 MB.');chunks.push(value);}}finally{reader.releaseLock();}
 const bytes=new Uint8Array(total);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
 const nbt=new NBTReader(bytes),rootType=nbt.byte();if(rootType!==10)throw Error('Sponge schematic root must be a compound.');const rootName=nbt.string();if(rootName!=='Schematic'&&rootName!=='')throw Error('Unsupported schematic root.');
 const root=nbt.payload(10);if(nbt.offset!==bytes.length)throw Error('Unexpected trailing NBT content.');
 if(root.Version!==2)throw Error('Only Sponge schematic version 2 is supported.');
 const width=root.Width,height=root.Height,length=root.Length,volume=width*height*length;
 if(!Number.isInteger(width)||!Number.isInteger(height)||!Number.isInteger(length)||width<1||height<1||length<1||width>32767||height>32767||length>32767||!Number.isSafeInteger(volume)||volume>MAX_VOLUME)throw Error('Schematic dimensions exceed the supported limit.');
 const palette=root.Blocks?.Palette,data=root.Blocks?.Data,offsets=root.Offset;
 if(!palette||typeof palette!=='object'||!(data instanceof Uint8Array)||!Array.isArray(offsets)||offsets.length!==3||offsets.some(v=>!Number.isInteger(v)))throw Error('Schematic is missing required Sponge block data.');
 const paletteByIndex=new Map();for(const [name,index] of Object.entries(palette)){if(!Number.isInteger(index)||index<0||index>1048575||paletteByIndex.has(index))throw Error('Invalid schematic palette.');paletteByIndex.set(index,name);}
 const cells=decodeVarints(data,volume),blocks=[];
 for(let index=0;index<cells.length;index++){const paletteIndex=cells[index],id=paletteByIndex.get(paletteIndex);if(id===undefined)throw Error('Schematic references a missing palette entry.');if(id==='minecraft:air')continue;const asset=BLOCK_NAMES[id.replace(/\[.*\]$/,'')];if(!asset)throw Error('Unsupported block in schematic: '+id);const x=index%width,z=Math.floor(index/width)%length,y=Math.floor(index/(width*length));blocks.push({asset,position:[offsets[0]+x,offsets[1]+y,offsets[2]+z]});}
 if(!blocks.length)throw Error('Schematic contains no supported blocks.');
 return blocks;
}
