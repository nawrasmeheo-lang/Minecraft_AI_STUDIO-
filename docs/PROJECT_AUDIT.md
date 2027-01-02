# Minecraft AI Studio — Phase 1 Repository Audit

**Audit date:** 2027-01-02  
**Audited ref:** `main`  
**Audited commit:** `ccfa2606dc1dfca2d927a7d3746ffd645f73b7ac`  
**Development branch:** `codex/phase1-audit-stabilization`

## Executive summary

The repository is an early desktop application, not yet the complete professional studio described in the product brief. The current main branch contains 43 tracked tree entries and has a useful foundation: Vite, Three.js, Tauri 2/Rust, a Mine-imator-style model parser, Minecraft ZIP asset browsing, an AI motion director, story compilation, Blender scripts, and a bundled Lecx asset/add-on.

The source tree on `main` is materially smaller than the work present on the open release and feature branches. Those branches contain substantial editor modules and tests, but they are not part of the current main branch and must be reviewed and integrated deliberately. No open PR has been merged as part of this audit.

## Current architecture

- **Frontend:** Vanilla JavaScript ES modules, Vite 6, Three.js 0.170, JSZip.
- **Desktop shell:** Tauri 2 with Rust commands in `src-tauri/src/main.rs`.
- **Core modules:** `AIDirector.js`, `AssetLibrary.js`, `MimodelParser.js`, `StoryDirector.js`, `SceneExporter.js`, `AddonManager.js`.
- **3D bridge:** Blender Python scripts and bundled Lecx rig/add-on assets.
- **Build:** npm scripts and a Windows GitHub Actions workflow.
- **Tests on main:** no test suite or `test` npm script is present in the main branch package manifest.

## Existing capabilities found in source

1. Three.js viewport and a basic grid.
2. Import of JSON-based `.mimodel` data.
3. Browse a Minecraft resource ZIP and instantiate supported character/block model assets.
4. Basic procedural terrain preview.
5. AI-generated motion tracks through a configurable HTTPS endpoint.
6. Story planning and compilation to a ZIP bundle for Blender.
7. Basic timeline playback and scene tree.
8. Tauri commands for settings, Windows credential storage, asset scanning, and Blender background rendering.
9. Blender import/export helpers and a bundled Lecx Blender add-on.

These are source-level findings. They are not blanket claims that every feature has passed an end-to-end runtime test.

## Findings and risks

### Critical / high priority

- **No automated test suite on main:** `package.json` has no test script and there are no tracked tests in the main tree. Regressions are therefore difficult to detect.
- **Windows-only API-key storage:** non-Windows builds explicitly return an unsupported-storage error. Cross-platform secure storage is not implemented.
- **Filesystem boundary:** the Rust asset scan accepts an arbitrary folder string. It should be tied to a native directory picker or explicitly validated user-selected roots, with canonical-path checks and bounded work.
- **Render observability:** Blender stdout/stderr are discarded, so users cannot see useful diagnostics or progress. Child-process cleanup and output-path validation need tests.
- **Settings replacement:** current settings save removes the existing file before renaming the temporary file. A failed rename can lose the prior settings; use a safer atomic replacement strategy and recovery tests.
- **Blender compatibility:** scripts explicitly require Blender 2.83 in several paths. This is an old, narrow target and must be verified against the actual bundled rig before widening version claims.
- **Feature completeness:** the current UI is a compact workspace, not yet the full Dashboard / World / Character / Animation / Cinematic / Asset / AI / Render Studio workspace. Project persistence, undo/redo, real world editing, multi-scene sequencing, audio, and export queues are incomplete or absent on main.

### Medium priority

- Asset ZIP validation relies partly on JSZip internal metadata; archive entry count and decompressed size limits should be verified with adversarial archives.
- Character asset construction does not consistently validate every numeric field and texture/material reference before creating Three.js resources.
- The current timeline is a basic frame slider/track display, not a complete editable keyframe system.
- Blender render jobs have a queue limit but no progress stream, structured logs, persistent job state, or explicit app-shutdown cleanup.
- The UI lacks complete Arabic/English localization, RTL layout, resizable/reorderable panels, and keyboard-accessible editor workflows.
- The project has two root HTML entry candidates; Vite's configured root/entry must remain explicit to avoid building the wrong page.

## Existing work on other branches / pull requests

- The repository has several feature branches and three open draft pull requests.
- PR #1 contains a large proposed editor expansion, many new core modules, tests, and release/build workflow changes. It is not currently mergeable and its latest recorded test run failed.
- PR #2 adds story environment generation work.
- PR #3 adds dialogue-viseme/Lecx face integration.
- These are valuable review inputs, not proof of integrated functionality. They should be assessed for branch ancestry, conflicts, test quality, duplicated modules, and compatibility with the current main commit before selective integration.
- The latest observed PR #1 test run reported **273 passing / 1 failing**. The failing test is `Gemini fallback trims and deduplicates key and model identifiers`: it expects a string URL but receives a URL object. The run stops before later build/smoke checks.

## Prioritized implementation plan

### Phase 1 — Stabilization and integration gate
1. Preserve the current main branch and work only on a development branch.
2. Establish a repeatable Node test command and baseline tests for parsers, AI response validation, asset ZIP handling, and project formats.
3. Fix settings persistence and harden Rust filesystem/process boundaries.
4. Add structured Blender job diagnostics and deterministic cleanup.
5. Review PR #1–#3 and feature branches; selectively integrate only tested, non-duplicated work.
6. Add CI stages for JS tests, Python syntax, frontend build, and browser smoke tests. Add Windows Tauri build only when the runner prerequisites and icon assets are valid.

### Phase 2 — UI/UX foundation
Build the shared workspace shell, localization/RTL, resizable panels, command routing, selection/inspector, and project toolbar while preserving working modules.

### Phase 3 — Core editor and project model
Implement durable project format, autosave/recovery, undo/redo, world editing, outliner, asset indexing, and supported world import/export adapters.

### Phase 4 — Character and animation
Build robust character/rig adapters, editable timeline/keyframes, interpolation/graph tools, animation layers, and validated motion presets.

### Phase 5 — Cinematic and AI workflows
Add scene sequencing, camera/light/audio tracks, guarded AI tool execution, user confirmation for destructive edits, and reliable story export.

### Phase 6 — Integrations, render, and release
Verify Blender/Mine-imator/Lecx adapters with real fixtures; add render queue diagnostics, platform packaging, release notes, and upgrade/recovery tests.

## Acceptance tests

- **Build:** clean dependency install, JS syntax, Python compile, Vite production build, and Windows Tauri build.
- **Persistence:** create/save/open/save-as, autosave recovery, corrupted backup handling, and backward-compatible project migration.
- **Security:** traversal, symlink, oversized archive, malformed JSON, untrusted AI tool arguments, and arbitrary executable/path tests.
- **Editor:** import assets, select/edit transforms, add/remove blocks, undo/redo, and reload project.
- **Animation:** parse rig, add/edit/delete keys, scrub/play, and preserve existing project animation.
- **AI:** schema validation, cancellation, timeout, rate limit, prompt bounds, and destructive-operation confirmation.
- **Blender:** detect version, launch, capture logs, cancel, render a known fixture, and verify output artifact.
- **Release:** installer install/upgrade/uninstall smoke tests and preservation of user data.

## Scope and non-claims

No Minecraft world format/version is declared supported until a real adapter and fixture tests exist. No Mine-imator or Lecx round-trip is claimed until tested with representative files and the bundled rig. No end-to-end Blender render is claimed from repository inspection alone.
