import * as THREE from 'three';
import { LDU } from './constants.js';
import { findClosestLDrawColor, findClosestTransLDrawColor, hexToRgb } from './palette.js';

/**
 * 3D Mesh Voxelizer using exact LDU proportions:
 *   1 stud = 20 LDU (X, Y)
 *   1 plate = 8 LDU (Z)
 * Accelerated with 2D spatial triangle bucketing so high-poly CAD/Fusion .f3d assemblies
 * (150k+ triangles) voxelize in milliseconds in both desktop and mobile browsers!
 */
export function voxelizeMesh(object3D, options = {}) {
  const {
    maxStuds = 32,
    defaultColorHex = '#A0A5A9',
    colorScheme = 'solid', // 'solid' | 'height-gradient' | 'two-tone'
    allowExoticColors = false,
    upAxis = 'y', // 'y' (GLTF/OBJ) | 'z' (STL/F3D)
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

  // Wrap object3D in a transform group so we can rotate cleanly without mutating source
  const wrapper = new THREE.Group();
  const prevParent = object3D.parent;
  const prevPos = object3D.position.clone();
  const prevQuat = object3D.quaternion.clone();
  const prevScale = object3D.scale.clone();

  const meshes = [];
  object3D.traverse((child) => {
    if (child.isMesh && child.geometry) {
      meshes.push(child);
    }
  });

  if (meshes.length === 0) {
    throw new Error('Keine 3D-Geometrie im Modell gefunden.');
  }

  const rotGroup = new THREE.Group();
  if (upAxis === 'y') {
    // Three.js Y-up -> Voxel Z-up
    rotGroup.rotation.x = Math.PI / 2;
  }

  const userRotGroup = new THREE.Group();
  userRotGroup.rotation.set(
    ((rotationSteps?.x || 0) * Math.PI) / 2,
    ((rotationSteps?.y || 0) * Math.PI) / 2,
    ((rotationSteps?.z || 0) * Math.PI) / 2
  );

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

    if (
      size.x <= 1e-6 || size.y <= 1e-6 || size.z <= 1e-6 ||
      !isFinite(size.x) || !isFinite(size.y) || !isFinite(size.z)
    ) {
      throw new Error('Das 3D-Modell hat keine gültigen Abmessungen.');
    }

    // Detect native textures, vertex colors, or distinct material colors
    const textureCache = new Map();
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
          if (hex !== 0xcccccc && hex !== 0xffffff && !m.userData?.isPlaceholderColor) {
            hasNativeColors = true;
          }
        }
      }
    }

    if (object3D.userData?.hasNativeColors) {
      hasNativeColors = true;
    }
    if (object3D.userData?.isUntexturedMesh) {
      hasNativeColors = false;
    }

    // Calculate LDU grid size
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
    const epsY = Math.max(1e-5, size.y * 1e-4);

    // Extract world-space triangles once (fast flat arrays)
    const {
      triCount,
      posArr,
      matRefs,
      uvArr,
      vcolArr,
      hasAnyUV,
      hasAnyVCol
    } = extractWorldTriangles(meshes);

    // Helper: compute sampled RGB & transparency flag for a hit triangle & barycentric weights (w, u, v)
    const getHitSample = (tIdx, w, u, v, gz) => {
      const mat = matRefs[tIdx];
      const isTransparent = Boolean(mat && mat.transparent && (mat.opacity ?? 1) < 0.85);

      // 1. Texture map UV sampling
      if (hasAnyUV && mat && mat.map && textureCache.has(mat.map.uuid)) {
        const uvBase = tIdx * 6;
        const ux = w * uvArr[uvBase] + u * uvArr[uvBase + 2] + v * uvArr[uvBase + 4];
        const uy = w * uvArr[uvBase + 1] + u * uvArr[uvBase + 3] + v * uvArr[uvBase + 5];
        if (!Number.isNaN(ux) && !Number.isNaN(uy)) {
          const tex = textureCache.get(mat.map.uuid);
          const tu = (((ux * tex.repeatX + tex.offsetX) % 1) + 1) % 1;
          const tv = (((uy * tex.repeatY + tex.offsetY) % 1) + 1) % 1;
          const px = clampInt(Math.floor(tu * tex.width), 0, tex.width - 1);
          const py = clampInt(Math.floor((tex.flipY ? 1 - tv : tv) * tex.height), 0, tex.height - 1);
          const pIdx = (py * tex.width + px) * 4;
          const tintR = mat.color ? mat.color.r : 1;
          const tintG = mat.color ? mat.color.g : 1;
          const tintB = mat.color ? mat.color.b : 1;
          return {
            r: Math.round(tex.data[pIdx] * tintR),
            g: Math.round(tex.data[pIdx + 1] * tintG),
            b: Math.round(tex.data[pIdx + 2] * tintB),
            isTransparent
          };
        }
      }

      // 2. Vertex color sampling
      if (hasAnyVCol) {
        const cBase = tIdx * 9;
        const cr = vcolArr[cBase];
        if (!Number.isNaN(cr)) {
          const r = w * cr + u * vcolArr[cBase + 3] + v * vcolArr[cBase + 6];
          const g = w * vcolArr[cBase + 1] + u * vcolArr[cBase + 4] + v * vcolArr[cBase + 7];
          const b = w * vcolArr[cBase + 2] + u * vcolArr[cBase + 5] + v * vcolArr[cBase + 8];
          const mul = r <= 1.01 && g <= 1.01 && b <= 1.01 ? 255 : 1;
          return {
            r: clampInt(Math.round(r * mul), 0, 255),
            g: clampInt(Math.round(g * mul), 0, 255),
            b: clampInt(Math.round(b * mul), 0, 255),
            isTransparent
          };
        }
      }

      // 3. Distinct material color
      if (hasNativeColors && mat && mat.color) {
        return {
          r: clampInt(Math.round(mat.color.r * 255), 0, 255),
          g: clampInt(Math.round(mat.color.g * 255), 0, 255),
          b: clampInt(Math.round(mat.color.b * 255), 0, 255),
          isTransparent
        };
      }

      // 4. Untextured STL color scheme
      if (colorScheme === 'height-gradient') {
        const t = sizeZ > 1 ? gz / (sizeZ - 1) : 0.5;
        const factor = 0.55 + t * 0.75;
        return {
          r: clampInt(Math.round(defRgb.r * factor), 0, 255),
          g: clampInt(Math.round(defRgb.g * factor), 0, 255),
          b: clampInt(Math.round(defRgb.b * factor), 0, 255),
          isTransparent: false
        };
      }

      return { ...defRgb, isTransparent: false };
    };

    const setVoxel = (gx, gy, gz, tIdx, w, u, v, overwriteColor = false) => {
      const key = `${gx},${gy},${gz}`;
      const existing = voxels.get(key);
      const sample = getHitSample(tIdx, w, u, v, gz);

      if (existing) {
        // Keep opaque structural frames intact when intersecting glass panes
        if (sample.isTransparent && !existing.isGlass) return;
        const canReplaceGlassWithOpaque = existing.isGlass && !sample.isTransparent;
        if (!overwriteColor && !canReplaceGlassWithOpaque) return;
      }

      const color = sample.isTransparent
        ? findClosestTransLDrawColor(sample.r, sample.g, sample.b)
        : findClosestLDrawColor(sample.r, sample.g, sample.b, allowExoticColors);

      if (existing) {
        existing.color = color;
        existing.isGlass = sample.isTransparent;
      } else {
        voxels.set(key, {
          x: gx,
          y: gy,
          z: gz,
          color,
          isGlass: sample.isTransparent,
          isSurface: false,
          isSupport: false,
          isBase: false,
          slope: null,
          isTile: false
        });
      }
    };

    // --- PASS 1: Z-axis columns via 2D XY Spatial Bucketing (O(1) avg per column!) ---
    const zBuckets = Array.from({ length: sizeX * sizeY }, () => []);
    for (let t = 0; t < triCount; t++) {
      const o = t * 9;
      const ax = posArr[o], ay = posArr[o + 1];
      const bx = posArr[o + 3], by = posArr[o + 4];
      const cx = posArr[o + 6], cy = posArr[o + 7];

      // Skip triangles with zero XY projected area
      const denom = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
      if (Math.abs(denom) < 1e-12) continue;

      const minX = Math.min(ax, bx, cx);
      const maxX = Math.max(ax, bx, cx);
      const minY = Math.min(ay, by, cy);
      const maxY = Math.max(ay, by, cy);

      const gx0 = clampInt(Math.floor((minX - box.min.x) / stepX), 0, sizeX - 1);
      const gx1 = clampInt(Math.floor((maxX - box.min.x) / stepX), 0, sizeX - 1);
      const gy0 = clampInt(Math.floor((minY - box.min.y) / stepY), 0, sizeY - 1);
      const gy1 = clampInt(Math.floor((maxY - box.min.y) / stepY), 0, sizeY - 1);

      for (let gx = gx0; gx <= gx1; gx++) {
        const colBase = gx * sizeY;
        for (let gy = gy0; gy <= gy1; gy++) {
          zBuckets[colBase + gy].push(t);
        }
      }
    }

    const EPS_BARY = -1e-5;
    for (let gx = 0; gx < sizeX; gx++) {
      const wx = box.min.x + (gx + 0.5) * stepX;
      const colBase = gx * sizeY;

      for (let gy = 0; gy < sizeY; gy++) {
        const list = zBuckets[colBase + gy];
        if (list.length === 0) continue;
        const wy = box.min.y + (gy + 0.5) * stepY;

        const rawHits = [];
        for (let i = 0; i < list.length; i++) {
          const t = list[i];
          const o = t * 9;
          const ax = posArr[o], ay = posArr[o + 1], az = posArr[o + 2];
          const bx = posArr[o + 3], by = posArr[o + 4], bz = posArr[o + 5];
          const cx = posArr[o + 6], cy = posArr[o + 7], cz = posArr[o + 8];

          const denom = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
          const inv = 1 / denom;
          const w = ((by - cy) * (wx - cx) + (cx - bx) * (wy - cy)) * inv;
          if (w < EPS_BARY) continue;
          const u = ((cy - ay) * (wx - cx) + (ax - cx) * (wy - cy)) * inv;
          if (u < EPS_BARY) continue;
          const v = 1 - w - u;
          if (v < EPS_BARY) continue;

          rawHits.push({ coord: w * az + u * bz + v * cz, t, w, u, v });
        }

        if (rawHits.length === 0) continue;
        rawHits.sort((a, b) => b.coord - a.coord);

        // Deduplicate coplanar/double-edge hits
        const hits = [];
        let lastCoord = Infinity;
        for (let i = 0; i < rawHits.length; i++) {
          if (Math.abs(rawHits[i].coord - lastCoord) > epsZ) {
            hits.push(rawHits[i]);
            lastCoord = rawHits[i].coord;
          }
        }

        // Pair entry/exit intervals (odd unpaired hit fills only its own voxel cell)
        const pairLimit = hits.length % 2 === 0 ? hits.length : hits.length - 1;
        for (let i = 0; i < pairLimit; i += 2) {
          const topHit = hits[i];
          const botHit = hits[i + 1];
          const gzStart = clampInt(Math.floor((botHit.coord - box.min.z) / stepZ), 0, sizeZ - 1);
          const gzEnd = clampInt(Math.floor((topHit.coord - box.min.z) / stepZ), 0, sizeZ - 1);
          const midZ = (botHit.coord + topHit.coord) / 2;

          for (let gz = gzStart; gz <= gzEnd; gz++) {
            const wz = box.min.z + (gz + 0.5) * stepZ;
            const h = wz >= midZ ? topHit : botHit;
            setVoxel(gx, gy, gz, h.t, h.w, h.u, h.v, false);
          }
        }

        if (hits.length % 2 === 1) {
          const last = hits[hits.length - 1];
          const gz = clampInt(Math.floor((last.coord - box.min.z) / stepZ), 0, sizeZ - 1);
          setVoxel(gx, gy, gz, last.t, last.w, last.u, last.v, false);
        }
      }
    }

    // --- PASS 2: X-axis surface rows via 2D YZ Spatial Bucketing ---
    const xBuckets = Array.from({ length: sizeY * sizeZ }, () => []);
    for (let t = 0; t < triCount; t++) {
      const o = t * 9;
      const ay = posArr[o + 1], az = posArr[o + 2];
      const by = posArr[o + 4], bz = posArr[o + 5];
      const cy = posArr[o + 7], cz = posArr[o + 8];

      const denom = (by - cy) * (ay - cy) - (ay - cy) * (by - cy); // unused placeholder
      void denom;
      const areaYZ = (by - cy) * (az - cz) + (cz - bz) * (ay - cy);
      if (Math.abs(areaYZ) < 1e-12) continue;

      const minY = Math.min(ay, by, cy);
      const maxY = Math.max(ay, by, cy);
      const minZ = Math.min(az, bz, cz);
      const maxZ = Math.max(az, bz, cz);

      const gy0 = clampInt(Math.floor((minY - box.min.y) / stepY), 0, sizeY - 1);
      const gy1 = clampInt(Math.floor((maxY - box.min.y) / stepY), 0, sizeY - 1);
      const gz0 = clampInt(Math.floor((minZ - box.min.z) / stepZ), 0, sizeZ - 1);
      const gz1 = clampInt(Math.floor((maxZ - box.min.z) / stepZ), 0, sizeZ - 1);

      for (let gy = gy0; gy <= gy1; gy++) {
        const rowBase = gy * sizeZ;
        for (let gz = gz0; gz <= gz1; gz++) {
          xBuckets[rowBase + gz].push(t);
        }
      }
    }

    for (let gy = 0; gy < sizeY; gy++) {
      const wy = box.min.y + (gy + 0.5) * stepY;
      const rowBase = gy * sizeZ;

      for (let gz = 0; gz < sizeZ; gz++) {
        const list = xBuckets[rowBase + gz];
        if (list.length === 0) continue;
        const wz = box.min.z + (gz + 0.5) * stepZ;

        const rawHits = [];
        for (let i = 0; i < list.length; i++) {
          const t = list[i];
          const o = t * 9;
          const ax = posArr[o], ay = posArr[o + 1], az = posArr[o + 2];
          const bx = posArr[o + 3], by = posArr[o + 4], bz = posArr[o + 5];
          const cx = posArr[o + 6], cy = posArr[o + 7], cz = posArr[o + 8];

          const area = (by - cy) * (az - cz) + (cz - bz) * (ay - cy);
          const inv = 1 / area;
          const w = ((by - cy) * (wz - cz) + (cz - bz) * (wy - cy)) * inv;
          if (w < EPS_BARY) continue;
          const u = ((cy - ay) * (wz - cz) + (az - cz) * (wy - cy)) * inv;
          if (u < EPS_BARY) continue;
          const v = 1 - w - u;
          if (v < EPS_BARY) continue;

          rawHits.push({ coord: w * ax + u * bx + v * cx, t, w, u, v });
        }

        if (rawHits.length === 0) continue;
        rawHits.sort((a, b) => b.coord - a.coord);

        let lastCoord = Infinity;
        for (let i = 0; i < rawHits.length; i++) {
          const h = rawHits[i];
          if (Math.abs(h.coord - lastCoord) > epsX) {
            lastCoord = h.coord;
            const gx = clampInt(Math.floor((h.coord - box.min.x) / stepX), 0, sizeX - 1);
            setVoxel(gx, gy, gz, h.t, h.w, h.u, h.v, hasNativeColors);
          }
        }
      }
    }

    // --- PASS 3: Y-axis surface rows via 2D XZ Spatial Bucketing (catches thin XZ walls & glass panes!) ---
    const yBuckets = Array.from({ length: sizeX * sizeZ }, () => []);
    for (let t = 0; t < triCount; t++) {
      const o = t * 9;
      const ax = posArr[o], az = posArr[o + 2];
      const bx = posArr[o + 3], bz = posArr[o + 5];
      const cx = posArr[o + 6], cz = posArr[o + 8];

      const areaXZ = (bx - cx) * (az - cz) + (cz - bz) * (ax - cx);
      if (Math.abs(areaXZ) < 1e-12) continue;

      const minX = Math.min(ax, bx, cx);
      const maxX = Math.max(ax, bx, cx);
      const minZ = Math.min(az, bz, cz);
      const maxZ = Math.max(az, bz, cz);

      const gx0 = clampInt(Math.floor((minX - box.min.x) / stepX), 0, sizeX - 1);
      const gx1 = clampInt(Math.floor((maxX - box.min.x) / stepX), 0, sizeX - 1);
      const gz0 = clampInt(Math.floor((minZ - box.min.z) / stepZ), 0, sizeZ - 1);
      const gz1 = clampInt(Math.floor((maxZ - box.min.z) / stepZ), 0, sizeZ - 1);

      for (let gx = gx0; gx <= gx1; gx++) {
        const rowBase = gx * sizeZ;
        for (let gz = gz0; gz <= gz1; gz++) {
          yBuckets[rowBase + gz].push(t);
        }
      }
    }

    for (let gx = 0; gx < sizeX; gx++) {
      const wx = box.min.x + (gx + 0.5) * stepX;
      const rowBase = gx * sizeZ;

      for (let gz = 0; gz < sizeZ; gz++) {
        const list = yBuckets[rowBase + gz];
        if (list.length === 0) continue;
        const wz = box.min.z + (gz + 0.5) * stepZ;

        const rawHits = [];
        for (let i = 0; i < list.length; i++) {
          const t = list[i];
          const o = t * 9;
          const ax = posArr[o], ay = posArr[o + 1], az = posArr[o + 2];
          const bx = posArr[o + 3], by = posArr[o + 4], bz = posArr[o + 5];
          const cx = posArr[o + 6], cy = posArr[o + 7], cz = posArr[o + 8];

          const area = (bx - cx) * (az - cz) + (cz - bz) * (ax - cx);
          const inv = 1 / area;
          const w = ((bx - cx) * (wz - cz) + (cz - bz) * (wx - cx)) * inv;
          if (w < EPS_BARY) continue;
          const u = ((cx - ax) * (wz - cz) + (az - cz) * (wx - cx)) * inv;
          if (u < EPS_BARY) continue;
          const v = 1 - w - u;
          if (v < EPS_BARY) continue;

          rawHits.push({ coord: w * ay + u * by + v * cy, t, w, u, v });
        }

        if (rawHits.length === 0) continue;
        rawHits.sort((a, b) => b.coord - a.coord);

        let lastCoord = Infinity;
        for (let i = 0; i < rawHits.length; i++) {
          const h = rawHits[i];
          if (Math.abs(h.coord - lastCoord) > epsY) {
            lastCoord = h.coord;
            const gy = clampInt(Math.floor((h.coord - box.min.y) / stepY), 0, sizeY - 1);
            setVoxel(gx, gy, gz, h.t, h.w, h.u, h.v, hasNativeColors);
          }
        }
      }
    }

    // Two-tone color scheme accent pass for untextured STLs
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
  if (hasNativeColors) {
    denoiseVoxelColors(voxels);
  }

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
 * Removes isolated 1-voxel color confetti without crossing opaque/transparent boundaries.
 */
