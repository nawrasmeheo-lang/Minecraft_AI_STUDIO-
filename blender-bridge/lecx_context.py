"""Context-safe bridge for explicitly configured Lecx operators."""
import bpy


def apply_lecx_operator(armature, operator_id, bone_name=None, properties=None):
    if armature.type != 'ARMATURE':
        raise ValueError('Lecx target must be an armature')
    namespace, separator, name = operator_id.partition('.')
    if not separator or not namespace or not name:
        raise ValueError('Invalid operator ID')
    operator = getattr(getattr(bpy.ops, namespace), name)
    view = next(((w, a, r) for w in bpy.context.window_manager.windows
                 for a in w.screen.areas if a.type == 'VIEW_3D'
                 for r in a.regions if r.type == 'WINDOW'), None)
    if view is None:
        raise RuntimeError('Lecx interactive operator requires a VIEW_3D; use a headless-safe operator instead')
    previous = bpy.context.view_layer.objects.active
    selected = list(bpy.context.selected_objects)
    old_mode = previous.mode if previous else 'OBJECT'
    old_bone = armature.data.bones.active
    window, area, region = view
    try:
        if previous and previous.mode != 'OBJECT':
            bpy.ops.object.mode_set(mode='OBJECT')
        bpy.ops.object.select_all(action='DESELECT')
        armature.select_set(True)
        bpy.context.view_layer.objects.active = armature
        with bpy.context.temp_override(window=window, area=area, region=region,
                                       active_object=armature, object=armature):
            # Lecx activates from armature selection; do not force Pose Mode.
            if bone_name:
                bone = armature.data.bones.get(bone_name)
                if bone is None:
                    raise ValueError('Missing Lecx context bone: ' + bone_name)
                for item in armature.data.bones:
                    item.select = False
                bone.select = True
                armature.data.bones.active = bone
            if not operator.poll():
                raise RuntimeError('Lecx operator rejected the selected context: ' + operator_id)
            result = operator('EXEC_DEFAULT', **(properties or {}))
            if 'FINISHED' not in result:
                raise RuntimeError('Lecx operator did not finish: ' + str(result))
            return result
    finally:
        if armature.mode != 'OBJECT':
            bpy.ops.object.mode_set(mode='OBJECT')
        armature.data.bones.active = old_bone
        bpy.ops.object.select_all(action='DESELECT')
        for obj in selected:
            if obj.name in bpy.context.view_layer.objects:
                obj.select_set(True)
        bpy.context.view_layer.objects.active = previous
        if previous and old_mode != 'OBJECT':
            bpy.ops.object.mode_set(mode=old_mode)
