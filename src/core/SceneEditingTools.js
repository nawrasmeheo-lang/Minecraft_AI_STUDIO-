import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';

function registryMap(registry) {
  const map = registry?.objects instanceof Map ? registry.objects : registry;
  if (!(map instanceof Map)) throw new TypeError('Scene registry must expose a Map');
  return map;
}

function nodesIn(object) {
  const nodes = [];
  object.traverse(node => nodes.push(node));
  return nodes;
}

function isInScene(root, object) {
  for (let node = object; node; node = node.parent) {
    if (node === root) return true;
  }
  return false;
}

function assertEditable(root, object) {
  if (!object || object === root) throw new Error('Cannot edit the world root');
  if (!object.parent || !isInScene(root, object)) throw new Error('Object is not in the scene');
  if (object.isBone) throw new Error('Duplicate or delete the character object, not an individual bone');
}

function registerTree(map, object) {
  for (const node of nodesIn(object)) {
    const current = map.get(node.uuid);
    if (current && current !== node) throw new Error('Duplicate scene object ID');
    map.set(node.uuid, node);
  }
}

function unregisterTree(map, object) {
  for (const node of nodesIn(object)) {
    if (map.get(node.uuid) === node) map.delete(node.uuid);
  }
}

function insertAt(parent, object, index) {
  parent.add(object);
  const current = parent.children.indexOf(object);
  const target = Math.max(0, Math.min(index, parent.children.length - 1));
  if (current !== target) {
    parent.children.splice(current, 1);
    parent.children.splice(target, 0, object);
  }
  object.parent = parent;
}

function makeIndependentResources(object) {
  const geometries = new Map();
  const materials = new Map();
  object.traverse(node => {
    if (node.geometry) {
      const key = node.geometry.uuid;
      if (!geometries.has(key)) geometries.set(key, node.geometry.clone());
      node.geometry = geometries.get(key);
    }
    if (node.material) {
      const cloneMaterial = material => {
        if (!material) return material;
        const key = material.uuid;
        if (!materials.has(key)) materials.set(key, material.clone());
        return materials.get(key);
      };
      node.material = Array.isArray(node.material)
        ? node.material.map(cloneMaterial)
        : cloneMaterial(node.material);
    }
  });
}

/**
 * Creates undoable scene-object commands. The registry may be a SceneObjectRegistry
 * or its underlying Map. Clones retain their hierarchy but own their geometry/materials.
 */
export function createSceneEditingCommands({ root, registry }) {
  if (!root?.isObject3D) throw new TypeError('A Three.js scene root is required');
  const map = registryMap(registry);

  return {
    duplicate(object, { offset = [1, 0, 0] } = {}) {
      assertEditable(root, object);
      if (!Array.isArray(offset) || offset.length !== 3 || offset.some(value => !Number.isFinite(value))) {
        throw new Error('Duplicate offset must contain finite XYZ values');
      }

      const parent = object.parent;
      const index = parent.children.indexOf(object) + 1;
      let duplicate = null;
      return {
        type: 'scene:duplicate',
        validate() { assertEditable(root, object); if (object.parent !== parent) throw new Error('Object is no longer in its original scene parent'); },
        execute() {
          if (!duplicate) {
            duplicate = cloneSkeleton(object);
            makeIndependentResources(duplicate);
            duplicate.position.x += offset[0];
            duplicate.position.y += offset[1];
            duplicate.position.z += offset[2];
            duplicate.name = (object.name || object.type || 'Object') + ' Copy';
          }
          insertAt(parent, duplicate, index);
          registerTree(map, duplicate);
          return duplicate;
        },
        undo() {
          if (!duplicate) return;
          duplicate.removeFromParent();
          unregisterTree(map, duplicate);
        },
      };
    },

    remove(object) {
      assertEditable(root, object);
      const parent = object.parent;
      const index = parent.children.indexOf(object);
      if (index < 0) throw new Error('Object is not a child of its parent');
      return {
        type: 'scene:delete',
        validate() { assertEditable(root, object); if (object.parent !== parent) throw new Error('Object is no longer in its original scene parent'); },
        execute() {
          object.removeFromParent();
          unregisterTree(map, object);
          return object;
        },
        undo() {
          insertAt(parent, object, index);
          registerTree(map, object);
        },
      };
    },

    setTransformLocked(object, locked = !object?.userData?.transformLocked) {
      assertEditable(root, object);
      if (typeof locked !== 'boolean') throw new Error('Lock state must be boolean');
      const before = Boolean(object.userData.transformLocked);
      return {
        type: 'scene:transform-lock',
        validate() { assertEditable(root, object); },
        execute() {
          object.userData.transformLocked = locked;
          return locked;
        },
        undo() {
          if (before) object.userData.transformLocked = true;
          else delete object.userData.transformLocked;
        },
      };
    },
  };
}
