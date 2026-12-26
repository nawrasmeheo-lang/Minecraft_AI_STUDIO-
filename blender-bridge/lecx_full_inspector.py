bl_info = {
    "name": "Lecx Rig Complete Inspector",
    "author": "Minecraft AI Studio",
    "version": (1, 0, 0),
    "blender": (2, 80, 0),
    "category": "Rigging",
    "description": "Export character, rig, attachment and animation metadata as JSON",
}
import bpy
import os
import json
import math
import hashlib
import traceback

def plain(v):
    if v is None or isinstance(v, (str, bool, int)):
        return v
    if isinstance(v, float):
        return v if math.isfinite(v) else None
    if hasattr(v, "to_list"):
        return plain(v.to_list())
    if hasattr(v, "to_dict"):
        return plain(v.to_dict())
    try:
        return [plain(x) for x in v]
    except TypeError:
        return str(v)

def props(obj):
    result = {}
    for key in obj.keys():
        if key != "_RNA_UI":
            try:
                result[key] = plain(obj[key])
            except Exception:
                pass
    return result

def writable_fields(obj):
    out = {}
    if not obj:
        return out
    for p in obj.bl_rna.properties:
        if p.identifier == "rna_type" or p.is_readonly:
            continue
        try:
            value = getattr(obj, p.identifier)
            if p.type == "POINTER":
                out[p.identifier] = getattr(value, "name", None)
            elif p.type != "COLLECTION":
                out[p.identifier] = plain(value)
        except Exception:
            pass
    return out

def constraint_data(c):
    d = writable_fields(c)
    d["type"] = c.type
    if hasattr(c, "targets"):
        d["targets"] = [{"object": getattr(t.target, "name", None),
                         "subtarget": t.subtarget} for t in c.targets]
    return d

def driver_data(owner):
    ad = getattr(owner, "animation_data", None)
    if not ad:
        return []
    result = []
    for fc in ad.drivers:
        d = fc.driver
        result.append({"path": fc.data_path, "index": fc.array_index,
                       "expression": d.expression, "type": d.type,
                       "variables": [{"name": v.name, "type": v.type,
                         "targets": [{"id": getattr(t.id, "name", None),
                                      "path": t.data_path,
                                      "bone_target": t.bone_target}
                                     for t in v.targets]} for v in d.variables]})
    return result

def matrix(m):
    return [[float(x) for x in row] for row in m]

def image_info(img):
    path = bpy.path.abspath(img.filepath, library=img.library) if img.filepath else ""
    out = {"name": img.name, "source": img.source, "path": img.filepath,
           "resolved_path": path, "size": list(img.size),
           "packed": bool(img.packed_file)}
    if path and os.path.isfile(path):
        h = hashlib.sha256()
        with open(path, "rb") as f:
            for chunk in iter(lambda: f.read(1024 * 1024), b""):
                h.update(chunk)
        out["sha256"] = h.hexdigest()
    return out

def material_info(mat):
    nodes = []
    links = []
    if mat.use_nodes and mat.node_tree:
        for n in mat.node_tree.nodes:
            nodes.append({"name": n.name, "type": n.bl_idname,
                          "image": n.image.name if getattr(n, "image", None) else None,
                          "inputs": {s.name: plain(s.default_value) for s in n.inputs
                                     if hasattr(s, "default_value")}})
        for link in mat.node_tree.links:
            links.append({"from": [link.from_node.name, link.from_socket.name],
                          "to": [link.to_node.name, link.to_socket.name]})
    return {"name": mat.name, "nodes": nodes, "links": links}

