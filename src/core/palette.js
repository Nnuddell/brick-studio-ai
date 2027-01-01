/**
 * LDraw Color Palette Database & CIEDE2000 Perceptual Color Matching
 */

export const LDRAW_COLORS = [
  // --- MOST COMMON STANDARD SOLID COLORS ---
  { id: 0, name: 'Black', hex: '#05131D', isStandard: true },
  { id: 1, name: 'Blue', hex: '#0055BF', isStandard: true },
  { id: 2, name: 'Green', hex: '#237841', isStandard: true },
  { id: 3, name: 'Dark Turquoise', hex: '#008F9B', isStandard: false },
  { id: 4, name: 'Red', hex: '#C91A09', isStandard: true },
  { id: 5, name: 'Dark Pink', hex: '#C870A0', isStandard: false },
  { id: 6, name: 'Brown', hex: '#583927', isStandard: true },
  { id: 7, name: 'Light Gray', hex: '#9BA19D', isStandard: false },
  { id: 8, name: 'Dark Gray', hex: '#6D6E5C', isStandard: false },
  { id: 9, name: 'Light Blue', hex: '#B4D2E3', isStandard: true },
  { id: 10, name: 'Bright Green', hex: '#4B9F4A', isStandard: true },
  { id: 11, name: 'Light Turquoise', hex: '#55A5AF', isStandard: false },
  { id: 12, name: 'Salmon', hex: '#F2705E', isStandard: false },
  { id: 13, name: 'Pink', hex: '#FC97AC', isStandard: false },
  { id: 14, name: 'Yellow', hex: '#F2CD37', isStandard: true },
  { id: 15, name: 'White', hex: '#FFFFFF', isStandard: true },
  { id: 17, name: 'Light Green', hex: '#C2DAB8', isStandard: false },
  { id: 18, name: 'Light Yellow', hex: '#FBE696', isStandard: false },
  { id: 19, name: 'Tan', hex: '#E4CD9E', isStandard: true },
  { id: 20, name: 'Light Violet', hex: '#C9CAE2', isStandard: false },
  { id: 22, name: 'Purple', hex: '#81007B', isStandard: false },
  { id: 23, name: 'Dark Blue-Violet', hex: '#2032B0', isStandard: false },
  { id: 25, name: 'Orange', hex: '#FE8A18', isStandard: true },
  { id: 26, name: 'Magenta', hex: '#92397D', isStandard: true },
  { id: 27, name: 'Lime', hex: '#BBE90B', isStandard: true },
  { id: 28, name: 'Dark Tan', hex: '#958A73', isStandard: true },
  { id: 29, name: 'Bright Pink', hex: '#E4ADC8', isStandard: true },
  { id: 31, name: 'Medium Lavender', hex: '#AC78BA', isStandard: true },
  { id: 70, name: 'Reddish Brown', hex: '#582A12', isStandard: true },
  { id: 71, name: 'Light Bluish Gray', hex: '#A0A5A9', isStandard: true },
  { id: 72, name: 'Dark Bluish Gray', hex: '#6C6E68', isStandard: true },
  { id: 73, name: 'Medium Blue', hex: '#5A93DB', isStandard: true },
  { id: 74, name: 'Medium Green', hex: '#73DCA1', isStandard: false },
  { id: 84, name: 'Medium Dark Flesh', hex: '#CC702A', isStandard: true },
  { id: 85, name: 'Dark Purple', hex: '#3F3691', isStandard: true },
  { id: 86, name: 'Dark Brown', hex: '#352100', isStandard: true },
  { id: 89, name: 'Royal Blue', hex: '#4C61DB', isStandard: false },
  { id: 92, name: 'Flesh', hex: '#D09168', isStandard: false },
  { id: 100, name: 'Light Flesh', hex: '#F6D7B3', isStandard: false },
  { id: 110, name: 'Violet', hex: '#4354A3', isStandard: false },
  { id: 118, name: 'Aqua', hex: '#B3D7D1', isStandard: false },
  { id: 212, name: 'Bright Light Blue', hex: '#9FC3E9', isStandard: true },
  { id: 226, name: 'Bright Light Yellow', hex: '#FFF03A', isStandard: true },
  { id: 288, name: 'Dark Green', hex: '#184632', isStandard: true },
  { id: 308, name: 'Dark Blue', hex: '#0A3463', isStandard: true },
  { id: 320, name: 'Dark Red', hex: '#720E0F', isStandard: true },
  { id: 373, name: 'Sand Purple', hex: '#845E84', isStandard: false },
  { id: 378, name: 'Sand Green', hex: '#A0BCAC', isStandard: true },
  { id: 379, name: 'Sand Blue', hex: '#6074A1', isStandard: true },
  { id: 383, name: 'Silver', hex: '#CECECE', isStandard: false },
  { id: 484, name: 'Dark Orange', hex: '#A95500', isStandard: true },
  { id: 503, name: 'Very Light Gray', hex: '#E8E8E8', isStandard: false },

  // --- STANDARD TRANSPARENT COLORS (GLASS, LAMPS, SUPPORTS) ---
  { id: 33, name: 'Trans-Dark Blue', hex: '#0020A0', isStandard: true, isTrans: true, opacity: 0.52 },
  { id: 34, name: 'Trans-Green', hex: '#237841', isStandard: true, isTrans: true, opacity: 0.50 },
  { id: 36, name: 'Trans-Red', hex: '#C91A09', isStandard: true, isTrans: true, opacity: 0.52 },
  { id: 40, name: 'Trans-Black', hex: '#635F52', isStandard: true, isTrans: true, opacity: 0.50 },
  { id: 42, name: 'Trans-Neon Green', hex: '#C0FF00', isStandard: true, isTrans: true, opacity: 0.52 },
  { id: 43, name: 'Trans-Light Blue', hex: '#AEE2F9', isStandard: true, isTrans: true, opacity: 0.46 },
  { id: 46, name: 'Trans-Yellow', hex: '#F5CD2F', isStandard: true, isTrans: true, opacity: 0.52 },
  { id: 47, name: 'Trans-Clear', hex: '#E8F4FA', isStandard: true, isTrans: true, opacity: 0.40 },
  { id: 57, name: 'Trans-Neon Orange', hex: '#FF800D', isStandard: true, isTrans: true, opacity: 0.55 }
];

