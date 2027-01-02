# Add-on platform

Minecraft AI Studio add-ons are trusted JavaScript modules registered with `AddonManager`.
The platform uses a manifest, explicit capabilities, dependency checks, isolated namespaced
storage, lifecycle hooks, scoped events and commands.

## Module contract

```js
export const manifest = {
  id: "my_addon",
  name: "My Add-on",
  version: "1.0.0",
  author: "Author",
  description: "What this add-on does",
  category: "Animation",
  minAppVersion: "0.1.0",
  capabilities: ["bones.read", "timeline.write"],
  dependencies: {}
};

export async function register(api) {
  // Register tracks, commands and event listeners.
  // Return a cleanup function to reverse every side effect.
  return () => {};
}

export async function unregister(api) {}
```

IDs are stable lowercase identifiers. Versions use MAJOR.MINOR.PATCH.
Dependencies map add-on IDs to version ranges (`1.2.0`, `^1.0.0`, `~1.2.0`, `>=1.0.0`).
Dependencies must be installed, compatible and enabled first.

## Capabilities

- `bones.read`: read normalized rig-bone snapshots.
- `timeline.read`: read timeline state.
- `timeline.write`: add and remove animation tracks.
- `director.run`: request the studio director to generate.
- `commands.register`: register add-on-scoped commands.
- `storage`: use namespaced persistent key/value storage.
- `scene.read`, `scene.write`, `assets.read`, `assets.write`, `network`: reserved
  capability identifiers for future API surfaces; they do not currently expose those APIs.

The user must grant every requested capability before activation. Revoking a capability
disables the add-on before access is removed, allowing its cleanup hook to reverse side effects.
Granted capabilities persist across app restarts and can be revoked from the manager. Storage keys are prefixed with the add-on ID.

## Runtime API

- `api.bones.list()`
- `api.timeline.read()`, `api.timeline.addTrack(track)`, `api.timeline.removeTrack(id)`
- `api.director.generate()`
- `api.events.on(name, handler)`, `api.events.emit(name, payload)`
- `api.commands.register(name, handler)`, `api.commands.execute(name, args)`,
  `api.commands.list()`
- `api.storage.get(key)`, `set(key, value)`, `remove(key)`, `keys()`
- `api.signal`: abort signal for the add-on lifecycle.

Events and commands are namespaced to their owning add-on. Lifecycle hooks have a timeout.
Errors are retained in the add-on state and surfaced in the manager.

## Security boundary

The current platform executes bundled/trusted add-on modules in the app's JavaScript realm.
Capability checks protect access through the provided API, but are **not** a hostile-code
sandbox: arbitrary JavaScript can still access browser globals. Do not load remote or
user-supplied JavaScript yet. A public marketplace requires signed packages plus a
Worker/iframe sandbox and a strict message protocol before enabling third-party code.

## Tests

Run `node --test tests/AddonManager.test.js` for manifest validation, permissions, lifecycle,
dependency handling, storage, events, commands, revocation and shutdown coverage.
