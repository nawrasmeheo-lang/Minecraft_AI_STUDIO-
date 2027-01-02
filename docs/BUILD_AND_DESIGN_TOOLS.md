# Build and Design Tools

## Direct voxel construction

The Build & Design panel edits generated worlds and imported Sponge .schem worlds directly in the viewport. It does not convert arbitrary OBJ imports into voxel data.

1. Generate a world or import a Sponge schematic.
2. Open **أدوات البناء والتصميم بالبلوكات**.
3. Choose a block from the supported Minecraft palette.
4. Choose a tool:
   - **وضع بلوك:** click a block face to place the chosen block in the adjacent grid cell.
   - **إزالة:** click a block to remove it.
   - **التقاط النوع:** click a block to set the palette to its block type.
   - **خط مستقيم:** click two block faces to fill the inclusive 3D line between the adjacent cells.
   - **ملء صندوق:** click two block faces to fill the inclusive cuboid between the adjacent cells.
5. Press Escape or use **إلغاء العملية الحالية** to cancel a pending line or cuboid.

All voxel operations use integer grid coordinates and a 32,000-block interactive limit. Invalid assets, invalid coordinates, and operations exceeding the limit are rejected before the rendered world is replaced.

## Undo and redo

Block placement, removal, line and cuboid building, terrain sculpting, and detail scattering run through the project CommandBus. Use Ctrl+Z / Cmd+Z to undo and Ctrl+Shift+Z / Cmd+Shift+Z to redo. Each edit rebuilds the voxel preview from an immutable block snapshot; the existing world remains in place if preview construction fails.

## Modeling presets

Open **نمذجة سريعة** to add a draft prop. Existing table, stall, bench, crate, and box presets remain. New presets include:

- Sphere and cylinder
- Stairs
- Wall with a doorway opening
- Gabled roof
- Arch
- Pillar with base and cap

Set width, height, and depth from 0.1 to 64 units, choose a material color, and add the preset to the draft. Save the draft to the scene when ready. Existing face editing, welding, bevel, subdivision, mirror, and OBJ / GLB export controls remain available.

## Supported scope

- Direct viewport voxel editing: generated and imported Sponge schematic worlds.
- Mesh prop design: the existing quick modeler and its draft workflow.
- Arbitrary imported OBJ worlds remain editable as ordinary Three.js scene objects, not as Minecraft blocks.
- No runtime package is added for these tools.

## تحسينات التحريك والتفاعل

- اسحب مسطرة خط الزمن للتنقل المباشر بين الإطارات، ويمكن تشغيلها بلوحة المفاتيح بأسهم الاتجاه وHome/End.
- انتقل إلى المفتاح السابق أو التالي، مع الرجوع إلى خطوة إطار واحدة عند عدم وجود مفتاح مجاور.
- حدد بداية ونهاية نطاق التشغيل، أو امسح النطاق للعودة إلى كامل الحركة.
- أنماط التشغيل: تكرار النطاق، تشغيل مرة واحدة، أو ذهاب وإياب.
- اختصارات التشغيل: Space للتشغيل/الإيقاف المؤقت، والأسهم للتقدم إطاراً أو الرجوع إطاراً.
- يحافظ التشغيل على النطاق المختار، ولا يتجاوز نقاط البداية والنهاية.


## Layered animation and interaction runtime

The animation core now includes a deterministic layered-pose mixer in src/core/AnimationMixer.js. It supports normalized override blending against a rest pose, additive offsets for secondary motion, normalized quaternion blending, configurable crossfade easing, explicit state transitions, and frame-crossing event tracks that re-arm when the playhead scrubs backwards. Callers provide explicit pose maps and event frames; the runtime does not guess rig names or hierarchy.


### Using layered animation in the live studio

The studio applies `userData.animationLayers` during every frame evaluation. Integrations can call `window.__mcStudioAnimation.setLayers(object, layers)` with layer records shaped as `{ id, mode: 'override' | 'additive', weight, pose, keys }`. `pose` may contain `position`, `rotation` (degrees), `scale`, or `quaternion`; optional `keys` interpolate those fields over frame time. `setLayerWeight` crossfades a named layer, `setEvents` registers frame-crossing events (dispatched as `animation-event` on the object and `mcstudio-animation-event` on `window`), and `clear` restores the captured rest pose. The same runtime is evaluated by the existing timeline playhead and transport controls.
