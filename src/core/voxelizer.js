import * as THREE from 'three';
import { LDU } from './constants.js';
import { findClosestLDrawColor, hexToRgb } from './palette.js';

/**
 * 3D Mesh Voxelizer using exact LDU proportions:
 *   1 stud = 20 LDU (X, Y)
 *   1 plate = 8 LDU (Z)
 * Supports:
 *   - Upright Y-up (GLTF/OBJ) and Z-up (STL) auto-orientation + 90° user rotations
 *   - DoubleSide raycasting (Z + X passes) with hit deduplication & open-mesh safety
 *   - Texture UV sampling, vertex colors, material colors, and monochrome STL color schemes
 *   - Standing 3D sculpture or 2.5D relief photo depth volumes
 */
export function voxelizeMesh(object3D, options = {}) {
  const {
    maxStuds = 32,
    defaultColorHex = '#A0A5A9',
    colorScheme = 'solid', // 'solid' | 'height-gradient' | 'two-tone'
    allowExoticColors = false,
    upAxis = 'y', // 'y' (GLTF/OBJ) | 'z' (STL)
    rotationSteps = { x: 0, y: 0, z: 0 },
    orientation = 'standing',
    depthScale = 1.0
  } = options;

  // Fast path for photo-derived 2.5D/3D depth volumes
  if (object3D && object3D.userData && object3D.userData.isLocalDepthMesh) {
    return voxelizeDepthMesh(object3D.userData, {
      maxStuds,
      defaultColorHex,
      allowExoticColors,
      orientation: options.orientation ?? object3D.userData.orientation ?? 'standing',
      depthScale: options.depthScale ?? object3D.userData.depthScale ?? 1.0
    });
  }

  // Wrap object3D in a transform group so we can rotate cleanly without mutating the source permanently
  const wrapper = new THREE.Group();
  const prevParent = object3D.parent;
  const prevPos = object3D.position.clone();
  const prevQuat = object3D.quaternion.clone();
  const prevScale = object3D.scale.clone();

  // Collect meshes & save original material side properties
  const meshes = [];
  const savedSides = [];
  object3D.traverse((child) => {
    if (child.isMesh && child.geometry) {
      meshes.push(child);
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      mats.forEach((m) => {
        if (m) {
          savedSides.push({ mat: m, side: m.side });
          m.side = THREE.DoubleSide;
        }
      });
    }
  });

  if (meshes.length === 0) {
    throw new Error('Keine 3D-Geometrie im Modell gefunden.');
  }

  // Reset source transform inside wrapper, apply up-axis alignment & user 90° rotations
  const rotGroup = new THREE.Group();
  if (upAxis === 'y') {
    // Three.js Y-up -> Voxel Z-up: rotate +90° around X (so +Y becomes +Z)
    rotGroup.rotation.x = Math.PI / 2;
  }

  const userRotGroup = new THREE.Group();
  userRotGroup.rotation.set(
    ((rotationSteps?.x || 0) * Math.PI) / 2,
    ((rotationSteps?.y || 0) * Math.PI) / 2,
    ((rotationSteps?.z || 0) * Math.PI) / 2
  );

  // Temporarily attach object3D to hierarchy
  rotGroup.add(object3D);
  userRotGroup.add(rotGroup);
  wrapper.add(userRotGroup);

  const voxels = new Map();
  let sizeX = 1, sizeY = 1, sizeZ = 1;
  let hasNativeColors = false;

  try {
    wrapper.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(wrapper);
    const size = new THREE.Vector3();
    box.getSize(size);

    if (size.x <= 1e-6 || size.y <= 1e-6 || size.z <= 1e-6 || !isFinite(size.x) || !isFinite(size.y) || !isFinite(size.z)) {
      throw new Error('Das 3D-Modell hat keine gültigen Abmessungen.');
    }

    // Detect if mesh carries native textures, vertex colors, or distinct material colors
    const textureCache = new Map();
    const detectedColorHexes = new Set();

    for (const m of meshes) {
      if (m.geometry?.attributes?.color) {
        hasNativeColors = true;
      }
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of mats) {
        if (!mat) continue;
        if (mat.map && mat.map.image) {
          hasNativeColors = true;
          if (!textureCache.has(mat.map.uuid)) {
            const sampled = extractTexturePixels(mat.map);
            if (sampled) textureCache.set(mat.map.uuid, sampled);
          }
        }
        if (mat.color) {
          const hex = mat.color.getHex();
          detectedColorHexes.add(hex);
          // Non-default placeholder gray (0xcccccc) or white alone is not treated as textured
          if (hex !== 0xcccccc && hex !== 0xffffff && !m.userData?.isPlaceholderColor) {
            hasNativeColors = true;
          }
        }
      }
    }

    // Explicit flag on untextured STL loader mesh overrides placeholder detection
    if (object3D.userData?.isUntexturedMesh) {
      hasNativeColors = false;
    }

    // Calculate scale so longest horizontal or vertical dimension fits maxStuds
    // Note: Keep height reasonable relative to studs using LDU proportions
    const maxDim = Math.max(size.x, size.y, size.z);
    const targetLduMax = maxStuds * LDU.STUD_WIDTH;
    const scale = targetLduMax / maxDim;

    sizeX = Math.max(1, Math.round((size.x * scale) / LDU.STUD_WIDTH));
    sizeY = Math.max(1, Math.round((size.y * scale) / LDU.STUD_WIDTH));
    sizeZ = Math.max(1, Math.round((size.z * scale) / LDU.PLATE_HEIGHT));

    const defRgb = hexToRgb(defaultColorHex);
    const stepX = size.x / sizeX;
    const stepY = size.y / sizeY;
    const stepZ = size.z / sizeZ;
    const epsZ = Math.max(1e-5, size.z * 1e-4);
    const epsX = Math.max(1e-5, size.x * 1e-4);

    const raycaster = new THREE.Raycaster();
    const rayOrigin = new THREE.Vector3();
    const rayDirZ = new THREE.Vector3(0, 0, -1);
    const rayDirX = new THREE.Vector3(-1, 0, 0);

    // Helper to store sampled color on a voxel (keeping surface color preference)
    const setVoxelWithHit = (gx, gy, gz, hit, overwriteColor = false) => {
      const key = `${gx},${gy},${gz}`;
      const existing = voxels.get(key);
      if (existing && !overwriteColor) return;

      const rgb = sampleVoxelRgb(hit, hasNativeColors, textureCache, defRgb, colorScheme, gz, sizeZ);
      const color = findClosestLDrawColor(rgb.r, rgb.g, rgb.b, allowExoticColors);

      if (existing) {
        existing.color = color;
      } else {
        voxels.set(key, {
          x: gx,
          y: gy,
          z: gz,
          color,
          isSurface: false,
          isSupport: false,
          isBase: false,
          slope: null,
          isTile: false
        });
      }
    };

    // Pass 1: Z-axis raycasting for every (gx, gy) column
    for (let gx = 0; gx < sizeX; gx++) {
      for (let gy = 0; gy < sizeY; gy++) {
        const wx = box.min.x + (gx + 0.5) * stepX;
        const wy = box.min.y + (gy + 0.5) * stepY;

        rayOrigin.set(wx, wy, box.max.z + size.z * 0.1 + 1);
        raycaster.set(rayOrigin, rayDirZ);
        const rawHits = raycaster.intersectObjects(meshes, false);
        if (rawHits.length === 0) continue;

        const hits = deduplicateHits(rawHits, 'z', epsZ);
        if (hits.length === 0) continue;

        // Odd hit count = open/non-manifold mesh: mark unpaired hits as thin surface voxels
        // instead of extruding downward to box.min.z!
        const pairLimit = hits.length % 2 === 0 ? hits.length : hits.length - 1;

        for (let i = 0; i < pairLimit; i += 2) {
          const zHigh = hits[i].point.z;
          const zLow = hits[i + 1].point.z;
          const topHit = hits[i];
          const botHit = hits[i + 1];

          const gzStart = Math.max(0, Math.floor((Math.min(zLow, zHigh) - box.min.z) / stepZ));
          const gzEnd = Math.min(sizeZ - 1, Math.floor((Math.max(zLow, zHigh) - box.min.z) / stepZ));
          const midZ = (zLow + zHigh) / 2;

          for (let gz = gzStart; gz <= gzEnd; gz++) {
            const wz = box.min.z + (gz + 0.5) * stepZ;
            const useHit = wz >= midZ ? topHit : botHit;
            setVoxelWithHit(gx, gy, gz, useHit, false);
          }
        }

        // Handle any unpaired last hit gracefully (only its own voxel cell)
        if (hits.length % 2 === 1) {
          const lastHit = hits[hits.length - 1];
          const gz = clampInt(Math.floor((lastHit.point.z - box.min.z) / stepZ), 0, sizeZ - 1);
          setVoxelWithHit(gx, gy, gz, lastHit, false);
        }
      }
    }

    // Pass 2: X-axis raycasting to catch thin vertical walls & improve side-wall color accuracy
    for (let gy = 0; gy < sizeY; gy++) {
      for (let gz = 0; gz < sizeZ; gz++) {
        const wy = box.min.y + (gy + 0.5) * stepY;
        const wz = box.min.z + (gz + 0.5) * stepZ;

        rayOrigin.set(box.max.x + size.x * 0.1 + 1, wy, wz);
        raycaster.set(rayOrigin, rayDirX);
        const rawHits = raycaster.intersectObjects(meshes, false);
        if (rawHits.length === 0) continue;

        const hits = deduplicateHits(rawHits, 'x', epsX);
        for (let i = 0; i < hits.length; i++) {
          const hit = hits[i];
          const gx = clampInt(Math.floor((hit.point.x - box.min.x) / stepX), 0, sizeX - 1);
          // Only overwrite color on outer hit if we have native textures/colors
          setVoxelWithHit(gx, gy, gz, hit, hasNativeColors);
        }
      }
    }

    // Two-tone color scheme accent pass for untextured STLs (accent top exposed faces)
    if (!hasNativeColors && colorScheme === 'two-tone') {
      const accentRgb = {
        r: Math.min(255, Math.round(defRgb.r * 0.6 + 245 * 0.4)),
        g: Math.min(255, Math.round(defRgb.g * 0.6 + 245 * 0.4)),
        b: Math.min(255, Math.round(defRgb.b * 0.6 + 245 * 0.4))
      };
      const accentColor = findClosestLDrawColor(accentRgb.r, accentRgb.g, accentRgb.b, allowExoticColors);
      for (const v of voxels.values()) {
        if (!voxels.has(`${v.x},${v.y},${v.z + 1}`)) {
          v.color = accentColor;
        }
      }
    }
  } finally {
    // Restore original materials & transform state cleanly
    for (const entry of savedSides) {
      entry.mat.side = entry.side;
    }
    rotGroup.remove(object3D);
    if (prevParent) {
      prevParent.add(object3D);
    }
    object3D.position.copy(prevPos);
    object3D.quaternion.copy(prevQuat);
    object3D.scale.copy(prevScale);
    object3D.updateMatrixWorld(true);
  }

  annotateSurfaces(voxels);

  return {
    sizeX,
    sizeY,
    sizeZ,
    voxels,
    totalVoxels: voxels.size,
    hasNativeColors
  };
}

