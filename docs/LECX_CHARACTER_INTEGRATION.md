# Lecx character and animation integration

## Batch 1 — adapter correction

The Blender driver adapter now parses Blender data paths in their actual form
(for example, `pose.bones["Head"].location` and `["jaw"]`). Before this
correction, the escaped regular expressions could reject valid paths and
property targets. Supported driver destinations remain limited to bone
`location` and `scale`, and supported variables remain single custom-property
inputs evaluated by the restricted expression evaluator.

## Batch 2 — regression coverage

A focused regression test builds a minimal Lecx-compatible rig fixture and
checks exact bone/socket resolution, custom-property driver evaluation,
Blender-to-Three axis conversion, and graceful reporting of unsupported driver
destinations.

## Compatibility boundary

This verifies adapter logic against synthetic rig data only. It does not prove
that the bundled `Lecx 2.8.blend` opens in Blender, that all 138 bones and
constraints are present at runtime, or that every facial control, shape key,
material, and original action is faithfully reproduced. Those require a
Blender runtime inspection/export and visual comparison before claiming full
Lecx compatibility.
