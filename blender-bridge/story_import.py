"""Import a Minecraft AI Studio story bundle in Blender 2.83+."""
import bpy, json, zipfile, os, sys, tempfile, shutil, math

def apply_face(actor, rig, mapping, imported):
    """Apply explicitly mapped face controls; return semantics successfully keyed."""
    resolved = set()
    for track in actor.get('face', []):
        frame = track['frame']
        for semantic, value in track['controls'].items():
            for target in mapping.get(semantic, []):
                kind = target.get('type')
                name = target.get('object')
                candidates = [o for o in imported if o.name == name]
                if not name:
                    candidates = [rig]
                if len(candidates) != 1:
                    print('FACE unresolved object:', actor['id'], name)
                    continue
                obj = candidates[0]
                factor = float(target.get('scale', 1))
                offset = float(target.get('offset', 0))
                v = offset + factor * float(value)
                if kind == 'shape_key':
                    keys = getattr(getattr(obj.data, 'shape_keys', None), 'key_blocks', None)
                    channel = keys.get(target.get('key', '')) if keys else None
                    if channel:
                        channel.value = max(channel.slider_min, min(channel.slider_max, v))
                        channel.keyframe_insert(data_path='value', frame=frame)
                        resolved.add(semantic)
                    else:
                        print('FACE unresolved shape key:', target.get('key'))
                elif kind == 'bone_property' and obj.type == 'ARMATURE':
                    bone = obj.pose.bones.get(target.get('bone', ''))
                    prop = target.get('property', '')
                    if bone and prop in bone:
                        bone[prop] = v
                        bone.keyframe_insert(data_path='["' + bpy.utils.escape_identifier(prop) + '"]', frame=frame)
                        resolved.add(semantic)
                    else:
                        print('FACE unresolved bone property:', target.get('bone'), prop)
                elif kind == 'object_property':
                    prop = target.get('property', '')
                    if prop in obj:
                        obj[prop] = v
                        obj.keyframe_insert(data_path='["' + bpy.utils.escape_identifier(prop) + '"]', frame=frame)
                        resolved.add(semantic)
                    else:
                        print('FACE unresolved object property:', prop)
                else:
                    print('FACE unsupported target:', kind)

    return resolved


def apply_lecx_native_face(actor, imported, already_mapped=None):
    """Use the bundled Lecx add-on's non-destructive MC_* keys plus existing ARKit keys.
    This only keys shape-key values; it never edits armature drivers or bone transforms.
    """
    already_mapped = already_mapped or set()
    addon = sys.modules.get('minecraft_studio_bundled_lecx')
    meshes = [obj for obj in imported if obj.type == 'MESH' and obj.data]
    if addon:
        for obj in meshes:
            name = obj.name.lower()
            try:
                if 'mouth' in name and hasattr(addon, '_ensure_mouth_shape_keys'):
                    addon._ensure_mouth_shape_keys(obj)
                elif 'eye' in name and hasattr(addon, '_ensure_blink_shape_key'):
                    addon._ensure_blink_shape_key(obj)
                elif 'brow' in name and hasattr(addon, '_ensure_brow_shape_key'):
                    addon._ensure_brow_shape_key(obj)
            except Exception as exc:
                print('LECX face key setup skipped:', obj.name, str(exc))
    aliases = {
        'mouthOpen': ('MC_JawOpen', 'jawOpen', 'mouthOpen', 'mouth_open'),
        'mouthRound': ('mouthFunnel', 'mouthPucker', 'mouthRound'),
        'mouthWide': ('mouthStretchLeft', 'mouthStretchRight', 'mouthWide'),
        'mouthPress': ('mouthPressLeft', 'mouthPressRight', 'mouthClose', 'mouthPress'),
        'smile': ('MC_Smile', 'mouthSmileLeft', 'mouthSmileRight', 'smile'),
        'blink': ('MC_Blink', 'eyeBlinkLeft', 'eyeBlinkRight', 'blink'),
        'browRaise': ('MC_BrowUp', 'browInnerUp', 'browRaise'),
    }
    keyed = set()
    for track in actor.get('face', []):
        frame = track['frame']
        for semantic, value in track.get('controls', {}).items():
            if semantic in already_mapped:
                continue
            candidates = aliases.get(semantic, ())
            for obj in meshes:
                keys = getattr(getattr(obj.data, 'shape_keys', None), 'key_blocks', None)
                if not keys:
                    continue
                for key_name in candidates:
                    channel = keys.get(key_name)
                    if channel is None:
                        continue
                    channel.value = max(channel.slider_min, min(channel.slider_max, float(value)))
                    channel.keyframe_insert(data_path='value', frame=frame)
                    keyed.add(semantic)
    for semantic in {k for track in actor.get('face', []) for k in track.get('controls', {})} - keyed - already_mapped:
        print('LECX face control unavailable:', actor.get('id'), semantic,
              '(add a verified shape key or explicit face mapping)')
    return keyed