function denoiseVoxelColors(voxels) {
  const updates = [];
  for (const [key, v] of voxels.entries()) {
    const isTrans = Boolean(v.color?.isTrans);
    const counts = new Map();
    const { x, y, z } = v;
    const neighbors = [
      voxels.get(`${x + 1},${y},${z}`),
      voxels.get(`${x - 1},${y},${z}`),
      voxels.get(`${x},${y + 1},${z}`),
      voxels.get(`${x},${y - 1},${z}`),
      voxels.get(`${x},${y},${z + 1}`),
      voxels.get(`${x},${y},${z - 1}`)
    ];

    for (const n of neighbors) {
      if (!n || Boolean(n.color?.isTrans) !== isTrans) continue;
      const cid = n.color.id;
      const prev = counts.get(cid);
      if (prev) prev.count++;
      else counts.set(cid, { count: 1, color: n.color });
    }

    let best = null;
    for (const entry of counts.values()) {
      if (!best || entry.count > best.count) best = entry;
    }

    if (best && best.count >= 4 && best.color.id !== v.color.id) {
      updates.push({ key, color: best.color });
    }
  }

  for (const u of updates) {
    const target = voxels.get(u.key);
    if (target) target.color = u.color;
  }
}

function extractWorldTriangles(meshes) {
  let totalTris = 0;
  let hasAnyUV = false;
  let hasAnyVCol = false;

  for (const m of meshes) {
    const geo = m.geometry;
    const pos = geo.attributes?.position;
    if (!pos) continue;
    const idx = geo.index;
    totalTris += idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
    if (geo.attributes?.uv) hasAnyUV = true;
    if (geo.attributes?.color) hasAnyVCol = true;
  }

  const posArr = new Float32Array(totalTris * 9);
  const matRefs = new Array(totalTris);
  const uvArr = hasAnyUV ? new Float32Array(totalTris * 6) : null;
  const vcolArr = hasAnyVCol ? new Float32Array(totalTris * 9) : null;
  if (uvArr) uvArr.fill(NaN);
  if (vcolArr) vcolArr.fill(NaN);

  const tmp = new THREE.Vector3();
  let tOut = 0;

  for (const m of meshes) {
    const geo = m.geometry;
    const pos = geo.attributes?.position;
    if (!pos) continue;
    const idx = geo.index;
    const uv = geo.attributes?.uv;
    const col = geo.attributes?.color;
    const count = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
    const mw = m.matrixWorld;
    const rawMats = Array.isArray(m.material) ? m.material : [m.material];
    const groups = Array.isArray(m.material) && geo.groups?.length > 0 ? geo.groups : null;

    // Quick lookup from triangle index to material when using multi-material arrays
    let groupCursor = 0;

    for (let t = 0; t < count; t++) {
      const vi0 = t * 3;
      const a = idx ? idx.getX(vi0) : vi0;
      const b = idx ? idx.getX(vi0 + 1) : vi0 + 1;
      const c = idx ? idx.getX(vi0 + 2) : vi0 + 2;

      const po = tOut * 9;
      tmp.fromBufferAttribute(pos, a).applyMatrix4(mw);
      posArr[po] = tmp.x; posArr[po + 1] = tmp.y; posArr[po + 2] = tmp.z;

      tmp.fromBufferAttribute(pos, b).applyMatrix4(mw);
      posArr[po + 3] = tmp.x; posArr[po + 4] = tmp.y; posArr[po + 5] = tmp.z;

      tmp.fromBufferAttribute(pos, c).applyMatrix4(mw);
      posArr[po + 6] = tmp.x; posArr[po + 7] = tmp.y; posArr[po + 8] = tmp.z;

      let mat = rawMats[0];
      if (groups) {
        while (groupCursor < groups.length - 1 && vi0 >= groups[groupCursor].start + groups[groupCursor].count) {
          groupCursor++;
        }
        mat = rawMats[groups[groupCursor]?.materialIndex ?? 0] || rawMats[0];
      }
      matRefs[tOut] = mat;

      if (uvArr && uv) {
        const uo = tOut * 6;
        uvArr[uo] = uv.getX(a); uvArr[uo + 1] = uv.getY(a);
        uvArr[uo + 2] = uv.getX(b); uvArr[uo + 3] = uv.getY(b);
        uvArr[uo + 4] = uv.getX(c); uvArr[uo + 5] = uv.getY(c);
      }

      if (vcolArr && col) {
        const co = tOut * 9;
        vcolArr[co] = col.getX(a); vcolArr[co + 1] = col.getY(a); vcolArr[co + 2] = col.getZ(a);
        vcolArr[co + 3] = col.getX(b); vcolArr[co + 4] = col.getY(b); vcolArr[co + 5] = col.getZ(b);
        vcolArr[co + 6] = col.getX(c); vcolArr[co + 7] = col.getY(c); vcolArr[co + 8] = col.getZ(c);
      }

      tOut++;
    }
  }

  return { triCount: tOut, posArr, matRefs, uvArr, vcolArr, hasAnyUV, hasAnyVCol };
}

