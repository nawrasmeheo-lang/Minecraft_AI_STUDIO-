# World Building and Design Tools Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver direct, undoable Minecraft-style voxel construction tools and richer 3D prop-design presets inside the existing editor.

**Architecture:** Keep voxel edits as immutable block-data operations in a focused core module. The studio adapts those results to the existing Three.js InstancedMesh preview and CommandBus, while the existing SimpleModeler gains reusable architectural presets without a new dependency.

**Tech Stack:** JavaScript ES modules, Three.js 0.170, Vite, Node built-in test runner, Playwright.

**Spec:** docs/superpowers/specs/2027-01-02-world-building-design-tools-design.md

## Global Constraints

- Work only on final/integrated-studio; do not change main.
- Add no runtime dependencies.
- Interactive voxel edits are limited to 32,000 blocks and integer XYZ coordinates.
- Pure voxel operations do not mutate input data.
- Preview replacement must build successfully before replacing the current world.
- Only generated and Sponge schematic voxel worlds are editable by the new viewport tools.
- Preserve existing modeling, AI world generation, import/export, and extension behavior.

## Review Focus

- **Invalid or duplicate coordinates:** reject malformed data and ensure one block per integer cell; test in Task 1.
- **World-size overflow:** reject edits above 32,000 blocks without changing source data; test in Task 1.
- **Diagonal and negative-coordinate lines/boxes:** include both endpoints and produce deterministic results; test in Task 1.
- **Preview rebuild failure:** preserve the previous world and undo/redo state; test in Task 2.
- **Pointer conflicts and cancelled two-click tools:** do not edit during gizmo interaction, and Escape clears pending endpoints; test in Task 2.

---

### Task 1: Pure voxel construction operations

**Files:**
- Create: src/core/VoxelBuildTools.js
- Create: tests/voxel-build-tools.test.js
- Modify: none

**Interfaces:**
- Produces: `sampleVoxelBlock(blocks, position) -> asset | null`.
- Produces: `applyVoxelBuildTool(blocks, { tool, from, to, asset, maxBlocks = 32000 }) -> new block array`.
- Supported tools: `place`, `erase`, `line`, `box`.
- Position inputs are finite XYZ arrays rounded to integer grid cells. Supported assets are checked against the schematic block allow-list. The input is never mutated.

- [ ] **Step 1: Write failing tests** for place/replace, erase, sample, inclusive 3D line, inclusive cuboid fill, negative coordinates, endpoint order, duplicate input cells, unsupported assets, malformed positions, and max-block overflow.
- [ ] **Step 2: Run** `node --test tests/voxel-build-tools.test.js`; confirm the new exports are missing.
- [ ] **Step 3: Implement** the pure operations in src/core/VoxelBuildTools.js. Use integer 3D Bresenham stepping for lines; use inclusive nested integer bounds for boxes; deduplicate by XYZ key.
- [ ] **Step 4: Run** `node --test tests/voxel-build-tools.test.js`; all cases pass.
- [ ] **Step 5: Commit** as `feat: add validated voxel construction operations`.

### Task 2: Direct viewport building and undoable world edits

**Files:**
- Modify: src/studio.js
- Modify: src/core/Workspace.js only if a shared pointer/keyboard lifecycle hook is needed
- Create: tests/voxel-world-editor.test.mjs
- Modify: tests/e2e/extension-manager.spec.js or create tests/e2e/world-builder.spec.js
- Modify: src/styles.css

**Interfaces:**
- Consumes: Task 1 exports.
- Studio helper: `replaceGeneratedWorldBlocks(nextBlocks, label)` builds a replacement preview before swapping it into root and updates generatedWorld, tree, frame, and draw.
- Studio helper: `executeVoxelEdit(nextBlocks, label)` captures before/after data and submits a CommandBus command whose execute/undo rebuild the corresponding preview.
- Viewport tools: active tool, selected block asset, and optional pending first endpoint are local editor state.

