import { BRICK_TYPES, normalizeSteps, summarizeBricks } from './constants.js';

/**
 * Multi-Layer Interlocking Brick Solver with True Slopes & Smooth Top Tiles
 *
 * Passes:
 *   A. Real 45° Slopes (3040b 1x2, merged 3039 2x2) & 30° Cheese Slopes (54200 1x1)
 *   B. Merged Smooth Top Tiles (2x4, 2x2, 1x4, 1x3, 1x2, 1x1)
 *   C. Standard Bricks & Plates with interlocking seam-staggering & cross-grain heuristic
 */

// Seeded PRNG (Mulberry32)
function createRng(seed = 42) {
  let s = seed | 0;
  return function () {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const BRICK_TEMPLATES = [
  { type: 'BRICK_2x4', w: 2, d: 4, h: 3 },
  { type: 'BRICK_2x4', w: 4, d: 2, h: 3 },
  { type: 'BRICK_2x3', w: 2, d: 3, h: 3 },
  { type: 'BRICK_2x3', w: 3, d: 2, h: 3 },
  { type: 'BRICK_2x2', w: 2, d: 2, h: 3 },
  { type: 'BRICK_1x6', w: 1, d: 6, h: 3 },
  { type: 'BRICK_1x6', w: 6, d: 1, h: 3 },
  { type: 'BRICK_1x4', w: 1, d: 4, h: 3 },
  { type: 'BRICK_1x4', w: 4, d: 1, h: 3 },
  { type: 'BRICK_1x3', w: 1, d: 3, h: 3 },
  { type: 'BRICK_1x3', w: 3, d: 1, h: 3 },
  { type: 'BRICK_1x2', w: 1, d: 2, h: 3 },
  { type: 'BRICK_1x2', w: 2, d: 1, h: 3 },
  { type: 'BRICK_1x1', w: 1, d: 1, h: 3 }
];

const PLATE_TEMPLATES = [
  { type: 'PLATE_2x4', w: 2, d: 4, h: 1 },
  { type: 'PLATE_2x4', w: 4, d: 2, h: 1 },
  { type: 'PLATE_2x3', w: 2, d: 3, h: 1 },
  { type: 'PLATE_2x3', w: 3, d: 2, h: 1 },
  { type: 'PLATE_2x2', w: 2, d: 2, h: 1 },
  { type: 'PLATE_1x6', w: 1, d: 6, h: 1 },
  { type: 'PLATE_1x6', w: 6, d: 1, h: 1 },
  { type: 'PLATE_1x4', w: 1, d: 4, h: 1 },
  { type: 'PLATE_1x4', w: 4, d: 1, h: 1 },
  { type: 'PLATE_1x3', w: 1, d: 3, h: 1 },
  { type: 'PLATE_1x3', w: 3, d: 1, h: 1 },
  { type: 'PLATE_1x2', w: 1, d: 2, h: 1 },
  { type: 'PLATE_1x2', w: 2, d: 1, h: 1 },
  { type: 'PLATE_1x1', w: 1, d: 1, h: 1 }
];

const TILE_TEMPLATES = [
  { type: 'TILE_2x4', w: 2, d: 4, h: 1 },
  { type: 'TILE_2x4', w: 4, d: 2, h: 1 },
  { type: 'TILE_2x2', w: 2, d: 2, h: 1 },
  { type: 'TILE_1x4', w: 1, d: 4, h: 1 },
  { type: 'TILE_1x4', w: 4, d: 1, h: 1 },
  { type: 'TILE_1x3', w: 1, d: 3, h: 1 },
  { type: 'TILE_1x3', w: 3, d: 1, h: 1 },
  { type: 'TILE_1x2', w: 1, d: 2, h: 1 },
  { type: 'TILE_1x2', w: 2, d: 1, h: 1 },
  { type: 'TILE_1x1', w: 1, d: 1, h: 1 }
];

// Slope directions indicate which direction the slope DROPS downward (toward the low edge)
const CARDINAL_DIRS = [
  { dir: 'S', dx: 0, dy: -1, rot: 0 },
  { dir: 'N', dx: 0, dy: 1, rot: 180 },
  { dir: 'E', dx: 1, dy: 0, rot: 90 },
  { dir: 'W', dx: -1, dy: 0, rot: 270 }
];

export function solveBrickLayout(voxelGrid, options = {}) {
  const {
    brickRatio = 0.7,
    seed = 42,
    useSlopes = true,
    useCheeseSlopes = false,
    useTiles = true,
    initialCellOwner = null,
    initialBrickBounds = null
  } = options;

  const rng = createRng(seed);
  const { sizeX, sizeY, sizeZ, voxels } = voxelGrid;

  const remaining = new Map(voxels);
  const placedBricks = [];
  const cellOwner = initialCellOwner ? new Map(initialCellOwner) : new Map();
  const brickBounds = initialBrickBounds ? new Map(initialBrickBounds) : new Map();

  let keyCounter = 0;
  const nextKey = (prefix, x, y, z) => `${prefix}_${x}_${y}_${z}_${seed}_${keyCounter++}`;

  const registerBrick = (brick) => {
    placedBricks.push(brick);
    brickBounds.set(brick.key, {
      x1: brick.x,
      x2: brick.x + brick.width,
      y1: brick.y,
      y2: brick.y + brick.depth
    });
    for (let dx = 0; dx < brick.width; dx++) {
      for (let dy = 0; dy < brick.depth; dy++) {
        for (let dz = 0; dz < brick.heightPlates; dz++) {
          cellOwner.set(`${brick.x + dx},${brick.y + dy},${brick.z + dz}`, brick.key);
        }
      }
    }
  };

  // Precompute voxel bounds (supports arbitrary offsets in cavity repacking)
  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;
  for (const v of voxels.values()) {
    if (v.x < minX) minX = v.x;
    if (v.x > maxX) maxX = v.x;
    if (v.y < minY) minY = v.y;
    if (v.y > maxY) maxY = v.y;
    if (v.z < minZ) minZ = v.z;
    if (v.z > maxZ) maxZ = v.z;
  }

  if (voxels.size === 0) {
    return summarizeBricks([]);
  }

  const startX = Math.min(0, minX);
  const endX = Math.max(sizeX - 1, maxX);
  const startY = Math.min(0, minY);
  const endY = Math.max(sizeY - 1, maxY);
  const startZ = Math.min(0, minZ);
  const endZ = Math.max(sizeZ - 1, maxZ);

  // --- PASS A: Real 45° 1x2 Slopes (3040b), merged 2x2 Slopes (3039), and 30° Cheese Slopes (54200) ---
  if (useSlopes) {
    const slopeBricks = [];

    for (let z = startZ; z <= endZ; z++) {
      for (let x = startX; x <= endX; x++) {
        for (let y = startY; y <= endY; y++) {
          const hk = `${x},${y},${z}`;
          const hv = remaining.get(hk);
          if (!hv || hv.isSupport || hv.isBase || hv.color?.isTrans) continue;

          // 1) Try 45° 1x2 Slope (high stud at (x,y,z..z+2), low step at (lx,ly,z))
          const hv1 = remaining.get(`${x},${y},${z + 1}`);
          const hv2 = remaining.get(`${x},${y},${z + 2}`);
          if (
            hv1 && hv2 &&
            !hv1.isSupport && !hv2.isSupport &&
            !hv1.isBase && !hv2.isBase &&
            !hv1.color?.isTrans && !hv2.color?.isTrans &&
            hv1.color.id === hv.color.id &&
            hv2.color.id === hv.color.id
          ) {
            let placed45 = false;
            for (const c of CARDINAL_DIRS) {
              const lx = x + c.dx;
              const ly = y + c.dy;
              const lv = remaining.get(`${lx},${ly},${z}`);
              if (
                lv &&
                !lv.isSupport &&
                !lv.isBase &&
                !lv.color?.isTrans &&
                lv.color.id === hv.color.id &&
                !voxels.has(`${lx},${ly},${z + 1}`) &&
                !voxels.has(`${lx},${ly},${z + 2}`)
              ) {
                // Consume all 4 voxels of the 45° 1x2 slope!
                remaining.delete(`${x},${y},${z}`);
                remaining.delete(`${x},${y},${z + 1}`);
                remaining.delete(`${x},${y},${z + 2}`);
                remaining.delete(`${lx},${ly},${z}`);

                const bx = Math.min(x, lx);
                const by = Math.min(y, ly);
                const bw = c.dx !== 0 ? 2 : 1;
                const bd = c.dy !== 0 ? 2 : 1;

                slopeBricks.push({
                  x: bx,
                  y: by,
                  z,
                  width: bw,
                  depth: bd,
                  heightPlates: 3,
                  color: hv.color,
                  slopeDir: c.dir,
                  rotation: c.rot
                });
                placed45 = true;
                break;
              }
            }
            if (placed45) continue;
          }

          // 2) Try 30° 1x1 Cheese Slope (54200, h=2) only when explicitly enabled
          if (
            useCheeseSlopes &&
            hv1 &&
            !hv1.isSupport &&
            !hv1.isBase &&
            !hv1.color?.isTrans &&
            hv1.color.id === hv.color.id &&
            !voxels.has(`${x},${y},${z + 2}`)
          ) {
            // Check opposite neighbor pair where high side is occupied at z+1 and low side is empty at z+1
            let matchedDir = null;
            for (const c of CARDINAL_DIRS) {
              const lowEmpty = !voxels.has(`${x + c.dx},${y + c.dy},${z + 1}`);
              const highSolid = voxels.has(`${x - c.dx},${y - c.dy},${z + 1}`);
              if (lowEmpty && highSolid) {
                matchedDir = c;
                break;
              }
            }
            if (matchedDir) {
              remaining.delete(`${x},${y},${z}`);
              remaining.delete(`${x},${y},${z + 1}`);
              const def = BRICK_TYPES['SLOPE_30_1x1'];
              registerBrick({
                key: nextKey('cheese', x, y, z),
                type: 'SLOPE_30_1x1',
                partId: def.id,
                name: `${def.name} (${hv.color.name})`,
                color: hv.color,
                x,
                y,
                z,
                width: 1,
                depth: 1,
                heightPlates: 2,
                slopeDir: matchedDir.dir,
                rotation: matchedDir.rot,
                weight: def.weight,
                category: def.category,
                isSupport: false,
                step: z
              });
            }
          }
        }
      }
    }

    // Merge adjacent identical-direction 45° 1x2 slopes into 2x2 Slopes (3039)
    const usedSlopeIdx = new Set();
    for (let i = 0; i < slopeBricks.length; i++) {
      if (usedSlopeIdx.has(i)) continue;
      const a = slopeBricks[i];
      let merged = false;

      for (let j = i + 1; j < slopeBricks.length; j++) {
        if (usedSlopeIdx.has(j)) continue;
        const b = slopeBricks[j];
        if (
          a.z === b.z &&
          a.slopeDir === b.slopeDir &&
          a.color.id === b.color.id &&
          a.width === b.width &&
          a.depth === b.depth
        ) {
          const isNS = a.slopeDir === 'N' || a.slopeDir === 'S';
          const adj = isNS
            ? (a.y === b.y && Math.abs(a.x - b.x) === 1)
            : (a.x === b.x && Math.abs(a.y - b.y) === 1);
          if (adj) {
            usedSlopeIdx.add(i);
            usedSlopeIdx.add(j);
            const def = BRICK_TYPES['SLOPE_45_2x2'];
            const mx = Math.min(a.x, b.x);
            const my = Math.min(a.y, b.y);
            registerBrick({
              key: nextKey('slope2x2', mx, my, a.z),
              type: 'SLOPE_45_2x2',
              partId: def.id,
              name: `${def.name} (${a.color.name})`,
              color: a.color,
              x: mx,
              y: my,
              z: a.z,
              width: 2,
              depth: 2,
              heightPlates: 3,
              slopeDir: a.slopeDir,
              rotation: a.rotation,
              weight: def.weight,
              category: def.category,
              isSupport: false,
              step: a.z
            });
            merged = true;
            break;
          }
        }
      }

      if (!merged) {
        usedSlopeIdx.add(i);
        const def = BRICK_TYPES['SLOPE_45_1x2'];
        registerBrick({
          key: nextKey('slope1x2', a.x, a.y, a.z),
          type: 'SLOPE_45_1x2',
          partId: def.id,
          name: `${def.name} (${a.color.name})`,
          color: a.color,
          x: a.x,
          y: a.y,
          z: a.z,
          width: a.width,
          depth: a.depth,
          heightPlates: 3,
          slopeDir: a.slopeDir,
          rotation: a.rotation,
          weight: def.weight,
          category: def.category,
          isSupport: false,
          step: a.z
        });
      }
    }
  }

  // --- PASS B: Smooth Merged Top Tiles ---
  if (useTiles) {
    const isTileCandidate = (v) => {
      if (!v || v.isSupport || v.color?.isTrans) return false;
      if (voxels.has(`${v.x},${v.y},${v.z + 1}`)) return false;
      // Place tiles on exposed model tops (z > 0) or flagged baseplate rim tiles
      return v.isTile || v.z > 0;
    };

    for (let z = startZ; z <= endZ; z++) {
      for (let x = startX; x <= endX; x++) {
        for (let y = startY; y <= endY; y++) {
          const v = remaining.get(`${x},${y},${z}`);
          if (!isTileCandidate(v)) continue;

          // Choose largest fitting tile template
          let chosen = null;
          for (const t of TILE_TEMPLATES) {
            let fits = true;
            for (let dx = 0; dx < t.w && fits; dx++) {
              for (let dy = 0; dy < t.d && fits; dy++) {
                const tv = remaining.get(`${x + dx},${y + dy},${z}`);
                if (!tv || tv.color.id !== v.color.id || !isTileCandidate(tv)) {
                  fits = false;
                }
              }
            }
            if (fits) {
              chosen = t;
              break;
            }
          }

          if (chosen) {
            const def = BRICK_TYPES[chosen.type];
            for (let dx = 0; dx < chosen.w; dx++) {
              for (let dy = 0; dy < chosen.d; dy++) {
                remaining.delete(`${x + dx},${y + dy},${z}`);
              }
            }
            registerBrick({
              key: nextKey('tile', x, y, z),
              type: chosen.type,
              partId: def.id,
              name: `${def.name} (${v.color.name})`,
              color: v.color,
              x,
              y,
              z,
              width: chosen.w,
              depth: chosen.d,
              heightPlates: 1,
              rotation: chosen.w < chosen.d ? 90 : 0,
              weight: def.weight,
              category: def.category,
              isSupport: false,
              isBase: !!v.isBase,
              step: z
            });
          }
        }
      }
    }
  }

  // --- PASS C: Main Interlocking Bricks & Plates ---
  const jitterAmplitude = seed === 42 ? 1.5 : 18.0;

  const canFitTemplate = (x, y, z, t, colorId, isSupport) => {
    for (let dx = 0; dx < t.w; dx++) {
      for (let dy = 0; dy < t.d; dy++) {
        for (let dz = 0; dz < t.h; dz++) {
          const target = remaining.get(`${x + dx},${y + dy},${z + dz}`);
          if (
            !target ||
            target.color.id !== colorId ||
            !!target.isSupport !== !!isSupport
          ) {
            return false;
          }
        }
      }
    }
    return true;
  };

  const scoreCandidate = (x, y, z, t, preferHorizontal) => {
    const area = t.w * t.d;
    let score = area * 14;

    // Height preference from brickRatio slider
    if (t.h === 3) {
      score += brickRatio * 55;
    } else {
      score += (1 - brickRatio) * 18;
    }

    // Interlocking check against layer directly below (z - 1)
    if (z > startZ) {
      const belowKeys = new Set();
      let alignedSeams = 0;

      for (let dx = 0; dx < t.w; dx++) {
        for (let dy = 0; dy < t.d; dy++) {
          const bk = cellOwner.get(`${x + dx},${y + dy},${z - 1}`);
          if (bk) belowKeys.add(bk);
        }
      }

      const bridgedCount = belowKeys.size;
      if (bridgedCount > 1) {
        score += 28 * (bridgedCount - 1);
      }

      const cx1 = x, cx2 = x + t.w;
      const cy1 = y, cy2 = y + t.d;
      for (const bk of belowKeys) {
        const bb = brickBounds.get(bk);
        if (!bb) continue;
        if (bb.x1 === cx1) alignedSeams++;
        if (bb.x2 === cx2) alignedSeams++;
        if (bb.y1 === cy1) alignedSeams++;
        if (bb.y2 === cy2) alignedSeams++;
      }
      score -= alignedSeams * 8;
    }

    // Cross-grain alternation: even layers prefer X-long, odd layers prefer Y-long
    if (t.w !== t.d) {
      if ((preferHorizontal && t.w > t.d) || (!preferHorizontal && t.d > t.w)) {
        score += 6;
      }
    }

    // Random jitter for "Modell neu würfeln" variation
    score += rng() * jitterAmplitude;

    return score;
  };

  for (let z = startZ; z <= endZ; z++) {
    const isEven = (z % 2 === 0);
    const layerVoxels = [];

    if (isEven) {
      for (let x = startX; x <= endX; x++) {
        for (let y = startY; y <= endY; y++) {
          const v = remaining.get(`${x},${y},${z}`);
          if (v) layerVoxels.push(v);
        }
      }
    } else {
      for (let y = startY; y <= endY; y++) {
        for (let x = startX; x <= endX; x++) {
          const v = remaining.get(`${x},${y},${z}`);
          if (v) layerVoxels.push(v);
        }
      }
    }

    for (const v of layerVoxels) {
      if (!remaining.has(`${v.x},${v.y},${v.z}`)) continue;

      const isSupport = !!v.isSupport;
      const candidates = [];

      // If brickRatio >= 0.99, try bricks strictly first
      // If brickRatio <= 0.01, use plates only
      // Otherwise evaluate both bricks and plates so interlocking & brickRatio work naturally!
      const considerBricks = brickRatio > 0.01 && (z + 2 <= endZ);
      const considerPlates = brickRatio < 0.99;

      if (considerBricks) {
        for (const t of BRICK_TEMPLATES) {
          if (canFitTemplate(v.x, v.y, z, t, v.color.id, isSupport)) {
            candidates.push({ t, score: scoreCandidate(v.x, v.y, z, t, isEven) });
          }
        }
      }

      if (considerPlates || candidates.length === 0) {
        for (const t of PLATE_TEMPLATES) {
          if (canFitTemplate(v.x, v.y, z, t, v.color.id, isSupport)) {
            candidates.push({ t, score: scoreCandidate(v.x, v.y, z, t, isEven) });
          }
        }
      }

      // Deterministic best candidate pick
      let best = candidates[0];
      for (let i = 1; i < candidates.length; i++) {
        if (candidates[i].score > best.score) best = candidates[i];
      }

      if (best) {
        const t = best.t;
        const def = BRICK_TYPES[t.type];
        for (let dx = 0; dx < t.w; dx++) {
          for (let dy = 0; dy < t.d; dy++) {
            for (let dz = 0; dz < t.h; dz++) {
              remaining.delete(`${v.x + dx},${v.y + dy},${z + dz}`);
            }
          }
        }

        registerBrick({
          key: nextKey(isSupport ? 'support' : t.h === 3 ? 'brick' : 'plate', v.x, v.y, z),
          type: isSupport && t.type === 'BRICK_1x1' ? 'SUPPORT_1x1' : t.type,
          partId: def.id,
          name: `${def.name} (${v.color.name})`,
          color: v.color,
          x: v.x,
          y: v.y,
          z,
          width: t.w,
          depth: t.d,
          heightPlates: t.h,
          // Official LDraw parts align their LONG axis along X -> rotate 90° if depth > width!
          rotation: t.w < t.d ? 90 : 0,
          weight: def.weight,
          category: isSupport ? 'support' : def.category,
          isSupport,
          isBase: !!v.isBase,
          step: z
        });
      }
    }
  }

  const { bricks: normalizedBricks } = normalizeSteps(placedBricks);
  return summarizeBricks(normalizedBricks);
}
