# Assets and Library Repair — Design

## Intent
Make resource-pack and asset-library use dependable: imported packs must be safe to load, stale asynchronous previews must never overwrite a newer library, and the catalog must remain usable while users search, preview, and add assets to a scene.

## Goals
- Validate ZIP entry paths consistently, including Windows-style separators and drive paths.
- Prevent asynchronous model, motion, and accessory loads from an older pack from mutating the current workbench.
- Ensure an explicit user-selected pack wins over the bundled fallback.
- Dispose workbench-owned GPU resources and invalidate pending work on teardown.
- Make asset previews, catalog status, and import conflicts visible and useful.
- Verify library behavior with regression tests and CI.

## Non-goals
- Replacing Three.js, JSZip, or the existing Mine-imator asset format.
- Changing the AI, animation, or extension architecture.
- Changing the main branch or migrating existing projects.

## Approaches
1. Narrow repair of the existing AssetLibrary/AssetWorkbench (chosen): preserves current APIs and UI while fixing path validation, stale async work, and resource ownership. Lowest migration risk.
2. Replace the library with a new asset service: enables a larger redesign but would duplicate current catalog, texture, and import behavior and risks breaking scene integrations.
3. Move all asset handling into the Rust backend: improves filesystem access but does not solve browser ZIP imports and requires a cross-layer migration.

## Constraints
- Continue using JSZip and Three.js already in the project.
- Keep existing AssetLibrary and mountAssetWorkbench public APIs compatible.
- Keep existing limits: 128 MiB per archive, 512 MiB expanded data, and 20,000 entries.
- Preserve first-archive-wins behavior for conflicting paths.
- All changes stay on final/integrated-studio; main remains untouched.

## Two delivery batches
- Batch 1: archive safety, async-load race fixes, resource ownership, and regression tests.
- Batch 2: visible and usable library previews/catalog states, final UI integration, documentation, and CI verification.
