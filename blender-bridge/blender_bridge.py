import bpy
import json
import os
import sys
from mathutils import Matrix

def arguments():
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if len(args) != 3:
        raise ValueError("Usage: blender -b source.blend --python blender_bridge.py -- source.blend out.glb out.rig.json")
    return [os.path.abspath(p) for p in args]

def matrix(m):
    return [list(row) for row in m]

def export(source, glb, rig_path):
    if not source.lower().endswith(".blend"):
        raise ValueError("Expected blend file")
    bpy.ops.wm.open_mainfile(filepath=source)
    if bpy.app.version[:2] != (2, 83):
        raise RuntimeError("Blender 2.83 required")
    rig = {"version": 1, "armatures": [], "meshes": []}
    for obj in bpy.context.scene.objects:
        if obj.type == "ARMATURE":
            bones = []
            for b in obj.data.bones:
                pb = obj.pose.bones.get(b.name)
                constraints = []
                if pb:
                    for c in pb.constraints:
                        if c.type == "IK":
                            constraints.append({"type": "IK", "target": c.target.name if c.target else None, "subtarget": c.subtarget, "chain_count": c.chain_count})
                bones.append({"name": b.name, "parent": b.parent.name if b.parent else None, "matrix_local": matrix(b.matrix_local), "constraints": constraints})
            rig["armatures"].append({"name": obj.name, "matrix_world": matrix(obj.matrix_world), "bones": bones})
        elif obj.type == "MESH":
            rig["meshes"].append({"name": obj.name, "matrix_world": matrix(obj.matrix_world), "armatures": [m.object.name for m in obj.modifiers if m.type == "ARMATURE" and m.object]})
    for p in (glb, rig_path):
        os.makedirs(os.path.dirname(p), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=glb, export_format="GLB", export_animations=True, export_apply=False, export_lights=False)
    with open(rig_path, "w", encoding="utf-8") as f:
        json.dump(rig, f, ensure_ascii=False, separators=(",", ":"))

if __name__ == "__main__":
    export(*arguments())
