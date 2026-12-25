import bpy, sys, json, os
def args():
    return sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
def inspect(path, output):
    bpy.ops.wm.open_mainfile(filepath=path)
    result={'objects':[]}
    for o in bpy.data.objects:
        item={'name':o.name,'type':o.type}
        if o.type=='ARMATURE':
            item['bones']=[{'name':b.name,'parent':b.parent.name if b.parent else None,'head':list(b.head_local),'tail':list(b.tail_local)} for b in o.data.bones]
        if o.type=='MESH':
            item['materials']=[m.name for m in o.data.materials if m]
            item['shape_keys']=[k.name for k in o.data.shape_keys.key_blocks] if o.data.shape_keys else []
        result['objects'].append(item)
    with open(output,'w',encoding='utf-8') as f:json.dump(result,f,ensure_ascii=False)
def main():
    a=args()
    if len(a)!=3 or a[0]!='inspect':raise ValueError('Usage: inspect input.blend output.json')
    inspect(a[1],a[2])
if __name__=='__main__':main()
