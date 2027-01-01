/**
 * LDU (LDraw Units) & Dimension Standards
 * 1 LDU = 0.4 mm
 */
export const LDU = {
  MM_PER_LDU: 0.4,
  STUD_WIDTH: 20,       // 8.0 mm
  STUD_DEPTH: 20,       // 8.0 mm
  BRICK_HEIGHT: 24,     // 9.6 mm (3 plates)
  PLATE_HEIGHT: 8,      // 3.2 mm
  STUD_RADIUS: 6,       // 2.4 mm (diameter 4.8 mm = 12 LDU)
  STUD_HEIGHT: 4        // 1.6 mm
};

/**
 * Standard Brick Catalog with LDraw IDs, dimensions (in studs: width, depth, heightPlates), and weights (g).
 * Note: In official LDraw parts, rectangular bricks/plates/tiles have their LONG axis along X.
 */
export const BRICK_TYPES = {
  // --- STANDARD BRICKS (3 plates high) ---
  'BRICK_2x8': { id: '3007', name: 'Brick 2 x 8', width: 2, depth: 8, heightPlates: 3, weight: 4.55, category: 'brick' },
  'BRICK_2x6': { id: '2456', name: 'Brick 2 x 6', width: 2, depth: 6, heightPlates: 3, weight: 3.45, category: 'brick' },
  'BRICK_2x4': { id: '3001', name: 'Brick 2 x 4', width: 2, depth: 4, heightPlates: 3, weight: 2.32, category: 'brick' },
  'BRICK_2x3': { id: '3002', name: 'Brick 2 x 3', width: 2, depth: 3, heightPlates: 3, weight: 1.76, category: 'brick' },
  'BRICK_2x2': { id: '3003', name: 'Brick 2 x 2', width: 2, depth: 2, heightPlates: 3, weight: 1.18, category: 'brick' },
  'BRICK_1x8': { id: '3008', name: 'Brick 1 x 8', width: 1, depth: 8, heightPlates: 3, weight: 2.45, category: 'brick' },
  'BRICK_1x6': { id: '3009', name: 'Brick 1 x 6', width: 1, depth: 6, heightPlates: 3, weight: 1.84, category: 'brick' },
  'BRICK_1x4': { id: '3010', name: 'Brick 1 x 4', width: 1, depth: 4, heightPlates: 3, weight: 1.25, category: 'brick' },
  'BRICK_1x3': { id: '3622', name: 'Brick 1 x 3', width: 1, depth: 3, heightPlates: 3, weight: 0.94, category: 'brick' },
  'BRICK_1x2': { id: '3004', name: 'Brick 1 x 2', width: 1, depth: 2, heightPlates: 3, weight: 0.63, category: 'brick' },
  'BRICK_1x2_CLEAR': { id: '3065', name: 'Brick 1 x 2 without Bottom Tube', width: 1, depth: 2, heightPlates: 3, weight: 0.55, category: 'brick' },
  'BRICK_1x1': { id: '3005', name: 'Brick 1 x 1', width: 1, depth: 1, heightPlates: 3, weight: 0.42, category: 'brick' },

  // --- PLATES (1 plate high) ---
  'PLATE_16x16': { id: '91405', name: 'Plate 16 x 16', width: 16, depth: 16, heightPlates: 1, weight: 28.0, category: 'plate' },
  'PLATE_8x8': { id: '41539', name: 'Plate 8 x 8', width: 8, depth: 8, heightPlates: 1, weight: 7.50, category: 'plate' },
  'PLATE_6x8': { id: '3036', name: 'Plate 6 x 8', width: 6, depth: 8, heightPlates: 1, weight: 5.60, category: 'plate' },
  'PLATE_6x6': { id: '3958', name: 'Plate 6 x 6', width: 6, depth: 6, heightPlates: 1, weight: 4.20, category: 'plate' },
  'PLATE_4x8': { id: '3035', name: 'Plate 4 x 8', width: 4, depth: 8, heightPlates: 1, weight: 3.70, category: 'plate' },
  'PLATE_4x6': { id: '3032', name: 'Plate 4 x 6', width: 4, depth: 6, heightPlates: 1, weight: 2.80, category: 'plate' },
  'PLATE_4x4': { id: '3031', name: 'Plate 4 x 4', width: 4, depth: 4, heightPlates: 1, weight: 1.86, category: 'plate' },
  'PLATE_2x8': { id: '3034', name: 'Plate 2 x 8', width: 2, depth: 8, heightPlates: 1, weight: 1.88, category: 'plate' },
  'PLATE_2x6': { id: '3795', name: 'Plate 2 x 6', width: 2, depth: 6, heightPlates: 1, weight: 1.42, category: 'plate' },
  'PLATE_2x4': { id: '3020', name: 'Plate 2 x 4', width: 2, depth: 4, heightPlates: 1, weight: 0.96, category: 'plate' },
  'PLATE_2x3': { id: '3021', name: 'Plate 2 x 3', width: 2, depth: 3, heightPlates: 1, weight: 0.72, category: 'plate' },
  'PLATE_2x2': { id: '3022', name: 'Plate 2 x 2', width: 2, depth: 2, heightPlates: 1, weight: 0.50, category: 'plate' },
  'PLATE_1x8': { id: '3460', name: 'Plate 1 x 8', width: 1, depth: 8, heightPlates: 1, weight: 0.98, category: 'plate' },
  'PLATE_1x6': { id: '3666', name: 'Plate 1 x 6', width: 1, depth: 6, heightPlates: 1, weight: 0.74, category: 'plate' },
  'PLATE_1x4': { id: '3710', name: 'Plate 1 x 4', width: 1, depth: 4, heightPlates: 1, weight: 0.52, category: 'plate' },
  'PLATE_1x3': { id: '3623', name: 'Plate 1 x 3', width: 1, depth: 3, heightPlates: 1, weight: 0.38, category: 'plate' },
  'PLATE_1x2': { id: '3023', name: 'Plate 1 x 2', width: 1, depth: 2, heightPlates: 1, weight: 0.28, category: 'plate' },
  'PLATE_1x1': { id: '3024', name: 'Plate 1 x 1', width: 1, depth: 1, heightPlates: 1, weight: 0.18, category: 'plate' },

  // --- SMOOTH TILES (1 plate high, no top studs) ---
  'TILE_2x4': { id: '87079', name: 'Tile 2 x 4', width: 2, depth: 4, heightPlates: 1, weight: 0.92, category: 'tile' },
  'TILE_2x3': { id: '26603', name: 'Tile 2 x 3', width: 2, depth: 3, heightPlates: 1, weight: 0.70, category: 'tile' },
  'TILE_2x2': { id: '3068b', name: 'Tile 2 x 2 with Groove', width: 2, depth: 2, heightPlates: 1, weight: 0.48, category: 'tile' },
  'TILE_1x8': { id: '4162', name: 'Tile 1 x 8', width: 1, depth: 8, heightPlates: 1, weight: 0.95, category: 'tile' },
  'TILE_1x6': { id: '6636', name: 'Tile 1 x 6', width: 1, depth: 6, heightPlates: 1, weight: 0.72, category: 'tile' },
  'TILE_1x4': { id: '2431', name: 'Tile 1 x 4', width: 1, depth: 4, heightPlates: 1, weight: 0.49, category: 'tile' },
  'TILE_1x3': { id: '63864', name: 'Tile 1 x 3', width: 1, depth: 3, heightPlates: 1, weight: 0.36, category: 'tile' },
  'TILE_1x2': { id: '3069b', name: 'Tile 1 x 2 with Groove', width: 1, depth: 2, heightPlates: 1, weight: 0.26, category: 'tile' },
  'TILE_1x1': { id: '3070b', name: 'Tile 1 x 1 with Groove', width: 1, depth: 1, heightPlates: 1, weight: 0.16, category: 'tile' },

  // --- PANELS (glass panes & thin architectural walls) ---
  'PANEL_1x2x2': { id: '4864b', name: 'Panel 1 x 2 x 2', width: 1, depth: 2, heightPlates: 6, weight: 0.75, category: 'panel' },
  'PANEL_1x4x3': { id: '60581', name: 'Panel 1 x 4 x 3', width: 1, depth: 4, heightPlates: 9, weight: 1.95, category: 'panel' },
  'PANEL_1x6x5': { id: '59349', name: 'Panel 1 x 6 x 5', width: 1, depth: 6, heightPlates: 15, weight: 4.80, category: 'panel' },

  // --- ROUND / LAMP DETAILS ---
  'ROUND_BRICK_1x1': { id: '3062b', name: 'Brick Round 1 x 1', width: 1, depth: 1, heightPlates: 3, weight: 0.35, category: 'round_brick' },
  'ROUND_BRICK_2x2': { id: '3941', name: 'Brick Round 2 x 2', width: 2, depth: 2, heightPlates: 3, weight: 1.05, category: 'round_brick' },
  'CONE_1x1': { id: '4589b', name: 'Cone 1 x 1', width: 1, depth: 1, heightPlates: 3, weight: 0.28, category: 'round_brick' },

  // --- SLOPES ---
  'SLOPE_45_2x4': { id: '3037', name: 'Slope 45 2 x 4', width: 2, depth: 4, heightPlates: 3, weight: 1.95, category: 'slope' },
  'SLOPE_45_2x2': { id: '3039', name: 'Slope 45 2 x 2', width: 2, depth: 2, heightPlates: 3, weight: 1.05, category: 'slope' },
  'SLOPE_45_1x2': { id: '3040b', name: 'Slope 45 2 x 1', width: 1, depth: 2, heightPlates: 3, weight: 0.56, category: 'slope' },
  'SLOPE_30_1x1': { id: '54200', name: 'Slope 30 1 x 1 x 2/3', width: 1, depth: 1, heightPlates: 2, weight: 0.22, category: 'slope' },

  // --- MOSAIC SPECIAL PARTS (1x1) ---
  'ROUND_PLATE_1x1': { id: '4073', name: 'Plate Round 1 x 1', width: 1, depth: 1, heightPlates: 1, weight: 0.14, category: 'round_plate' },
  'ROUND_TILE_1x1': { id: '98138', name: 'Tile Round 1 x 1', width: 1, depth: 1, heightPlates: 1, weight: 0.13, category: 'round_tile' },

  // --- TRANSPARENT SUPPORT PILLAR ---
  'SUPPORT_1x1': { id: '3005', name: 'Support Column 1 x 1', width: 1, depth: 1, heightPlates: 3, weight: 0.42, category: 'support' }
};