/**
 * Voxelizer for Photo-derived 3D/2.5D Depth Volumes.
 * Supports:
 *   - 'standing': Upright sculpture (Image X -> X studs, Image Y flipped -> Z plates, thickness -> Y studs)
 *   - 'relief': Wall relief (Image X -> X studs, Image Y flipped -> Y studs, thickness -> Z plates)
 */
function voxelizeDepthMesh(userData, { maxStuds = 32, defaultColorHex = '#A0A5A9', allowExoticColors = false, orientation = 'standing', depthScale = 1.0 } = {}) {
  const { width: w, height: h, depthGrid, maskGrid, colorGrid, backColorGrid } = userData;

  const defRgb = hexToRgb(defaultColorHex);
  const defaultLDrawColor = findClosestLDrawColor(defRgb.r, defRgb.g, defRgb.b, allowExoticColors);
  const voxels = new Map();

  if (orientation === 'standing') {
    const aspect = h / Math.max(1, w);
    const sizeX = Math.max(4, Math.min(maxStuds, aspect <= 1 ? maxStuds : Math.round(maxStuds / aspect)));
    // Exact LDU aspect ratio: 1 stud width (20 LDU) vs 1 plate height (8 LDU)
    const sizeZ = Math.max(3, Math.round(sizeX * aspect * (LDU.STUD_WIDTH / LDU.PLATE_HEIGHT)));
    const maxHalfThickStuds = Math.max(1, Math.round(Math.min(sizeX, Math.round(sizeX * aspect)) * 0.28 * depthScale));
    const sizeY = Math.max(2, maxHalfThickStuds * 2 + 1);
    const midY = Math.floor(sizeY / 2);

    for (let gx = 0; gx < sizeX; gx++) {
      const srcX = clampInt(Math.floor(((gx + 0.5) / sizeX) * w), 0, w - 1);
      for (let gz = 0; gz < sizeZ; gz++) {
        // Flip image Y so top of photo is at top (+Z)
        const srcY = clampInt(h - 1 - Math.floor(((gz + 0.5) / sizeZ) * h), 0, h - 1);
        const srcIdx = srcY * w + srcX;

        const isFg = maskGrid ? maskGrid[srcIdx] === 1 : depthGrid[srcIdx] > 0.05;
        if (!isFg) continue;

        const normDepth = Math.max(0.08, Math.min(1, depthGrid[srcIdx]));
        const halfThick = Math.max(0, Math.round(normDepth * maxHalfThickStuds));

        const frontData = colorGrid[srcIdx];
        const backData = (backColorGrid && backColorGrid[srcIdx]) ? backColorGrid[srcIdx] : frontData;

        const frontColor = frontData
          ? findClosestLDrawColor(frontData.r, frontData.g, frontData.b, allowExoticColors)
          : defaultLDrawColor;
        const backColor = backData
          ? findClosestLDrawColor(backData.r, backData.g, backData.b, allowExoticColors)
          : frontColor;

        const yStart = Math.max(0, midY - halfThick);
        const yEnd = Math.min(sizeY - 1, midY + halfThick);

        for (let gy = yStart; gy <= yEnd; gy++) {
          const color = gy < midY ? backColor : frontColor;
          voxels.set(`${gx},${gy},${gz}`, {
            x: gx,
            y: gy,
            z: gz,
            color,
            isSurface: false,
            isSupport: false,
            isBase: false,
            slope: null,
            isTile: false
          });
        }
      }
    }

    annotateSurfaces(voxels);
    return {
      sizeX,
      sizeY,
      sizeZ,
      voxels,
      totalVoxels: voxels.size,
      hasNativeColors: true
    };
  }

  // 'relief' mode: Flat wall-mountable 2.5D bas-relief
  const scale = maxStuds / Math.max(w, h);
  const sizeX = Math.max(1, Math.round(w * scale));
  const sizeY = Math.max(1, Math.round(h * scale));
  const maxDepthPlates = Math.max(3, Math.round(Math.max(sizeX, sizeY) * 0.35 * depthScale));
  const sizeZ = maxDepthPlates + 1;

  for (let gx = 0; gx < sizeX; gx++) {
    const srcX = clampInt(Math.floor(((gx + 0.5) / sizeX) * w), 0, w - 1);
    for (let gy = 0; gy < sizeY; gy++) {
      // Invert Y so photo appears right-side up when viewing from +Z/+Y
      const srcY = clampInt(h - 1 - Math.floor(((gy + 0.5) / sizeY) * h), 0, h - 1);
      const srcIdx = srcY * w + srcX;

      const isFg = maskGrid ? maskGrid[srcIdx] === 1 : depthGrid[srcIdx] > 0.05;
      if (!isFg) continue;

      const normDepth = Math.max(0.08, Math.min(1, depthGrid[srcIdx]));
      const heightPlates = Math.max(2, Math.round(1 + normDepth * maxDepthPlates));
      const colorData = colorGrid[srcIdx];
      const color = colorData
        ? findClosestLDrawColor(colorData.r, colorData.g, colorData.b, allowExoticColors)
        : defaultLDrawColor;

      for (let gz = 0; gz < heightPlates; gz++) {
        voxels.set(`${gx},${gy},${gz}`, {
          x: gx,
          y: gy,
          z: gz,
          color,
          isSurface: false,
          isSupport: false,
          isBase: false,
          slope: null,
          isTile: false
        });
      }
    }
  }

  annotateSurfaces(voxels);
  return {
    sizeX,
    sizeY,
    sizeZ,
    voxels,
    totalVoxels: voxels.size,
    hasNativeColors: true
  };
}

