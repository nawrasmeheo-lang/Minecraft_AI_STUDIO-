import * as THREE from 'three';
export function subdivideTriangles(source){
 const g=source.toNonIndexed?source.toNonIndexed():source.clone(),p=g.getAttribute('position');if(!p||p.count%3)throw Error('هندسة مثلثية مطلوبة');const out=[];
 for(let i=0;i<p.count;i+=3){const a=new THREE.Vector3().fromBufferAttribute(p,i),b=new THREE.Vector3().fromBufferAttribute(p,i+1),c=new THREE.Vector3().fromBufferAttribute(p,i+2),ab=a.clone().add(b).multiplyScalar(.5),bc=b.clone().add(c).multiplyScalar(.5),ca=c.clone().add(a).multiplyScalar(.5);for(const v of [a,ab,ca,ab,b,bc,ca,bc,c,ab,bc,ca])out.push(v.x,v.y,v.z);}
 const result=new THREE.BufferGeometry();result.setAttribute('position',new THREE.Float32BufferAttribute(out,3));result.computeVertexNormals();g.dispose();return result;
}
export function moveTriangleComponent(source,triangle,mode,index,delta){
 if(!['vertex','edge','face'].includes(mode)||!Number.isInteger(index))throw Error('تحديد غير صالح');const g=source.index?source.toNonIndexed():source.clone(),p=g.getAttribute('position'),base=triangle*3;if(!Number.isInteger(triangle)||base<0||base+2>=p.count)throw Error('وجه غير صالح');const indices=mode==='face'?[0,1,2]:mode==='edge'?[[0,1],[1,2],[2,0]][index]:[index];if(!indices||indices.some(i=>i<0||i>2))throw Error('مكون غير صالح');for(const i of indices){const j=base+i;p.setXYZ(j,p.getX(j)+delta[0],p.getY(j)+delta[1],p.getZ(j)+delta[2]);}p.needsUpdate=true;g.computeVertexNormals();return g;
}
