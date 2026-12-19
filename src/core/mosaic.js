import { BRICK_TYPES, normalizeSteps, summarizeBricks } from './constants.js';
import { findClosestLDrawColor, getColorById, hexToRgb } from './palette.js';

/**
 * 2D Mosaic Generator with:
 *   - Real backing plate layer (z = 0, step = 0)
 *   - Aspect-ratio handling ('cover' center-crop or 'fit' proportional height)
 *   - Floyd-Steinberg dithering with exact sRGB error diffusion
 *   - Meaningful multi-step instructions grouped by color
 *   - Full cost/weight/BOM summary via summarizeBricks()
 */
export async function generateMosaic(imageSource, options = {}) {
  const {
    targetWidth = 32,
    targetHeight = 32,
    partType = 'ROUND_PLATE_1x1', // 'ROUND_PLATE_1x1', 'ROUND_TILE_1x1', 'PLATE_1x1', 'TILE_1x1'
    useDithering = true,
    allowExoticColors = false,
    aspectMode = 'cover', // 'cover' | 'fit'
    baseplateColorId = 0 // Black
  } = options;

  const partDef = BRICK_TYPES[partType] || BRICK_TYPES['ROUND_PLATE_1x1'];
  const img = await loadImageElement(imageSource);

  // Determine output grid dimensions & source crop rect
  let outW = Math.max(8, Math.min(96, Math.round(targetWidth)));
  let outH = Math.max(8, Math.min(96, Math.round(targetHeight)));
  let sx = 0, sy = 0, sw = img.width, sh = img.height;

  if (aspectMode === 'fit') {
    const imgAspect = img.height / Math.max(1, img.width);
    outH = Math.max(8, Math.min(96, Math.round(outW * imgAspect)));
  } else {
    // Center-crop source image to match outW / outH without stretching faces
    const targetAspect = outW / outH;
    const srcAspect = img.width / Math.max(1, img.height);
    if (srcAspect > targetAspect) {
      sw = Math.round(img.height * targetAspect);
      sx = Math.round((img.width - sw) / 2);
    } else if (srcAspect < targetAspect) {
      sh = Math.round(img.width / targetAspect);
      sy = Math.round((img.height - sh) / 2);
    }
  }

  return buildMosaicFromCanvas(img, {
    sx, sy, sw, sh,
    outW, outH,
    partType,
    partDef,
    useDithering,
    allowExoticColors,
    baseplateColorId
  });
}

function buildMosaicFromCanvas(img, cfg) {
  const { sx, sy, sw, sh, outW, outH, partType, partDef, useDithering, allowExoticColors, baseplateColorId } = cfg;

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  canvas.width = outW;
  canvas.height = outH;
  // White fill behind transparent PNGs
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, outW, outH);
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);

  const imgData = ctx.getImageData(0, 0, outW, outH);
  const { data, width, height } = imgData;

  return buildMosaicFromPixels(data, width, height, {
    partType,
    partDef,
    useDithering,
    allowExoticColors,
    baseplateColorId
  });
}

/**
 * Pure pixel-buffer mosaic builder (also directly testable in headless Node.js!)
 */
