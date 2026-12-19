import { solveBrickLayout } from './solver.js';
import { getCleanPartName, normalizeSteps, summarizeBricks } from './constants.js';

/**
 * Local Area Repair / Inpainting
 * Actions supported:
 *   - 'repack' (default): unpacks marked bricks & re-solves cavity interlocking with intact neighbors
 *   - 'plates': same as 'repack' with brickRatio = 0 for fine plate detail
 *   - 'recolor': changes color of all marked bricks to options.color
 *   - 'delete': removes all marked bricks
 */
export function repairMarkedArea(currentBricks, markedKeys, options = {}) {
  const {
    action = 'repack',
    seed = Math.floor(Math.random() * 100000),
    brickRatio = 0.7,
    color = null
  } = options;

  if (!markedKeys || markedKeys.size === 0) {
    return summarizeBricks(currentBricks);
  }

  // Action: Delete marked bricks
  if (action === 'delete') {
    const remaining = currentBricks.filter((b) => !markedKeys.has(b.key));
    const { bricks } = normalizeSteps(remaining);
    return summarizeBricks(bricks);
  }

  // Action: Recolor marked bricks
  if (action === 'recolor' && color) {
    const updated = currentBricks.map((b) => {
      if (!markedKeys.has(b.key)) return b;
      const cleanName = getCleanPartName(b);
      return {
        ...b,
        color,
        name: `${cleanName} (${color.name})`
      };
    });
    return summarizeBricks(updated);
  }

  // Action: 'repack' or 'plates'
  const effectiveRatio = action === 'plates' ? 0.0 : brickRatio;
  const intactBricks = [];
  const repackingVoxels = new Map();
  const intactCellOwner = new Map();
  const intactBrickBounds = new Map();

  let maxX = 0, maxY = 0, maxZ = 0;

  for (const b of currentBricks) {
    if (markedKeys.has(b.key)) {
      for (let dx = 0; dx < b.width; dx++) {
        for (let dy = 0; dy < b.depth; dy++) {
          for (let dz = 0; dz < b.heightPlates; dz++) {
            const vx = b.x + dx;
            const vy = b.y + dy;
            const vz = b.z + dz;
            repackingVoxels.set(`${vx},${vy},${vz}`, {
              x: vx,
              y: vy,
              z: vz,
              color: b.color,
              isSurface: true,
              isSupport: !!b.isSupport,
              isBase: !!b.isBase,
              slope: null,
              isTile: false
            });
            if (vx > maxX) maxX = vx;
            if (vy > maxY) maxY = vy;
            if (vz > maxZ) maxZ = vz;
          }
        }
      }
    } else {
      intactBricks.push(b);
      intactBrickBounds.set(b.key, {
        x1: b.x,
        x2: b.x + b.width,
        y1: b.y,
        y2: b.y + b.depth
      });
      for (let dx = 0; dx < b.width; dx++) {
        for (let dy = 0; dy < b.depth; dy++) {
          for (let dz = 0; dz < b.heightPlates; dz++) {
            intactCellOwner.set(`${b.x + dx},${b.y + dy},${b.z + dz}`, b.key);
          }
        }
      }
    }
  }

  if (repackingVoxels.size === 0) {
    return summarizeBricks(currentBricks);
  }

  const partialGrid = {
    sizeX: maxX + 1,
    sizeY: maxY + 1,
    sizeZ: maxZ + 1,
    voxels: repackingVoxels,
    totalVoxels: repackingVoxels.size
  };

  const reSolved = solveBrickLayout(partialGrid, {
    seed,
    brickRatio: effectiveRatio,
    useSlopes: false,
    useTiles: false,
    initialCellOwner: intactCellOwner,
    initialBrickBounds: intactBrickBounds
  });

  // Restore layer-aligned step indices before re-normalizing
  const merged = [
    ...intactBricks,
    ...reSolved.placedBricks.map((b) => ({ ...b, step: b.z }))
  ];
  const intactRestored = merged.map((b) => ({ ...b, step: b.z }));
  const { bricks: finalBricks } = normalizeSteps(intactRestored);

  return summarizeBricks(finalBricks);
}
