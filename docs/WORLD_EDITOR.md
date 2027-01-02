# 3D World Editor

The world editor uses one Three.js scene and the existing project command bus. Scene-object changes are undoable and are reflected in the viewport, inspector, and outliner.

## Viewport controls

- **Move / Rotate / Scale:** use the transform shelf or the W / E / R keys.
- **Frame selected:** press F.
- **Frame all:** use the viewport toolbar.
- **Grid and axes:** toggle them from the viewport toolbar.
- **Isolate selected:** temporarily hide the rest of the scene, then restore it.
- **Camera views:** perspective, front, side, and top.
- **Quality:** choose performance, balanced, or detail rendering.

## Scene-object editing

- **Duplicate:** select an object and press Ctrl+D (Cmd+D on macOS). The duplicate is inserted beside the original and receives independent geometry and materials.
- **Delete:** select an object and press Delete or Backspace.
- **Undo / redo:** Ctrl+Z and Ctrl+Shift+Z (Cmd equivalents on macOS), or use the toolbar buttons.
- **Lock transforms:** use the lock button to prevent the selected object from being moved, rotated, or scaled.
- **Navigate hierarchy:** use the Parent and Child buttons or the [ and ] keys.
- **Deselect:** press Escape or use the deselect button.

Keyboard shortcuts are ignored while typing in input, textarea, select, or content-editable controls. The world root cannot be duplicated or deleted.

## Editing and modeling

The editor also provides direct voxel placement, erasing, sampling, line building and cuboid fill for generated or imported Sponge schematic worlds. Terrain sculpt and detail scattering are undoable. The quick modeler includes adjustable primitives and architectural presets, face operations, geometry subdivision, lighting creation, asset import, and OBJ / GLB export.

## Undo behavior

Duplicate, delete, transform-lock, and transform changes are routed through the project command bus. Deleting a hierarchy unregisters only that subtree; undo restores the same objects and their original sibling position. Duplicate creates fresh object IDs and registers the entire cloned hierarchy.
