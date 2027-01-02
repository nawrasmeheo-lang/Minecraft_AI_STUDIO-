# Assets and Library Repair Implementation Plan

> For agentic workers: use the existing repository branch and complete the work in two delivery batches. Steps use checkbox syntax for tracking.

Goal: Repair resource loading and finish the in-app asset library without breaking existing projects.

Architecture: Keep AssetLibrary as the ZIP/catalog/texture owner and AssetWorkbench as the UI and scene integration layer. Fix their lifecycle boundaries, then finish catalog presentation and verify the full asset path.

Tech Stack: JavaScript ES modules, Three.js, JSZip, Node test runner, Vite, Playwright.

Spec: docs/superpowers/specs/2027-01-02-assets-library-design.md

## Global Constraints
- Keep existing APIs compatible.
- Per-archive limit: 128 MiB; expanded limit: 512 MiB; entry limit: 20,000.
- First archive wins on duplicate resource paths.
- Keep all changes on final/integrated-studio; do not modify main.

## Review Focus
- A ZIP entry using a Windows separator or drive prefix must be rejected.
- A model request completing after the active library changes must not populate the new workbench.
- A motion or accessory request completing after a model change must not attach stale data.
- A user-selected pack must not be replaced by the slower bundled fallback.
- Disposing the workbench while previews are pending must not leak or resurrect GPU resources.

---

## Batch 1 — Safe loading and lifecycle

Files:
- Modify: src/core/AssetLibrary.js
- Modify: src/core/AssetWorkbench.js
- Modify: tests/resource-pack.test.mjs
- Create: tests/asset-workbench-regressions.test.mjs
- Modify: .github/workflows/extension-platform.yml

- [ ] Add archive path validation and regression tests for traversal, backslashes, drive paths, and harmless dotted filenames.
- [ ] Invalidate model/motion/accessory request generations whenever the model or library changes.
- [ ] Capture the library and selected model identity before async work; discard stale results.
- [ ] Give explicit user imports precedence over bundled fallback initialization.
- [ ] Dispose workbench-owned cloned texture resources and prevent pending work after teardown.
- [ ] Run targeted asset tests, frontend build, and browser smoke tests through CI.

## Batch 2 — Finished library experience

Files:
- Modify: src/core/AssetWorkbench.js
- Modify: src/studio.js
- Modify: src/styles.css
- Modify: tests/asset-workbench-regressions.test.mjs
- Modify: tests/studio-interface.test.mjs
- Create: docs/ASSETS_AND_LIBRARY.md
- Modify: .github/workflows/extension-platform.yml

- [ ] Expose the selected asset preview and catalog diagnostics in the assets panel.
- [ ] Keep texture thumbnails bounded to 88×88 and ignore stale thumbnail completions.
- [ ] Keep selected catalog cards synchronized with dropdown changes and tab/search updates.
- [ ] Ensure imported blocks, characters, and textures are applied to the active scene with clear failure status.
- [ ] Document import, merge precedence, search, preview, drag-and-drop, and lifecycle behavior.
- [ ] Run targeted tests, the full project suite, frontend build, and Playwright smoke tests; report pre-existing failures separately.
