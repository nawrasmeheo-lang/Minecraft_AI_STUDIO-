import { normalizeSchematicBlocks } from './MinecraftSchematic.js';

const MAX_INTERACTIVE_BLOCKS = 32000;

function cell(position, label = 'position') {
  if (!Array.isArray(position) || position.length !== 3 || !position.every(Number.isFinite)) {
    throw new Error('Invalid voxel ' + label + ' coordinates.');
  }
  const rounded = position.map(Math.round);
  if (rounded.some(value => Math.abs(value) > 32767)) {
    throw new Error('Voxel coordinate exceeds the supported schematic range.');
  }
  return rounded;
}

function key(position) {
  return position.join(',');
}

function normalizeBlocks(blocks) {
  if (!Array.isArray(blocks)) throw new Error('Voxel world must be an array.');
  if (!blocks.length) return [];
  return normalizeSchematicBlocks(blocks).positions.map(block => ({
    asset: block.asset.slice('minecraft:'.length),
    position: [...block.position]
  }));
}

function assertAsset(asset) {
  if (typeof asset !== 'string' || !asset.trim()) throw new Error('A supported block asset is required.');
  normalizeSchematicBlocks([{ asset, position: [0, 0, 0] }]);
  return asset;
}

function lineCells(start, end, limit) {
  const [x1, y1, z1] = start;
  const [x2, y2, z2] = end;
  const dx = Math.abs(x2 - x1), dy = Math.abs(y2 - y1), dz = Math.abs(z2 - z1);
  const sx = x2 >= x1 ? 1 : -1, sy = y2 >= y1 ? 1 : -1, sz = z2 >= z1 ? 1 : -1;
  const steps = Math.max(dx, dy, dz);
  if (steps + 1 > limit) throw new Error('Voxel line exceeds the interactive block limit.');
  const cells = [];
  let x = x1, y = y1, z = z1;
  if (dx >= dy && dx >= dz) {
    let p1 = 2 * dy - dx, p2 = 2 * dz - dx;
    for (let i = 0; i <= dx; i++) {
      cells.push([x, y, z]);
      if (p1 >= 0) { y += sy; p1 -= 2 * dx; }
      if (p2 >= 0) { z += sz; p2 -= 2 * dx; }
      p1 += 2 * dy; p2 += 2 * dz; x += sx;
    }
  } else if (dy >= dx && dy >= dz) {
    let p1 = 2 * dx - dy, p2 = 2 * dz - dy;
    for (let i = 0; i <= dy; i++) {
      cells.push([x, y, z]);
      if (p1 >= 0) { x += sx; p1 -= 2 * dy; }
      if (p2 >= 0) { z += sz; p2 -= 2 * dy; }
      p1 += 2 * dx; p2 += 2 * dz; y += sy;
    }
  } else {
    let p1 = 2 * dy - dz, p2 = 2 * dx - dz;
    for (let i = 0; i <= dz; i++) {
      cells.push([x, y, z]);
      if (p1 >= 0) { y += sy; p1 -= 2 * dz; }
      if (p2 >= 0) { x += sx; p2 -= 2 * dz; }
      p1 += 2 * dy; p2 += 2 * dx; z += sz;
    }
  }
  return cells;
}

function boxCells(a, b, limit) {
  const min = a.map((v, i) => Math.min(v, b[i]));
  const max = a.map((v, i) => Math.max(v, b[i]));
  const size = min.map((v, i) => max[i] - v + 1);
  const volume = size[0] * size[1] * size[2];
  if (!Number.isSafeInteger(volume) || volume > limit) {
    throw new Error('Voxel box exceeds the interactive block limit.');
  }
  const cells = [];
  for (let x = min[0]; x <= max[0]; x++) {
    for (let y = min[1]; y <= max[1]; y++) {
      for (let z = min[2]; z <= max[2]; z++) cells.push([x, y, z]);
    }
  }
  return cells;
}

export function sampleVoxelBlock(blocks, position) {
  const target = cell(position);
  const normalized = normalizeBlocks(blocks);
  return normalized.find(block => key(block.position) === key(target))?.asset ?? null;
}

export function applyVoxelBuildTool(blocks, {
  tool,
  from,
  to,
  asset,
  maxBlocks = MAX_INTERACTIVE_BLOCKS
} = {}) {
  if (!Number.isInteger(maxBlocks) || maxBlocks < 1 || maxBlocks > MAX_INTERACTIVE_BLOCKS) {
    throw new Error('Invalid interactive block limit.');
  }
  const start = cell(from, 'start');
  const normalized = normalizeBlocks(blocks);
  const map = new Map(normalized.map(block => [key(block.position), block]));
  let targets;

  if (tool === 'place' || tool === 'erase') {
    if (tool === 'place') assertAsset(asset);
    targets = [start];
  } else if (tool === 'line' || tool === 'box') {
    const end = cell(to, 'end');
    assertAsset(asset);
    targets = tool === 'line' ? lineCells(start, end, maxBlocks) : boxCells(start, end, maxBlocks);
  } else {
    throw new Error('Unknown voxel build tool.');
  }

  if (tool === 'erase') {
    map.delete(key(start));
  } else {
    for (const position of targets) map.set(key(position), { asset, position });
  }

  if (map.size > maxBlocks) throw new Error('Voxel edit exceeds the interactive block limit.');
  return [...map.values()].map(block => ({ asset: block.asset, position: [...block.position] }));
}


export function createVoxelWorldEditCommand({ getBlocks, setBlocks, nextBlocks, label = 'Voxel edit' } = {}) {
  if (typeof getBlocks !== 'function' || typeof setBlocks !== 'function') {
    throw new TypeError('Voxel world edit command requires getBlocks and setBlocks callbacks.');
  }
  const before = normalizeBlocks(getBlocks()).map(block => ({
    asset: block.asset,
    position: [...block.position]
  }));
  const after = normalizeBlocks(nextBlocks).map(block => ({
    asset: block.asset,
    position: [...block.position]
  }));
  if (before.length > MAX_INTERACTIVE_BLOCKS || after.length > MAX_INTERACTIVE_BLOCKS) {
    throw new Error('Voxel world edit exceeds the interactive block limit.');
  }
  return {
    type: 'voxel-world-edit',
    label: String(label),
    async execute() {
      await setBlocks(after.map(block => ({ asset: block.asset, position: [...block.position] })), label);
    },
    async undo() {
      await setBlocks(before.map(block => ({ asset: block.asset, position: [...block.position] })), label + ' (undo)');
    }
  };
}