/**
 * Mark voxels as surface if at least one of their 6 cardinal neighbors is empty.
 */
export function annotateSurfaces(voxels) {
  for (const v of voxels.values()) {
    const { x, y, z } = v;
    const hasAbove = voxels.has(`${x},${y},${z + 1}`);
    const hasBelow = voxels.has(`${x},${y},${z - 1}`);
    const hasNorth = voxels.has(`${x},${y + 1},${z}`);
    const hasSouth = voxels.has(`${x},${y - 1},${z}`);
    const hasEast = voxels.has(`${x + 1},${y},${z}`);
    const hasWest = voxels.has(`${x - 1},${y},${z}`);
    v.isSurface = !hasAbove || !hasBelow || !hasNorth || !hasSouth || !hasEast || !hasWest;
  }
}

function deduplicateHits(hits, axis, eps) {
  const result = [];
  let lastCoord = Infinity;
  for (let i = 0; i < hits.length; i++) {
    const c = hits[i].point[axis];
    if (Math.abs(c - lastCoord) > eps) {
      result.push(hits[i]);
      lastCoord = c;
    }
  }
  return result;
}

function extractTexturePixels(map) {
  // Guard for headless Node.js unit tests where document does not exist
  if (typeof document === 'undefined' || !map || !map.image) return null;
  const img = map.image;
  const iw = img.width || img.videoWidth || 0;
  const ih = img.height || img.videoHeight || 0;
  if (iw <= 0 || ih <= 0) return null;

  try {
    const canvas = document.createElement('canvas');
    const maxTex = 512;
    const scale = Math.min(1, maxTex / Math.max(iw, ih));
    const cw = Math.max(1, Math.round(iw * scale));
    const ch = Math.max(1, Math.round(ih * scale));
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, cw, ch);
    const data = ctx.getImageData(0, 0, cw, ch).data;
    return {
      data,
      width: cw,
      height: ch,
      flipY: map.flipY !== false,
      repeatX: map.repeat?.x ?? 1,
      repeatY: map.repeat?.y ?? 1,
      offsetX: map.offset?.x ?? 0,
      offsetY: map.offset?.y ?? 0
    };
  } catch {
    return null;
  }
}

