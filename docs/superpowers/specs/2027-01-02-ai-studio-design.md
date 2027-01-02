# AI Studio — Design

## Intent
Make the application's AI capabilities feel like one dependable part of Minecraft AI Studio: users can describe worlds, models, scene edits and character motion in natural language, understand what the AI will change, and safely apply or undo those changes.

## Goals
- Reuse the existing Gemini integration, AI world planner, motion director, scene tool executor and model tools.
- Route cloud requests across configured keys and models with predictable fallback, cancellation and actionable errors.
- Keep deterministic local world and motion generation available without API keys.
- Add one coherent assistant workflow for scene/model commands while preserving the existing specialist world and motion editors.
- Validate AI output and route mutations through the existing command bus so Undo/Redo remains reliable.
- Keep all AI controls usable in the Arabic RTL interface.

## Non-goals
- Training or hosting a new foundation model.
- Shipping API keys or silently sending project data to a third party.
- Running AI operations without user intent or confirmation.
- Replacing Three.js, the existing animation timeline, or the extension platform.

## Approaches
1. Keep every AI feature separate and patch each request path independently. Lowest immediate change, but repeats routing and error handling and leaves users with disconnected AI controls.
2. Add a small shared AI request/router layer and a unified assistant surface over existing capabilities. Reuses the current modules, centralizes key/model fallback, and preserves specialist editors. **Chosen** because it improves reliability without rebuilding working world/motion/model systems.
3. Replace the current AI stack with a separate local inference server or external agent service. This adds deployment, GPU and security requirements that do not fit the existing desktop-first app.

## Architecture
- A focused AI request router accepts injected fetch, keys, model candidates, abort signal and task callback. It validates trusted Gemini endpoints, rotates through configured keys/models, and reports the final provider error without exposing secrets.
- AI world generation/edit uses the shared router while retaining the local planner fallback for text-only requests.
- The assistant UI exposes scene/model actions using the existing function-call executor and command bus; destructive or broad changes require an explicit confirmation.
- Existing animation generation remains on AIDirector and its local reviewed path; the unified assistant links to it rather than duplicating its timeline logic.

## Constraints
- Existing app stack: JavaScript ES modules, Vite, Three.js, Tauri 2, Node test runner.
- No new runtime dependency.
- Never log or display API key values.
- Respect cancellation and preserve the current scene/motion when generation fails.
- Keep existing public module contracts compatible.
- Work only on `final/integrated-studio`; do not modify or merge into `main`.

## Delivery in two batches
### Batch 1 — Reliable AI foundation
Shared Gemini request routing, key/model fallback, abort/error handling, integration with AI world generation and editing, focused regression tests and documentation.

### Batch 2 — AI assistant in the application
A coherent assistant workflow for scene/model actions, clear operation preview/confirmation, undoable changes, integration with existing animation/world tools, browser coverage and user documentation.

## Acceptance
- Cloud AI retries the configured model/key combinations only for retryable failures and stops immediately on cancellation or invalid input.
- AI world generation/edit uses the shared routing path and preserves local fallback behavior.
- AI-generated scene/model changes are validated, confirmed and undoable.
- Existing animation/world generation behavior and tests remain compatible.
- Automated unit, build and browser checks are green; any unavailable platform check is reported honestly.
