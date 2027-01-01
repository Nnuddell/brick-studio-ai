import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

/**
 * 3D Mesh Exporters:
 *   1. Binary STL for 3D Printing (mm scale, skips covered hidden studs, true cylinders & slope wedges)
 *   2. Colored GLB (GLTF Binary) for Blender / WebGL / Rendering
 */

const STUD_MM = 8.0;
const PLATE_MM = 3.2;
const STUD_RADIUS = 2.4;
const STUD_HEIGHT = 1.6;

/**
 * Build occupancy set of occupied voxel cells so covered studs can be skipped cleanly
 */
function buildOccupancySet(placedBricks) {
  const occupied = new Set();
  for (const b of placedBricks) {
    for (let dx = 0; dx < b.width; dx++) {
      for (let dy = 0; dy < b.depth; dy++) {
        for (let dz = 0; dz < b.heightPlates; dz++) {
          occupied.add(`${b.x + dx},${b.y + dy},${b.z + dz}`);
        }
      }
    }
  }
  return occupied;
}

/**
 * Determines which single stud cell is the raised flat stud on a 45° slope (null for non-45° slope)
 */
function getSlopeHighRange(b) {
  const dir = b.slopeDir || 'S';
  if (dir === 'S') {
    // Low side at y=0, high flat row at y = b.depth - 1
    return { isHigh: (_sx, sy) => sy === b.depth - 1 };
  }
  if (dir === 'N') {
    return { isHigh: (_sx, sy) => sy === 0 };
  }
  if (dir === 'E') {
    return { isHigh: (sx, _sy) => sx === 0 };
  }
  // dir === 'W'
  return { isHigh: (sx, _sy) => sx === b.width - 1 };
}

/**
 * Export placed bricks to binary STL (mm coordinates, Z-up for slicers)
 */
export function exportToSTL(placedBricks) {
  const bricks = placedBricks || [];
  const occupied = buildOccupancySet(bricks);
  const triangles = [];

  for (const b of bricks) {
    const bx = b.x * STUD_MM;
    const by = b.y * STUD_MM;
    const bz = b.z * PLATE_MM;
    const bw = b.width * STUD_MM;
    const bd = b.depth * STUD_MM;
    const bh = b.heightPlates * PLATE_MM;

    if (b.category === 'round_plate' || b.category === 'round_tile' || b.category === 'round_brick') {
      const cx = bx + bw / 2;
      const cy = by + bd / 2;
      const cylR = Math.min(bw, bd) * 0.48;
      addClosedCylinderTriangles(triangles, cx, cy, bz, cylR, bh, 16);

      if (b.category !== 'round_tile') {
        for (let sx = 0; sx < b.width; sx++) {
          for (let sy = 0; sy < b.depth; sy++) {
            if (occupied.has(`${b.x + sx},${b.y + sy},${b.z + b.heightPlates}`)) continue;
            addClosedCylinderTriangles(
              triangles,
              bx + (sx + 0.5) * STUD_MM,
              by + (sy + 0.5) * STUD_MM,
              bz + bh,
              STUD_RADIUS,
              STUD_HEIGHT,
              12
            );
          }
        }
      }
      continue;
    }

    if (b.category === 'panel') {
      const isThinX = b.width === 1 && b.depth >= b.width;
      const pw = isThinX ? STUD_MM * 0.34 : bw;
      const pd = isThinX ? bd : (b.depth === 1 ? STUD_MM * 0.34 : bd);
      const ox = bx + (bw - pw) / 2;
      const oy = by + (bd - pd) / 2;
      addBoxTriangles(triangles, ox, oy, bz, pw, pd, bh);
      continue;
    }

    if (b.category === 'slope') {
      const dir = b.slopeDir || 'S';
      const isCheese = b.type === 'SLOPE_30_1x1';
      addSlopeWedgeTriangles(triangles, bx, by, bz, bw, bd, bh, dir, isCheese);

      // 45° slopes have a top stud row on the high edge; 30° cheese slopes have no stud
      if (!isCheese) {
        const high = getSlopeHighRange(b);
        for (let sx = 0; sx < b.width; sx++) {
          for (let sy = 0; sy < b.depth; sy++) {
            if (!high.isHigh(sx, sy)) continue;
            if (occupied.has(`${b.x + sx},${b.y + sy},${b.z + b.heightPlates}`)) continue;
            const cx = bx + (sx + 0.5) * STUD_MM;
            const cy = by + (sy + 0.5) * STUD_MM;
            addClosedCylinderTriangles(triangles, cx, cy, bz + bh, STUD_RADIUS, STUD_HEIGHT, 12);
          }
        }
      }
      continue;
    }

    // Standard rectangular brick, plate, tile, support
    addBoxTriangles(triangles, bx, by, bz, bw, bd, bh);

    // Add uncovered studs (skip smooth tiles)
    if (b.category !== 'tile') {
      for (let sx = 0; sx < b.width; sx++) {
        for (let sy = 0; sy < b.depth; sy++) {
          if (occupied.has(`${b.x + sx},${b.y + sy},${b.z + b.heightPlates}`)) continue;
          const cx = bx + (sx + 0.5) * STUD_MM;
          const cy = by + (sy + 0.5) * STUD_MM;
          addClosedCylinderTriangles(triangles, cx, cy, bz + bh, STUD_RADIUS, STUD_HEIGHT, 12);
        }
      }
    }
  }

  return buildBinarySTL(triangles);
}