const PART_ID_LOOKUP = new Map();
for (const [typeKey, def] of Object.entries(BRICK_TYPES)) {
  if (typeKey === 'SUPPORT_1x1') continue;
  PART_ID_LOOKUP.set(def.id.toLowerCase(), { type: typeKey, ...def });
}

const PART_ID_ALIASES = {
  '3040': '3040b',
  '3040a': '3040b',
  '3069': '3069b',
  '3069a': '3069b',
  '3070': '3070b',
  '3070a': '3070b',
  '3068': '3068b',
  '3068a': '3068b',
  '3062': '3062b',
  '3062a': '3062b',
  '4589': '4589b',
  '4589a': '4589b',
  '4864': '4864b',
  '4864a': '4864b'
};

/**
 * Resolve a brick definition by LDraw part ID (case-insensitive, strips .dat and resolves common aliases).
 */
export function getBrickTypeByPartId(partId) {
  if (!partId) return null;
  const clean = String(partId)
    .trim()
    .replace(/\\/g, '/')
    .split('/')
    .pop()
    .replace(/\.dat$/i, '')
    .toLowerCase();
  const canonical = PART_ID_ALIASES[clean] || clean;
  return PART_ID_LOOKUP.get(canonical) || null;
}

/**
 * Standard Cost Estimates (in Euros per part)
 */
