# 3D World Editor — Two-Batch Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Complete the core 3D world editing workflow in the existing Three.js viewport without replacing working editor systems.

**Architecture:** Extend the existing workspace and command bus. Scene mutations must be reversible and preserve object identity, parent order, and registry membership. Keep the current Three.js scene, TransformControls, outliner, and inspector as the single source of truth.

**Tech Stack:** Vite, vanilla JavaScript ES modules, Three.js 0.170, Node.js built-in test runner.

**Spec:** Existing project conventions and this two-batch plan.

## Global Constraints
- Work only on `final/integrated-studio`; do not modify `main`.
- Preserve existing transform, camera, animation, asset, and extension behavior.
- Route destructive scene mutations through `CommandBus` so undo/redo remains reliable.
- Do not add dependencies.
- Keep user-facing editor labels in Arabic, matching the current UI.

## Review Focus
- Deleting a parent must unregister only its own subtree and undo must restore the same objects.
- Duplicating a nested object must create unique UUIDs and register every cloned descendant.
- Undo/redo must preserve the original parent and sibling order.
- Keyboard shortcuts must not fire while typing in inputs, textareas, selects, or editable elements.
- Scene root, helpers, and non-editable objects must not be destructively changed by object commands.

---

## Batch 1 — Core scene editing

### Task 1: Reversible scene object commands

**Files:**
- Create: `src/core/SceneEditingTools.js`
- Test: `tests/scene-editing-tools.test.js`

**Interfaces:**
- Export `createSceneEditingCommands({root, registry})`.
- Return `duplicate(object, {offset = [1, 0, 0]} )` and `remove(object)` command factories.
- Duplicate clones the selected subtree, clones mesh materials to avoid shared material edits, assigns fresh UUIDs, offsets the cloned root, and registers descendants.
- Remove rejects the world root and detached objects; undo restores the same object at its original parent and sibling index.

- [ ] Write failing tests for duplicate/undo/redo, recursive registry handling, deletion/undo ordering, and protected-root rejection.
- [ ] Run the focused test and verify expected failures.
- [ ] Implement the minimal command factories.
- [ ] Run focused and full Node test suites.

### Task 2: Integrate object actions into the viewport

**Files:**
- Modify: `src/core/Workspace.js`
- Modify: `src/studio.js`
- Modify: `src/studio-ui.css`
- Test: `tests/studio-interface.test.mjs`

**Interfaces:**
- Add duplicate and delete actions to the viewport tool shelf.
- Add keyboard shortcuts Ctrl/Cmd+D and Delete/Backspace, ignoring editable controls.
- Select the duplicate after creation; clear selection after deletion.
- Keep all actions on the existing command bus and refresh inspector/outliner after changes.
- Do not hijack delete while TransformControls is dragging.

- [ ] Add interface regression tests.
- [ ] Verify test failures.
- [ ] Integrate commands and UI.
- [ ] Run all Node tests and Vite production build.

## Batch 2 — Editor completion and interaction polish

### Task 3: Safe scene interaction and selection controls

**Files:**
- Modify: `src/core/Workspace.js`
- Modify: `src/core/SceneOutliner.js`
- Modify: `src/studio.js`
- Modify: `src/studio-ui.css`
- Test: `tests/scene-editing-tools.test.js`
- Test: `tests/studio-interface.test.mjs`

**Scope:**
- Add explicit deselect and parent/child navigation actions where they can be wired without changing the transform model.
- Add lock/unlock for selected objects, preserving current transform-lock behavior.
- Make selection state, gizmo attachment, inspector state, and outliner highlighting stay synchronized after undo/redo, duplicate, delete, and project load.
- Ensure outliner actions are keyboard accessible and have Arabic accessible labels.

- [ ] Add regression tests for lock state and selection synchronization contracts.
- [ ] Verify expected failures.
- [ ] Implement the smallest compatible changes.
- [ ] Run full Node tests and production build.

### Task 4: Final verification

**Files:**
- Modify: `docs/ADDON_SYSTEM.md` only if editor/extension interaction contracts need clarification; otherwise no documentation changes.

- [ ] Run `npm test`.
- [ ] Run `npm run build`.
- [ ] Review the final diff for accidental unrelated changes.
- [ ] Confirm branch and commit SHAs; do not merge into `main`.

---

## Acceptance Criteria
- Duplicate creates an independent, selectable scene subtree and undo/redo restores it correctly.
- Delete removes only the selected subtree and undo restores it at the original sibling position.
- Keyboard shortcuts never trigger while the user is typing.
- Locked objects cannot be transformed with the gizmo.
- Outliner, inspector, and viewport selection remain synchronized.
- Existing tests and the production build pass, or any pre-existing failures are reported precisely.
