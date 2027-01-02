import JSZip from 'jszip';
import {createPythonAddon} from './PythonAddonAdapter.js';

const MAX_ARCHIVE = 8 * 1024 * 1024;
const MAX_FILE = 2 * 1024 * 1024;
const MAX_FILES = 64;
const ID = /^[a-z][a-z0-9_-]{1,63}$/;
const CAPABILITIES = new Set([
  'bones.read','timeline.read','timeline.write','director.run','scene.read','scene.write',
  'assets.read','assets.write','commands.register','network','storage','ui.modify',
  'renderer.register','ai.provider','assets.provider','library.register','service.register','python.run'
]);

function validateManifest(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid add-on manifest');
  if (!ID.test(value.id || '')) throw new Error('Invalid add-on id');
  if (typeof value.name !== 'string' || !value.name.trim() || value.name.length > 120) throw new Error('Invalid add-on name');
  if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(value.version || '')) throw new Error('Invalid add-on version');
  if (!Array.isArray(value.capabilities) || value.capabilities.some(cap => !CAPABILITIES.has(cap))) throw new Error('Invalid add-on capabilities');
  const entry = value.entry || 'main.py';
  if (typeof entry !== 'string' || !entry.endsWith('.py') || entry.startsWith('/') || entry.split(/[\\/]/).some(part => !part || part === '.' || part === '..')) throw new Error('Python entry must be a safe relative .py path');
  return {...value, entry};
}

export class AddonPackageManager {
  constructor({invoke, addonManager}) {
    if (typeof invoke !== 'function' || !addonManager) throw new Error('invoke and addonManager are required');
    this.invoke = invoke;
    this.addonManager = addonManager;
    this.packages = new Set();
  }

  async inspect(file) {
    if (!file || typeof file.arrayBuffer !== 'function') throw new Error('Choose a ZIP add-on package');
    if (file.size > MAX_ARCHIVE) throw new Error('Add-on archive exceeds 8 MB');
    const zip = await JSZip.loadAsync(await file.arrayBuffer(), {checkCRC32: true});
    const paths = Object.keys(zip.files).filter(path => !zip.files[path].dir);
    if (!paths.length || paths.length > MAX_FILES) throw new Error('Add-on package must contain 1–64 files');
    for (const path of Object.keys(zip.files)) {
      const original = zip.files[path].unsafeOriginalName || path;
      if (original.startsWith('/') || original.includes('\\') || original.split(/[\\/]/).some(part => !part || part === '.' || part === '..')) throw new Error('Unsafe archive path: ' + original);
    }
    const manifestPath = paths.includes('manifest.json') ? 'manifest.json' : null;
    if (!manifestPath) throw new Error('Package is missing root manifest.json');
    const manifest = validateManifest(JSON.parse(await zip.file(manifestPath).async('string')));
    const sourceFile = zip.file(manifest.entry);
    if (!sourceFile) throw new Error('Package is missing Python entry: ' + manifest.entry);
    const files = {};
    let total = 0;
    for (const path of paths) {
      const data = await zip.file(path).async('uint8array');
      total += data.byteLength;
      if (data.byteLength > MAX_FILE || total > MAX_ARCHIVE) throw new Error('Package file or expanded content exceeds size limits');
      files[path] = path.endsWith('.py') ? new TextDecoder().decode(data) : Array.from(data);
    }
    if (typeof files[manifest.entry] !== 'string') throw new Error('Python entry must be UTF-8 text');
    return {manifest, files, totalBytes: total};
  }

  async install(file) {
    const pack = await this.inspect(file);
    if (this.addonManager.get(pack.manifest.id)) throw new Error('Add-on is already installed: ' + pack.manifest.id);
    await this.invoke('install_python_addon', {pluginId: pack.manifest.id, files: pack.files});
    try {
      const module = createPythonAddon({manifest: pack.manifest, entry: pack.manifest.entry});
      this.addonManager.install(module);
      this.packages.add(pack.manifest.id);
      return pack.manifest;
    } catch (error) {
      try { await this.invoke('remove_python_addon', {pluginId: pack.manifest.id}); } catch {}
      throw error;
    }
  }

  async restore() {
    let manifests;\n    try { manifests = await this.invoke('list_python_addons'); } catch { return []; }
    if (!Array.isArray(manifests)) throw new Error('Invalid installed add-on list');
    const restored = [];
    for (const raw of manifests) {
      try {
        const manifest = validateManifest(raw);
        if (this.addonManager.get(manifest.id)) continue;
        this.addonManager.install(createPythonAddon({manifest, entry: manifest.entry}));
        this.packages.add(manifest.id);
        restored.push(manifest.id);
      } catch (error) {
        console.warn('Skipping invalid installed Python add-on:', error);
      }
    }
    return restored;
  }

  owns(id) { return this.packages.has(id); }

  async uninstall(id) {
    await this.addonManager.uninstall(id);
    if (this.packages.has(id)) {
      await this.invoke('remove_python_addon', {pluginId: id});
      this.packages.delete(id);
    }
  }
}

export {validateManifest as validateAddonPackageManifest};