export function buildMosaicFromPixels(rgbaData, width, height, options = {}) {
  const {
    partType = 'ROUND_PLATE_1x1',
    partDef = BRICK_TYPES[partType] || BRICK_TYPES['ROUND_PLATE_1x1'],
    useDithering = true,
    allowExoticColors = false,
    baseplateColorId = 0
  } = options;

  const floatR = new Float32Array(width * height);
  const floatG = new Float32Array(width * height);
  const floatB = new Float32Array(width * height);

  for (let i = 0; i < width * height; i++) {
    floatR[i] = rgbaData[i * 4];
    floatG[i] = rgbaData[i * 4 + 1];
    floatB[i] = rgbaData[i * 4 + 2];
  }

  const placedBricks = [];

  // 1. Real backing plate grid (z = 0, step = 0) tiled with 1x6 / 2x4 / 1x4 / 1x2 / 1x1 plates
  const baseColor = getColorById(baseplateColorId);
  const plateSizes = [
    { type: 'PLATE_2x4', w: 4, d: 2 },
    { type: 'PLATE_2x3', w: 3, d: 2 },
    { type: 'PLATE_2x2', w: 2, d: 2 },
    { type: 'PLATE_1x6', w: 6, d: 1 },
    { type: 'PLATE_1x4', w: 4, d: 1 },
    { type: 'PLATE_1x3', w: 3, d: 1 },
    { type: 'PLATE_1x2', w: 2, d: 1 },
    { type: 'PLATE_1x1', w: 1, d: 1 }
  ];

  const baseOccupied = new Uint8Array(width * height);
  let baseIdx = 0;
  for (let by = 0; by < height; by++) {
    for (let bx = 0; bx < width; bx++) {
      if (baseOccupied[by * width + bx]) continue;
      for (const ps of plateSizes) {
        if (bx + ps.w > width || by + ps.d > height) continue;
        let fits = true;
        for (let dy = 0; dy < ps.d && fits; dy++) {
          for (let dx = 0; dx < ps.w && fits; dx++) {
            if (baseOccupied[(by + dy) * width + (bx + dx)]) fits = false;
          }
        }
        if (fits) {
          for (let dy = 0; dy < ps.d; dy++) {
            for (let dx = 0; dx < ps.w; dx++) {
              baseOccupied[(by + dy) * width + (bx + dx)] = 1;
            }
          }
          const def = BRICK_TYPES[ps.type];
          placedBricks.push({
            key: `mbase_${baseIdx++}`,
            type: ps.type,
            partId: def.id,
            name: `${def.name} (${baseColor.name})`,
            color: baseColor,
            x: bx,
            y: by,
            z: 0,
            width: ps.w,
            depth: ps.d,
            heightPlates: 1,
            rotation: ps.w < ps.d ? 90 : 0,
            weight: def.weight,
            category: 'plate',
            isBase: true,
            isMosaic: true,
            step: 0
          });
          break;
        }
      }
    }
  }

  // 2. Map image pixels onto layer z = 1
  const tileBricks = [];
  const colorCounts = new Map();

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const r = Math.max(0, Math.min(255, floatR[idx]));
      const g = Math.max(0, Math.min(255, floatG[idx]));
      const b = Math.max(0, Math.min(255, floatB[idx]));

      const matchedColor = findClosestLDrawColor(r, g, b, allowExoticColors);
      const matchRgb = hexToRgb(matchedColor.hex);

      if (useDithering) {
        const errR = r - matchRgb.r;
        const errG = g - matchRgb.g;
        const errB = b - matchRgb.b;

        distributeError(floatR, floatG, floatB, width, height, x + 1, y, errR * (7 / 16), errG * (7 / 16), errB * (7 / 16));
        distributeError(floatR, floatG, floatB, width, height, x - 1, y + 1, errR * (3 / 16), errG * (3 / 16), errB * (3 / 16));
        distributeError(floatR, floatG, floatB, width, height, x, y + 1, errR * (5 / 16), errG * (5 / 16), errB * (5 / 16));
        distributeError(floatR, floatG, floatB, width, height, x + 1, y + 1, errR * (1 / 16), errG * (1 / 16), errB * (1 / 16));
      }

      colorCounts.set(matchedColor.id, (colorCounts.get(matchedColor.id) || 0) + 1);

      tileBricks.push({
        key: `mosaic_${x}_${y}`,
        type: partType,
        partId: partDef.id,
        name: `${partDef.name} (${matchedColor.name})`,
        color: matchedColor,
        x,
        y: height - 1 - y, // Right-side up in 3D view
        z: 1,
        width: 1,
        depth: 1,
        heightPlates: 1,
        rotation: 0,
        weight: partDef.weight,
        category: partDef.category,
        isMosaic: true,
        step: 1 // Remapped below by color group
      });
    }
  }

  // 3. Group mosaic studs into meaningful build steps by color (largest color first, capped at 12 steps)
  const sortedColors = Array.from(colorCounts.entries()).sort((a, b) => b[1] - a[1]);
  const maxColorSteps = 12;
  const colorToStep = new Map();
  sortedColors.forEach(([colorId], idx) => {
    const stepNum = Math.min(maxColorSteps, idx + 1);
    colorToStep.set(colorId, stepNum);
  });

  for (const tb of tileBricks) {
    tb.step = colorToStep.get(tb.color.id) || 1;
    placedBricks.push(tb);
  }

  const { bricks: normalized } = normalizeSteps(placedBricks);
  const summary = summarizeBricks(normalized);

  return {
    ...summary,
    width,
    height,
    isMosaic: true
  };
}

function loadImageElement(imageSource) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Mosaik-Bild konnte nicht geladen werden.'));
    if (imageSource instanceof File || imageSource instanceof Blob) {
      const reader = new FileReader();
      reader.onload = (e) => { img.src = e.target.result; };
      reader.onerror = reject;
      reader.readAsDataURL(imageSource);
    } else {
      img.src = imageSource;
    }
  });
}

function distributeError(bufR, bufG, bufB, width, height, x, y, er, eg, eb) {
  if (x >= 0 && x < width && y >= 0 && y < height) {
    const idx = y * width + x;
    bufR[idx] += er;
    bufG[idx] += eg;
    bufB[idx] += eb;
  }
}
