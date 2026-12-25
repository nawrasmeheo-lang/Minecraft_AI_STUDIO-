const ID=/^[a-z][a-z0-9_]{1,63}$/;
export class AddonManager{
 constructor(api){this.api=Object.freeze(api);this.items=new Map();}
 register(module){const info=module?.bl_info;if(!ID.test(info?.id||'')||typeof module.register!=='function'||typeof module.unregister!=='function'||this.items.has(info.id))throw Error('Invalid or duplicate add-on');this.items.set(info.id,{info:Object.freeze({...info}),module,active:false,cleanup:null});}
 list(){return [...this.items.values()].map(x=>({...x.info,active:x.active}));}
 async enable(id){const x=this.items.get(id);if(!x)throw Error('Unknown add-on');if(x.active)return;const cleanup=await x.module.register(this.api);x.cleanup=typeof cleanup==='function'?cleanup:null;x.active=true;}
 async disable(id){const x=this.items.get(id);if(!x||!x.active)return;try{await x.cleanup?.();}finally{try{await x.module.unregister(this.api);}finally{x.active=false;x.cleanup=null;}}}
 async dispose(){for(const id of this.items.keys())await this.disable(id);}
}
export function createMCStudioAPI({getBones,getTimeline,getDirector}){return {bones:()=>getBones(),timeline:()=>getTimeline(),director:()=>getDirector()};}