- [ ] **Step 1: Write failing integration tests** asserting the tool palette and modes exist, click handlers route through applyVoxelBuildTool, world edits execute via CommandBus, and pending line/box state clears on Escape.
- [ ] **Step 2: Run** `node --test tests/voxel-world-editor.test.mjs`; confirm missing UI and wiring assertions.
- [ ] **Step 3: Add** an Arabic Build & Design panel with block palette and Place / Erase / Sample / Line / Box controls, plus a concise status output.
- [ ] **Step 4: Implement** viewport raycasting against generatedWorld InstancedMesh objects. Place on the adjacent face cell; erase the hit cell; sample its block asset. Line and box use two clicks; Escape cancels.
- [ ] **Step 5: Implement** atomic preview replacement and CommandBus undo/redo. Build the next preview first; only then replace the current group. Dispose the replaced group after it is no longer needed by the command, or rebuild snapshots on undo/redo so history does not retain GPU resources.
- [ ] **Step 6: Verify** no edits occur when there is no voxel world, when the click is not on a block, or while a transform drag is active.
- [ ] **Step 7: Add** Playwright coverage for visible controls, selecting a tool, and safe cancel of a pending two-point operation.
- [ ] **Step 8: Run** `node --test tests/voxel-world-editor.test.mjs` and `npx playwright test tests/e2e/world-builder.spec.js`.
- [ ] **Step 9: Commit** as `feat: add direct viewport voxel building tools`.

### Task 3: Undoable terrain and detail design operations

**Files:**
- Modify: src/studio.js
- Modify: tests/voxel-world-editor.test.mjs
- Modify: tests/world-sculptor.test.js

**Interfaces:**
- Consumes: Task 1 voxel operation validation and Task 2 `executeVoxelEdit`.
- Terrain sculpt and scatter handlers compute immutable next block arrays, then call `executeVoxelEdit(nextBlocks, label)`.

- [ ] **Step 1: Add failing tests** for undo/redo of terrain sculpt and scatter, asserting both block content and rendered-world replacement are restored.
- [ ] **Step 2: Run** the targeted test file and confirm the current direct replacement handlers do not satisfy undo.
- [ ] **Step 3: Route** terrain sculpt and scatter through executeVoxelEdit; keep AI-generated initial world creation as a new-world operation.
- [ ] **Step 4: Run** `node --test tests/world-sculptor.test.js tests/voxel-world-editor.test.mjs`.
- [ ] **Step 5: Commit** as `feat: make terrain design operations undoable`.

### Task 4: Expanded 3D prop-design presets

**Files:**
- Modify: src/core/SimpleModeler.js
- Create: src/core/ModelPresets.js
- Create: tests/model-presets.test.js
- Modify: tests/studio-interface.test.mjs
- Modify: src/styles.css

**Interfaces:**
- Produces: `createModelPreset(THREE, preset, { width = 2, height = 2, depth = 2, color = '#90734c' }) -> THREE.Group`.
- Presets: `cube`, `sphere`, `cylinder`, `stairs`, `wall`, `roof`, `arch`, `pillar`.
- Presets return named groups with owned geometry and material resources; dimensions must be finite and within 0.1–64 units.

- [ ] **Step 1: Write failing tests** for every preset, dimensions, material color, invalid values, and independent geometry/material ownership.
- [ ] **Step 2: Run** `node --test tests/model-presets.test.js`; confirm the export is missing.
- [ ] **Step 3: Implement** the preset factory in src/core/ModelPresets.js with Three.js primitives and composed box meshes.
- [ ] **Step 4: Integrate** preset selection and width/height/depth controls in SimpleModeler. Adding a preset appends it to the current draft; save and undo behavior remain unchanged.
- [ ] **Step 5: Add** UI assertions for all preset choices and numeric dimension controls.
- [ ] **Step 6: Run** `node --test tests/model-presets.test.js tests/studio-interface.test.mjs`.
- [ ] **Step 7: Commit** as `feat: expand 3d modeling and architecture presets`.

### Task 5: Final integration and verification

**Files:**
- Modify: docs/WORLD_EDITOR.md
- Create: docs/BUILD_AND_DESIGN_TOOLS.md
- Modify: relevant Playwright tests if needed

- [ ] **Step 1: Document** block tools, click workflow, two-point tools, undo/redo, modeling presets, limits, and supported world types.
- [ ] **Step 2: Run** `npm test`.
- [ ] **Step 3: Run** `npm run build`.
- [ ] **Step 4: Run** `npx playwright test` and inspect screenshots/traces for the new panel and viewport interaction.
- [ ] **Step 5: Review** changes for GPU resource leaks, scene registry drift, pointer conflicts, and regressions to AI world generation and schematic import/export.
- [ ] **Step 6: Commit** as `docs: document build and design tools` and report the exact CI state without claiming pending checks passed.