export const PRICING = {
  LEGO_AVG_PRICE_PER_PART: 0.085,
  GOBRICKS_AVG_PRICE_PER_PART: 0.032
};

/**
 * Common Baseplate Dimensions for Mosaics
 */
export const BASEPLATE_PRESETS = [
  { id: '16x16', name: '16 x 16 (LEGO Art Modul)', width: 16, depth: 16 },
  { id: '32x32', name: '32 x 32 (Standard Grundplatte)', width: 32, depth: 32 },
  { id: '48x48', name: '48 x 48 (Große Grundplatte)', width: 48, depth: 48 },
  { id: '64x64', name: '64 x 64 (XL Wandbild)', width: 64, depth: 64 },
  { id: 'custom', name: 'Freiform (Eigene Maße)', width: null, depth: null }
];

/**
 * Remaps sparse step indices on placedBricks to consecutive integers 0, 1, ..., maxSteps - 1.
 * Returns a new array of brick objects (without mutating the input array or elements) and maxSteps.
 */
export function normalizeSteps(placedBricks) {
  if (!placedBricks || placedBricks.length === 0) {
    return { bricks: [], maxSteps: 1 };
  }

  const uniqueSteps = Array.from(new Set(placedBricks.map((b) => b.step ?? b.z ?? 0))).sort((a, b) => a - b);
  const stepMap = new Map();
  uniqueSteps.forEach((origStep, idx) => stepMap.set(origStep, idx));

  const bricks = placedBricks.map((b) => ({
    ...b,
    step: stepMap.get(b.step ?? b.z ?? 0)
  }));

  return {
    bricks,
    maxSteps: Math.max(1, uniqueSteps.length)
  };
}

