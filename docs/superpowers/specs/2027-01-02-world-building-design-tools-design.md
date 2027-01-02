# World Building and Design Tools — Design

## Intent
Make Minecraft AI Studio's construction and modeling tools practical for editing worlds directly, rather than limiting users to generating a world and applying a few batch operations. The work serves creators who build Minecraft-style environments and custom 3D props in the existing Three.js editor.

## Goals
- Add direct voxel editing for generated and imported Sponge schematic worlds inside the 3D viewport.
- Provide block selection, place, erase, sample, straight-line placement, and cuboid fill tools with an explicit block palette.
- Make voxel edits, terrain sculpting, and detail scattering undoable and redoable through the existing CommandBus.
- Add useful primitive and architectural modeling presets to the existing quick modeler, keeping the current face-edit and export tools.
- Keep scene hierarchy, registry, viewport, inspector, and status feedback synchronized after edits.
- Validate coordinates, brush dimensions, block counts, and supported block identifiers before changing a world.

## Non-goals
- Full Minecraft survival/game simulation, physics, redstone logic, or multiplayer.
- A full Blender replacement or arbitrary topology sculpting.
- Converting arbitrary imported OBJ worlds into editable Minecraft block palettes.
- Replacing the existing AI world generator or extension platform.

## Approaches
1. **Edit the rendered scene object-by-object.** This is responsive for isolated meshes but fragile for large InstancedMesh worlds and makes undo snapshots difficult.
2. **Use an immutable voxel-data editing layer and rebuild the preview.** This matches the existing voxel collection and preview pipeline, is easy to validate and test, and makes reliable undo/redo straightforward. Rebuild cost is acceptable for the current 32,000-block tool limit.
3. **Introduce a new voxel engine and chunk database.** This would scale further but is a much larger architectural migration and unnecessary for this iteration.

**Chosen approach:** option 2 for voxel worlds, integrated with the existing CommandBus; extend the existing SimpleModeler for 3D prop design rather than introducing another modeling dependency.

## User experience
A new Build & Design section appears beside the existing world creator controls. For voxel worlds, the user chooses a block and a tool (place, erase, sample, line, or box), then clicks in the viewport. Placement snaps to block coordinates and uses the hit face to place adjacent to the selected block. Line and box tools use two clicks to define endpoints and preview the pending operation in the status area. Escape cancels a pending two-point operation. Edits are undoable and update the generated-world preview and outliner.

The modeling panel adds common primitives and Minecraft-oriented architectural presets (stairs, wall, roof, arch, and pillar) with size and material controls. Models remain drafts until saved into the scene, and existing OBJ/GLB export remains available.

## Constraints and implementation decisions
- Use the project's existing Three.js 0.170, Vite, DOM UI patterns, and CommandBus; add no dependency.
- Work only on final/integrated-studio; do not change main.
- Voxel operations are pure functions over block records {asset, position} and must not mutate input arrays.
- Supported block identifiers must be checked against the existing schematic allow-list before preview generation/export.
- Use integer grid coordinates and a maximum of 32,000 blocks for interactive edit operations.
- Undo/redo must restore both voxel data and the matching rendered group, preserving the prior generated-world reference when possible.
- Pointer editing is enabled only when a supported voxel world is active; it must not intercept gizmo drags or normal object selection.
- The two-click tools must cancel cleanly and must not leave partial edits after invalid input or a failed preview rebuild.
- Keep all user-facing labels in Arabic where the existing UI uses Arabic; retain concise English technical names only where already conventional in the application.

## Acceptance criteria
- Users can place, erase, sample, line-build, and cuboid-fill blocks in generated or imported Sponge schematic worlds directly from the viewport.
- Every operation validates inputs, is undoable/redoable, and leaves scene/registry/outliner state consistent.
- Terrain sculpt and detail scatter are undoable and redoable.
- The modeler can create the added primitive and architectural presets, edit their size/material, save them into the scene, and export OBJ/GLB.
- Automated tests cover normal operations, boundary/invalid inputs, overlapping edits, deterministic operations, undo/redo, and safe cancellation.
- JavaScript tests and frontend build pass; browser smoke tests cover the new controls and at least one real viewport interaction.
