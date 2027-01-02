# Conflict Resolution Decisions

Branch: `final/integrated-studio`

This document records the selected canonical versions after comparing the active files with the archived conflict copies. The archived copies remain unchanged under `integration-review/conflicts/`.

## Selection policy

Prefer the active integrated version when it contains broader validation, newer functionality, or a safer execution path. Do not replace a complete subsystem with a shorter branch snapshot. Import only isolated capabilities after their data contracts and runtime behavior have been verified.

## Decisions

| Area | Canonical choice | Reason | Follow-up |
|---|---|---|---|
| `src/core/StoryDirector.js` | Keep active version | It is the integrated story director. The archived face branch adds facial channel support, but copying it wholesale risks losing active behavior. | Add facial channels to the active validator and plan schema, then test export/import parity. |
| `blender-bridge/story_import.py` | Keep active version | The archived importer adds a native Lecx face application path, but also differs broadly in story/environment import behavior. | Port the native-face path as a small isolated change after checking rig names, shape keys, and JSON contract. |
| `blender-bridge/FACIAL_MAPPING.md` | Retain archived copy for reference | Mapping documentation is useful, but must not be treated as runtime truth until matched against the actual Lecx rig. | Validate mapping in Blender before promoting it to canonical docs. |
| `src/core/StoryEnvironment.js` | Keep active version | Active version has smoother/fractal terrain, terrain-aware structure placement, river/lake handling, and a higher block budget. | Add targeted tests for each terrain and structure type. |
| `src/studio.js` | Keep active version | Active version is the larger integrated studio entry point. | Do not replace wholesale; integrate UI changes as isolated components. |
| `src/core/AssetLibrary.js` | Keep active version | Active implementation contains the integrated asset metadata/UV handling. | Port only independently tested modeling features if any are still missing. |
| `src/core/SceneToolExecutor.js` | Keep active version | The active version trims and normalizes key/model values before deduplication; the archived copy filters whitespace but leaves the original padded values. Active behavior is safer and more consistent. | Add tests for whitespace-only and padded key/model inputs. |
| `src/styles.css` | Keep active version | Active stylesheet is the integrated baseline and avoids wholesale regression. | Consolidate duplicate rules with `studio-ui.css` in a dedicated UI pass. |
| `index.html` | Keep active version | No demonstrated functional gain justifies replacing the active entry document. | Revisit only alongside a verified UI entry-point change. |
| `src/core/Workspace.js` | Keep active version | Active version includes broader workspace state handling and validation. | Preserve and test save/restore behavior. |
| `src/studio-ui.css` | Keep active version | Avoid replacing the integrated stylesheet with a branch-specific snapshot. | Merge only non-duplicated selectors after visual regression checks. |
| `.github/workflows/desktop-build.yml` | Keep active version for now | Archived version enables a Windows job and UI smoke test, but also contains installer-generation steps that need a verified Windows build environment. | Re-enable CI in a separate change after confirming prerequisites and artifact outputs. |
| `tests/animation-ai-router.test.js` | Keep active version | The inspected content is effectively the same; no meaningful improvement was established. | Run the suite and add missing regression cases rather than replacing it. |
| `package.json` | Keep active version | The active test command covers the integrated test set. | Validate with a clean dependency install and full test run. |
| `vite.config.js` | Keep active version for now | Changing Vite root to `src` changes entry and output path assumptions. No complete build validation supports that switch yet. | Confirm the app entry, Tauri frontendDist, and test server paths before changing root. |

## Integration blockers still open

1. Facial animation is not yet end-to-end: plan validation, export payload, Blender import, and Lecx rig channels need one agreed schema.
2. Lecx rig and shape-key mapping requires an actual Blender validation run; source inspection alone cannot establish compatibility.
3. Windows packaging and browser smoke tests need a verified CI run before installer workflows are enabled.
4. The active environment generator needs deterministic tests covering terrain height, water placement, structures, and block limits.

## Safety and provenance

- No archived conflict file was deleted.
- No original pull request was merged or closed by this resolution.
- The default branch was not changed.
- These choices are source-level review decisions, not a claim that the application or Blender integration has passed runtime validation.
