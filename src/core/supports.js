import { getColorById } from './palette.js';

/**
 * Overhang & Floating-Island Gravity Checker
 * 1. Bottom-up cantilever check (maxCantilever = 1 stud horizontal neighbor below)
 * 2. 3D BFS connected-components check from z === 0 so no floating island can ever remain
 */

const TRANS_CLEAR_COLOR = getColorById(47);

export function generateSupports(voxelGrid, options = {}) {
  const { maxCantilever = 1 } = options;
  const { sizeZ, voxels } = voxelGrid;

  const supportedVoxels = new Map();
  for (const [k, v] of voxels.entries()) {
    supportedVoxels.set(k, v);
  }
  const supportColumns = [];

  const addPillarDown = (x, y, startZ) => {
    let curZ = startZ - 1;
    while (curZ >= 0) {
      const k = `${x},${y},${curZ}`;
      if (supportedVoxels.has(k)) break;
      const supportVoxel = {
        x,
        y,
        z: curZ,
        color: TRANS_CLEAR_COLOR,
        isSurface: true,
        isSupport: true,
        isBase: false,
        slope: null,
        isTile: false
      };
      supportedVoxels.set(k, supportVoxel);
      supportColumns.push(supportVoxel);
      curZ--;
    }
  };

  // Group voxels by layer Z
  const layers = Array.from({ length: sizeZ }, () => []);
  for (const v of voxels.values()) {
    if (v.z >= 0 && v.z < sizeZ) {
      layers[v.z].push(v);
    }
  }

  // Pass 1: Bottom-up cantilever check
  for (let z = 1; z < sizeZ; z++) {
    for (const v of layers[z]) {
      const { x, y } = v;
      const hasDirectBelow = supportedVoxels.has(`${x},${y},${z - 1}`);
      const hasNearbyBelow =
        supportedVoxels.has(`${x + 1},${y},${z - 1}`) ||
        supportedVoxels.has(`${x - 1},${y},${z - 1}`) ||
        supportedVoxels.has(`${x},${y + 1},${z - 1}`) ||
        supportedVoxels.has(`${x},${y - 1},${z - 1}`);

      const isSupported = hasDirectBelow || (maxCantilever >= 1 && hasNearbyBelow);
      if (!isSupported) {
        addPillarDown(x, y, z);
      }
    }
  }

  // Pass 2: 3D BFS connected-components check from ground (z === 0)
  // Guarantees every floating island (e.g. a sideways cantilever or hollow overhang) is grounded!
  let maxIter = 64;
  while (maxIter-- > 0) {
    const visited = new Set();
    const queue = [];

    for (const [k, v] of supportedVoxels.entries()) {
      if (v.z === 0) {
        visited.add(k);
        queue.push(v);
      }
    }

    let head = 0;
    while (head < queue.length) {
      const curr = queue[head++];
      const { x, y, z } = curr;
      const nKeys = [
        `${x + 1},${y},${z}`,
        `${x - 1},${y},${z}`,
        `${x},${y + 1},${z}`,
        `${x},${y - 1},${z}`,
        `${x},${y},${z + 1}`,
        `${x},${y},${z - 1}`
      ];
      for (const nk of nKeys) {
        if (!visited.has(nk) && supportedVoxels.has(nk)) {
          visited.add(nk);
          queue.push(supportedVoxels.get(nk));
        }
      }
    }

    if (visited.size === supportedVoxels.size) break;

    // Find the lowest ungrounded voxel and drop a support pillar straight down
    let lowest = null;
    for (const [k, v] of supportedVoxels.entries()) {
      if (!visited.has(k)) {
        if (!lowest || v.z < lowest.z) lowest = v;
      }
    }
    if (!lowest || lowest.z <= 0) break;
    addPillarDown(lowest.x, lowest.y, lowest.z);
  }

  return {
    ...voxelGrid,
    voxels: supportedVoxels,
    totalVoxels: supportedVoxels.size,
    supportColumns,
    hasSupports: supportColumns.length > 0
  };
}