function sampleVoxelRgb(hit, hasNativeColors, textureCache, defRgb, colorScheme, gz, sizeZ) {
  if (hit && hit.object) {
    const obj = hit.object;
    const rawMats = Array.isArray(obj.material) ? obj.material : [obj.material];
    const matIdx = hit.face?.materialIndex ?? 0;
    const mat = rawMats[matIdx] || rawMats[0];

    // 1. Sample texture map using hit UV
    if (mat && mat.map && hit.uv && textureCache.has(mat.map.uuid)) {
      const tex = textureCache.get(mat.map.uuid);
      let u = hit.uv.x * tex.repeatX + tex.offsetX;
      let v = hit.uv.y * tex.repeatY + tex.offsetY;
      u = ((u % 1) + 1) % 1;
      v = ((v % 1) + 1) % 1;
      const px = clampInt(Math.floor(u * tex.width), 0, tex.width - 1);
      const py = clampInt(Math.floor((tex.flipY ? 1 - v : v) * tex.height), 0, tex.height - 1);
      const pIdx = (py * tex.width + px) * 4;
      const tintR = mat.color ? mat.color.r : 1;
      const tintG = mat.color ? mat.color.g : 1;
      const tintB = mat.color ? mat.color.b : 1;
      return {
        r: Math.round(tex.data[pIdx] * tintR),
        g: Math.round(tex.data[pIdx + 1] * tintG),
        b: Math.round(tex.data[pIdx + 2] * tintB)
      };
    }

    // 2. Sample vertex colors from geometry attribute
    const colorAttr = obj.geometry?.attributes?.color;
    if (colorAttr && hit.face) {
      const ia = hit.face.a;
      const ib = hit.face.b;
      const ic = hit.face.c;
      const r = ((colorAttr.getX(ia) + colorAttr.getX(ib) + colorAttr.getX(ic)) / 3);
      const g = ((colorAttr.getY(ia) + colorAttr.getY(ib) + colorAttr.getY(ic)) / 3);
      const b = ((colorAttr.getZ(ia) + colorAttr.getZ(ib) + colorAttr.getZ(ic)) / 3);
      const mul = r <= 1.01 && g <= 1.01 && b <= 1.01 ? 255 : 1;
      return {
        r: clampInt(Math.round(r * mul), 0, 255),
        g: clampInt(Math.round(g * mul), 0, 255),
        b: clampInt(Math.round(b * mul), 0, 255)
      };
    }

    // 3. Use distinct material color if mesh has native colors
    if (hasNativeColors && mat && mat.color) {
      return {
        r: clampInt(Math.round(mat.color.r * 255), 0, 255),
        g: clampInt(Math.round(mat.color.g * 255), 0, 255),
        b: clampInt(Math.round(mat.color.b * 255), 0, 255)
      };
    }
  }

  // 4. Untextured STL fallback: apply chosen color / color scheme
  if (colorScheme === 'height-gradient') {
    const t = sizeZ > 1 ? gz / (sizeZ - 1) : 0.5;
    const factor = 0.55 + t * 0.75; // darker base -> brighter top
    return {
      r: clampInt(Math.round(defRgb.r * factor), 0, 255),
      g: clampInt(Math.round(defRgb.g * factor), 0, 255),
      b: clampInt(Math.round(defRgb.b * factor), 0, 255)
    };
  }

  return { r: defRgb.r, g: defRgb.g, b: defRgb.b };
}

function clampInt(val, min, max) {
  return val < min ? min : (val > max ? max : val);
}