/**
 * Strips trailing " (ColorName)" suffix from a part display name if present.
 */
export function getCleanPartName(brick) {
  const def = brick.type ? BRICK_TYPES[brick.type] : null;
  if (def) return def.name;
  const raw = brick.name || brick.partId || 'Brick';
  const parenIdx = raw.lastIndexOf(' (');
  return parenIdx > 0 && raw.endsWith(')') ? raw.slice(0, parenIdx) : raw;
}

/**
 * Computes consistent summary statistics, BOM, weight, cost, and bounds for any brick list.
 */
export function summarizeBricks(placedBricks) {
  const bricks = placedBricks || [];
  const partsMap = new Map();
  let totalWeight = 0;
  let maxPlatesZ = 0;
  let maxStepVal = 0;
  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let minZ = Infinity;

  for (const b of bricks) {
    const w = typeof b.weight === 'number' ? b.weight : (BRICK_TYPES[b.type]?.weight ?? 0.4);
    totalWeight += w;

    const topZ = (b.z || 0) + (b.heightPlates || 1);
    if (topZ > maxPlatesZ) maxPlatesZ = topZ;
    if ((b.step || 0) > maxStepVal) maxStepVal = b.step || 0;

    minX = Math.min(minX, b.x || 0);
    maxX = Math.max(maxX, (b.x || 0) + (b.width || 1));
    minY = Math.min(minY, b.y || 0);
    maxY = Math.max(maxY, (b.y || 0) + (b.depth || 1));
    minZ = Math.min(minZ, b.z || 0);

    const color = b.color || { id: 15, name: 'White', hex: '#FFFFFF' };
    const cleanName = getCleanPartName(b);
    const bomKey = `${b.partId}_${color.id}`;
    if (!partsMap.has(bomKey)) {
      partsMap.set(bomKey, {
        partId: b.partId,
        name: cleanName,
        color,
        count: 0,
        weightEach: w,
        category: b.category || BRICK_TYPES[b.type]?.category || 'brick'
      });
    }
    partsMap.get(bomKey).count++;
  }

  const totalParts = bricks.length;
  const estimatedCostLego = Math.round(totalParts * PRICING.LEGO_AVG_PRICE_PER_PART * 100) / 100;
  const estimatedCostGoBricks = Math.round(totalParts * PRICING.GOBRICKS_AVG_PRICE_PER_PART * 100) / 100;
  const distinctSteps = bricks.length > 0
    ? new Set(bricks.map((b) => b.step ?? 0)).size
    : 1;

  return {
    placedBricks: bricks,
    totalParts,
    totalWeight: Math.round(totalWeight * 10) / 10,
    estimatedCostLego,
    estimatedCostGoBricks,
    partsSummary: Array.from(partsMap.values()).sort((a, b) => b.count - a.count),
    maxSteps: Math.max(1, distinctSteps, maxStepVal + 1 > 0 ? distinctSteps : 1),
    maxPlatesZ: Math.max(1, maxPlatesZ),
    dimensionsStuds: bricks.length > 0
      ? {
          width: Math.max(1, maxX - minX),
          depth: Math.max(1, maxY - minY),
          heightPlates: Math.max(1, maxPlatesZ - Math.max(0, minZ))
        }
      : { width: 0, depth: 0, heightPlates: 0 }
  };
}
