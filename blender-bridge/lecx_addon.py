import bpy
import bpy.utils.previews
import os
import re
import json
import base64
import tempfile
import bmesh
from mathutils import Vector, Quaternion, Euler, Matrix

bl_info = {
    "name": "Lecx Pose Library 2.8 + Minecraft Mocap Pro",
    "author": "Custom for Blender 2.8 (Lecx Rig Edition)",
    "version": (3, 0, 0),
    "blender": (2, 80, 0),
    "location": "View3D > Sidebar (N) > Lecx ADDON",
    "description": "Pose Library + Stable Mocap Retargeting + Real Mouth/Face Animation for Lecx Rig + FBX Export",
    "category": "Animation",
}

preview_collections = {}
_cached_categories = []
_cached_pose_items = []
_poses_dirty = True

DEFAULT_LIBRARY_PATH = os.path.join(
    bpy.utils.user_resource('SCRIPTS'), "lecx_pose_library"
)


def get_library_dir(context):
    addon = context.preferences.addons.get(__name__)
    if addon and addon.preferences.library_path.strip():
        return bpy.path.abspath(addon.preferences.library_path)
    return DEFAULT_LIBRARY_PATH


def ensure_default_folders(base_dir):
    os.makedirs(base_dir, exist_ok=True)
    has_dirs = any(
        os.path.isdir(os.path.join(base_dir, d)) for d in os.listdir(base_dir)
    )
    if not has_dirs:
        os.makedirs(os.path.join(base_dir, "Default"), exist_ok=True)


def get_current_category_dir(context):
    base_dir = get_library_dir(context)
    ensure_default_folders(base_dir)
    cat = getattr(context.scene, "pose_lib_category", "Default")
    cat_dir = os.path.join(base_dir, cat)
    if not os.path.isdir(cat_dir):
        cat_dir = os.path.join(base_dir, "Default")
        os.makedirs(cat_dir, exist_ok=True)
    return cat_dir


def mark_dirty():
    global _poses_dirty
    _poses_dirty = True
    pcoll = preview_collections.get("main")
    if pcoll is not None:
        pcoll.clear()


def enum_categories(self, context):
    global _cached_categories
    if context is None:
        return [("Default", "Default", "")]
    base_dir = get_library_dir(context)
    ensure_default_folders(base_dir)
    dirs = sorted(
        d for d in os.listdir(base_dir)
        if os.path.isdir(os.path.join(base_dir, d))
    )
    if not dirs:
        dirs = ["Default"]
    _cached_categories = [(d, d, f"Category: {d}") for d in dirs]
    return _cached_categories


def enum_pose_items(self, context):
    global _cached_pose_items, _poses_dirty
    if context is None:
        return [("NONE", "None", "")]

    pcoll = preview_collections.get("main")
    if not _poses_dirty and _cached_pose_items:
        return _cached_pose_items

    cat_dir = get_current_category_dir(context)
    items = []
    files = sorted(f for f in os.listdir(cat_dir) if f.lower().endswith(".json"))

    for idx, fname in enumerate(files):
        pose_name = os.path.splitext(fname)[0]
        png_path = os.path.join(cat_dir, pose_name + ".png")
        icon = 'ARMATURE_DATA'
        if pcoll is not None and os.path.isfile(png_path):
            key = f"{cat_dir}::{pose_name}"
            if key in pcoll:
                thumb = pcoll[key]
            else:
                thumb = pcoll.load(key, png_path, 'IMAGE')
            icon = thumb.icon_id
        items.append((pose_name, pose_name, f"Pose: {pose_name}", icon, idx))

    if not items:
        items = [("NONE", "No Poses", "Save a pose to start", 'INFO', 0)]

    _cached_pose_items = items
    _poses_dirty = False
    return _cached_pose_items


def safe_select_first_pose(scene, context):
    items = enum_pose_items(scene, context)
    try:
        scene.pose_lib_selected = items[0][0] if items else "NONE"
    except Exception:
        pass


def on_category_update(self, context):
    mark_dirty()
    safe_select_first_pose(self, context)


# ------------------------------------------------------------------------
# Pose Library Core Helpers
# ------------------------------------------------------------------------
def flip_bone_name(name):
    flip_lr = {'L': 'R', 'R': 'L', 'l': 'r', 'r': 'l'}
    m = re.match(r'^(?P<pre>.*?)(?P<sep>[._-])(?P<side>[LlRr])(?P<num>\.\d+)?$', name)
    if m:
        num = m.group('num') or ''
        return f"{m.group('pre')}{m.group('sep')}{flip_lr[m.group('side')]}{num}"

    m = re.match(r'^(?P<pre>.*?)(?P<sep1>[._-])(?P<side>[LlRr])(?P<sep2>[._-])(?P<post>.+)$', name)
    if m:
        return f"{m.group('pre')}{m.group('sep1')}{flip_lr[m.group('side')]}{m.group('sep2')}{m.group('post')}"

    for pat, fn in [
        (r'(Left|left)', lambda s: 'Right' if s == 'Left' else 'right'),
        (r'(Right|right)', lambda s: 'Left' if s == 'Right' else 'left'),
    ]:
        if re.search(pat, name):
            return re.sub(pat, lambda m: fn(m.group(1)), name, count=1)

    m = re.match(r'^(?P<side>[LlRr])(?P<sep>[._-])(?P<post>.+)$', name)
    if m:
        return f"{flip_lr[m.group('side')]}{m.group('sep')}{m.group('post')}"

    return name


def capture_bone_transform(pbone):
    return {
        "loc": [pbone.location.x, pbone.location.y, pbone.location.z],
        "rot_mode": pbone.rotation_mode,
        "rot_quat": [
            pbone.rotation_quaternion.w,
            pbone.rotation_quaternion.x,
            pbone.rotation_quaternion.y,
            pbone.rotation_quaternion.z,
        ],
        "rot_euler": [
            pbone.rotation_euler.x,
            pbone.rotation_euler.y,
            pbone.rotation_euler.z,
        ],
        "rot_aa": [
            pbone.rotation_axis_angle[0],
            pbone.rotation_axis_angle[1],
            pbone.rotation_axis_angle[2],
            pbone.rotation_axis_angle[3],
        ],
        "scale": [pbone.scale.x, pbone.scale.y, pbone.scale.z],
    }


def saved_rot_to_quaternion(data):
    mode = data.get("rot_mode", "QUATERNION")
    if mode == 'QUATERNION':
        return Quaternion(data["rot_quat"])
    elif mode == 'AXIS_ANGLE':
        aa = data["rot_aa"]
        return Quaternion(Vector((aa[1], aa[2], aa[3])), aa[0])
    else:
        return Euler(data["rot_euler"], mode).to_quaternion()


def apply_bone_transform(pbone, data, factor=1.0, start_data=None):
    target_loc = Vector(data["loc"])
    target_scale = Vector(data["scale"])

    if start_data is None or factor >= 1.0:
        pbone.location = target_loc
        pbone.scale = target_scale
        mode = pbone.rotation_mode
        saved_mode = data.get("rot_mode", "QUATERNION")
        if mode == saved_mode:
            if mode == 'QUATERNION':
                pbone.rotation_quaternion = Quaternion(data["rot_quat"])
            elif mode == 'AXIS_ANGLE':
                pbone.rotation_axis_angle = data["rot_aa"]
            else:
                pbone.rotation_euler = Euler(data["rot_euler"], mode)
        else:
            q = saved_rot_to_quaternion(data)
            if mode == 'QUATERNION':
                pbone.rotation_quaternion = q
            elif mode == 'AXIS_ANGLE':
                axis, angle = q.to_axis_angle()
                pbone.rotation_axis_angle = (angle, axis.x, axis.y, axis.z)
            else:
                pbone.rotation_euler = q.to_euler(mode)
        return

    s_loc = Vector(start_data["loc"])
    s_scale = Vector(start_data["scale"])
    pbone.location = s_loc.lerp(target_loc, factor)
    pbone.scale = s_scale.lerp(target_scale, factor)

    mode = pbone.rotation_mode
    saved_mode = data.get("rot_mode", "QUATERNION")

    if mode not in ('QUATERNION', 'AXIS_ANGLE') and mode == saved_mode:
        s_eul = Vector(start_data["rot_euler"])
        t_eul = Vector(data["rot_euler"])
        blended = s_eul.lerp(t_eul, factor)
        pbone.rotation_euler = Euler((blended.x, blended.y, blended.z), mode)
    else:
        q_start = saved_rot_to_quaternion(start_data)
        q_target = saved_rot_to_quaternion(data)
        q_blend = q_start.slerp(q_target, factor)
        if mode == 'QUATERNION':
            pbone.rotation_quaternion = q_blend
        elif mode == 'AXIS_ANGLE':
            axis, angle = q_blend.to_axis_angle()
            pbone.rotation_axis_angle = (angle, axis.x, axis.y, axis.z)
        else:
            pbone.rotation_euler = q_blend.to_euler(mode)