def inspect(context):
    selected = list(context.selected_objects)
    armatures = [o for o in selected if o.type == "ARMATURE"]
    if not armatures and context.object and context.object.type == "ARMATURE":
        armatures = [context.object]
    if len(armatures) != 1:
        raise ValueError("Select exactly one Lecx armature before exporting.")
    rig = armatures[0]
    objects = [rig]
    pending = list(rig.children)
    while pending:
        child = pending.pop(0)
        if child in objects:
            continue
        objects.append(child)
        pending.extend(child.children)
    # Include meshes using this armature even when not parented to it.
    for o in context.scene.objects:
        if o not in objects and o.type == "MESH" and any(
                m.type == "ARMATURE" and m.object == rig for m in o.modifiers):
            objects.append(o)
    bones = []
    for b in rig.data.bones:
        pb = rig.pose.bones.get(b.name)
        bones.append({"name": b.name, "parent": b.parent.name if b.parent else None,
                      "head_local": plain(b.head_local), "tail_local": plain(b.tail_local),
                      "length": b.length, "matrix_local": matrix(b.matrix_local),
                      "use_deform": b.use_deform, "layers": list(b.layers),
                      "inherit_scale": str(getattr(b, "inherit_scale", "")),
                      "pose": {"rotation_mode": pb.rotation_mode,
                               "matrix": matrix(pb.matrix),
                               "custom_properties": props(pb),
                               "constraints": [constraint_data(c) for c in pb.constraints]}})
    object_data = []
    mats = {}
    shapes = []
    for o in objects:
        item = {"name": o.name, "type": o.type,
                "parent": o.parent.name if o.parent else None,
                "parent_type": o.parent_type, "parent_bone": o.parent_bone,
                "matrix_world": matrix(o.matrix_world),
                "matrix_local": matrix(o.matrix_local),
                "matrix_parent_inverse": matrix(o.matrix_parent_inverse),
                "custom_properties": props(o),
                "constraints": [constraint_data(c) for c in o.constraints],
                "drivers": driver_data(o)}
        if o.type == "MESH":
            item["vertex_groups"] = [g.name for g in o.vertex_groups]
            item["modifiers"] = [dict(writable_fields(m), type=m.type) for m in o.modifiers]
            item["materials"] = [m.name for m in o.data.materials if m]
            for m in o.data.materials:
                if m:
                    mats[m.name] = material_info(m)
            sk = o.data.shape_keys
            if sk:
                shapes.append({"object": o.name, "keys": [
                    {"name": k.name, "value": k.value, "min": k.slider_min,
                     "max": k.slider_max, "relative_key": getattr(k.relative_key, "name", None)}
                    for k in sk.key_blocks], "drivers": driver_data(sk)})
        object_data.append(item)
    actions = []
    for a in bpy.data.actions:
        actions.append({"name": a.name, "frame_range": plain(a.frame_range),
                        "fcurves": [{"path": fc.data_path, "index": fc.array_index,
                                     "group": fc.group.name if fc.group else None,
                                     "keys": [{"frame": k.co.x, "value": k.co.y,
                                               "interpolation": k.interpolation}
                                              for k in fc.keyframe_points]}
                                    for fc in a.fcurves]})
    return {"schema_version": 1, "blender_version": bpy.app.version_string,
            "blend_file": bpy.data.filepath, "rig": {"name": rig.name,
            "data_name": rig.data.name, "matrix_world": matrix(rig.matrix_world),
            "custom_properties": props(rig), "bones": bones,
            "drivers": driver_data(rig), "collections": [c.name for c in rig.users_collection]},
            "objects": object_data, "materials": list(mats.values()),
            "images": [image_info(i) for i in bpy.data.images],
            "shape_keys": shapes, "actions": actions,
            "attachment_candidates": [b.name for b in rig.data.bones
                if any(x in b.name.lower() for x in ("hand", "wrist", "arm", "item", "weapon", "attach", "socket", "prop", "root", "master", "head"))]}

class LECX_OT_export_rig_metadata(bpy.types.Operator):
    bl_idname = "lecx.export_rig_metadata"
    bl_label = "Export Complete Lecx Rig Metadata"
    bl_options = {"REGISTER"}

    filepath: bpy.props.StringProperty(subtype="FILE_PATH", default="//lecx_rig_full.json")

    def invoke(self, context, event):
        if not bpy.data.filepath:
            self.report({"ERROR"}, "Save the blend file first.")
            return {"CANCELLED"}
        self.filepath = bpy.path.abspath("//lecx_rig_full.json")
        context.window_manager.fileselect_add(self)
        return {"RUNNING_MODAL"}

    def execute(self, context):
        try:
            result = inspect(context)
            with open(self.filepath, "w", encoding="utf-8") as f:
                json.dump(result, f, ensure_ascii=False, indent=2, allow_nan=False)
            self.report({"INFO"}, "Lecx metadata exported: " + self.filepath)
            return {"FINISHED"}
        except Exception as exc:
            traceback.print_exc()
            self.report({"ERROR"}, str(exc))
            return {"CANCELLED"}

def menu(self, context):
    self.layout.operator(LECX_OT_export_rig_metadata.bl_idname)

def register():
    bpy.utils.register_class(LECX_OT_export_rig_metadata)
    bpy.types.VIEW3D_MT_object.append(menu)

def unregister():
    bpy.types.VIEW3D_MT_object.remove(menu)
    bpy.utils.unregister_class(LECX_OT_export_rig_metadata)

if __name__ == "__main__":
    register()
