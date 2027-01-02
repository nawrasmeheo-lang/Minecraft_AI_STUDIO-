"""Example Python extension entry point for Minecraft AI Studio.

Copy this file to the app-data directory:
  addons/python_example/main.py

Input: one JSON object in argv[1].
Output: one JSON object on stdout.
"""
import json
import sys

def main(payload):
    action = payload.get("action", "register")
    if action == "register":
        return {
            "ui": [{
                "id": "python_add_cube",
                "label": "إضافة مكعب من Python",
                "description": "ينشئ مكعباً عبر إضافة Python",
                "action": "add_cube"
            }],
            "aiProvider": True,
            "assetProvider": True
        }
    if action == "add_cube":
        return {
            "scene": [{
                "op": "add_box",
                "name": "Python Extension Cube",
                "size": [1, 1, 1],
                "position": [0, 0.5, 0],
                "color": 0x55aaff
            }]
        }
    if action == "generate":
        rig = payload.get("rig", [])
        fps = int(payload.get("fps", 24))
        bones = []
        for bone in rig:
            bones.append({
                "id": bone["id"],
                "keys": [
                    {"frame": 0, "position": [0, 0, 0], "rotation": [0, 0, 0]},
                    {"frame": fps, "position": [0, 0.1, 0], "rotation": [0, 0, 0]}
                ]
            })
        return {"fps": fps, "durationFrames": fps, "bones": bones}
    if action == "search_assets":
        query = str(payload.get("query", "")).lower()
        items = [{"id": "python-demo-cube", "name": "Python Demo Cube", "kind": "block"}]
        return {"items": [item for item in items if query in item["name"].lower() or not query]}
    if action == "unregister":
        return {"ok": True}
    return {"ok": False, "error": f"Unsupported action: {action}"}

if __name__ == "__main__":
    request = json.loads(sys.argv[1])
    print(json.dumps(main(request), ensure_ascii=False))