def apply_math_flipped_transform(pbone, data):
    loc = data["loc"]
    flipped_data = dict(data)
    flipped_data["loc"] = [-loc[0], loc[1], loc[2]]
    q = saved_rot_to_quaternion(data)
    q_flip = Quaternion((q.w, q.x, -q.y, -q.z))
    flipped_data["rot_mode"] = 'QUATERNION'
    flipped_data["rot_quat"] = [q_flip.w, q_flip.x, q_flip.y, q_flip.z]
    apply_bone_transform(pbone, flipped_data)


def insert_bone_keyframes(pbone):
    pbone.keyframe_insert(data_path="location", index=-1)
    if pbone.rotation_mode == 'QUATERNION':
        pbone.keyframe_insert(data_path="rotation_quaternion", index=-1)
    elif pbone.rotation_mode == 'AXIS_ANGLE':
        pbone.keyframe_insert(data_path="rotation_axis_angle", index=-1)
    else:
        pbone.keyframe_insert(data_path="rotation_euler", index=-1)
    pbone.keyframe_insert(data_path="scale", index=-1)


def load_selected_pose_data(context):
    pose_name = getattr(context.scene, "pose_lib_selected", "NONE")
    if not pose_name or pose_name == "NONE":
        return None, None
    cat_dir = get_current_category_dir(context)
    json_path = os.path.join(cat_dir, pose_name + ".json")
    if not os.path.isfile(json_path):
        return pose_name, None
    with open(json_path, "r", encoding="utf-8") as f:
        return pose_name, json.load(f)


def get_target_pbones(obj, pose_bones_dict):
    selected = [pb for pb in obj.pose.bones if pb.bone.select and pb.name in pose_bones_dict]
    if selected:
        return selected
    return [obj.pose.bones[name] for name in pose_bones_dict if name in obj.pose.bones]


def find_view3d_context(context):
    if context.area and context.area.type == 'VIEW_3D' and context.space_data:
        return None, context.space_data
    for window in context.window_manager.windows:
        for area in window.screen.areas:
            if area.type == 'VIEW_3D':
                space = area.spaces.active
                for region in area.regions:
                    if region.type == 'WINDOW':
                        override = {
                            'window': window,
                            'screen': window.screen,
                            'area': area,
                            'region': region,
                            'space_data': space,
                        }
                        return override, space
    return None, None


def capture_viewport_thumbnail(context, png_path):
    scene = context.scene
    r = scene.render
    old_res_x = r.resolution_x
    old_res_y = r.resolution_y
    old_pct = r.resolution_percentage
    old_fmt = r.image_settings.file_format
    old_path = r.filepath
    old_ext = r.use_file_extension

    override, space = find_view3d_context(context)
    old_overlays = space.overlay.show_overlays if space else None

    try:
        r.resolution_x = 160
        r.resolution_y = 160
        r.resolution_percentage = 100
        r.image_settings.file_format = 'PNG'
        r.use_file_extension = True
        r.filepath = png_path
        if space is not None:
            space.overlay.show_overlays = False
        if override:
            bpy.ops.render.opengl(override, write_still=True, view_context=True)
        else:
            bpy.ops.render.opengl(write_still=True, view_context=True)
        return True, None
    except Exception as e:
        return False, str(e)
    finally:
        r.resolution_x = old_res_x
        r.resolution_y = old_res_y
        r.resolution_percentage = old_pct
        r.image_settings.file_format = old_fmt
        r.filepath = old_path
        r.use_file_extension = old_ext
        if space is not None and old_overlays is not None:
            space.overlay.show_overlays = old_overlays


