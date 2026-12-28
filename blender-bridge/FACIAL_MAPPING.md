# Facial performance bridge (non-destructive)

The story director emits normalized semantic tracks: blink, smile, mouthOpen, browRaise (0–1). The Blender importer does not guess control names, create shape keys, edit drivers, or modify the original Lecx rig/add-on. Map verified controls manually before production. Unmapped controls are skipped and reported in Blender stdout.

Set MC_FACE_MAPPING to an absolute path to your JSON mapping before launching Blender, or place face_mapping.json in the story bundle. The top-level keys are actor IDs. Object names refer to imported GLB objects, or omit object to target the imported actor root/armature. Bone and property names must already exist.

Example (illustrative names, NOT verified against Lecx):
```json
{
  "hero": {
    "blink": [{"type":"shape_key","object":"Head","key":"Blink"}],
    "smile": [{"type":"bone_property","bone":"Face_CTRL","property":"Smile","scale":1,"offset":0}],
    "mouthOpen": [{"type":"object_property","property":"MouthOpen","scale":1}]
  }
}
```

Shape-key values are clamped to their existing slider bounds. Custom properties use the mapped scale and offset. Keep a separate backup of the production .blend. The current story importer consumes generated GLBs, not the original Lecx .blend. To use Lecx, a future adapter must append/link the verified rig, preserve its hierarchy and drivers, and map body and face controls explicitly. Do not assume GLB node groups become Blender pose bones. Verify facial keys at frames 0, midpoint and end, and render a short Eevee preview before production.


## Automatic Lecx face bridge

When a story actor uses an explicit Lecx rig configuration, the importer first applies any supplied per-actor face mappings, then routes remaining semantic tracks to existing Lecx/ARKit shape keys. The bundled Lecx add-on may create its own non-destructive `MC_JawOpen`, `MC_Smile`, `MC_Blink`, and `MC_BrowUp` keys on clearly named mouth/eye/brow meshes. Existing ARKit keys such as `jawOpen`, `mouthSmileLeft`, `eyeBlinkLeft`, `mouthFunnel`, and `mouthPressLeft` are also recognized.

This path inserts shape-key value keyframes only. It does not rewrite the Lecx armature, constraints, drivers, or body rig. Missing controls are reported rather than guessed. Dialogue-generated mouth shapes are text-timed viseme approximations; accurate audio-synchronized lipsync still requires phoneme/viseme timestamps from an audio analysis or speech service.


## Automatic Lecx face bridge

When a story actor uses an explicit Lecx rig configuration, the importer first applies any supplied per-actor face mappings, then routes remaining semantic tracks to existing Lecx/ARKit shape keys. The bundled Lecx add-on may create its own non-destructive `MC_JawOpen`, `MC_Smile`, `MC_Blink`, and `MC_BrowUp` keys on clearly named mouth/eye/brow meshes. Existing ARKit keys such as `jawOpen`, `mouthSmileLeft`, `eyeBlinkLeft`, `mouthFunnel`, and `mouthPressLeft` are also recognized.

This path inserts shape-key value keyframes only. It does not rewrite the Lecx armature, constraints, drivers, or body rig. Missing controls are reported rather than guessed. Dialogue-generated mouth shapes are text-timed viseme approximations; accurate audio-synchronized lipsync still requires phoneme/viseme timestamps from an audio analysis or speech service.
