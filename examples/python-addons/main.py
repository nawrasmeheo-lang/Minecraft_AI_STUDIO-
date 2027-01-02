"""Example one-shot Python add-on entry point for Minecraft AI Studio.

Copy this file to the app-data directory:
  addons/python_example/main.py

The host passes a single JSON object as argv[1]. Print one JSON object to stdout.
"""
import json
import sys

def main(payload):
    action = payload.get("action", "inspect")
    if action == "inspect":
        return {
            "ok": True,
            "runtime": "python",
            "received": payload,
            "message": "Python extension runtime is available."
        }
    return {"ok": False, "error": f"Unsupported action: {action}"}

if __name__ == "__main__":
    request = json.loads(sys.argv[1])
    print(json.dumps(main(request), ensure_ascii=False))
