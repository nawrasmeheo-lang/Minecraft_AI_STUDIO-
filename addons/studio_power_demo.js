import * as THREE from 'three';

export const manifest={
 id:'studio_power_demo',
 name:'Studio Power Demo',
 version:'1.0.0',
 author:'MC Studio',
 description:'Demonstrates custom UI, scene editing, renderer and AI provider extension points.',
 category:'Developer Tools',
 minAppVersion:'0.1.0',
 capabilities:['ui.modify','scene.read','scene.write','renderer.register','ai.provider']
};

export async function register(api){
 const toolbar=document.createElement('button');
 toolbar.textContent='إضافة مكعب تجريبي';
 toolbar.title='مثال على إضافة زر إلى واجهة التطبيق';
 api.platform.addUI('button','create_demo_cube',{element:toolbar,onClick:()=>{
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({color:0x4ea5ff}));
  mesh.name='Extension Demo Cube';
  api.scene.add(mesh);
 }});
 api.platform.registerRenderer('three-demo',{
  render({scene,camera,renderer}){renderer.render(scene,camera);}
 },{priority:-100});
 api.platform.registerAIProvider('demo-motion',{
  async generate({rig,fps=24}){
   if(!rig.length)throw Error('Load a rigged character before using this demo provider');
   return {fps,durationFrames:24,bones:rig.map(bone=>({id:bone.id,keys:[{frame:0,position:[0,0,0],rotation:[0,0,0]},{frame:24,position:[0,0.1,0],rotation:[0,0,0]}]}))};
  }
 },{priority:-100});
 return ()=>{toolbar.remove();};
}

export async function unregister(){}