// Helper to convert hex to RGB {r, g, b} (0-255)
export function hexToRgb(hex) {
  const cleanHex = String(hex || '#FFFFFF').replace('#', '');
  const bigint = parseInt(cleanHex, 16);
  return {
    r: (bigint >> 16) & 255,
    g: (bigint >> 8) & 255,
    b: bigint & 255
  };
}

// Convert sRGB to CIELAB
export function rgbToLab(r, g, b) {
  let lr = r / 255;
  let lg = g / 255;
  let lb = b / 255;

  lr = lr > 0.04045 ? Math.pow((lr + 0.055) / 1.055, 2.4) : lr / 12.92;
  lg = lg > 0.04045 ? Math.pow((lg + 0.055) / 1.055, 2.4) : lg / 12.92;
  lb = lb > 0.04045 ? Math.pow((lb + 0.055) / 1.055, 2.4) : lb / 12.92;

  const x = (lr * 0.4124564 + lg * 0.3575761 + lb * 0.1804375) / 0.95047;
  const y = (lr * 0.2126729 + lg * 0.7151522 + lb * 0.0721750) / 1.00000;
  const z = (lr * 0.0193339 + lg * 0.1191920 + lb * 0.9503041) / 1.08883;

  const fx = x > 0.008856 ? Math.cbrt(x) : (7.787 * x) + (16 / 116);
  const fy = y > 0.008856 ? Math.cbrt(y) : (7.787 * y) + (16 / 116);
  const fz = z > 0.008856 ? Math.cbrt(z) : (7.787 * z) + (16 / 116);

  return {
    L: (116 * fy) - 16,
    a: 500 * (fx - fy),
    b: 200 * (fy - fz)
  };
}

// Calculate CIEDE2000 color difference between two Lab colors
export function deltaE00(lab1, lab2) {
  const rad = Math.PI / 180;
  const deg = 180 / Math.PI;

  const L1 = lab1.L, a1 = lab1.a, b1 = lab1.b;
  const L2 = lab2.L, a2 = lab2.a, b2 = lab2.b;

  const avgL = (L1 + L2) / 2;
  const C1 = Math.sqrt(a1 * a1 + b1 * b1);
  const C2 = Math.sqrt(a2 * a2 + b2 * b2);
  const avgC = (C1 + C2) / 2;

  const avgC7 = Math.pow(avgC, 7);
  const G = 0.5 * (1 - Math.sqrt(avgC7 / (avgC7 + 6103515625))); // 25^7 = 6103515625
  const a1Prime = (1 + G) * a1;
  const a2Prime = (1 + G) * a2;

  const C1Prime = Math.sqrt(a1Prime * a1Prime + b1 * b1);
  const C2Prime = Math.sqrt(a2Prime * a2Prime + b2 * b2);
  const avgCPrime = (C1Prime + C2Prime) / 2;

  let h1Prime = Math.atan2(b1, a1Prime) * deg;
  if (h1Prime < 0) h1Prime += 360;
  let h2Prime = Math.atan2(b2, a2Prime) * deg;
  if (h2Prime < 0) h2Prime += 360;

  let avgHPrime = Math.abs(h1Prime - h2Prime) > 180 ? (h1Prime + h2Prime + 360) / 2 : (h1Prime + h2Prime) / 2;

  const T = 1 - 0.17 * Math.cos((avgHPrime - 30) * rad) +
            0.24 * Math.cos((2 * avgHPrime) * rad) +
            0.32 * Math.cos((3 * avgHPrime + 6) * rad) -
            0.20 * Math.cos((4 * avgHPrime - 63) * rad);

  let deltaHPrime = h2Prime - h1Prime;
  if (Math.abs(deltaHPrime) > 180) {
    if (h2Prime <= h1Prime) deltaHPrime += 360;
    else deltaHPrime -= 360;
  }
  const deltaH = 2 * Math.sqrt(C1Prime * C2Prime) * Math.sin((deltaHPrime / 2) * rad);

  const deltaL = L2 - L1;
  const deltaC = C2Prime - C1Prime;

  const avgL50sq = Math.pow(avgL - 50, 2);
  const SL = 1 + (0.015 * avgL50sq) / Math.sqrt(20 + avgL50sq);
  const SC = 1 + 0.045 * avgCPrime;
  const SH = 1 + 0.015 * avgCPrime * T;

  const deltaTheta = 30 * Math.exp(-Math.pow((avgHPrime - 275) / 25, 2));
  const avgCPrime7 = Math.pow(avgCPrime, 7);
  const RC = 2 * Math.sqrt(avgCPrime7 / (avgCPrime7 + 6103515625));
  const RT = -Math.sin(2 * deltaTheta * rad) * RC;

  const dL = deltaL / SL;
  const dC = deltaC / SC;
  const dH = deltaH / SH;

  return Math.sqrt(dL * dL + dC * dC + dH * dH + RT * dC * dH);
}

