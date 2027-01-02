# Integration branch inventory

This branch is a consolidated, non-destructive integration workspace assembled from the release baseline and selected feature branches.

## Base
- Base branch: `release/v0.1.0-rc1`
- Base commit: `232e2dc35e764d20c01c9f3c026083b7d8b36ab1`
- New branch: `final/integrated-studio`

## Included
- Release candidate source tree and bundled assets, including the original Lecx Blender project.
- Non-conflicting changed files from `feature/lecx-face-lipsync-bridge` (PR #5).
- Non-conflicting changed files from `feature/ai-modeling-tool-bridge` (PR #6).
- Non-conflicting changed files from `feature/studio-interface-polish-v2` (PR #8).
- Phase 1 audit, baseline tests, and CI workflow from `codex/phase1-audit-stabilization`.
- Any files present on `main` but absent from the release baseline.

## Conflict handling
Conflicting versions were NOT silently overwritten. The release-baseline version remains at its original project path. Each conflicting feature-branch version is copied to `integration-review/conflicts/<branch>/<original-path>`.

This preserves the source variants for deliberate manual reconciliation. In particular, overlapping changes to `src/studio.js`, `src/core/StoryDirector.js`, `blender-bridge/story_import.py`, `src/styles.css`, `index.html`, `package.json`, and `vite.config.js` must be reviewed before the branch can be treated as a single coherent runtime.

## Important limitations
- This is a source-preserving consolidation, not a claim that every feature branch has been semantically merged.
- Conflicting variants are archived and are not automatically wired into the active application.
- No Blender runtime validation, desktop installer build, or full end-to-end application test is claimed.
- Review the CI results and reconcile the archived files before tagging a stable release.

## Conflict copies
- `integration-review/conflicts/lecx-face-lipsync/blender-bridge/FACIAL_MAPPING.md` (from `feature/lecx-face-lipsync-bridge`, original path `blender-bridge/FACIAL_MAPPING.md`)
- `integration-review/conflicts/lecx-face-lipsync/blender-bridge/story_import.py` (from `feature/lecx-face-lipsync-bridge`, original path `blender-bridge/story_import.py`)
- `integration-review/conflicts/lecx-face-lipsync/src/core/StoryDirector.js` (from `feature/lecx-face-lipsync-bridge`, original path `src/core/StoryDirector.js`)
- `integration-review/conflicts/lecx-face-lipsync/src/core/StoryEnvironment.js` (from `feature/lecx-face-lipsync-bridge`, original path `src/core/StoryEnvironment.js`)
- `integration-review/conflicts/lecx-face-lipsync/src/studio.js` (from `feature/lecx-face-lipsync-bridge`, original path `src/studio.js`)
- `integration-review/conflicts/ai-modeling-tool-bridge/.github/workflows/desktop-build.yml` (from `feature/ai-modeling-tool-bridge`, original path `.github/workflows/desktop-build.yml`)
- `integration-review/conflicts/ai-modeling-tool-bridge/src/core/AssetLibrary.js` (from `feature/ai-modeling-tool-bridge`, original path `src/core/AssetLibrary.js`)
- `integration-review/conflicts/ai-modeling-tool-bridge/src/core/SceneToolExecutor.js` (from `feature/ai-modeling-tool-bridge`, original path `src/core/SceneToolExecutor.js`)
- `integration-review/conflicts/ai-modeling-tool-bridge/src/core/StoryDirector.js` (from `feature/ai-modeling-tool-bridge`, original path `src/core/StoryDirector.js`)
- `integration-review/conflicts/ai-modeling-tool-bridge/src/core/StoryEnvironment.js` (from `feature/ai-modeling-tool-bridge`, original path `src/core/StoryEnvironment.js`)
- `integration-review/conflicts/ai-modeling-tool-bridge/src/studio.js` (from `feature/ai-modeling-tool-bridge`, original path `src/studio.js`)
- `integration-review/conflicts/ai-modeling-tool-bridge/src/styles.css` (from `feature/ai-modeling-tool-bridge`, original path `src/styles.css`)
- `integration-review/conflicts/ai-modeling-tool-bridge/tests/animation-ai-router.test.js` (from `feature/ai-modeling-tool-bridge`, original path `tests/animation-ai-router.test.js`)
- `integration-review/conflicts/studio-interface-polish/index.html` (from `feature/studio-interface-polish-v2`, original path `index.html`)
- `integration-review/conflicts/studio-interface-polish/src/core/Workspace.js` (from `feature/studio-interface-polish-v2`, original path `src/core/Workspace.js`)
- `integration-review/conflicts/studio-interface-polish/src/studio-ui.css` (from `feature/studio-interface-polish-v2`, original path `src/studio-ui.css`)
- `integration-review/conflicts/phase1-stabilization/package.json` (from `codex/phase1-audit-stabilization`, original path `package.json`)
- `integration-review/conflicts/phase1-stabilization/vite.config.js` (from `codex/phase1-audit-stabilization`, original path `vite.config.js`)
