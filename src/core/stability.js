import { getColorById } from './palette.js';

/**
 * Center of Mass & Tipping Risk Analysis + Collector Display Baseplate Builder
 */

const BLACK_COLOR = getColorById(0);

export function analyzeStabilityAndBase(voxelGrid) {
  const { sizeX, sizeY, sizeZ, voxels } = voxelGrid;

  if (!voxels || voxels.size === 0) {
    return {
      centerOfMass: { x: 0, y: 0, z: 0 },
      footprint: { width: 0, depth: 0, count: 0, minX: 0, maxX: 0, minY: 0, maxY: 0 },
      isTippingRisk: false,
      baseVoxels: []
    };
  }

  let totalMass = 0;
  let sumX = 0, sumY = 0, sumZ = 0;
  let minFootX = Infinity, maxFootX = -Infinity;
  let minFootY = Infinity, maxFootY = -Infinity;
  let minAllX = Infinity, maxAllX = -Infinity;
  let minAllY = Infinity, maxAllY = -Infinity;
  let groundVoxelCount = 0;

  for (const v of voxels.values()) {
    if (v.isSupport) continue;

    totalMass += 1;
    sumX += v.x;
    sumY += v.y;
    sumZ += v.z;

    if (v.x < minAllX) minAllX = v.x;
    if (v.x > maxAllX) maxAllX = v.x;
    if (v.y < minAllY) minAllY = v.y;
    if (v.y > maxAllY) maxAllY = v.y;

    if (v.z === 0) {
      groundVoxelCount++;
      if (v.x < minFootX) minFootX = v.x;
      if (v.x > maxFootX) maxFootX = v.x;
      if (v.y < minFootY) minFootY = v.y;
      if (v.y > maxFootY) maxFootY = v.y;
    }
  }

  if (totalMass === 0) {
    return {
      centerOfMass: { x: 0, y: 0, z: 0 },
      footprint: { width: 0, depth: 0, count: 0, minX: 0, maxX: 0, minY: 0, maxY: 0 },
      isTippingRisk: false,
      baseVoxels: []
    };
  }

  const comX = sumX / totalMass;
  const comY = sumY / totalMass;
  const comZ = sumZ / totalMass;

  // Guard when groundVoxelCount === 0 (avoids Infinity / NaN bugs)
  if (groundVoxelCount === 0) {
    return {
      centerOfMass: { x: comX, y: comY, z: comZ },
      footprint: {
        width: 0,
        depth: 0,
        count: 0,
        minX: minAllX,
        maxX: maxAllX,
        minY: minAllY,
        maxY: maxAllY
      },
      isTippingRisk: true,
      baseVoxels: []
    };
  }

  const footprintWidth = maxFootX - minFootX + 1;
  const footprintDepth = maxFootY - minFootY + 1;

  const marginX = (comX - minFootX) / Math.max(1, footprintWidth);
  const marginY = (comY - minFootY) / Math.max(1, footprintDepth);

  // Account for plate height vs stud width aspect ratio (1 plate = 0.4 stud height)
  const heightInStuds = sizeZ * 0.4;
  const isTall = heightInStuds > Math.max(footprintWidth, footprintDepth) * 2.2;
  const isOffCenter = marginX < 0.18 || marginX > 0.82 || marginY < 0.18 || marginY > 0.82;
  const isSmallFootprint = groundVoxelCount < totalMass * 0.04 && groundVoxelCount < 16;

  const isTippingRisk = isTall || isOffCenter || isSmallFootprint;

  return {
    centerOfMass: { x: comX, y: comY, z: comZ },
    footprint: {
      width: footprintWidth,
      depth: footprintDepth,
      count: groundVoxelCount,
      minX: minFootX,
      maxX: maxFootX,
      minY: minFootY,
      maxY: maxFootY
    },
    isTippingRisk,
    baseVoxels: []
  };
}

/**
 * Adds a sleek black display baseplate underneath the entire model (at z = 0)
 * and shifts all existing model/support voxels up by +1 plate without any collisions.
 * Outer border studs are flagged as smooth tiles for a collector-set look.
 */
export function applyDisplayBaseplate(voxelGrid, stabilityData = null) {
  const { sizeX, sizeY, sizeZ, voxels } = voxelGrid;
  if (!voxels || voxels.size === 0) return voxelGrid;

  const stats = stabilityData || analyzeStabilityAndBase(voxelGrid);

  // Compute full horizontal span of the model (including supports) so nothing overhangs
  let minX = stats.footprint?.minX ?? Infinity;
  let maxX = stats.footprint?.maxX ?? -Infinity;
  let minY = stats.footprint?.minY ?? Infinity;
  let maxY = stats.footprint?.maxY ?? -Infinity;

  for (const v of voxels.values()) {
    if (v.x < minX) minX = v.x;
    if (v.x > maxX) maxX = v.x;
    if (v.y < minY) minY = v.y;
    if (v.y > maxY) maxY = v.y;
  }

  const pad = 2;
  const baseX1 = minX - pad;
  const baseX2 = maxX + pad;
  const baseY1 = minY - pad;
  const baseY2 = maxY + pad;

  // Shift coordinates so the baseplate starts cleanly at (0, 0)
  const shiftX = -baseX1;
  const shiftY = -baseY1;
  const newSizeX = baseX2 - baseX1 + 1;
  const newSizeY = baseY2 - baseY1 + 1;
  const newSizeZ = sizeZ + 1;

  const newVoxels = new Map();

  // 1. Add shifted model & support voxels at z + 1
  for (const v of voxels.values()) {
    const nx = v.x + shiftX;
    const ny = v.y + shiftY;
    const nz = v.z + 1;
    newVoxels.set(`${nx},${ny},${nz}`, {
      ...v,
      x: nx,
      y: ny,
      z: nz
    });
  }

  // 2. Add black baseplate at z = 0 (tiled outer rim)
  for (let x = 0; x < newSizeX; x++) {
    for (let y = 0; y < newSizeY; y++) {
      const k = `${x},${y},0`;
      const isBorder = x === 0 || y === 0 || x === newSizeX - 1 || y === newSizeY - 1;
      const hasAbove = newVoxels.has(`${x},${y},1`);
      newVoxels.set(k, {
        x,
        y,
        z: 0,
        color: BLACK_COLOR,
        isSurface: true,
        isSupport: false,
        isBase: true,
        slope: null,
        isTile: isBorder && !hasAbove
      });
    }
  }

  return {
    ...voxelGrid,
    sizeX: Math.max(sizeX + shiftX, newSizeX),
    sizeY: Math.max(sizeY + shiftY, newSizeY),
    sizeZ: newSizeZ,
    voxels: newVoxels,
    totalVoxels: newVoxels.size,
    hasBaseplate: true
  };
}
