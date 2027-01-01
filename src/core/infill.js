/**
 * Infill & Hollowing Engine
 * Handles Solid, Hollow (with reinforced shell & structural pillars), and Pure Shell modes.
 */

export function applyInfill(voxelGrid, mode = 'hollow') {
  if (mode === 'solid') {
    return voxelGrid;
  }

  const { sizeX, sizeY, voxels } = voxelGrid;
  const filteredVoxels = new Map();
  const thickenShell = Math.max(sizeX, sizeY) >= 24;

  for (const [key, v] of voxels.entries()) {
    const { x, y, z, isSurface } = v;

    if (isSurface || v.isGlass || v.color?.isTrans) {
      filteredVoxels.set(key, v);
      continue;
    }

    if (mode === 'shell') {
      continue;
    }

    if (mode === 'hollow') {
      // Bottom 2 layers solid for stability & clean build base
      const isFloor = z <= 1;
      // Internal vertical support pillars every 5 studs
      const isPillar = (x % 5 === 0) && (y % 5 === 0);
      // Shell-thickness-2 reinforcement on larger models so outer interlocking walls hold firmly
      let isInnerWall = false;
      if (thickenShell) {
        const neighbors = [
          voxels.get(`${x + 1},${y},${z}`),
          voxels.get(`${x - 1},${y},${z}`),
          voxels.get(`${x},${y + 1},${z}`),
          voxels.get(`${x},${y - 1},${z}`),
          voxels.get(`${x},${y},${z + 1}`),
          voxels.get(`${x},${y},${z - 1}`)
        ];
        isInnerWall = neighbors.some((n) => n && n.isSurface);
      }

      if (isFloor || isPillar || isInnerWall) {
        filteredVoxels.set(key, v);
      }
    }
  }

  return {
    ...voxelGrid,
    voxels: filteredVoxels,
    totalVoxels: filteredVoxels.size
  };
}
