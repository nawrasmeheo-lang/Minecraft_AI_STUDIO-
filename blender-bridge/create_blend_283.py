"""Blender 2.83 background entry point for producing a .blend project."""
import argparse
import os
import sys
import bpy


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('world_obj', help='Mineways OBJ world')
    parser.add_argument('output_blend', help='Destination .blend')
    parser.add_argument('--fps', type=int, default=24)
    parser.add_argument('--frames', type=int, default=250)
    args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])
    if bpy.app.version < (2, 83, 0):
        raise RuntimeError('Blender 2.83 or newer required')
    if not os.path.isfile(args.world_obj):
        raise FileNotFoundError(args.world_obj)
    if not args.output_blend.lower().endswith('.blend'):
        raise ValueError('Output must be .blend')
    if not 1 <= args.fps <= 60 or not 1 <= args.frames <= 36000:
        raise ValueError('Invalid timeline')
    if not hasattr(bpy.ops.import_scene, 'obj'):
        raise RuntimeError('Enable the built-in OBJ import add-on')
    scene = bpy.context.scene
    collection = bpy.data.collections.new('MCStudioWorld')
    scene.collection.children.link(collection)
    before = set(scene.objects)
    try:
        bpy.ops.import_scene.obj(filepath=os.path.abspath(args.world_obj))
        imported = [obj for obj in scene.objects if obj not in before]
        if not imported:
            raise RuntimeError('OBJ contains no imported objects')
        for obj in imported:
            for owner in list(obj.users_collection):
                owner.objects.unlink(obj)
            collection.objects.link(obj)
        scene.render.engine = 'BLENDER_EEVEE'
        scene.render.fps = args.fps
        scene.frame_start = 1
        scene.frame_end = args.frames
        bpy.ops.file.pack_all()
        output = os.path.abspath(args.output_blend)
        os.makedirs(os.path.dirname(output), exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=output)
    except Exception:
        for obj in list(scene.objects):
            if obj not in before:
                bpy.data.objects.remove(obj, do_unlink=True)
        if collection.name in bpy.data.collections:
            bpy.data.collections.remove(collection)
        raise


if __name__ == '__main__':
    main()