def apply_part_animation(actor, imported):
    # GLTFExporter preserves Three.js userData as glTF extras.
    # Match the complete model path, not Blender's auto-renamed display name.
    index = {}
    for obj in imported:
        part_id = obj.get('modelId')
        if isinstance(part_id, str):
            index.setdefault(part_id, []).append(obj)
    for track in actor.get('bones', []):
        part_id = track.get('id')
        if part_id is None:
            continue  # legacy tracks remain eligible for armature fallback
        matches = index.get(part_id, [])
        if len(matches) != 1:
            raise ValueError('Mine-imator part missing or ambiguous: ' + str(part_id))
        obj = matches[0]
        obj.rotation_mode = 'XYZ'
        rest = obj.rotation_euler.copy()
        for key in track.get('keys', []):
            delta = key.get('rotation', [0, 0, 0])
            obj.rotation_euler = [rest[i] + math.radians(delta[i]) for i in range(3)]
            obj.keyframe_insert(data_path='rotation_euler', frame=key['frame'])

def reparent_keep_world(obj, parent, bone=None):
    """Change parent without moving the object in Blender world coordinates."""
    bpy.context.view_layer.update()
    world = obj.matrix_world.copy()
    ancestor = parent
    while ancestor is not None:
        if ancestor == obj:
            raise ValueError('Invalid parenting cycle')
        ancestor = ancestor.parent
    if bone and (parent.type != 'ARMATURE' or bone not in parent.pose.bones):
        raise ValueError('Missing attachment bone: ' + str(bone))
    obj.parent = parent
    obj.parent_type = 'BONE' if bone else 'OBJECT'
    obj.parent_bone = bone or ''
    bpy.context.view_layer.update()
    obj.matrix_world = world
    bpy.context.view_layer.update()
    return obj


def apply_attachment_events(events, actors, armatures, objects):
    """Explicit event schema: frame, object, action, actor, bone (attach only).
    Detach to scene root, preserving evaluated world transform at event frame.
    """
    ordered = sorted(enumerate(events), key=lambda pair: (int(pair[1]['frame']), pair[0]))
    for _, event in ordered:
        frame = int(event['frame'])
        if frame < 0: raise ValueError('Negative attachment frame')
        obj = objects.get(event['object'])
        if obj is None: raise ValueError('Unknown attachment object: ' + str(event['object']))
        action = event['action']
        if action not in ('attach', 'detach'): raise ValueError('Invalid attachment action')
        bpy.context.scene.frame_set(frame)
        bpy.context.view_layer.update()
        world = obj.matrix_world.copy()
        if action == 'attach':
            actor = event['actor']
            rig = armatures.get(actor)
            if rig is None: raise ValueError('Unknown attachment armature: ' + str(actor))
            bone = event['bone']
            if bone not in rig.pose.bones: raise ValueError('Unknown attachment bone: ' + str(bone))
            reparent_keep_world(obj, rig, bone)
        else:
            if obj.parent is None: raise ValueError('Object already detached: ' + obj.name)
            reparent_keep_world(obj, None)
        obj.matrix_world = world
        bpy.context.view_layer.update()
        if max(abs(obj.matrix_world[i][k] - world[i][k]) for i in range(4) for k in range(4)) > 1e-4:
            raise ValueError('World transform changed during attachment: ' + obj.name)


