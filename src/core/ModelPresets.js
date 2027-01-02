export function createModelPreset(THREE, preset, {
  width = 2,
  height = 2,
  depth = 2,
  color = '#90734c'
} = {}) {
  if (!THREE?.Group || !THREE?.Mesh || !THREE?.BoxGeometry || !THREE?.MeshStandardMaterial) {
    throw new TypeError('A compatible Three.js namespace is required.');
  }
  if (!['cube', 'sphere', 'cylinder', 'stairs', 'wall', 'roof', 'arch', 'pillar'].includes(preset)) {
    throw new Error('Unknown model preset.');
  }
  for (const [name, value] of Object.entries({ width, height, depth })) {
    if (!Number.isFinite(value) || value < 0.1 || value > 64) {
      throw new Error('Model ' + name + ' dimension must be between 0.1 and 64.');
    }
  }

  const group = new THREE.Group();
  group.name = preset[0].toUpperCase() + preset.slice(1);
  group.userData.modelPreset = preset;
  const material = new THREE.MeshStandardMaterial({ color });
  const box = (name, x, y, z, w, h, d) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.name = name;
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  };

  if (preset === 'cube') {
    box('Cube', 0, 0, 0, width, height, depth);
  } else if (preset === 'sphere') {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 16), material);
    mesh.name = 'Sphere';
    mesh.scale.set(width, height, depth);
    group.add(mesh);
  } else if (preset === 'cylinder') {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1, 24), material);
    mesh.name = 'Cylinder';
    mesh.scale.set(width, height, depth);
    group.add(mesh);
  } else if (preset === 'stairs') {
    const count = Math.max(2, Math.min(16, Math.round(height)));
    const stepHeight = height / count, stepDepth = depth / count;
    for (let i = 0; i < count; i++) {
      const rise = stepHeight * (i + 1);
      box('Step ' + (i + 1), 0, -height / 2 + rise / 2, -depth / 2 + stepDepth * (i + 0.5), width, rise, stepDepth);
    }
  } else if (preset === 'wall') {
    const opening = width * 0.36, side = (width - opening) / 2;
    const doorHeight = height * 0.72, lintelHeight = height - doorHeight;
    box('Left wall', -(opening + side) / 2, 0, 0, side, height, depth);
    box('Right wall', (opening + side) / 2, 0, 0, side, height, depth);
    box('Wall lintel', 0, height / 2 - lintelHeight / 2, 0, opening, lintelHeight, depth);
  } else if (preset === 'roof') {
    const halfWidth = width / 2, angle = Math.atan2(height, halfWidth);
    const length = Math.hypot(halfWidth, height), thickness = Math.max(0.08, Math.min(width, height, depth) * 0.08);
    const left = box('Left roof slope', -width / 4, height / 2, 0, length, thickness, depth);
    left.rotation.z = angle;
    const right = box('Right roof slope', width / 4, height / 2, 0, length, thickness, depth);
    right.rotation.z = -angle;
  } else if (preset === 'arch') {
    const radius = Math.min(width * 0.35, height * 0.22);
    const postWidth = Math.max(0.08, width * 0.14), postHeight = height * 0.76;
    box('Left arch post', -radius, -height / 2 + postHeight / 2, 0, postWidth, postHeight, depth);
    box('Right arch post', radius, -height / 2 + postHeight / 2, 0, postWidth, postHeight, depth);
    const tube = Math.max(0.04, Math.min(width, height, depth) * 0.08);
    const curve = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 8, 24, Math.PI), material);
    curve.name = 'Arch curve';
    curve.position.set(0, -height / 2 + postHeight, 0);
    group.add(curve);
  } else if (preset === 'pillar') {
    box('Pillar base', 0, -height * 0.42, 0, width * 0.86, height * 0.16, depth * 0.86);
    box('Pillar shaft', 0, 0, 0, width * 0.58, height * 0.72, depth * 0.58);
    box('Pillar cap', 0, height * 0.42, 0, width, height * 0.16, depth);
  }

  return group;
}