/**
 * Voxelizer for Photo-derived 3D/2.5D Depth Volumes.
 */
function voxelizeDepthMesh(userData, { maxStuds = 32, defaultColorHex = '#A0A5A9', allowExoticColors = false, orientation = 'standing', depthScale = 1.0 } = {}) {
  const { width: w, height: h, depthGrid, maskGrid, colorGrid, backColorGrid } = userData;

  const defRgb = hexToRgb(defaultColorHex);
  const defaultLDrawColor = findClosestLDrawColor(defRgb.r, defRgb.g, defRgb.b, allowExoticColors);
  const voxels = new Map();

  if (orientation === 'standing') {
    const aspect = h / Math.max(1, w);
    const sizeX = Math.max(4, Math.min(maxStuds, aspect <= 1 ? maxStuds : Math.round(maxStuds / aspect)));
    const sizeZ = Math.max(3, Math.round(sizeX * aspect * (LDU.STUD_WIDTH / LDU.PLATE_HEIGHT)));
    const maxHalfThickStuds = Math.max(1, Math.round(Math.min(sizeX, Math.round(sizeX * aspect)) * 0.28 * depthScale));
    const sizeY = Math.max(2, maxHalfThickStuds * 2 + 1);
    const midY = Math.floor(sizeY / 2);

    for (let gx = 0; gx < sizeX; gx++) {
      const srcX = clampInt(Math.floor(((gx + 0.5) / sizeX) * w), 0, w - 1);
      for (let gz = 0; gz < sizeZ; gz++) {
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
    return { sizeX, sizeY, sizeZ, voxels, totalVoxels: voxels.size, hasNativeColors: true };
  }

  // 'relief' mode
  const scale = maxStuds / Math.max(w, h);
  const sizeX = Math.max(1, Math.round(w * scale));
  const sizeY = Math.max(1, Math.round(h * scale));
  const maxDepthPlates = Math.max(3, Math.round(Math.max(sizeX, sizeY) * 0.35 * depthScale));
  const sizeZ = maxDepthPlates + 1;

  for (let gx = 0; gx < sizeX; gx++) {
    const srcX = clampInt(Math.floor(((gx + 0.5) / sizeX) * w), 0, w - 1);
    for (let gy = 0; gy < sizeY; gy++) {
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
  return { sizeX, sizeY, sizeZ, voxels, totalVoxels: voxels.size, hasNativeColors: true };
}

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

function extractTexturePixels(map) {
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

function clampInt(val, min, max) {
  return val < min ? min : (val > max ? max : val);
}
