import bpy
import json
import os
import sys
import zipfile
import tempfile
from mathutils import Matrix, Euler, Vector

def import_scene(path):
    if bpy.app.version[:2] != (2, 83):
        raise RuntimeError("Blender 2.83 required")
    with zipfile.ZipFile(path) as archive:
        if "scene.json" not in archive.namelist():
            raise ValueError("Missing scene.json")
        with archive.open("scene.json") as f:
            manifest = json.load(f)
        if manifest.get("version") != 1:
            raise ValueError("Unsupported scene version")
        scene = bpy.context.scene
        scene.render.fps = int(manifest["fps"])
        with tempfile.TemporaryDirectory() as temp:
            for model in manifest.get("models", []):
                member = model["path"]
                if not member.startswith("models/") or not member.endswith(".glb") or ".." in member or member not in archive.namelist():
                    raise ValueError("Invalid model path")
                if archive.getinfo(member).file_size > 256 * 1024 * 1024:
                    raise ValueError("Model too large")
                dest = os.path.join(temp, os.path.basename(member))
                with archive.open(member) as src, open(dest, "wb") as out:
                    out.write(src.read())
                bpy.ops.import_scene.gltf(filepath=dest)
        for item in manifest.get("objects", []):
            if item["type"] not in {"DirectionalLight", "PointLight", "SpotLight", "AmbientLight", "HemisphereLight"}:
                continue
            light = bpy.data.lights.new(item.get("name") or "Light", "SUN" if item["type"] == "DirectionalLight" else "SPOT" if item["type"] == "SpotLight" else "POINT")
            light.color = tuple(((item["color"] >> shift) & 255) / 255 for shift in (16, 8, 0))
            light.energy = item.get("intensity", 1) * 100
            obj = bpy.data.objects.new(item.get("name") or "Light", light)
            scene.collection.objects.link(obj)
            values = item["matrix"]
            obj.matrix_world = Matrix([values[i:i+4] for i in range(0,16,4)]).transposed()
        camera_data = bpy.data.cameras.new("MCStudioCamera")
        camera = bpy.data.objects.new("MCStudioCamera", camera_data)
        scene.collection.objects.link(camera)
        scene.camera = camera
        camera.location = manifest["camera"]["position"]
        camera.rotation_euler = Euler(manifest["camera"]["rotation"], "XYZ")
        motion = manifest.get("motion") or {}
        for track in motion.get("bones", []):
            name = track["id"]
            for obj in scene.objects:
                if obj.type != "ARMATURE" or name not in obj.pose.bones:
                    continue
                bone = obj.pose.bones[name]
                for key in track["keys"]:
                    bone.location = key["position"]
                    bone.rotation_mode = "XYZ"
                    bone.rotation_euler = [v * 3.141592653589793 / 180 for v in key["rotation"]]
                    bone.keyframe_insert(data_path="location", frame=key["frame"])
                    bone.keyframe_insert(data_path="rotation_euler", frame=key["frame"])
        for key in (motion.get("camera") or {}).get("keys", []):
            camera.location = key["position"]
            camera.rotation_euler = [v * 3.141592653589793 / 180 for v in key["rotation"]]
            camera.keyframe_insert(data_path="location", frame=key["frame"])
            camera.keyframe_insert(data_path="rotation_euler", frame=key["frame"])
        scene.frame_end = int(motion.get("durationFrames", scene.frame_end))
    return scene

if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    if len(args) != 1:
        raise ValueError("Pass one .mcscene path after --")
    import_scene(os.path.abspath(args[0]))
