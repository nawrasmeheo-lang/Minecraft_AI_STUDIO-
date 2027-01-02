import {evaluateDriverExpression} from './BlenderDriverEvaluator.js';
import * as THREE from 'three';
// Blender Z-up to Three Y-up. Basis rotation -90 degrees around X.
const basis=new THREE.Matrix4().makeRotationX(-Math.PI/2),inverse=basis.clone().invert();
const matrix=rows=>new THREE.Matrix4().set(...rows.flat());
export function blenderToStudio(rows){return basis.clone().multiply(matrix(rows)).multiply(inverse);}
export function studioToBlender(m){const a=inverse.clone().multiply(m).multiply(basis).elements;return [[a[0],a[4],a[8],a[12]],[a[1],a[5],a[9],a[13]],[a[2],a[6],a[10],a[14]],[a[3],a[7],a[11],a[15]]];}
export function createLecxAdapter(metadata,full){
 if(metadata?.name!=='Lecx'||metadata.schema_version!==2||full?.schema_version!==1||full.rig?.name!=='Lecx')throw Error('Unsupported Lecx metadata');
 const bones=new Map(full.rig.bones.map(b=>[b.name,b]));
 const propertyDefaults=Object.fromEntries(Object.entries(full.rig.custom_properties).map(([k,v])=>[k,v&&typeof v==='object'&&'value'in v?v.value:v]));
 if(bones.size!==full.rig.bones.length||bones.size!==Object.keys(metadata.bone_rest_data).length)throw Error('Inconsistent Lecx bone metadata');
 for(const [name,b] of bones)if(b.parent&&!bones.has(b.parent))throw Error('Missing parent: '+name);
 const controls={root:'Master',pelvis:'Pelvis',torso:'Torso',head:'Head',leftHandIK:'L Arm IK',rightHandIK:'R Arm IK',leftLegIK:'L Leg IK',rightLegIK:'R Leg IK',leftArmPole:'L Arm Pole',rightArmPole:'R Arm Pole',leftLegPole:'L Leg Pole',rightLegPole:'R Leg Pole'};
 for(const name of Object.values(controls))if(!bones.has(name))throw Error('Missing verified control: '+name);
 const rest=new Map();
 for(const [name,b] of bones){const global=blenderToStudio(b.matrix_local);const parent=b.parent?blenderToStudio(bones.get(b.parent).matrix_local):new THREE.Matrix4();rest.set(name,parent.invert().multiply(global));}
 return {version:2,controls,rest,bones,attachments:metadata.attachment_points,properties:propertyDefaults,drivers:full.rig.drivers,actions:metadata.original_actions,
 initialize(root){root.userData.lecxProperties??=structuredClone(propertyDefaults);},
 actorFor(root,node){for(let o=node;o&&o!==root;o=o.parent){if(o.userData.lecxRig===true)return o;}throw Error('اختر شخصية Lecx معتمدة');},
 evaluateDrivers(root){
  this.initialize(root);let applied=0;const unsupported=[];
  for(const d of full.rig.drivers){
   try{
    const match=/^pose\.bones\["(.+?)"\]\.(location|scale)$/.exec(d.path);
    if(!match||!Number.isInteger(d.index)||d.index<0||d.index>2)throw Error('unsupported destination');
    const vars={};
    for(const v of d.variables){
     if(v.type!=='SINGLE_PROP'||v.targets.length!==1)throw Error('unsupported variable');
     const path=v.targets[0].path,key=/^\["(.+?)"\]$/.exec(path)?.[1]||path;
     if(!Object.hasOwn(root.userData.lecxProperties,key))throw Error('unsupported source');
     vars[v.name]=root.userData.lecxProperties[key];
    }
    const value=evaluateDriverExpression(d.expression,vars),bone=this.resolve(root,match[1]);
    const axis=[0,2,1][d.index],channel=match[2]==='location'?'position':'scale';
    bone[channel].setComponent(axis,value*(match[2]==='location'&&d.index===1?-1:1));applied++;
   }catch(e){unsupported.push(d.path+': '+e.message);}
  }
  root.updateMatrixWorld(true);return {applied,unsupported};
 },
 setProperty(root,key,value){if(!Object.hasOwn(propertyDefaults,key)||typeof propertyDefaults[key]!=='number'||!Number.isFinite(value))throw Error('Unsupported Lecx property: '+key);this.initialize(root);root.userData.lecxProperties[key]=value;},
 propertyCommand(root,key,value){this.initialize(root);let previous;return {type:'lecx-property',execute:()=>{previous=root.userData.lecxProperties[key];this.setProperty(root,key,value);},undo:()=>this.setProperty(root,key,previous)};},
 resolve(root,name){if(!bones.has(name))throw Error('Unknown Lecx bone: '+name);let found;root.traverse(o=>{if(o.isBone&&o.name===name){if(found)throw Error('Ambiguous bone: '+name);found=o;}});if(!found)throw Error('Bone missing: '+name);return found;},
 applyRest(root){const changes=[];for(const [name,m] of rest){const o=this.resolve(root,name);const p=new THREE.Vector3(),q=new THREE.Quaternion(),s=new THREE.Vector3();m.decompose(p,q,s);changes.push([o,p,q,s]);}for(const [o,p,q,s] of changes){o.position.copy(p);o.quaternion.copy(q);o.scale.copy(s);}root.updateMatrixWorld(true);},
 socket(root,key){const item=metadata.attachment_points[key];if(!item)throw Error('Unsupported Lecx socket: '+key);return this.resolve(root,item.bone);}
 };
}
