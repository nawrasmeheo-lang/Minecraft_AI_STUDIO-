# Extending Minecraft AI Studio

This is an application-extension API, not only an add-on command API. Extensions can contribute
UI controls, scene objects, rendering backends, AI providers, asset providers, libraries and
services. The same extension can combine several contributions.

## Manifest

```js
export const manifest = {
  id: "my_studio_extension",
  name: "My Studio Extension",
  version: "1.0.0",
  minAppVersion: "0.1.0",
  capabilities: [
    "ui.modify", "scene.read", "scene.write",
    "renderer.register", "ai.provider", "assets.provider",
    "library.register", "service.register", "python.run"
  ]
};
```

Existing lifecycle methods are still required:

```js
export async function register(api) {
  // Register contributions. Return cleanup if you create resources outside the platform.
  return () => {};
}
export async function unregister(api) {}
```

## UI contributions

```js
const button = document.createElement("button");
button.textContent = "My tool";
api.platform.addUI("button", "my_tool", {
  element: button,
  onClick: () => api.scene.list()
});
```

Supported targets: `button`, `menu`, `panel`, `tab`, `inspector`.
Buttons and panels are mounted into host extension points and removed when the extension
is disabled. Use DOM APIs to build rich panels; do not replace the whole application shell.

## Application APIs

- `api.scene.list()`, `add(threeObject)`, `remove(uuidOrModelId)`
- `api.bones.list()`
- `api.timeline.read()`, `addTrack(track)`, `removeTrack(id)`
- `api.assets.search(query)`, `add(path, position)`, `applyTexture(path)`
- `api.director.generate()`
- `api.platform.addUI(type, id, definition)`
- `api.platform.registerService(id, service)`
- `api.platform.registerRenderer(id, provider, {priority})`
- `api.platform.registerAIProvider(id, provider, {priority})`
- `api.platform.registerAssetProvider(id, provider, {priority})`
- `api.platform.registerLibrary(id, library, {priority})`
- `api.platform.list(registry)`, `setActive(registry, id)`, `invokeActive(registry, method, ...args)`

Renderer providers implement `render({scene, camera, renderer, canvas, container, THREE})`. The container is the studio viewport and allows a provider to mount its own canvas or engine. Optional `activate(context)` and `mount(context)` lifecycle methods run when the provider is selected; `mount` may return a cleanup function. `deactivate(context)` runs when switched away. Provider cleanup is also triggered when its owning add-on is disabled or uninstalled. A renderer exception is logged and the built-in Three.js renderer is used for that frame.
The active renderer provider is called by the studio render loop; if none is registered,
the built-in Three.js renderer remains in use.

AI providers implement `generate({prompt, signal, rig, fps})` and return the same motion
shape consumed by the studio (including `bones`, `fps`, and `durationFrames`).
The normal local/Gemini path remains the fallback when no provider is registered.

Asset providers expose `search(query)` and return provider-defined result records.
Libraries expose `search(query)` or `get(id)`. Services can expose arbitrary methods;
they are invoked by service ID through the platform.

## Installing Python add-on packages

Use **تثبيت حزمة إضافة ZIP** in the add-on manager. A package is a ZIP archive
with a root `manifest.json` and the Python entry declared by `entry` (defaults
to `main.py`). Example:

```json
{
  "id": "sample_python_tool",
  "name": "Sample Python Tool",
  "version": "1.0.0",
  "entry": "main.py",
  "capabilities": ["python.run", "ui.modify"]
}
```

The installer accepts up to 64 files, an 8 MB archive/expanded payload, and 2 MB
per file. It rejects absolute paths and traversal segments. Installed Python
packages are stored under the Tauri app-data `addons/<id>/` directory and are
removed when uninstalled through the add-on manager. Python must be installed
separately. This package format currently installs Python add-ons; JavaScript
extensions still use the bundled/module registration path.

## Python runtime

A desktop Python action can be called using:

```js
const result = await api.python.run("main.py", { action: "inspect", value: 42 });
```

Python add-on files are resolved below the Tauri app-data directory:
`addons/<add-on-id>/main.py`. The script receives one JSON argument and must print one JSON
result to stdout. The runtime enforces a 30-second execution timeout and caps captured stdout/stderr. Important security boundary: `-I`, path validation, timeouts and output limits are hardening measures, **not an operating-system sandbox**. A Python add-on with `python.run` can still access files and network resources available to the app user. Install only trusted Python add-ons; do not treat capability prompts as a sandbox. A future OS sandbox (for example, Linux namespaces/seccomp and Windows AppContainer) is required before untrusted Python add-ons can be considered isolated. The runtime uses the interpreter named by `MCAI_PYTHON`, or `python3`
(`python` on Windows), with isolated mode enabled. Input is limited to 32 KB, the entry file
to 2 MB and the JSON output to 2 MB. Python must be installed separately.

For a Python-first extension, create a small JavaScript manifest wrapper with
`createPythonAddon` from `src/core/PythonAddonAdapter.js`:

```js
import { createPythonAddon } from "../src/core/PythonAddonAdapter.js";
const addon = createPythonAddon({
  manifest: {
    id: "python_example",
    name: "Python Example",
    version: "1.0.0",
    capabilities: ["python.run", "ui.modify", "scene.write", "ai.provider", "assets.provider"]
  },
  entry: "main.py"
});
export const manifest = addon.manifest;
export const register = addon.register;
export const unregister = addon.unregister;
```

The Python adapter reads the `register` JSON response and can contribute buttons,
an AI provider, an asset provider, and simple declarative scene operations (add/remove).
Button actions and provider calls are routed back to the Python entry point as JSON actions.
See `examples/python-addons/main.py` for a working protocol example.

**Security:** Python code is native code running with the user's OS permissions. The app-data
path check prevents path traversal; it is not a process sandbox. Grant `python.run` only to
extensions you trust. A restricted OS-level sandbox and package/dependency manager are future
work. JavaScript extensions also run in the app's renderer realm; capability checks are API
guards, not a hostile-code sandbox.

## Capabilities

- `ui.modify`: add application buttons, panels, menus, tabs and inspector content.
- `scene.read` / `scene.write`: inspect or mutate the active scene.
- `renderer.register`: register and select a render backend.
- `ai.provider`: register and select an AI generation provider.
- `assets.provider`: register an asset search/provider backend.
- `library.register`: register an asset or content library.
- `service.register`: register a reusable application service.
- `python.run`: execute a Python script from the add-on's app-data directory.
- Previous capabilities remain supported: bones, timeline, director, storage, commands and
  asset read/write access.

The user must grant capabilities before activation. All contributions owned by an extension
are removed on disable/uninstall. Provider priority controls the default selection; extensions
may explicitly select a provider they registered.

## Tests

Run `node --test tests/ExtensionPlatform.test.js tests/AddonManager.test.js`.