// Precompute Lab values for all LDraw colors
const PRECOMPUTED_COLORS = LDRAW_COLORS.map((color) => {
  const rgb = hexToRgb(color.hex);
  return {
    ...color,
    rgb,
    lab: rgbToLab(rgb.r, rgb.g, rgb.b)
  };
});

const STANDARD_COLORS = PRECOMPUTED_COLORS.filter((c) => c.isStandard && !c.isTrans);
const ALL_SOLID_COLORS = PRECOMPUTED_COLORS.filter((c) => !c.isTrans);
export const TRANS_COLORS = PRECOMPUTED_COLORS.filter((c) => c.isTrans);
const COLOR_BY_ID = new Map(PRECOMPUTED_COLORS.map((c) => [c.id, c]));

// Fast quantized RGB lookup caches (6-bit per channel: 64x64x64 max entries)
const STANDARD_CACHE = new Map();
const EXOTIC_CACHE = new Map();

export function getStandardColors() {
  return STANDARD_COLORS;
}

export function getAllColors() {
  return ALL_SOLID_COLORS;
}

export function getTransColors() {
  return TRANS_COLORS;
}

export function getColorById(id) {
  return COLOR_BY_ID.get(id) || COLOR_BY_ID.get(71) || PRECOMPUTED_COLORS[0];
}

/**
 * Find the closest translucent LEGO LDraw color for glass/transparent materials.
 */
export function findClosestTransLDrawColor(r, g, b) {
  const cr = Math.max(0, Math.min(255, Math.round(r)));
  const cg = Math.max(0, Math.min(255, Math.round(g)));
  const cb = Math.max(0, Math.min(255, Math.round(b)));

  const spread = Math.max(cr, cg, cb) - Math.min(cr, cg, cb);
  const avg = (cr + cg + cb) / 3;

  if (spread < 24 && avg > 165) {
    return cb >= cr + 6 ? getColorById(43) : getColorById(47);
  }
  if (avg < 95 && spread < 36) {
    return getColorById(40);
  }

  const targetLab = rgbToLab(cr, cg, cb);
  let bestMatch = getColorById(43);
  let minDelta = Infinity;
  for (let i = 0; i < TRANS_COLORS.length; i++) {
    const c = TRANS_COLORS[i];
    const dE = deltaE00(targetLab, c.lab);
    if (dE < minDelta) {
      minDelta = dE;
      bestMatch = c;
    }
  }
  return bestMatch;
}

/**
 * Find the closest LDraw Color for an RGB value using CIEDE2000 with quantized cache.
 * @param {number} r - Red (0-255)
 * @param {number} g - Green (0-255)
 * @param {number} b - Blue (0-255)
 * @param {boolean} allowExotic - Include rare colors
 * @returns {object} Matching LDraw color definition
 */
export function findClosestLDrawColor(r, g, b, allowExotic = false) {
  const cr = Math.max(0, Math.min(255, Math.round(r)));
  const cg = Math.max(0, Math.min(255, Math.round(g)));
  const cb = Math.max(0, Math.min(255, Math.round(b)));

  const cache = allowExotic ? EXOTIC_CACHE : STANDARD_CACHE;
  const key = ((cr >> 2) << 12) | ((cg >> 2) << 6) | (cb >> 2);
  const cached = cache.get(key);
  if (cached) return cached;

  const targetLab = rgbToLab(cr, cg, cb);
  const candidates = allowExotic ? ALL_SOLID_COLORS : STANDARD_COLORS;
  let bestMatch = candidates[0];
  let minDelta = Infinity;

  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    const dE = deltaE00(targetLab, c.lab);
    if (dE < minDelta) {
      minDelta = dE;
      bestMatch = c;
    }
  }

  cache.set(key, bestMatch);
  return bestMatch;
}
