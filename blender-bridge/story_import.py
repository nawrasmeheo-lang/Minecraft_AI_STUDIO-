"""Import a Minecraft AI Studio story bundle in Blender 2.83+."""
import bpy, json, zipfile, os, sys, tempfile, shutil, math

def main():
    args=sys.argv[sys.argv.index('--')+1:]
    if not args: raise ValueError('Pass bundle ZIP after --')
    archive=os.path.abspath(args[0])
    with zipfile.ZipFile(archive) as z, tempfile.TemporaryDirectory() as tmp:
        names=set(z.namelist())
        for name in names:
            if name.startswith('/') or '..' in name.split('/') or '\\' in name: raise ValueError('Unsafe path')
        if sum(i.file_size for i in z.infolist())>1024**3: raise ValueError('Bundle too large')
        plan=json.loads(z.read('story.json'))
        if plan.get('version')!=1: raise ValueError('Unsupported story')
        bpy.ops.object.select_all(action='SELECT')
        bpy.ops.object.delete(use_global=False)
        scene=bpy.context.scene
        scene.render.fps=plan['fps']
        scene.frame_start=0
        scene.frame_end=plan['frames']
        actors={}
        for actor in plan['actors']:
            path=actor.get('glb')
            if not path: continue
            if path not in names or not path.startswith('models/') or not path.endswith('.glb'): raise ValueError('Missing model '+str(path))
            target=os.path.join(tmp,path)
            os.makedirs(os.path.dirname(target),exist_ok=True)
            with z.open(path) as src, open(target,'wb') as dst: shutil.copyfileobj(src,dst)
            before=set(scene.objects)
            bpy.ops.import_scene.gltf(filepath=target)
            imported=[o for o in scene.objects if o not in before]
            rig=next((o for o in imported if o.type=='ARMATURE'),None)
            if not rig:
                rig=bpy.data.objects.new(actor['id'],None)
                scene.collection.objects.link(rig)
                for obj in imported:
                    if obj.parent is None: obj.parent=rig
            rig.name=actor['id']
            actors[actor['id']]=rig
            for key in actor.get('keys',[]):
                rig.location=key['position']
                rig.rotation_mode='XYZ'
                rig.rotation_euler=[math.radians(v) for v in key['rotation']]
                rig.keyframe_insert(data_path='location',frame=key['frame'])
                rig.keyframe_insert(data_path='rotation_euler',frame=key['frame'])
            if rig.type=='ARMATURE':
                for track in actor.get('bones',[]):
                    bone=rig.pose.bones.get(track['name'])
                    if not bone: continue
                    bone.rotation_mode='XYZ'
                    for key in track['keys']:
                        bone.rotation_euler=[math.radians(v) for v in key['rotation']]
                        bone.keyframe_insert(data_path='rotation_euler',frame=key['frame'])
        for item in plan.get('blocks',[]):
            path=item.get('glb')
            if path not in names or not path.startswith('models/') or not path.endswith('.glb'): raise ValueError('Missing block')
            target=os.path.join(tmp,path)
            os.makedirs(os.path.dirname(target),exist_ok=True)
            if not os.path.exists(target):
                with z.open(path) as src, open(target,'wb') as dst: shutil.copyfileobj(src,dst)
            before=set(scene.objects)
            bpy.ops.import_scene.gltf(filepath=target)
            imported=[o for o in scene.objects if o not in before]
            for obj in imported:
                if obj.parent is None:
                    obj.name=item['id']
                    obj.location=item['position']
                    obj.scale=item.get('scale',[1,1,1])
        cam_data=bpy.data.cameras.new('StoryCamera')
        cam=bpy.data.objects.new('StoryCamera',cam_data)
        scene.collection.objects.link(cam)
        scene.camera=cam
        for key in plan['camera']:
            cam.location=key['position']
            cam.rotation_euler=[math.radians(v) for v in key['rotation']]
            cam.keyframe_insert(data_path='location',frame=key['frame'])
            cam.keyframe_insert(data_path='rotation_euler',frame=key['frame'])
        light_data=bpy.data.lights.new('StorySun','SUN')
        light=bpy.data.objects.new('StorySun',light_data)
        scene.collection.objects.link(light)
        light.rotation_euler=(0.4,-0.6,-0.3)
        light_data.energy=3
        output=os.path.splitext(archive)[0]+'.blend'
        bpy.ops.wm.save_as_mainfile(filepath=output)
        print('Saved '+output)

if __name__=='__main__': main()