function addBoxTriangles(triangles, x, y, z, w, d, h) {
  const p = [
    [x, y, z], [x + w, y, z], [x + w, y + d, z], [x, y + d, z],
    [x, y, z + h], [x + w, y, z + h], [x + w, y + d, z + h], [x, y + d, z + h]
  ];
  addQuad(triangles, p[0], p[3], p[2], p[1], [0, 0, -1]);
  addQuad(triangles, p[4], p[5], p[6], p[7], [0, 0, 1]);
  addQuad(triangles, p[0], p[1], p[5], p[4], [0, -1, 0]);
  addQuad(triangles, p[2], p[3], p[7], p[6], [0, 1, 0]);
  addQuad(triangles, p[0], p[4], p[7], p[3], [-1, 0, 0]);
  addQuad(triangles, p[1], p[2], p[6], p[5], [1, 0, 0]);
}

function addSlopeWedgeTriangles(triangles, x, y, z, w, d, h, dir, isCheese) {
  // Build canonical wedge in local space where low edge faces -Y (dir = 'S'), high edge at +Y
  const len = (dir === 'S' || dir === 'N') ? d : w;
  const wid = (dir === 'S' || dir === 'N') ? w : d;
  const lipH = isCheese ? h * 0.22 : h * 0.25;
  const flatLen = isCheese ? 0 : Math.min(len * 0.5, STUD_MM);

  // Transform canonical (u along width [0..wid], v along slope dir [0..len], wZ [0..h]) into world (x,y,z)
  const mapPt = (u, v, wZ) => {
    if (dir === 'S') return [x + u, y + v, z + wZ];
    if (dir === 'N') return [x + wid - u, y + len - v, z + wZ];
    if (dir === 'E') return [x + len - v, y + u, z + wZ];
    // dir === 'W'
    return [x + v, y + wid - u, z + wZ];
  };

  // Profile vertices on u=0 and u=wid sides
  const a0 = mapPt(0, 0, 0);
  const b0 = mapPt(0, len, 0);
  const c0 = mapPt(0, len, h);
  const d0 = mapPt(0, len - flatLen, h);
  const e0 = mapPt(0, 0, lipH);

  const a1 = mapPt(wid, 0, 0);
  const b1 = mapPt(wid, len, 0);
  const c1 = mapPt(wid, len, h);
  const d1 = mapPt(wid, len - flatLen, h);
  const e1 = mapPt(wid, 0, lipH);

  // Helper computes outward triangle normal via cross product
  const pushTri = (p1, p2, p3) => {
    const ux = p2[0] - p1[0], uy = p2[1] - p1[1], uz = p2[2] - p1[2];
    const vx = p3[0] - p1[0], vy = p3[1] - p1[1], vz = p3[2] - p1[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const mag = Math.hypot(nx, ny, nz) || 1;
    triangles.push({ p1, p2, p3, normal: [nx / mag, ny / mag, nz / mag] });
  };
  const pushQuad = (p1, p2, p3, p4) => {
    pushTri(p1, p2, p3);
    pushTri(p1, p3, p4);
  };

  // Bottom
  pushQuad(a0, a1, b1, b0);
  // Back vertical wall (high side)
  pushQuad(b0, b1, c1, c0);
  // Front vertical lip (low side)
  pushQuad(a0, e0, e1, a1);
  // Top flat stud ledge (for 45° slopes)
  if (!isCheese) {
    pushQuad(c0, c1, d1, d0);
  }
  // Sloped ramp face
  pushQuad(d0, d1, e1, e0);
  // Left cap (u = 0)
  pushTri(a0, b0, c0);
  if (!isCheese) {
    pushTri(a0, c0, d0);
  }
  pushTri(a0, d0, e0);
  // Right cap (u = wid)
  pushTri(a1, c1, b1);
  if (!isCheese) {
    pushTri(a1, d1, c1);
  }
  pushTri(a1, e1, d1);
}

function addQuad(triangles, p1, p2, p3, p4, normal) {
  triangles.push({ p1, p2, p3, normal });
  triangles.push({ p1, p2: p3, p3: p4, normal });
}

function addClosedCylinderTriangles(triangles, cx, cy, cz, radius, height, segments = 12) {
  const topCenter = [cx, cy, cz + height];
  const botCenter = [cx, cy, cz];
  const step = (Math.PI * 2) / segments;

  for (let i = 0; i < segments; i++) {
    const a1 = i * step;
    const a2 = (i + 1) * step;

    const x1 = cx + Math.cos(a1) * radius;
    const y1 = cy + Math.sin(a1) * radius;
    const x2 = cx + Math.cos(a2) * radius;
    const y2 = cy + Math.sin(a2) * radius;

    // Top cap (+Z)
    triangles.push({
      p1: topCenter,
      p2: [x1, y1, cz + height],
      p3: [x2, y2, cz + height],
      normal: [0, 0, 1]
    });

    // Bottom cap (-Z)
    triangles.push({
      p1: botCenter,
      p2: [x2, y2, cz],
      p3: [x1, y1, cz],
      normal: [0, 0, -1]
    });

    // Side wall
    const midAngle = (a1 + a2) / 2;
    addQuad(
      triangles,
      [x1, y1, cz],
      [x2, y2, cz],
      [x2, y2, cz + height],
      [x1, y1, cz + height],
      [Math.cos(midAngle), Math.sin(midAngle), 0]
    );
  }
}

function buildBinarySTL(triangles) {
  const bufferSize = 84 + triangles.length * 50;
  const buffer = new ArrayBuffer(bufferSize);
  const view = new DataView(buffer);

  // 80-byte ASCII header
  const header = 'Brick Studio AI Printable STL (mm)';
  for (let i = 0; i < header.length && i < 80; i++) {
    view.setUint8(i, header.charCodeAt(i));
  }
  view.setUint32(80, triangles.length, true);

  let offset = 84;
  for (const tri of triangles) {
    view.setFloat32(offset, tri.normal[0], true);
    view.setFloat32(offset + 4, tri.normal[1], true);
    view.setFloat32(offset + 8, tri.normal[2], true);

    view.setFloat32(offset + 12, tri.p1[0], true);
    view.setFloat32(offset + 16, tri.p1[1], true);
    view.setFloat32(offset + 20, tri.p1[2], true);

    view.setFloat32(offset + 24, tri.p2[0], true);
    view.setFloat32(offset + 28, tri.p2[1], true);
    view.setFloat32(offset + 32, tri.p2[2], true);

    view.setFloat32(offset + 36, tri.p3[0], true);
    view.setFloat32(offset + 40, tri.p3[1], true);
    view.setFloat32(offset + 44, tri.p3[2], true);

    view.setUint16(offset + 48, 0, true);
    offset += 50;
  }

  return new Blob([buffer], { type: 'application/octet-stream' });
}

export function downloadSTL(placedBricks, modelName = 'BrickStudio_Model') {
  const blob = exportToSTL(placedBricks);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${modelName}_Printable.stl`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Create extruded slope geometry in Three.js Y-up coordinates (matches Canvas3D)
 */
function createSlopeGeometry(width, depth, height, dir, isCheese) {
  const len = (dir === 'S' || dir === 'N') ? depth : width;
  const wid = (dir === 'S' || dir === 'N') ? width : depth;
  const lipH = isCheese ? height * 0.22 : height * 0.25;
  const flatLen = isCheese ? 0 : Math.min(len * 0.5, STUD_MM);

  // 2D shape in XY plane (X = slope axis from low edge 0 to high edge len, Y = height)
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(len, 0);
  shape.lineTo(len, height);
  if (!isCheese) {
    shape.lineTo(len - flatLen, height);
  }
  shape.lineTo(0, lipH);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth: wid, bevelEnabled: false });
  // Center extrusion around origin
  geo.translate(-len / 2, -height / 2, -wid / 2);

  // Orient canonical shape (+X = high side, -X = low side) to target slopeDir in Three.js (X=gridX, Z=gridY)
  if (dir === 'S') {
    // Low edge at -Z, high edge at +Z -> rotate -90° around Y
    geo.rotateY(-Math.PI / 2);
  } else if (dir === 'N') {
    // Low edge at +Z, high edge at -Z -> rotate +90° around Y
    geo.rotateY(Math.PI / 2);
  } else if (dir === 'W') {
    // Low edge at -X, high edge at +X -> already aligned!
  } else {
    // dir === 'E': low edge at +X, high edge at -X -> rotate 180° around Y
    geo.rotateY(Math.PI);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Export placed bricks to colored GLB (GLTF 2.0 binary) using Three.js GLTFExporter
 */
export function exportToGLB(placedBricks, options = {}) {
  const { includeSupports = true } = options;
  const bricks = (placedBricks || []).filter((b) => includeSupports || !b.isSupport);
  const occupied = buildOccupancySet(bricks);

  const root = new THREE.Group();
  root.name = 'BrickStudio_Model';

  const matCache = new Map();
  const getMat = (brick) => {
    const hex = brick.color?.hex || '#A0A5A9';
    const isTrans = Boolean(brick.isSupport || brick.color?.isTrans);
    const key = `${hex}_${isTrans ? 't' : 'o'}`;
    if (!matCache.has(key)) {
      matCache.set(key, new THREE.MeshStandardMaterial({
        color: new THREE.Color(hex),
        roughness: isTrans ? 0.1 : 0.3,
        metalness: isTrans ? 0.08 : 0.04,
        transparent: isTrans,
        opacity: brick.isSupport ? 0.32 : (brick.color?.opacity ?? (isTrans ? 0.44 : 1.0))
      }));
    }
    return matCache.get(key);
  };

  const studGeo = new THREE.CylinderGeometry(STUD_RADIUS, STUD_RADIUS, STUD_HEIGHT, 12);

  // Center horizontally around (0, 0)
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const b of bricks) {
    minX = Math.min(minX, b.x * STUD_MM);
    maxX = Math.max(maxX, (b.x + b.width) * STUD_MM);
    minY = Math.min(minY, b.y * STUD_MM);
    maxY = Math.max(maxY, (b.y + b.depth) * STUD_MM);
  }
  const cxOffset = isFinite(minX) ? (minX + maxX) / 2 : 0;
  const czOffset = isFinite(minY) ? (minY + maxY) / 2 : 0;

  const createdGeos = [studGeo];

  for (const b of bricks) {
    const bw = b.width * STUD_MM;
    const bh = b.heightPlates * PLATE_MM;
    const bd = b.depth * STUD_MM;
    const px = b.x * STUD_MM + bw / 2 - cxOffset;
    const py = b.z * PLATE_MM + bh / 2;
    const pz = b.y * STUD_MM + bd / 2 - czOffset;
    const mat = getMat(b);

    let bodyGeo;
    if (b.category === 'round_plate' || b.category === 'round_tile' || b.category === 'round_brick') {
      const r = Math.min(bw, bd) * 0.48;
      bodyGeo = new THREE.CylinderGeometry(r, r, bh - 0.12, 16);
    } else if (b.category === 'panel') {
      const isThinX = b.width === 1 && b.depth >= b.width;
      const pw = isThinX ? STUD_MM * 0.34 : bw - 0.18;
      const pd = isThinX ? bd - 0.18 : (b.depth === 1 ? STUD_MM * 0.34 : bd - 0.18);
      bodyGeo = new THREE.BoxGeometry(pw, bh - 0.12, pd);
    } else if (b.category === 'slope') {
      bodyGeo = createSlopeGeometry(bw - 0.12, bd - 0.12, bh - 0.12, b.slopeDir || 'S', b.type === 'SLOPE_30_1x1');
    } else {
      bodyGeo = new THREE.BoxGeometry(bw - 0.12, bh - 0.12, bd - 0.12);
    }
    createdGeos.push(bodyGeo);

    const mesh = new THREE.Mesh(bodyGeo, mat);
    mesh.position.set(px, py, pz);
    root.add(mesh);

    // Add uncovered studs
    if (b.category !== 'tile' && b.category !== 'round_tile' && b.category !== 'panel' && b.type !== 'SLOPE_30_1x1') {
      const high = b.category === 'slope' ? getSlopeHighRange(b) : null;
      for (let sx = 0; sx < b.width; sx++) {
        for (let sy = 0; sy < b.depth; sy++) {
          if (high && !high.isHigh(sx, sy)) continue;
          if (occupied.has(`${b.x + sx},${b.y + sy},${b.z + b.heightPlates}`)) continue;
          const stud = new THREE.Mesh(studGeo, mat);
          stud.position.set(
            b.x * STUD_MM + (sx + 0.5) * STUD_MM - cxOffset,
            b.z * PLATE_MM + bh + STUD_HEIGHT / 2,
            b.y * STUD_MM + (sy + 0.5) * STUD_MM - czOffset
          );
          root.add(stud);
        }
      }
    }
  }

  return new Promise((resolve, reject) => {
    const exporter = new GLTFExporter();
    exporter.parse(
      root,
      (result) => {
        createdGeos.forEach((g) => g.dispose());
        matCache.forEach((m) => m.dispose());
        if (result instanceof ArrayBuffer) {
          resolve(new Blob([result], { type: 'model/gltf-binary' }));
        } else {
          resolve(new Blob([JSON.stringify(result)], { type: 'application/json' }));
        }
      },
      (err) => {
        createdGeos.forEach((g) => g.dispose());
        matCache.forEach((m) => m.dispose());
        reject(err);
      },
      { binary: true }
    );
  });
}

export async function downloadGLB(placedBricks, modelName = 'BrickStudio_Model', options = {}) {
  const blob = await exportToGLB(placedBricks, options);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${modelName}.glb`;
  a.click();
  URL.revokeObjectURL(url);
}
