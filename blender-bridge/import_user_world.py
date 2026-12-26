"""Import a user-exported Mineways OBJ without touching existing rig objects."""
import bpy, os, sys
from pathlib import Path

def import_world(path):
    path=os.path.abspath(path)
    if not os.path.isfile(path) or not path.lower().endswith('.obj'):
        raise ValueError('Expected an existing OBJ')
    before=set(bpy.context.scene.objects)
    collection=None
    try:
        if hasattr(bpy.ops.wm,'obj_import'):
            result=bpy.ops.wm.obj_import(filepath=path)
        else:
            result=bpy.ops.import_scene.obj(filepath=path)
        if 'FINISHED' not in result: raise RuntimeError('OBJ import failed')
        added=[o for o in bpy.context.scene.objects if o not in before]
        if not added: raise RuntimeError('OBJ contains no imported objects')
        collection=bpy.data.collections.new('UserWorld')
        bpy.context.scene.collection.children.link(collection)
        for obj in added:
            collection.objects.link(obj)
            for old in list(obj.users_collection):
                if old!=collection: old.objects.unlink(obj)
        collection['source_obj']=path
        collection['source_format']='Mineways OBJ'
        return collection
    except Exception:
        for obj in list(bpy.context.scene.objects):
            if obj not in before: bpy.data.objects.remove(obj,do_unlink=True)
        if collection is not None: bpy.data.collections.remove(collection)
        raise

if __name__=='__main__':
    args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    if len(args)!=2: raise ValueError('Expected input OBJ and output BLEND')
    import_world(args[0])
    bpy.context.scene.render.engine='BLENDER_EEVEE' if bpy.app.version < (4,2,0) else 'BLENDER_EEVEE_NEXT'
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(args[1]))