def append_lecx(actor_id, config, collection):
    if any(o.name==actor_id for o in collection.objects): raise ValueError('Duplicate actor')
    """Append an explicitly inspected collection without modifying the source blend."""
    source=os.path.abspath(config['blend'])
    name=config['collection']
    if not os.path.isfile(source): raise ValueError('Lecx blend not found: '+source)
    with bpy.data.libraries.load(source, link=False) as (available, requested):
        if name not in available.collections: raise ValueError('Lecx collection not found: '+name)
        requested.collections=[name]
    template=requested.collections[0]
    collection.children.link(template)
    imported=list(template.all_objects)
    roots=[o for o in imported if o.parent not in imported]
    if not roots: raise ValueError('Lecx collection has no root')
    rig=bpy.data.objects.new(actor_id,None)
    collection.objects.link(rig)
    for obj in roots: reparent_keep_world(obj,rig)
    return rig, imported

def apply_semantic_motion(actor, rig, config):
    mapping=config.get('bones', {})
    roles={t['role'] for t in actor.get('semantic', [])}
    missing=roles-set(mapping)
    if missing: raise ValueError('Unmapped Lecx roles: '+', '.join(sorted(missing)))
    for track in actor.get('semantic', []):
        spec=mapping[track['role']]
        if isinstance(spec,str): spec={'bone':spec}
        bone=rig.pose.bones.get(spec['bone'])
        if not bone: raise ValueError('Missing Lecx bone: '+spec['bone'])
        bone.rotation_mode='XYZ'
        rest=bone.rotation_euler.copy()
        axes=spec.get('axes',[0,1,2]); signs=spec.get('signs',[1,1,1])
        if sorted(axes)!=[0,1,2] or len(signs)!=3: raise ValueError('Invalid axis mapping')
        for key in track['keys']:
            delta=key['rotation']
            bone.rotation_euler=[rest[i]+math.radians(delta[axes[i]]*signs[i]) for i in range(3)]
            bone.keyframe_insert(data_path='rotation_euler',frame=key['frame'])
        action=rig.animation_data.action if rig.animation_data else None
        if action:
            for fc in action.fcurves:
                if fc.data_path==bone.path_from_id('rotation_euler'):
                    for point in fc.keyframe_points: point.interpolation='BEZIER'