def write_pose_to_disk(context, obj, name, capture_thumb=True, include_obj_props=False, exclude_root=False):
    pbones = [pb for pb in obj.pose.bones if pb.bone.select]
    if not pbones:
        pbones = list(obj.pose.bones)

    if exclude_root:
        pbones = [pb for pb in pbones if pb.name.lower() not in {"master", "root"}]

    bones_data = {pb.name: capture_bone_transform(pb) for pb in pbones}
    payload = {"bones": bones_data, "obj_props": {}}

    if include_obj_props:
        skip = {"_RNA_UI", "Design", "Lecx"}
        for k in obj.keys():
            if k in skip:
                continue
            val = obj[k]
            if isinstance(val, (int, float, bool, str)):
                payload["obj_props"][k] = val

    cat_dir = get_current_category_dir(context)
    json_path = os.path.join(cat_dir, name + ".json")
    with open(json_path, "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2)

    thumb_err = None
    if capture_thumb:
        ok, err = capture_viewport_thumbnail(context, os.path.join(cat_dir, name + ".png"))
        if not ok:
            thumb_err = err
    return thumb_err


# ------------------------------------------------------------------------
# Addon Preferences
# ------------------------------------------------------------------------
class POSELIB_AddonPreferences(bpy.types.AddonPreferences):
    bl_idname = __name__

    library_path: bpy.props.StringProperty(
        name="Pose Library Folder",
        subtype='DIR_PATH',
        default=DEFAULT_LIBRARY_PATH,
        description="Folder where pose JSON files and thumbnails are stored",
        update=lambda self, ctx: mark_dirty(),
    )

    def draw(self, context):
        self.layout.prop(self, "library_path")


# ------------------------------------------------------------------------
# Pose Library Operators
# ------------------------------------------------------------------------
class POSELIB_OT_select_pose(bpy.types.Operator):
    bl_idname = "pose_lib.select_pose"
    bl_label = "Select Pose"
    bl_options = {'INTERNAL'}

    pose_name: bpy.props.StringProperty()

    def execute(self, context):
        context.scene.pose_lib_selected = self.pose_name
        if getattr(context.scene, "pose_lib_auto_apply", False):
            if (
                context.active_object is not None
                and context.active_object.type == 'ARMATURE'
                and context.mode == 'POSE'
            ):
                bpy.ops.pose_lib.apply_pose('EXEC_DEFAULT', True, flipped=False)
        return {'FINISHED'}


class POSELIB_OT_save_pose(bpy.types.Operator):
    bl_idname = "pose_lib.save_pose"
    bl_label = "Save Pose"
    bl_options = {'REGISTER', 'UNDO'}

    pose_name: bpy.props.StringProperty(name="Pose Name", default="Pose_001")
    capture_thumb: bpy.props.BoolProperty(name="Capture Thumbnail", default=True)
    include_obj_props: bpy.props.BoolProperty(name="Include Rig/Lecx Props", default=False)
    exclude_root: bpy.props.BoolProperty(name="Exclude Master/Root", default=False)

    @classmethod
    def poll(cls, context):
        return (
            context.active_object is not None
            and context.active_object.type == 'ARMATURE'
            and context.mode == 'POSE'
        )

    def invoke(self, context, event):
        cat_dir = get_current_category_dir(context)
        existing = {
            os.path.splitext(f)[0]
            for f in os.listdir(cat_dir)
            if f.lower().endswith(".json")
        }
        idx = 1
        while f"Pose_{idx:03d}" in existing:
            idx += 1
        self.pose_name = f"Pose_{idx:03d}"
        return context.window_manager.invoke_props_dialog(self)

    def execute(self, context):
        obj = context.active_object
        name = "".join(c for c in self.pose_name if c not in r'\/:*?"<>|').strip()
        if not name or name == "NONE":
            self.report({'ERROR'}, "Invalid pose name")
            return {'CANCELLED'}
        thumb_err = write_pose_to_disk(
            context, obj, name,
            capture_thumb=self.capture_thumb,
            include_obj_props=self.include_obj_props,
            exclude_root=self.exclude_root,
        )
        if thumb_err:
            self.report({'WARNING'}, f"Pose saved, thumbnail skipped: {thumb_err}")
        mark_dirty()
        try:
            context.scene.pose_lib_selected = name
        except Exception:
            pass
        self.report({'INFO'}, f"Saved pose: {name}")
        return {'FINISHED'}


class POSELIB_OT_update_pose(bpy.types.Operator):
    bl_idname = "pose_lib.update_pose"
    bl_label = "Update Selected Pose"

    @classmethod
    def poll(cls, context):
        return (
            context.active_object is not None
            and context.active_object.type == 'ARMATURE'
            and context.mode == 'POSE'
            and getattr(context.scene, "pose_lib_selected", "NONE") != "NONE"
        )

    def invoke(self, context, event):
        return context.window_manager.invoke_confirm(self, event)

    def execute(self, context):
        name = context.scene.pose_lib_selected
        thumb_err = write_pose_to_disk(context, context.active_object, name, capture_thumb=True)
        if thumb_err:
            self.report({'WARNING'}, f"Updated pose, thumbnail skipped: {thumb_err}")
        mark_dirty()
        self.report({'INFO'}, f"Updated pose: {name}")
        return {'FINISHED'}


class POSELIB_OT_recapture_thumb(bpy.types.Operator):
    bl_idname = "pose_lib.recapture_thumb"
    bl_label = "Re-capture Thumbnail"

    @classmethod
    def poll(cls, context):
        return getattr(context.scene, "pose_lib_selected", "NONE") != "NONE"

    def execute(self, context):
        pose_name = context.scene.pose_lib_selected
        cat_dir = get_current_category_dir(context)
        ok, err = capture_viewport_thumbnail(context, os.path.join(cat_dir, pose_name + ".png"))
        if not ok:
            self.report({'ERROR'}, f"Failed to capture thumbnail: {err}")
            return {'CANCELLED'}
        mark_dirty()
        return {'FINISHED'}


class POSELIB_OT_rename_pose(bpy.types.Operator):
    bl_idname = "pose_lib.rename_pose"
    bl_label = "Rename Pose"

    new_name: bpy.props.StringProperty(name="New Name", default="")

    @classmethod
    def poll(cls, context):
        return getattr(context.scene, "pose_lib_selected", "NONE") != "NONE"

    def invoke(self, context, event):
        self.new_name = context.scene.pose_lib_selected
        return context.window_manager.invoke_props_dialog(self)

    def execute(self, context):
        old_name = context.scene.pose_lib_selected
        new_name = "".join(c for c in self.new_name if c not in r'\/:*?"<>|').strip()
        if not new_name or new_name == "NONE" or new_name == old_name:
            return {'CANCELLED'}
        cat_dir = get_current_category_dir(context)
        old_json = os.path.join(cat_dir, old_name + ".json")
        new_json = os.path.join(cat_dir, new_name + ".json")
        if os.path.exists(new_json):
            self.report({'ERROR'}, f"Pose '{new_name}' already exists")
            return {'CANCELLED'}
        if os.path.isfile(old_json):
            os.rename(old_json, new_json)
        old_png = os.path.join(cat_dir, old_name + ".png")
        new_png = os.path.join(cat_dir, new_name + ".png")
        if os.path.isfile(old_png):
            os.rename(old_png, new_png)
        mark_dirty()
        try:
            context.scene.pose_lib_selected = new_name
        except Exception:
            pass
        return {'FINISHED'}


class POSELIB_OT_apply_pose(bpy.types.Operator):
    bl_idname = "pose_lib.apply_pose"
    bl_label = "Apply Pose"
    bl_options = {'REGISTER', 'UNDO'}

    flipped: bpy.props.BoolProperty(name="Flipped", default=False)

    @classmethod
    def poll(cls, context):
        return (
            context.active_object is not None
            and context.active_object.type == 'ARMATURE'
            and context.mode == 'POSE'
            and getattr(context.scene, "pose_lib_selected", "NONE") != "NONE"
        )

    def execute(self, context):
        obj = context.active_object
        _, data = load_selected_pose_data(context)
        if not data:
            self.report({'ERROR'}, "Pose file not found")
            return {'CANCELLED'}
        pose_bones = data.get("bones", {})
        applied_bones = []
        if self.flipped:
            selected_names = {pb.name for pb in obj.pose.bones if pb.bone.select}
            src_names = [
                n for n in pose_bones
                if (flip_bone_name(n) in selected_names or n in selected_names)
            ] if selected_names else [n for n in pose_bones if n in obj.pose.bones]
            src_pbones = [obj.pose.bones[n] for n in src_names if n in obj.pose.bones]
            if not src_pbones:
                return {'CANCELLED'}
            orig_selected = [pb.name for pb in obj.pose.bones if pb.bone.select]
            saved_src_state = {pb.name: capture_bone_transform(pb) for pb in src_pbones}
            for pb in obj.pose.bones:
                pb.bone.select = False
            for pb in src_pbones:
                apply_bone_transform(pb, pose_bones[pb.name])
                pb.bone.select = True
            try:
                bpy.ops.pose.copy()
                for pb in src_pbones:
                    apply_bone_transform(pb, saved_src_state[pb.name])
                bpy.ops.pose.paste(flipped=True)
                for n in src_names:
                    fn = flip_bone_name(n)
                    if fn in obj.pose.bones:
                        applied_bones.append(obj.pose.bones[fn])
            except RuntimeError:
                for pb in src_pbones:
                    apply_bone_transform(pb, saved_src_state[pb.name])
                for n in src_names:
                    fn = flip_bone_name(n)
                    if fn in obj.pose.bones:
                        apply_math_flipped_transform(obj.pose.bones[fn], pose_bones[n])
                        applied_bones.append(obj.pose.bones[fn])
            finally:
                for pb in obj.pose.bones:
                    pb.bone.select = (pb.name in orig_selected)
        else:
            targets = get_target_pbones(obj, pose_bones)
            for pb in targets:
                apply_bone_transform(pb, pose_bones[pb.name])
            applied_bones = targets

        for k, v in data.get("obj_props", {}).items():
            if k in obj:
                obj[k] = v

        if context.scene.tool_settings.use_keyframe_insert_auto:
            for pb in applied_bones:
                insert_bone_keyframes(pb)
        return {'FINISHED'}


class POSELIB_OT_blend_pose(bpy.types.Operator):
    bl_idname = "pose_lib.blend_pose"
    bl_label = "Blend Pose"
    bl_options = {'REGISTER', 'UNDO'}

    @classmethod
    def poll(cls, context):
        return POSELIB_OT_apply_pose.poll(context)

    def invoke(self, context, event):
        obj = context.active_object
        pose_name, data = load_selected_pose_data(context)
        if not data:
            return {'CANCELLED'}
        self.pose_name = pose_name
        self.pose_bones_data = data.get("bones", {})
        self.targets = get_target_pbones(obj, self.pose_bones_data)
        if not self.targets:
            return {'CANCELLED'}
        self.start_transforms = {pb.name: capture_bone_transform(pb) for pb in self.targets}
        self.mouse_start_x = event.mouse_x
        self.factor = 0.0
        context.window_manager.modal_handler_add(self)
        return {'RUNNING_MODAL'}

    def modal(self, context, event):
        if event.type == 'MOUSEMOVE':
            sensitivity = 900.0 if event.shift else 280.0
            delta = (event.mouse_x - self.mouse_start_x) / sensitivity
            factor = max(0.0, min(1.0, delta))
            if event.ctrl:
                factor = round(factor * 10.0) / 10.0
            self.factor = factor
            for pb in self.targets:
                apply_bone_transform(pb, self.pose_bones_data[pb.name], factor=self.factor, start_data=self.start_transforms[pb.name])
            if context.area:
                context.area.header_text_set(f"Blend [{self.pose_name}]: {self.factor * 100:.0f}%")
                context.area.tag_redraw()
            return {'RUNNING_MODAL'}
        elif event.type in {'LEFTMOUSE', 'RET', 'NUMPAD_ENTER'} and event.value == 'PRESS':
            if context.scene.tool_settings.use_keyframe_insert_auto:
                for pb in self.targets:
                    insert_bone_keyframes(pb)
            if context.area:
                context.area.header_text_set(None)
            return {'FINISHED'}
        elif event.type in {'RIGHTMOUSE', 'ESC'} and event.value == 'PRESS':
            for pb in self.targets:
                apply_bone_transform(pb, self.start_transforms[pb.name])
            if context.area:
                context.area.header_text_set(None)
                context.area.tag_redraw()
            return {'CANCELLED'}
        return {'RUNNING_MODAL'}


class POSELIB_OT_select_bones(bpy.types.Operator):
    bl_idname = "pose_lib.select_bones"
    bl_label = "Select Pose Bones"
    bl_options = {'REGISTER', 'UNDO'}

    @classmethod
    def poll(cls, context):
        return POSELIB_OT_apply_pose.poll(context)

    def execute(self, context):
        obj = context.active_object
        _, data = load_selected_pose_data(context)
        if not data:
            return {'CANCELLED'}
        saved_names = set(data.get("bones", {}).keys())
        for pb in obj.pose.bones:
            pb.bone.select = (pb.name in saved_names)
        return {'FINISHED'}


class POSELIB_OT_keyframe_pose(bpy.types.Operator):
    bl_idname = "pose_lib.keyframe_pose"
    bl_label = "Insert Keyframes"
    bl_options = {'REGISTER', 'UNDO'}

    @classmethod
    def poll(cls, context):
        return POSELIB_OT_apply_pose.poll(context)

    def execute(self, context):
        obj = context.active_object
        _, data = load_selected_pose_data(context)
        if not data:
            return {'CANCELLED'}
        targets = get_target_pbones(obj, data.get("bones", {}))
        for pb in targets:
            insert_bone_keyframes(pb)
        return {'FINISHED'}


class POSELIB_OT_delete_pose(bpy.types.Operator):
    bl_idname = "pose_lib.delete_pose"
    bl_label = "Delete Pose"

    @classmethod
    def poll(cls, context):
        return getattr(context.scene, "pose_lib_selected", "NONE") != "NONE"

    def invoke(self, context, event):
        return context.window_manager.invoke_confirm(self, event)

    def execute(self, context):
        pose_name = context.scene.pose_lib_selected
        cat_dir = get_current_category_dir(context)
        for ext in (".json", ".png"):
            path = os.path.join(cat_dir, pose_name + ext)
            if os.path.isfile(path):
                os.remove(path)
        mark_dirty()
        safe_select_first_pose(context.scene, context)
        return {'FINISHED'}


class POSELIB_OT_add_category(bpy.types.Operator):
    bl_idname = "pose_lib.add_category"
    bl_label = "New Category"

    category_name: bpy.props.StringProperty(name="Category Name", default="Poses")

    def invoke(self, context, event):
        return context.window_manager.invoke_props_dialog(self)

    def execute(self, context):
        name = "".join(c for c in self.category_name if c not in r'\/:*?"<>|').strip()
        if not name:
            return {'CANCELLED'}
        os.makedirs(os.path.join(get_library_dir(context), name), exist_ok=True)
        mark_dirty()
        try:
            context.scene.pose_lib_category = name
        except Exception:
            pass
        return {'FINISHED'}


class POSELIB_OT_refresh(bpy.types.Operator):
    bl_idname = "pose_lib.refresh"
    bl_label = "Refresh"

    def execute(self, context):
        mark_dirty()
        return {'FINISHED'}


class POSELIB_PT_panel(bpy.types.Panel):
    bl_space_type = 'VIEW_3D'
    bl_region_type = 'UI'
    bl_category = "Lecx ADDON"
    bl_label = "Pose Library (2.8)"
    bl_options = {'DEFAULT_CLOSED'}

    @classmethod
    def poll(cls, context):
        return context.active_object is not None and context.active_object.type == 'ARMATURE'

    def draw(self, context):
        layout = self.layout
        scene = context.scene
        row = layout.row(align=True)
        row.prop(scene, "pose_lib_category", text="")
        row.operator("pose_lib.add_category", text="", icon='ADD')
        row.operator("pose_lib.refresh", text="", icon='FILE_REFRESH')
        row.prop(scene, "pose_lib_auto_apply", text="", icon='PLAY', toggle=True)

        row_cfg = layout.row(align=True)
        row_cfg.prop(scene, "pose_lib_thumb_scale", text="Size", slider=True)
        row_cfg.prop(scene, "pose_lib_columns", text="Cols")
        row_cfg.prop(scene, "pose_lib_search", text="", icon='VIEWZOOM')

        items = enum_pose_items(scene, context)
        has_poses = items and items[0][0] != "NONE"
        if has_poses:
            q = scene.pose_lib_search.strip().lower()
            filtered = [it for it in items if not q or q in it[0].lower()]
            box = layout.box()
            if filtered:
                grid = box.grid_flow(
                    row_major=True, columns=scene.pose_lib_columns,
                    even_columns=True, even_rows=True, align=True,
                )
                for pose_name, _, _, icon, _ in filtered:
                    is_selected = (pose_name == scene.pose_lib_selected)
                    card = grid.box()
                    col_card = card.column(align=True)
                    if isinstance(icon, int) and icon != 0:
                        col_card.template_icon(icon_value=icon, scale=scene.pose_lib_thumb_scale)
                    else:
                        sub = col_card.column()
                        sub.scale_y = max(1.4, scene.pose_lib_thumb_scale * 0.5)
                        op_ph = sub.operator("pose_lib.select_pose", text="", icon='ARMATURE_DATA', depress=is_selected)
                        op_ph.pose_name = pose_name
                    op_btn = col_card.operator("pose_lib.select_pose", text=pose_name, depress=is_selected)
                    op_btn.pose_name = pose_name
            sub = box.row(align=True)
            sub.label(text=f"Selected: {scene.pose_lib_selected}")
            sub.operator("pose_lib.update_pose", text="", icon='CHECKMARK')
            sub.operator("pose_lib.rename_pose", text="", icon='GREASEPENCIL')
            sub.operator("pose_lib.recapture_thumb", text="", icon='CAMERA_DATA')
        else:
            layout.box().label(text="No poses in this category", icon='INFO')

        if context.mode != 'POSE':
            layout.label(text="Switch to Pose Mode to apply/save", icon='POSE_HLT')
            return
        col = layout.column(align=True)
        row = col.row(align=True)
        op_apply = row.operator("pose_lib.apply_pose", text="Apply Pose", icon='POSE_HLT')
        op_apply.flipped = False
        row.operator("pose_lib.blend_pose", text="Blend Pose", icon='MOD_SMOOTH')
        row2 = col.row(align=True)
        op_flip = row2.operator("pose_lib.apply_pose", text="Apply Flipped", icon='MOD_MIRROR')
        op_flip.flipped = True
        row2.operator("pose_lib.select_bones", text="Select Bones", icon='RESTRICT_SELECT_OFF')
        row3 = layout.row(align=True)
        row3.operator("pose_lib.save_pose", text="Save Pose", icon='PLUS')
        row3.operator("pose_lib.keyframe_pose", text="Key", icon='KEY_HLT')
        row3.operator("pose_lib.delete_pose", text="", icon='TRASH')


# =====================================================================
#  Lecx Minecraft Rig Mocap Pro v3.0
#  Tailored specifically to RIG: "Lecx"
# =====================================================================

LECX_DEFAULT_RIG_NAME = "Lecx"
LECX_MOUTH_MESHES = ("Face:Smooth Mouth", "Face:Sharp Mouth", "Teeth.026")
LECX_EYE_MESHES = ("Eye", "Eye.001", "Eye.002", "Eye.003", "Highlight L", "Highlight R")
LECX_BROW_L_NAMES = ("Eye Brow L",)
LECX_BROW_R_NAMES = ("Eye Brow R",)


def _is_armature(context):
    o = context.active_object
    return o is not None and o.type == 'ARMATURE'


def _get_active_rig(context):
    sc = context.scene
    if _is_armature(context) and context.active_object != getattr(sc, "lm_src", None):
        sc.lm_target_rig = context.active_object
        return context.active_object
    if getattr(sc, "lm_target_rig", None) and sc.lm_target_rig.type == 'ARMATURE':
        return sc.lm_target_rig
    lecx = bpy.data.objects.get(LECX_DEFAULT_RIG_NAME)
    if lecx and lecx.type == 'ARMATURE' and lecx != getattr(sc, "lm_src", None):
        sc.lm_target_rig = lecx
        return lecx
    if _is_armature(context) and context.active_object != getattr(sc, "lm_src", None):
        return context.active_object
    return None


def _get_rig_meshes(rig):
    if not rig:
        return []
    return [
        o for o in bpy.data.objects
        if o.type == 'MESH'
        and (
            rig in o.parent_recursive
            or any(m.type == 'ARMATURE' and m.object == rig for m in o.modifiers)
        )
    ]


def _get_bvh_bone_safe(src, *names):
    for n in names:
        if n in src.data.bones:
            return n
    return None


def _ensure_pole_empty(context, src, bvh_bone_name, empty_name, offset_vec):
    """Creates a pole target Empty parented to a BVH bone with a forward/back offset
    so IK elbows/knees never flip wildly."""
    old = bpy.data.objects.get(empty_name)
    if old:
        bpy.data.objects.remove(old, do_unlink=True)
    emp = bpy.data.objects.new(empty_name, None)
    emp.empty_display_type = 'PLAIN_AXES'
    emp.empty_display_size = 0.08
    context.scene.collection.objects.link(emp)

    b = src.data.bones.get(bvh_bone_name)
    emp.parent = src
    emp.parent_type = 'BONE'
    emp.parent_bone = bvh_bone_name
    context.view_layer.update()
    base_pos = src.matrix_world @ b.head_local if b else src.matrix_world.translation
    emp.matrix_world = Matrix.Translation(base_pos + Vector(offset_vec))
    return emp


def _clear_mc_constraints(rig):
    if not rig or rig.type != 'ARMATURE':
        return
    for p in rig.pose.bones:
        for c in [c for c in p.constraints if c.name.startswith("MC_")]:
            p.constraints.remove(c)


def _clear_mc_helpers():
    for name in ("MC_Pole_Arm_L", "MC_Pole_Arm_R", "MC_Pole_Leg_L", "MC_Pole_Leg_R"):
        ob = bpy.data.objects.get(name)
        if ob:
            bpy.data.objects.remove(ob, do_unlink=True)


def _hex_to_linear_rgba(hex_col):
    h = hex_col.lstrip('#')
    if len(h) != 6:
        return (0.7, 0.6, 0.55, 1.0)
    c = [int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4)]
    c = [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    return (c[0], c[1], c[2], 1.0)


def _apply_color_to_materials(keywords, hex_col):
    rgba = _hex_to_linear_rgba(hex_col)
    for mat in bpy.data.materials:
        low = mat.name.lower()
        if any(k in low for k in keywords):
            mat.diffuse_color = rgba
            if mat.use_nodes and mat.node_tree:
                for node in mat.node_tree.nodes:
                    if node.type == 'BSDF_PRINCIPLED':
                        inp = node.inputs.get("Base Color")
                        if inp and not inp.is_linked:
                            inp.default_value = rgba


def _ensure_mouth_shape_keys(mesh_obj):
    """Creates non-destructive 'MC_JawOpen' and 'MC_Smile' shape keys on Lecx mouth meshes
    so mouth opens/closes/smiles visibly and exports cleanly to FBX."""
    if not mesh_obj or mesh_obj.type != 'MESH' or not mesh_obj.data.vertices:
        return None
    me = mesh_obj.data
    if not me.shape_keys:
        mesh_obj.shape_key_add(name="Basis", from_mix=False)
    basis = me.shape_keys.key_blocks["Basis"]

    zs = [v.co.z for v in basis.data]
    xs = [v.co.x for v in basis.data]
    z_min, z_max = min(zs), max(zs)
    z_mid = (z_min + z_max) * 0.5
    z_span = max(z_max - z_min, 1e-4)
    x_mid = (min(xs) + max(xs)) * 0.5
    x_span = max(max(xs) - min(xs), 1e-4)

    sk_jaw = me.shape_keys.key_blocks.get("MC_JawOpen") or mesh_obj.shape_key_add(name="MC_JawOpen", from_mix=False)
    for i, v in enumerate(basis.data):
        co = v.co.copy()
        if co.z < z_mid:
            t = min(1.0, (z_mid - co.z) / max(z_span * 0.5, 1e-4))
            co.z -= z_span * 0.85 * (0.4 + 0.6 * t)
        else:
            t = min(1.0, (co.z - z_mid) / max(z_span * 0.5, 1e-4))
            co.z += z_span * 0.18 * t
        sk_jaw.data[i].co = co

    sk_smile = me.shape_keys.key_blocks.get("MC_Smile") or mesh_obj.shape_key_add(name="MC_Smile", from_mix=False)
    for i, v in enumerate(basis.data):
        co = v.co.copy()
        dx = abs(co.x - x_mid) / max(x_span * 0.5, 1e-4)
        if dx > 0.35:
            lift = (dx - 0.35) / 0.65
            co.z += z_span * 0.38 * lift
            co.x += (1.0 if co.x > x_mid else -1.0) * x_span * 0.08 * lift
        sk_smile.data[i].co = co

    return me.shape_keys.key_blocks


def _ensure_blink_shape_key(mesh_obj):
    if not mesh_obj or mesh_obj.type != 'MESH' or not mesh_obj.data.vertices:
        return None
    me = mesh_obj.data
    if not me.shape_keys:
        mesh_obj.shape_key_add(name="Basis", from_mix=False)
    basis = me.shape_keys.key_blocks["Basis"]
    zs = [v.co.z for v in basis.data]
    z_mid = (min(zs) + max(zs)) * 0.5
    sk = me.shape_keys.key_blocks.get("MC_Blink") or mesh_obj.shape_key_add(name="MC_Blink", from_mix=False)
    for i, v in enumerate(basis.data):
        co = v.co.copy()
        co.z = z_mid + (co.z - z_mid) * 0.08
        sk.data[i].co = co
    return sk


def _ensure_brow_shape_key(mesh_obj):
    if not mesh_obj or mesh_obj.type != 'MESH' or not mesh_obj.data.vertices:
        return None
    me = mesh_obj.data
    if not me.shape_keys:
        mesh_obj.shape_key_add(name="Basis", from_mix=False)
    basis = me.shape_keys.key_blocks["Basis"]
    zs = [v.co.z for v in basis.data]
    z_span = max(max(zs) - min(zs), 0.02)
    sk = me.shape_keys.key_blocks.get("MC_BrowUp") or mesh_obj.shape_key_add(name="MC_BrowUp", from_mix=False)
    for i, v in enumerate(basis.data):
        co = v.co.copy()
        co.z += z_span * 1.15
        sk.data[i].co = co
    return sk


def _clear_action_key_range(shape_keys, key_name):
    if not shape_keys or not shape_keys.animation_data or not shape_keys.animation_data.action:
        return
    act = shape_keys.animation_data.action
    target = f'key_blocks["{key_name}"].value'
    for fc in [f for f in act.fcurves if f.data_path == target]:
        act.fcurves.remove(fc)


def _apply_blendshapes_to_lecx(context, rig, blendshapes, strength=1.0):
    """Applies ARKit blendshapes from look.json onto:
    1) Lecx mouth meshes via auto-created MC_JawOpen / MC_Smile shape keys
    2) Lecx eye/brow meshes via MC_Blink / MC_BrowUp shape keys
    3) Any user-assigned facial bone (Jaw/Blink L/R/Brow L/R)
    4) Any native ARKit shape keys already on Head/mouth meshes
    """
    sc = context.scene
    start = sc.frame_start
    applied_targets = []

    rig_meshes = _get_rig_meshes(rig)
    mouth_objs = [o for o in rig_meshes if o.name in LECX_MOUTH_MESHES or o.name.rsplit(".", 1)[0] in LECX_MOUTH_MESHES]
    if not mouth_objs:
        mouth_objs = [o for o in _get_rig_meshes(rig) if "mouth" in o.name.lower()]
    mouth_kbs = []
    for mo in mouth_objs:
        kb = _ensure_mouth_shape_keys(mo)
        if kb:
            _clear_action_key_range(mo.data.shape_keys, "MC_JawOpen")
            _clear_action_key_range(mo.data.shape_keys, "MC_Smile")
            mouth_kbs.append((mo, kb))
            applied_targets.append(mo.name)

    brow_l = [bpy.data.objects[n] for n in LECX_BROW_L_NAMES if n in bpy.data.objects]
    brow_r = [bpy.data.objects[n] for n in LECX_BROW_R_NAMES if n in bpy.data.objects]
    brow_l_sks = [_ensure_brow_shape_key(o) for o in brow_l]
    brow_r_sks = [_ensure_brow_shape_key(o) for o in brow_r]

    eye_objs = [bpy.data.objects[n] for n in LECX_EYE_MESHES if n in bpy.data.objects]
    eye_sks = [_ensure_blink_shape_key(o) for o in eye_objs]

    # Optional user-mapped facial bones
    jaw_bone = rig.pose.bones.get(sc.lm_face_jaw_bone) if rig and sc.lm_face_jaw_bone else None
    jaw_rest_loc = jaw_bone.location.copy() if jaw_bone else None

    for f_idx, bs in enumerate(blendshapes):
        if not bs:
            continue
        fr = start + f_idx
        jaw = min(1.0, float(bs.get("jawOpen", 0.0)) * strength)
        smile = min(1.0, max(float(bs.get("mouthSmileLeft", 0.0)), float(bs.get("mouthSmileRight", 0.0))) * strength)
        blink_l = min(1.0, float(bs.get("eyeBlinkLeft", 0.0)) * strength)
        blink_r = min(1.0, float(bs.get("eyeBlinkRight", 0.0)) * strength)
        blink_avg = max(blink_l, blink_r)
        brow_up = min(1.0, float(bs.get("browInnerUp", 0.0)) * strength)

        for mo, kb in mouth_kbs:
            kb["MC_JawOpen"].value = jaw
            kb["MC_JawOpen"].keyframe_insert(data_path="value", frame=fr)
            kb["MC_Smile"].value = smile
            kb["MC_Smile"].keyframe_insert(data_path="value", frame=fr)

        for sk in eye_sks:
            if sk:
                sk.value = blink_avg
                sk.keyframe_insert(data_path="value", frame=fr)

        for sk in brow_l_sks:
            if sk:
                sk.value = brow_up
                sk.keyframe_insert(data_path="value", frame=fr)

        for sk in brow_r_sks:
            if sk:
                sk.value = brow_up
                sk.keyframe_insert(data_path="value", frame=fr)

        if jaw_bone and jaw_rest_loc is not None:
            jaw_bone.location = jaw_rest_loc + Vector((0.0, -0.04 * jaw, 0.0))
            jaw_bone.keyframe_insert(data_path="location", frame=fr)

    # Also keyframe native ARKit shape keys if present on Head
    hm = bpy.data.objects.get("Head")
    if hm and hm.data and hm.data.shape_keys:
        kblocks = hm.data.shape_keys.key_blocks
        for f_idx, bs in enumerate(blendshapes):
            if not bs:
                continue
            fr = start + f_idx
            for kname, val in bs.items():
                if kname in kblocks:
                    kblocks[kname].value = float(val) * strength
                    kblocks[kname].keyframe_insert(data_path="value", frame=fr)

    return applied_targets


# ------------------------------------------------------------------------
# Mocap Operators (Clean 5-step workflow)
# ------------------------------------------------------------------------
class POSELIB_OT_auto_detect_lecx(bpy.types.Operator):
    bl_idname = "pose_lib.auto_detect_lecx"
    bl_label = "Auto-Detect Lecx Rig"
    bl_description = "Automatically select the 'Lecx' armature in this .blend file"

    def execute(self, context):
        rig = bpy.data.objects.get(LECX_DEFAULT_RIG_NAME)
        if rig and rig.type == 'ARMATURE':
            context.scene.lm_target_rig = rig
            self.report({'INFO'}, f"Selected rig: {rig.name}")
            return {'FINISHED'}
        if context.active_object and context.active_object.type == 'ARMATURE':
            context.scene.lm_target_rig = context.active_object
            self.report({'INFO'}, f"Selected rig: {context.active_object.name}")
            return {'FINISHED'}
        self.report({'ERROR'}, "No Armature found. Select your rig first.")
        return {'CANCELLED'}


class POSELIB_OT_set_jaw_bone(bpy.types.Operator):
    bl_idname = "pose_lib.set_jaw_bone"
    bl_label = "Use Active Bone as Jaw"
    bl_description = "In Pose Mode, select your rig's mouth/jaw bone and click to bind face jawOpen to it"

    def execute(self, context):
        pb = context.active_pose_bone
        if not pb:
            self.report({'ERROR'}, "Select a bone in Pose Mode first")
            return {'CANCELLED'}
        context.scene.lm_face_jaw_bone = pb.name
        self.report({'INFO'}, f"Jaw bone set to: {pb.name}")
        return {'FINISHED'}


class POSELIB_OT_import_motion(bpy.types.Operator):
    bl_idname = "pose_lib.import_motion"
    bl_label = "Import Motion (BVH)"
    bl_description = "Import motion.bvh exported from the Lecx web mocap tool"

    filepath: bpy.props.StringProperty(subtype='FILE_PATH')
    filter_glob: bpy.props.StringProperty(default="*.bvh", options={'HIDDEN'})

    def invoke(self, context, event):
        context.window_manager.fileselect_add(self)
        return {'RUNNING_MODAL'}

    def execute(self, context):
        try:
            bpy.ops.import_anim.bvh(
                filepath=self.filepath,
                axis_forward='-Z',
                axis_up='Y',
                global_scale=1.0,
                update_scene_fps=True,
                update_scene_duration=True,
            )
        except Exception as e:
            self.report({'ERROR'}, f"BVH import failed: {e}")
            return {'CANCELLED'}
        obj = context.active_object
        if obj is not None and obj.type == 'ARMATURE':
            context.scene.lm_src = obj
        self.report({'INFO'}, "Imported motion.bvh!")
        return {'FINISHED'}


class POSELIB_OT_mocap_bind(bpy.types.Operator):
    bl_idname = "pose_lib.mocap_bind"
    bl_label = "Bind Body Motion (Stable)"
    bl_description = "Attach the Lecx Minecraft rig to the BVH armature with root-lock and offset pole targets"
    bl_options = {'REGISTER', 'UNDO'}

    def execute(self, context):
        sc = context.scene
        rig = _get_active_rig(context)
        src = sc.lm_src
        if not src or src.type != 'ARMATURE' or rig is None or rig.type != 'ARMATURE' or rig == src:
            self.report({'ERROR'}, "Set Lecx Rig and Mocap Armature (BVH) first")
            return {'CANCELLED'}

        _clear_mc_constraints(rig)
        _clear_mc_helpers()

        # Scale & align BVH armature to match Lecx Pelvis height
        pb, sb = rig.data.bones.get("Pelvis"), src.data.bones.get("Pelvis")
        if pb and sb and sb.head_local.z > 1e-4:
            rp = rig.matrix_world @ pb.head_local
            k = rp.z / sb.head_local.z
            src.scale = (k, k, k)
            src.location = (rp.x, rp.y, 0.0)
        context.view_layer.update()

        # Create offset pole empties so elbows/knees do not flip
        arm_l_pole = _ensure_pole_empty(context, src, _get_bvh_bone_safe(src, "LeftForeArm"), "MC_Pole_Arm_L", (0.0, 0.65, 0.0))
        arm_r_pole = _ensure_pole_empty(context, src, _get_bvh_bone_safe(src, "RightForeArm"), "MC_Pole_Arm_R", (0.0, 0.65, 0.0))
        leg_l_pole = _ensure_pole_empty(context, src, _get_bvh_bone_safe(src, "LeftLeg"), "MC_Pole_Leg_L", (0.0, -0.65, 0.0))
        leg_r_pole = _ensure_pole_empty(context, src, _get_bvh_bone_safe(src, "RightLeg"), "MC_Pole_Leg_R", (0.0, -0.65, 0.0))

        def add_copy_loc(rig_bone_name, target_obj, subtarget="", head_tail=0.0, influence=1.0, use_xy=True):
            p = rig.pose.bones.get(rig_bone_name)
            if not p:
                return False
            c = p.constraints.new('COPY_LOCATION')
            c.name = f"MC_L_{rig_bone_name}"
            c.target = target_obj
            if subtarget:
                c.subtarget = subtarget
                c.head_tail = head_tail
            c.target_space = 'WORLD'
            c.owner_space = 'WORLD'
            c.use_x = use_xy
            c.use_y = use_xy
            c.use_z = True
            c.influence = influence
            return True

        def add_copy_rot(rig_bone_name, subtarget, influence=1.0):
            p = rig.pose.bones.get(rig_bone_name)
            if not p or subtarget not in src.data.bones:
                return False
            c = p.constraints.new('COPY_ROTATION')
            c.name = f"MC_R_{rig_bone_name}"
            c.target = src
            c.subtarget = subtarget
            c.target_space = 'WORLD'
            c.owner_space = 'WORLD'
            c.influence = influence
            return True

        def add_damped_track(rig_bone_name, subtarget, head_tail=0.0, influence=1.0):
            p = rig.pose.bones.get(rig_bone_name)
            if not p or subtarget not in src.data.bones:
                return False
            c = p.constraints.new('DAMPED_TRACK')
            c.name = f"MC_T_{rig_bone_name}"
            c.target = src
            c.subtarget = subtarget
            c.head_tail = head_tail
            c.track_axis = 'TRACK_Y'
            c.influence = influence
            return True

        # Root / Pelvis: lock X/Y by default so character never slides away
        if not sc.lm_lock_root:
            add_copy_loc("Pelvis", src, "Pelvis", 0.0, influence=1.0, use_xy=True)
        elif sc.lm_allow_hip_bob:
            add_copy_loc("Pelvis", src, "Pelvis", 0.0, influence=0.8, use_xy=False)

        if sc.lm_bind_torso_rot:
            add_copy_rot("Pelvis", "Pelvis", influence=0.65)
            add_damped_track("Torso", "Torso", 0.0, influence=0.85)

        add_damped_track("Head", "Head", 1.0, influence=1.0)

        # Hands & Feet IK
        add_copy_loc("L Arm IK", src, "LeftHand", 0.0, influence=1.0)
        add_copy_loc("R Arm IK", src, "RightHand", 0.0, influence=1.0)
        if not sc.lm_lock_root:
            add_copy_loc("L Leg IK", src, "LeftFoot", 0.0, influence=1.0)
            add_copy_loc("R Leg IK", src, "RightFoot", 0.0, influence=1.0)
        else:
            # Keep feet planted naturally on ground when locked in place
            add_copy_loc("L Leg IK", src, "LeftFoot", 0.0, influence=0.85, use_xy=False)
            add_copy_loc("R Leg IK", src, "RightFoot", 0.0, influence=0.85, use_xy=False)

        # Offset Pole Targets
        add_copy_loc("L Arm Pole", arm_l_pole, "", 0.0, influence=1.0)
        add_copy_loc("R Arm Pole", arm_r_pole, "", 0.0, influence=1.0)
        add_copy_loc("L Leg Pole", leg_l_pole, "", 0.0, influence=1.0)
        add_copy_loc("R Leg Pole", leg_r_pole, "", 0.0, influence=1.0)

        if "IKFK" in rig.keys():
            rig["IKFK"] = sc.lm_ikfk

        self.report({'INFO'}, "Bound cleanly! Press Space to preview, then import look.json for face.")
        return {'FINISHED'}


class POSELIB_OT_import_look(bpy.types.Operator):
    bl_idname = "pose_lib.import_look"
    bl_label = "Apply Face & Look (look.json)"
    bl_description = "Animate Lecx mouth/eyes/brows from look.json (optional colors & face photo)"
    bl_options = {'REGISTER', 'UNDO'}

    filepath: bpy.props.StringProperty(subtype='FILE_PATH')
    filter_glob: bpy.props.StringProperty(default="*.json", options={'HIDDEN'})

    def invoke(self, context, event):
        context.window_manager.fileselect_add(self)
        return {'RUNNING_MODAL'}

    def execute(self, context):
        sc = context.scene
        rig = _get_active_rig(context)
        if not rig:
            self.report({'ERROR'}, "Select your Lecx Rig first")
            return {'CANCELLED'}

        with open(bpy.path.abspath(self.filepath), "r", encoding="utf-8") as f:
            payload = json.load(f)

        L = payload.get("look")
        blendshapes = payload.get("blendshapes", [])

        # 1) Apply REAL mouth/eye/brow animation onto Lecx meshes & optional jaw bone
        targets = []
        if blendshapes:
            targets = _apply_blendshapes_to_lecx(context, rig, blendshapes, strength=sc.lm_face_strength)

        # 2) Optional: apply flat colors ONLY if user enabled it
        if sc.lm_apply_colors and L:
            _apply_color_to_materials(("skin", "body"), L.get("skin", "#d8a98e"))
            _apply_color_to_materials(("shirt", "top", "torso"), L.get("shirt", "#2f5d62"))
            _apply_color_to_materials(("pant", "leg", "trouser"), L.get("pants", "#222831"))

        if targets:
            self.report({'INFO'}, f"Animated face ({len(blendshapes)} frames) on: {', '.join(targets[:4])}")
        elif blendshapes:
            self.report({'INFO'}, f"Applied {len(blendshapes)} face frames.")
        else:
            self.report({'WARNING'}, "No face blendshapes found inside look.json.")
        return {'FINISHED'}


class POSELIB_OT_bake_mocap(bpy.types.Operator):
    bl_idname = "pose_lib.bake_mocap"
    bl_label = "Bake & Clean Mocap"
    bl_description = "Bake body motion keyframes onto Lecx rig and remove temporary MC_ constraints/helpers"
    bl_options = {'REGISTER', 'UNDO'}

    def execute(self, context):
        sc = context.scene
        rig = _get_active_rig(context)
        if not rig:
            self.report({'ERROR'}, "Select your Lecx Rig first")
            return {'CANCELLED'}
        for o in list(context.selected_objects):
            o.select_set(False)
        rig.select_set(True)
        context.view_layer.objects.active = rig
        bpy.ops.object.mode_set(mode='POSE')
        bpy.ops.pose.select_all(action='SELECT')
        bpy.ops.nla.bake(
            frame_start=sc.frame_start,
            frame_end=sc.frame_end,
            only_selected=False,
            visual_keying=True,
            clear_constraints=False,
            use_current_action=True,
            bake_types={'POSE'},
        )
        _clear_mc_constraints(rig)
        _clear_mc_helpers()
        if sc.lm_src:
            sc.lm_src.hide_viewport = True
            sc.lm_src.hide_render = True
        self.report({'INFO'}, f"Baked frames {sc.frame_start}..{sc.frame_end} & cleaned helpers!")
        return {'FINISHED'}


class POSELIB_OT_clear_mocap(bpy.types.Operator):
    bl_idname = "pose_lib.clear_mocap"
    bl_label = "Clear Constraints"
    bl_description = "Remove temporary MC_ constraints and pole empties"
    bl_options = {'REGISTER', 'UNDO'}

    def execute(self, context):
        rig = _get_active_rig(context)
        _clear_mc_constraints(rig)
        _clear_mc_helpers()
        self.report({'INFO'}, "Cleared temporary mocap constraints.")
        return {'FINISHED'}


class POSELIB_OT_export_fbx(bpy.types.Operator):
    bl_idname = "pose_lib.export_fbx"
    bl_label = "Export Final FBX"
    bl_description = "Export Lecx rig + visible Minecraft meshes + baked body & mouth animation as FBX"

    filepath: bpy.props.StringProperty(subtype='FILE_PATH')
    filter_glob: bpy.props.StringProperty(default="*.fbx", options={'HIDDEN'})

    def invoke(self, context, event):
        self.filepath = "lecx_final_animation.fbx"
        context.window_manager.fileselect_add(self)
        return {'RUNNING_MODAL'}

    def execute(self, context):
        sc = context.scene
        rig = _get_active_rig(context)
        if not rig or rig.type != 'ARMATURE':
            self.report({'ERROR'}, "No Lecx Rig found to export")
            return {'CANCELLED'}

        for o in list(context.selected_objects):
            o.select_set(False)
        rig.select_set(True)
        meshes = _get_rig_meshes(rig)
        count = 0
        for m in meshes:
            if not m.hide_viewport and m.visible_get():
                m.select_set(True)
                count += 1

        context.view_layer.objects.active = rig
        bpy.ops.export_scene.fbx(
            filepath=self.filepath,
            use_selection=True,
            bake_anim=True,
            bake_anim_use_all_actions=False,
            bake_anim_use_nla_strips=False,
            add_leaf_bones=False,
            object_types={'ARMATURE', 'MESH'},
        )
        self.report({'INFO'}, f"Exported {self.filepath} (Rig + {count} meshes)")
        return {'FINISHED'}


class POSELIB_OT_inspect_rig(bpy.types.Operator):
    bl_idname = "pose_lib.inspect_rig"
    bl_label = "Inspect Rig (Copy Names)"

    def execute(self, context):
        rig = _get_active_rig(context) or context.active_object
        if not rig or rig.type != 'ARMATURE':
            self.report({'ERROR'}, "Select your Lecx Rig first")
            return {'CANCELLED'}
        context.scene.lm_target_rig = rig
        meshes = _get_rig_meshes(rig)
        mats = sorted({m.name for ob in meshes for m in ob.data.materials if m})
        report_txt = "\n".join([
            f"RIG: {rig.name}",
            f"BONES ({len(rig.data.bones)}): {[b.name for b in rig.data.bones]}",
            f"MESHES ({len(meshes)}): {[(m.name, len(m.data.vertices)) for m in meshes]}",
            f"MATERIALS: {mats}",
        ])
        txt = bpy.data.texts.get("Lecx_Rig_Info.txt") or bpy.data.texts.new("Lecx_Rig_Info.txt")
        txt.clear()
        txt.write(report_txt)
        context.window_manager.clipboard = report_txt
        self.report({'INFO'}, "Copied rig info to clipboard!")
        return {'FINISHED'}


# ------------------------------------------------------------------------
# Clean, Simple Mocap Panel (Only 5 Steps!)
# ------------------------------------------------------------------------

def _sync_lecx_selection(scene):
    obj = bpy.context.view_layer.objects.active
    if not getattr(scene, "lm_skin_nodes", None):
        return
    if obj and obj.type == 'ARMATURE' and obj != getattr(scene, "lm_src", None):
        if getattr(scene, "lm_target_rig", None) != obj:
            scene.lm_target_rig = obj


class POSELIB_OT_apply_skin(bpy.types.Operator):
    bl_idname = "pose_lib.apply_skin"
    bl_label = "Apply Minecraft Skin"
    bl_options = {'REGISTER', 'UNDO'}
    filepath: bpy.props.StringProperty(subtype='FILE_PATH')
    filter_glob: bpy.props.StringProperty(default="*.png", options={'HIDDEN'})

    def invoke(self, context, event):
        context.window_manager.fileselect_add(self)
        return {'RUNNING_MODAL'}

    def execute(self, context):
        rig = _get_active_rig(context)
        if rig is None:
            self.report({'ERROR'}, "Select a Lecx armature")
            return {'CANCELLED'}
        changes = []
        try:
            image = bpy.data.images.load(bpy.path.abspath(self.filepath), check_existing=True)
            w, h = image.size
            if w != h or w < 64 or w % 64:
                raise ValueError("Expected a square Minecraft skin of at least 64 pixels")
            mapping = json.loads(context.scene.lm_skin_nodes)
            if not isinstance(mapping, dict) or not mapping:
                raise ValueError("Configure material and image-node names first")
            for obj in _get_rig_meshes(rig):
                for slot in obj.material_slots:
                    mat = slot.material
                    if not mat or mat.name not in mapping or not mat.use_nodes:
                        continue
                    node = mat.node_tree.nodes.get(mapping[mat.name])
                    if node is None or node.type != 'TEX_IMAGE':
                        raise ValueError("Missing image node on " + mat.name)
                    changes.append((node, node.image, node.interpolation))
            if not changes:
                raise ValueError("No configured Lecx skin nodes found")
            for node, old_image, interpolation in changes:
                node.image = image
                node.interpolation = 'Closest'
        except Exception as exc:
            for node, old_image, interpolation in changes:
                node.image = old_image
                node.interpolation = interpolation
            self.report({'ERROR'}, str(exc))
            return {'CANCELLED'}
        self.report({'INFO'}, "Applied skin to %d texture nodes" % len(changes))
        return {'FINISHED'}


class POSELIB_PT_mocap(bpy.types.Panel):
    bl_space_type = 'VIEW_3D'
    bl_region_type = 'UI'
    bl_category = "Lecx ADDON"
    bl_label = "Lecx Mocap Pro (5 Steps)"

    def draw(self, context):
        l, sc = self.layout, context.scene

        # Step 1: Rig
        box1 = l.box()
        box1.label(text="1. Rig (Lecx)", icon='ARMATURE_DATA')
        row = box1.row(align=True)
        row.prop(sc, "lm_target_rig", text="")
        row.operator("pose_lib.auto_detect_lecx", text="Auto", icon='EYEDROPPER')
        box1.prop(sc, "lm_ikfk", text="IKFK value for IK (0 or 1)")

        # Step 2: Motion
        box2 = l.box()
        box2.label(text="2. Body Motion (BVH)", icon='ANIM')
        box2.operator("pose_lib.import_motion", text="Import motion.bvh", icon='IMPORT')
        box2.prop(sc, "lm_src", text="BVH")

        # Step 3: Bind
        box3 = l.box()
        box3.label(text="3. Bind Motion", icon='CONSTRAINT')
        box3.prop(sc, "lm_lock_root", text="Lock Character in Place")
        if sc.lm_lock_root:
            box3.prop(sc, "lm_allow_hip_bob", text="Allow Slight Vertical Hip Bob")
        box3.prop(sc, "lm_bind_torso_rot", text="Follow Torso Rotation")
        row = box3.row(align=True)
        row.operator("pose_lib.mocap_bind", text="Bind Body", icon='LINKED')
        row.operator("pose_lib.clear_mocap", text="", icon='TRASH')

        # Step 4: Face / Mouth
        box4 = l.box()
        box4.label(text="4. Mouth & Face (look.json)", icon='USER')
        box4.prop(sc, "lm_face_strength", text="Expression Strength", slider=True)
        box4.prop(sc, "lm_apply_colors", text="Override Skin/Shirt Colors")
        row_jb = box4.row(align=True)
        row_jb.prop(sc, "lm_face_jaw_bone", text="Jaw Bone")
        row_jb.operator("pose_lib.set_jaw_bone", text="Pick", icon='BONE_DATA')
        box4.prop(sc, "lm_skin_nodes", text="Skin material/node map")
        box4.operator("pose_lib.apply_skin", text="Apply Skin PNG", icon="IMAGE_DATA")
        box4.operator("pose_lib.import_look", text="Apply look.json (Face)", icon='MOD_SMOOTH')

        # Step 5: Bake & Export
        box5 = l.box()
        box5.label(text="5. Bake & Export", icon='EXPORT')
        box5.operator("pose_lib.bake_mocap", text="Bake & Clean", icon='REC')
        box5.operator("pose_lib.export_fbx", text="Export Final FBX", icon='EXPORT')


classes = (
    POSELIB_AddonPreferences,
    POSELIB_OT_select_pose,
    POSELIB_OT_save_pose,
    POSELIB_OT_update_pose,
    POSELIB_OT_recapture_thumb,
    POSELIB_OT_rename_pose,
    POSELIB_OT_apply_pose,
    POSELIB_OT_blend_pose,
    POSELIB_OT_select_bones,
    POSELIB_OT_keyframe_pose,
    POSELIB_OT_delete_pose,
    POSELIB_OT_add_category,
    POSELIB_OT_refresh,
    POSELIB_OT_auto_detect_lecx,
    POSELIB_OT_set_jaw_bone,
    POSELIB_OT_import_motion,
    POSELIB_OT_mocap_bind,
    POSELIB_OT_import_look,
    POSELIB_OT_bake_mocap,
    POSELIB_OT_clear_mocap,
    POSELIB_OT_export_fbx,
    POSELIB_OT_inspect_rig,
    POSELIB_OT_apply_skin,
    POSELIB_PT_mocap,
    POSELIB_PT_panel,
)


def register():
    pcoll = bpy.utils.previews.new()
    preview_collections["main"] = pcoll
    for cls in classes:
        bpy.utils.register_class(cls)

    bpy.types.Scene.pose_lib_category = bpy.props.EnumProperty(name="Category", items=enum_categories, update=on_category_update)
    bpy.types.Scene.pose_lib_selected = bpy.props.EnumProperty(name="Pose", items=enum_pose_items)
    bpy.types.Scene.pose_lib_auto_apply = bpy.props.BoolProperty(name="Auto-Apply", default=False)
    bpy.types.Scene.pose_lib_thumb_scale = bpy.props.FloatProperty(name="Size", default=3.0, min=1.5, max=8.0, step=10)
    bpy.types.Scene.pose_lib_columns = bpy.props.IntProperty(name="Columns", default=2, min=0, max=8)
    bpy.types.Scene.pose_lib_search = bpy.props.StringProperty(name="Search", default="")

    bpy.types.Scene.lm_target_rig = bpy.props.PointerProperty(name="Lecx Rig", type=bpy.types.Object, poll=lambda self, o: o.type == 'ARMATURE')
    bpy.types.Scene.lm_src = bpy.props.PointerProperty(name="Mocap Armature", type=bpy.types.Object, poll=lambda self, o: o.type == 'ARMATURE')
    bpy.types.Scene.lm_ikfk = bpy.props.IntProperty(name="IKFK", default=0, min=0, max=1, description="Test 0 or 1 to enable IK on your rig")
    bpy.types.Scene.lm_lock_root = bpy.props.BoolProperty(name="Lock Root", default=True, description="Keep character anchored so it never slides away")
    bpy.types.Scene.lm_allow_hip_bob = bpy.props.BoolProperty(name="Hip Bob", default=False, description="Allow slight up/down hip motion while locked in X/Y")
    bpy.types.Scene.lm_bind_torso_rot = bpy.props.BoolProperty(name="Torso Rot", default=True, description="Follow Pelvis/Torso orientation")
    bpy.types.Scene.lm_face_strength = bpy.props.FloatProperty(name="Face Strength", default=1.0, min=0.2, max=2.5)
    bpy.types.Scene.lm_skin_nodes = bpy.props.StringProperty(name="Skin nodes (JSON)", default="{}")
    if _sync_lecx_selection not in bpy.app.handlers.depsgraph_update_post:
        bpy.app.handlers.depsgraph_update_post.append(_sync_lecx_selection)
    bpy.types.Scene.lm_apply_colors = bpy.props.BoolProperty(name="Apply Colors", default=False, description="Off by default to keep your Minecraft Skin texture")
    bpy.types.Scene.lm_face_jaw_bone = bpy.props.StringProperty(name="Jaw Bone", default="", description="Optional bone name inside Lecx rig to move on jawOpen")
    mark_dirty()


def unregister():
    if _sync_lecx_selection in bpy.app.handlers.depsgraph_update_post:
        bpy.app.handlers.depsgraph_update_post.remove(_sync_lecx_selection)
    for attr in (
        "lm_skin_nodes",
        "lm_face_jaw_bone", "lm_apply_colors", "lm_face_strength",
        "lm_bind_torso_rot", "lm_allow_hip_bob", "lm_lock_root",
        "lm_ikfk", "lm_src", "lm_target_rig",
        "pose_lib_search", "pose_lib_columns", "pose_lib_thumb_scale",
        "pose_lib_auto_apply", "pose_lib_selected", "pose_lib_category",
    ):
        if hasattr(bpy.types.Scene, attr):
            delattr(bpy.types.Scene, attr)
    for cls in reversed(classes):
        bpy.utils.unregister_class(cls)
    for pcoll in preview_collections.values():
        bpy.utils.previews.remove(pcoll)
    preview_collections.clear()


if __name__ == "__main__":
    register()