def create_environment(scene, parent, spec):
    """Bounded Eevee proxy; one instanced mesh per material, no external assets."""
    size=spec['size']
    kind=spec['type']
    ox,oy,oz=spec['origin']
    palette={'sand':(0.76,0.63,0.38,1),'water':(0.08,0.30,0.55,1),'grass':(0.25,0.48,0.12,1),'stone':(0.38,0.39,0.42,1),'wood':(0.32,0.18,0.07,1),'leaves':(0.12,0.38,0.12,1),'snow':(0.88,0.93,0.98,1)}
    materials={}
    root=bpy.data.objects.new('Environment_'+kind,None)
    parent.objects.link(root)
    if spec.get('resources'):
        root.location=(ox,-oz,oy)
        for frame,value in ((0,True),(spec['start'],False),(spec['end'],True)):
            root.hide_render=value
            root.keyframe_insert(data_path='hide_render',frame=frame)
            root.hide_viewport=value
            root.keyframe_insert(data_path='hide_viewport',frame=frame)
        for fc in root.animation_data.action.fcurves:
            for point in fc.keyframe_points:
                point.interpolation='CONSTANT'
        return root
    mesh=bpy.data.meshes.new('EnvironmentCube')
    verts=[(-.5,-.5,-.5),(.5,-.5,-.5),(.5,.5,-.5),(-.5,.5,-.5),(-.5,-.5,.5),(.5,-.5,.5),(.5,.5,.5),(-.5,.5,.5)]
    faces=[(0,1,2,3),(4,7,6,5),(0,4,5,1),(1,5,6,2),(2,6,7,3),(4,0,3,7)]
    mesh.from_pydata(verts,[],faces)
    mesh.update()
    for color,rgba in palette.items():
        mat=bpy.data.materials.new('Env_'+color)
        mat.diffuse_color=rgba
        materials[color]=mat
    def cube(color,x,y,z):
        obj=bpy.data.objects.new('Env_'+color,mesh.copy())
        obj.data.materials.append(materials[color])
        parent.objects.link(obj)
        obj.parent=root
        obj.location=(x,-z,y)
    # A bounded number of objects; terrain is a single scaled slab.
    def slab(color,x,z):
        obj=bpy.data.objects.new('Terrain_'+color,mesh.copy())
        obj.data.materials.append(materials[color])
        parent.objects.link(obj)
        obj.parent=root
        obj.location=(x,0,-z)
        obj.scale=(size,1,size)
    if kind=='beach':
        slab('sand',-size/4,0);slab('water',size/4,0)
        # Replace overlapping full slabs with half-width geometry.
        for obj in list(root.children):
            obj.scale.x=size/2
    elif kind=='desert': slab('sand',0,0)
    elif kind=='snowy': slab('snow',0,0)
    elif kind=='ocean': slab('water',0,0)
    elif kind in ('forest','plains','swamp','village'): slab('grass',0,0)
    elif kind in ('city','cave'): slab('stone',0,0)
    if kind in ('forest','city'):
        for x in range(-size//2,size//2,4 if kind=='forest' else 6):
            for z in range(-size//2,size//2,4 if kind=='forest' else 6):
                h=3+((x*17+z*31+spec['seed'])%4)
                for y in range(1,h): cube('wood' if kind=='forest' else 'stone',x,y,z)
                if kind=='forest': cube('leaves',x,h,z)
    if kind=='cave':
        slab('stone',0,0)
        root.children[-1].location.z=6
        for x in range(-size//2,size//2,2):
            for z in (-size//2,size//2-1):
                for y in range(1,6): cube('stone',x,y,z)
    root.location=(ox,-oz,oy)
    for frame,value in ((0,True),(spec['start'],False),(spec['end'],True)):
        root.hide_render=value;root.keyframe_insert(data_path='hide_render',frame=frame)
        root.hide_viewport=value;root.keyframe_insert(data_path='hide_viewport',frame=frame)
    for fc in root.animation_data.action.fcurves:
        for point in fc.keyframe_points: point.interpolation='CONSTANT'
    # Children do not inherit hide_render reliably; key visibility explicitly.
    for obj in root.children:
        for frame,value in ((0,True),(spec['start'],False),(spec['end'],True)):
            obj.hide_render=value;obj.keyframe_insert(data_path='hide_render',frame=frame)
            obj.hide_viewport=value;obj.keyframe_insert(data_path='hide_viewport',frame=frame)
        for fc in obj.animation_data.action.fcurves:
            for point in fc.keyframe_points: point.interpolation='CONSTANT'
    return root

def load_bundled_lecx(archive):
    import types
    name = 'minecraft_studio_bundled_lecx'
    if hasattr(bpy.types.Scene, 'lm_target_rig'):
        return
    module = types.ModuleType(name)
    module.__file__ = 'lecx_addon.py'
    sys.modules[name] = module
    try:
        source = archive.read('blender_addons/lecx_addon.py')
        exec(compile(source, module.__file__, 'exec'), module.__dict__)
        module.register()
    except Exception:
        sys.modules.pop(name, None)
        raise

def apply_lecx_library_poses(actor, rig, config):
    """Apply explicitly named original Lecx pose JSON files, no guessed poses."""
    cues = config.get('pose_cues', [])
    if not cues:
        return
    root = os.path.realpath(bpy.path.abspath(config.get('pose_library', '')))
    if not os.path.isdir(root):
        raise ValueError('Lecx pose_library directory is required')
    addon = sys.modules.get('minecraft_studio_bundled_lecx')
    if addon is None:
        raise RuntimeError('Bundled Lecx addon is required for pose cues')
    for cue in sorted(cues, key=lambda c: c['frame']):
        rel = cue['pose']
        if not isinstance(rel, str) or os.path.isabs(rel) or not rel.lower().endswith('.json'):
            raise ValueError('Invalid Lecx pose path')
        path = os.path.realpath(os.path.join(root, rel))
        if os.path.commonpath([root, path]) != root or not os.path.isfile(path):
            raise ValueError('Lecx pose not found inside library: ' + rel)
        frame = int(cue['frame'])
        if frame < 0 or frame >= bpy.context.scene.frame_end + 1:
            raise ValueError('Lecx pose frame outside timeline')
        factor = float(cue.get('strength', 1.0))
        if not 0 <= factor <= 1:
            raise ValueError('Lecx pose strength must be between 0 and 1')
        with open(path, encoding='utf-8') as stream:
            data = json.load(stream)
        bones = data.get('bones', {})
        matched = [rig.pose.bones[name] for name in bones if name in rig.pose.bones]
        if not matched:
            raise ValueError('No matching Lecx controls in pose: ' + rel)
        bpy.context.scene.frame_set(frame)
        for bone in matched:
            original = addon.capture_bone_transform(bone)
            addon.apply_bone_transform(bone, bones[bone.name], factor, original)
            addon.insert_bone_keyframes(bone)

def main():
    args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    if not args: raise ValueError('Pass bundle ZIP after --')
    archive=os.path.abspath(args[0])
    with zipfile.ZipFile(archive) as z, tempfile.TemporaryDirectory() as tmp:
        if 'blender_addons/lecx_addon.py' in z.namelist():
            load_bundled_lecx(z)
        names=set(z.namelist())
        for name in names:
            if name.startswith('/') or '..' in name.split('/') or '\\' in name: raise ValueError('Unsafe path')
        if sum(i.file_size for i in z.infolist())>1024**3: raise ValueError('Bundle too large')
        plan=json.loads(z.read('story.json'))
        if 'lecx_context.py' in names:
            helper=os.path.join(tmp,'lecx_context.py')
            with open(helper,'wb') as dest: dest.write(z.read('lecx_context.py'))
            sys.path.insert(0,tmp)
        mapping_path=os.environ.get('MC_FACE_MAPPING')
        face_map={}
        if mapping_path:
            with open(mapping_path,encoding='utf-8') as source: face_map=json.load(source)
        elif 'face_mapping.json' in names:
            face_map=json.loads(z.read('face_mapping.json'))
        if not isinstance(face_map,dict): raise ValueError('Invalid face mapping')
        rig_config=json.loads(z.read('rig_mapping.json')) if 'rig_mapping.json' in names else {}
        if os.environ.get('MC_RIG_MAPPING'):
            with open(os.environ['MC_RIG_MAPPING'],encoding='utf-8') as source: rig_config=json.load(source)
        if not isinstance(rig_config,dict): raise ValueError('Invalid rig mapping')
        if plan.get('version')!=1: raise ValueError('Unsupported story')
        scene=bpy.context.scene
        collection=bpy.data.collections.new('MCStudioStory')
        scene.collection.children.link(collection)
        def move_to_story(obj):
            for owner in list(obj.users_collection): owner.objects.unlink(obj)
            collection.objects.link(obj)
        def convert_position(p): return (p[0],-p[2],p[1])
        scene.render.engine='BLENDER_EEVEE' if bpy.app.version < (4,2,0) else 'BLENDER_EEVEE_NEXT'
        scene.render.fps=plan['fps']
        scene.frame_start=0
        scene.frame_end=max(0,plan['frames']-1)
        environment_assets={}
        def import_environment_asset(path):
            if path in environment_assets:
                return environment_assets[path]
            if path not in names or not path.startswith('models/') or not path.endswith('.glb'):
                raise ValueError('Missing environment model '+str(path))
            target=os.path.join(tmp,path)
            os.makedirs(os.path.dirname(target),exist_ok=True)
            with z.open(path) as src, open(target,'wb') as dst:
                shutil.copyfileobj(src,dst)
            source_collection=bpy.data.collections.new('MCEnvAsset_'+str(len(environment_assets)))
            before=set(scene.objects)
            bpy.ops.import_scene.gltf(filepath=target)
            imported=[o for o in scene.objects if o not in before]
            if not imported:
                raise ValueError('Environment model has no objects: '+str(path))
            for obj in imported:
                for owner in list(obj.users_collection):
                    owner.objects.unlink(obj)
                source_collection.objects.link(obj)
            environment_assets[path]=source_collection
            return source_collection
        for spec in plan.get('environments',[]):
            env_root=create_environment(scene,collection,spec)
            ox,oy,oz=spec.get('origin',[0,0,0])
            for resource in spec.get('resources',[]):
                path=resource.get('glb')
                positions=resource.get('positions',[])
                if not isinstance(positions,list) or len(positions)>12000:
                    raise ValueError('Invalid environment resource positions')
                source_collection=import_environment_asset(path)
                for position in positions:
                    if not isinstance(position,(list,tuple)) or len(position)!=3 or any(not isinstance(v,(int,float)) or not math.isfinite(v) for v in position):
                        raise ValueError('Invalid environment block position')
                    instance=bpy.data.objects.new('EnvironmentAsset',None)
                    collection.objects.link(instance)
                    instance.instance_type='COLLECTION'
                    instance.instance_collection=source_collection
                    instance.parent=env_root
                    instance.location=convert_position((position[0]-ox,position[1]-oy,position[2]-oz))
                    for frame,value in ((0,True),(spec['start'],False),(spec['end'],True)):
                        instance.hide_render=value
                        instance.keyframe_insert(data_path='hide_render',frame=frame)
                        instance.hide_viewport=value
                        instance.keyframe_insert(data_path='hide_viewport',frame=frame)
                    if instance.animation_data and instance.animation_data.action:
                        for fc in instance.animation_data.action.fcurves:
                            for point in fc.keyframe_points:
                                point.interpolation='CONSTANT'
            env_root['description']=spec.get('description','')
            env_root['weather']=spec.get('weather','clear')
            env_root['timeOfDay']=spec.get('timeOfDay','day')
            env_root['terrain']=spec.get('terrain','flat')
            env_root['missingResources']=json.dumps(spec.get('missingResources',[]),ensure_ascii=False)
            env_root['terrain']=spec.get('terrain','flat')
        actors={}
        actor_armatures={}
        attachable_objects={}
        for actor in plan['actors']:
            path=actor.get('glb')
            if actor['id'] in rig_config:
                rig,imported=append_lecx(actor['id'],rig_config[actor['id']],collection)
                armatures=[o for o in imported if o.type=='ARMATURE']
                if len(armatures)!=1: raise ValueError('Expected exactly one Lecx armature')
                pose_rig=armatures[0]
                # Keep armature registry separate from local validation list.
                # Registry is initialized before actor import.
                actor_armatures[actor['id']] = pose_rig
                skin_nodes=rig_config[actor['id']].get('skin_nodes')
                if skin_nodes:
                    skin_path=rig_config[actor['id']].get('skin')
                    if not skin_path or not os.path.isfile(skin_path):
                        raise ValueError('Lecx skin PNG path required')
                    if not hasattr(bpy.types.Scene,'lm_skin_nodes'):
                        raise ValueError('Register the Lecx addon before importing')
                    previous_nodes=scene.lm_skin_nodes
                    previous_target=scene.lm_target_rig
                    previous_active=bpy.context.view_layer.objects.active
                    previous_selected=list(bpy.context.selected_objects)
                    try:
                        for obj in list(bpy.context.selected_objects): obj.select_set(False)
                        pose_rig.select_set(True)
                        bpy.context.view_layer.objects.active=pose_rig
                        scene.lm_target_rig=pose_rig
                        if not hasattr(bpy.types.Scene,'lm_target_rig'): raise ValueError('Lecx target property unavailable')
                        scene.lm_skin_nodes=json.dumps(skin_nodes)
                        result=bpy.ops.pose_lib.apply_skin(filepath=skin_path)
                        if 'FINISHED' not in result: raise ValueError('Lecx skin replacement failed')
                    finally:
                        scene.lm_skin_nodes=previous_nodes
                        scene.lm_target_rig=previous_target
                        bpy.context.view_layer.objects.active=previous_active
                        for obj in list(bpy.context.selected_objects): obj.select_set(False)
                        for obj in previous_selected: obj.select_set(True)
                # Explicit operator configuration only: never guess or replace Lecx's skin mechanism.
                skin_cfg=rig_config[actor['id']].get('skin_operator')
                if skin_cfg:
                    from lecx_context import apply_lecx_operator
                    skin_path=skin_cfg.get('path')
                    if not isinstance(skin_path,str) or not os.path.isfile(skin_path):
                        raise ValueError('Configured Lecx skin path is missing')
                    prop=skin_cfg.get('property')
                    if not isinstance(prop,str) or not prop:
                        raise ValueError('Lecx skin operator property must be configured')
                    apply_lecx_operator(pose_rig,skin_cfg['operator'],skin_cfg.get('bone'),{prop:skin_path})
                actors[actor['id']]=rig
                resolved_face=apply_face(actor,pose_rig,rig_config[actor['id']].get('face',face_map.get(actor['id'],{})),imported)
                apply_lecx_native_face(actor,imported,resolved_face)
                apply_lecx_library_poses(actor,pose_rig,rig_config[actor['id']])
                # Explicit original poses take precedence over procedural bone tracks.
                if not rig_config[actor['id']].get('pose_cues'):
                    apply_semantic_motion(actor,pose_rig,rig_config[actor['id']])
                for key in actor.get('keys',[]):
                    rig.location=convert_position(key['position'])
                    rig.rotation_euler=[math.radians(v) for v in key.get('rotation',[0,0,0])]
                    rig.keyframe_insert(data_path='location',frame=key['frame'])
                    rig.keyframe_insert(data_path='rotation_euler',frame=key['frame'])
                bone_map=rig_config[actor['id']].get('bones',{})
                for track in actor.get('bones',[]):
                    target=bone_map.get(track['name'])
                    if not target: continue
                    if track['name'] in rig_config[actor['id']].get('bones',{}): continue
                    bone=pose_rig.pose.bones.get(target)
                    if not bone: raise ValueError('Mapped Lecx bone missing: '+target)
                    bone.rotation_mode='XYZ'
                    rest=bone.rotation_euler.copy()
                    for key in track['keys']:
                        delta=key.get('rotation',[0,0,0])
                        bone.rotation_euler=[rest[i]+math.radians(delta[i]) for i in range(3)]
                        bone.keyframe_insert(data_path='rotation_euler',frame=key['frame'])
                continue
            if not path: continue
            if path not in names or not path.startswith('models/') or not path.endswith('.glb'): raise ValueError('Missing model '+str(path))
            target=os.path.join(tmp,path)
            os.makedirs(os.path.dirname(target),exist_ok=True)
            with z.open(path) as src, open(target,'wb') as dst: shutil.copyfileobj(src,dst)
            before=set(scene.objects)
            bpy.ops.import_scene.gltf(filepath=target)
            imported=[o for o in scene.objects if o not in before]
            for obj in imported: move_to_story(obj)
            rig=next((o for o in imported if o.type=='ARMATURE'),None)
            if not rig:
                rig=bpy.data.objects.new(actor['id'],None)
                collection.objects.link(rig)
                for obj in imported:
                    if obj.parent is None: reparent_keep_world(obj,rig)
            rig.name=actor['id']
            actors[actor['id']]=rig
            if rig.type=='ARMATURE': actor_armatures[actor['id']]=rig
            apply_face(actor,rig,face_map.get(actor['id'],{}),imported)
            for key in actor.get('keys',[]):
                rig.location=convert_position(key['position'])
                rig.rotation_mode='XYZ'
                rig.rotation_euler=[math.radians(v) for v in key.get('rotation',[0,0,0])]
                rig.keyframe_insert(data_path='location',frame=key['frame'])
                rig.keyframe_insert(data_path='rotation_euler',frame=key['frame'])
            apply_part_animation(actor, imported)
            if rig.type=='ARMATURE':
                for track in actor.get('bones',[]):
                    if track.get('id') is not None: continue
                    bone=rig.pose.bones.get(track['name'])
                    if not bone: continue
                    bone.rotation_mode='XYZ'
                    for key in track['keys']:
                        bone.rotation_euler=[math.radians(v) for v in key.get('rotation',[0,0,0])]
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
            for obj in imported: move_to_story(obj)
            roots=[obj for obj in imported if obj.parent not in imported]
            if not roots: raise ValueError('Block model has no root: '+str(path))
            # A single wrapper preserves all root transforms and relative offsets.
            if item['id'] in attachable_objects: raise ValueError('Duplicate block id: '+item['id'])
            wrapper=bpy.data.objects.new(item['id'],None)
            attachable_objects[item['id']]=wrapper
            collection.objects.link(wrapper)
            for obj in roots: reparent_keep_world(obj,wrapper)
            wrapper.location=convert_position(item['position'])
            wrapper.scale=item.get('scale',[1,1,1])
        apply_attachment_events(plan.get('attachments', []), actors, actor_armatures, attachable_objects)
        for line in plan.get('dialogue', []):
            marker=scene.timeline_markers.new(line['actor']+': '+line['text'][:120], frame=line['start'])
        cam_data=bpy.data.cameras.new('StoryCamera')
        cam=bpy.data.objects.new('StoryCamera',cam_data)
        collection.objects.link(cam)
        scene.camera=cam
        for key in plan['camera']:
            cam.location=(key['position'][0],-key['position'][2],key['position'][1])
            cam.rotation_euler=[math.radians(v) for v in key['rotation']]
            cam.keyframe_insert(data_path='location',frame=key['frame'])
            cam.keyframe_insert(data_path='rotation_euler',frame=key['frame'])
        light_data=bpy.data.lights.new('StorySun','SUN')
        light=bpy.data.objects.new('StorySun',light_data)
        collection.objects.link(light)
        light.rotation_euler=(0.4,-0.6,-0.3)
        light_data.energy=3
        world=scene.world or bpy.data.worlds.new('MCStudioWorld')
        scene.world=world
        world.use_nodes=True
        background=world.node_tree.nodes.get('Background')
        if background:
            color_socket=background.inputs.get('Color')
            strength_socket=background.inputs.get('Strength')
            time_palette={
                'day':((0.48,0.62,0.82,1),3.0,(0.35,-0.55,-0.25)),
                'sunset':((0.72,0.30,0.14,1),1.8,(0.9,-0.25,-0.7)),
                'night':((0.018,0.028,0.09,1),0.45,(1.1,-0.15,-1.0))
            }
            weather_scale={'clear':1.0,'rain':0.72,'snow':0.82,'fog':0.58,'storm':0.35}
            for spec in plan.get('environments',[]):
                color,energy,rotation=time_palette.get(spec.get('timeOfDay','day'),time_palette['day'])
                scale=weather_scale.get(spec.get('weather','clear'),1.0)
                if color_socket:
                    color_socket.default_value=color
                    color_socket.keyframe_insert(data_path='default_value',frame=spec['start'])
                    color_socket.keyframe_insert(data_path='default_value',frame=max(spec['start'],spec['end']-1))
                if strength_socket:
                    strength_socket.default_value=scale
                    strength_socket.keyframe_insert(data_path='default_value',frame=spec['start'])
                    strength_socket.keyframe_insert(data_path='default_value',frame=max(spec['start'],spec['end']-1))
                light.rotation_euler=rotation
                light.keyframe_insert(data_path='rotation_euler',frame=spec['start'])
                light_data.energy=energy*scale
                light_data.keyframe_insert(data_path='energy',frame=spec['start'])
        output=os.path.abspath(args[1]) if len(args)>1 else os.path.splitext(archive)[0]+'.blend'
        os.makedirs(os.path.dirname(output),exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=output)
        print('Saved '+output)
        # Rendering is opt-in: the second CLI output path triggers an Eevee video render.
        if len(args)>2 and args[2]:
            render_path=os.path.abspath(args[2])
            os.makedirs(os.path.dirname(render_path),exist_ok=True)
            scene.render.image_settings.file_format='FFMPEG'
            scene.render.ffmpeg.format='MPEG4'
            scene.render.ffmpeg.codec='H264'
            scene.render.ffmpeg.constant_rate_factor='MEDIUM'
            scene.render.resolution_x=1920
            scene.render.resolution_y=1080
            scene.render.resolution_percentage=100
            scene.render.filepath=render_path
            scene.render.use_file_extension=True
            bpy.ops.render.render(animation=True)
            print('Rendered '+scene.render.filepath)

if __name__=='__main__': main()
