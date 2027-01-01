import * as THREE from 'three';
import zlib from 'zlib';
import { findClosestLDrawColor, findClosestTransLDrawColor, getColorById, getStandardColors, getAllColors, getTransColors } from '../src/core/palette.js';
import { voxelizeMesh } from '../src/core/voxelizer.js';
import { applyInfill } from '../src/core/infill.js';
import { generateSupports } from '../src/core/supports.js';
import { analyzeStabilityAndBase, applyDisplayBaseplate } from '../src/core/stability.js';
import { solveBrickLayout } from '../src/core/solver.js';
import { repairMarkedArea } from '../src/core/areaRepair.js';
import { buildMosaicFromPixels } from '../src/core/mosaic.js';
import { parseF3D } from '../src/core/f3dLoader.js';
import { parseLDraw } from '../src/core/ldrawLoader.js';
import { exportToLDraw } from '../src/exporters/ldrawExporter.js';
import { exportToBrickLinkXML, exportToGoBricksCSV, exportToPrintableBOMHTML } from '../src/exporters/bomExporter.js';
import { exportToSTL } from '../src/exporters/meshExporter.js';
import { exportInstructionsHTML } from '../src/exporters/instructionsExporter.js';

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  ✓ ${message}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${message}`);
    failed++;
  }
}

function checkNoOverlapAndFullCoverage(expectedVoxels, placedBricks, label) {
  const occupied = new Map();
  let overlaps = 0;
  for (const b of placedBricks) {
    for (let dx = 0; dx < b.width; dx++) {
      for (let dy = 0; dy < b.depth; dy++) {
        for (let dz = 0; dz < b.heightPlates; dz++) {
          const k = `${b.x + dx},${b.y + dy},${b.z + dz}`;
          if (occupied.has(k)) {
            overlaps++;
          } else {
            occupied.set(k, b.key);
          }
        }
      }
    }
  }

  let missing = 0;
  for (const k of expectedVoxels.keys()) {
    if (!occupied.has(k)) missing++;
  }
  assert(overlaps === 0, `${label}: keine überlappenden Steine [overlaps=${overlaps}]`);
  assert(missing === 0, `${label}: 100% Voxel-Abdeckung [missing=${missing}]`);
}

console.log('=== TEST SUITE: BRICK STUDIO AI (COMPLETE OVERHAUL) ===\n');

// 1. Color Engine & Cache
console.log('[1] Color Matching, Delta-E & Cache:');
const red = findClosestLDrawColor(201, 26, 9);
assert(red.id === 4, `Reines Rot -> 4 Red [erhalten: ${red.id} ${red.name}]`);
const black = findClosestLDrawColor(5, 19, 29);
assert(black.id === 0, `Schwarz -> 0 Black [erhalten: ${black.id} ${black.name}]`);
const yellow = findClosestLDrawColor(242, 205, 55);
assert(yellow.id === 14, `Gelb -> 14 Yellow [erhalten: ${yellow.id} ${yellow.name}]`);
const redCached = findClosestLDrawColor(201, 26, 9);
assert(redCached.id === red.id, 'Quantisierter RGB-Cache liefert konsistentes Ergebnis');
assert(getStandardColors().length > 20 && getAllColors().length > getStandardColors().length, 'Standard- und erweiterte Paletten korrekt getrennt');

// 2. 3D Voxelizer: FrontSide solid arch mesh (tests DoubleSide raycasting & hollow opening!)
console.log('\n[2] 3D Voxelizer (DoubleSide Arch, Y-up, Vertex Colors):');
const archGroup = new THREE.Group();
const frontMat = new THREE.MeshStandardMaterial({ color: 0x0055bf, side: THREE.FrontSide });
const leftPillar = new THREE.Mesh(new THREE.BoxGeometry(2, 6, 2), frontMat);
leftPillar.position.set(-2, 3, 0);
const rightPillar = new THREE.Mesh(new THREE.BoxGeometry(2, 6, 2), frontMat);
rightPillar.position.set(2, 3, 0);
const topBar = new THREE.Mesh(new THREE.BoxGeometry(6, 2, 2), frontMat);
topBar.position.set(0, 5, 0);
archGroup.add(leftPillar, rightPillar, topBar);

const archGrid = voxelizeMesh(archGroup, { maxStuds: 12, upAxis: 'y' });
assert(archGrid.totalVoxels > 0, `Bogen-Mesh voxelisiert (${archGrid.totalVoxels} Voxel)`);
assert(archGrid.sizeZ > archGrid.sizeY, `Y-up Ausrichtung steht aufrecht (sizeZ=${archGrid.sizeZ} > sizeY=${archGrid.sizeY})`);
// Verify middle of arch opening (bottom center) is EMPTY (no stalactite extrusion!)
const midX = Math.floor(archGrid.sizeX / 2);
const midY = Math.floor(archGrid.sizeY / 2);
assert(!archGrid.voxels.has(`${midX},${midY},1`), 'Bogenöffnung bleibt hohl (DoubleSide Raycasting aktiv!)');
assert(archGrid.voxels.has(`${midX},${midY},${archGrid.sizeZ - 2}`), 'Querbalken oben im Bogen ist massiv vorhanden');

// Vertex color test
const vcGeo = new THREE.BoxGeometry(2, 2, 2);
const vcCount = vcGeo.attributes.position.count;
const vcArr = new Float32Array(vcCount * 3);
for (let i = 0; i < vcCount; i++) {
  vcArr[i * 3] = 0.79;
  vcArr[i * 3 + 1] = 0.10;
  vcArr[i * 3 + 2] = 0.04;
}
vcGeo.setAttribute('color', new THREE.BufferAttribute(vcArr, 3));
const vcMesh = new THREE.Mesh(vcGeo, new THREE.MeshStandardMaterial({ vertexColors: true }));
const vcGrid = voxelizeMesh(vcMesh, { maxStuds: 6, upAxis: 'y' });
const sampleVoxel = Array.from(vcGrid.voxels.values())[0];
assert(vcGrid.hasNativeColors === true && sampleVoxel.color.id === 4, `Vertex-Color sampling erkennt Rot (erhalten: ${sampleVoxel?.color?.name})`);

// 3. Standing offline Photo-to-3D depth mesh voxelization
console.log('\n[3] Standing Photo-to-3D Voxelizer:');
const pw = 20, ph = 30;
const pMask = new Uint8Array(pw * ph);
const pDepth = new Float32Array(pw * ph);
const pColors = new Array(pw * ph).fill(null);
for (let y = 2; y < ph - 2; y++) {
  for (let x = 4; x < pw - 4; x++) {
    const i = y * pw + x;
    pMask[i] = 1;
    pDepth[i] = 0.8;
    pColors[i] = { r: 242, g: 205, b: 55 }; // Yellow
  }
}
const mockDepthMesh = {
  userData: {
    isLocalDepthMesh: true,
    orientation: 'standing',
    depthScale: 1.0,
    width: pw,
    height: ph,
    depthGrid: pDepth,
    maskGrid: pMask,
    colorGrid: pColors,
    backColorGrid: null
  }
};
const photoGrid = voxelizeMesh(mockDepthMesh, { maxStuds: 16 });
assert(photoGrid.sizeZ > photoGrid.sizeX, `Stehende Fotoskulptur erhält korrektes LDU-Seitenverhältnis (${photoGrid.sizeX}x${photoGrid.sizeY}x${photoGrid.sizeZ} Plates)`);
assert(photoGrid.totalVoxels > 0, `Foto-Volumen erzeugt (${photoGrid.totalVoxels} Voxel)`);

// 4. Solver: 2x4x3 single brick + 90° rotation
console.log('\n[4] Solver Packing, Rotation, Interlocking & Slopes:');
const blockVoxels = new Map();
for (let x = 0; x < 2; x++) {
  for (let y = 0; y < 4; y++) {
    for (let z = 0; z < 3; z++) {
      blockVoxels.set(`${x},${y},${z}`, { x, y, z, color: red, isSurface: true, isSupport: false, isBase: false });
    }
  }
}
const solvedBlock = solveBrickLayout({ sizeX: 2, sizeY: 4, sizeZ: 3, voxels: blockVoxels }, {
  brickRatio: 1.0,
  seed: 42,
  useSlopes: false,
  useTiles: false
});
assert(solvedBlock.totalParts === 1, `2x4x3 Block -> 1 Brick [erhalten: ${solvedBlock.totalParts}]`);
assert(solvedBlock.placedBricks[0].type === 'BRICK_2x4', `Typ ist BRICK_2x4 [erhalten: ${solvedBlock.placedBricks[0]?.type}]`);
assert(solvedBlock.placedBricks[0].rotation === 90, `2x4 entlang Y bekommt rotation=90° [erhalten: ${solvedBlock.placedBricks[0]?.rotation}]`);

// Multi-layer interlocking & invariants on 8x8x6 block
const wallVoxels = new Map();
for (let x = 0; x < 8; x++) {
  for (let y = 0; y < 8; y++) {
    for (let z = 0; z < 6; z++) {
      wallVoxels.set(`${x},${y},${z}`, { x, y, z, color: red, isSurface: true, isSupport: false, isBase: false });
    }
  }
}
const solvedWall = solveBrickLayout({ sizeX: 8, sizeY: 8, sizeZ: 6, voxels: wallVoxels }, {
  brickRatio: 0.7,
  seed: 42,
  useSlopes: false,
  useTiles: true
});
checkNoOverlapAndFullCoverage(wallVoxels, solvedWall.placedBricks, '8x8x6 Block + Tiles');

// Stepped pyramid test for real 45° & 30° slopes
const stepVoxels = new Map();
for (let x = 0; x < 4; x++) {
  for (let y = 0; y < 6; y++) {
    const h = y < 2 ? 1 : (y < 4 ? 4 : 6);
    for (let z = 0; z < h; z++) {
      stepVoxels.set(`${x},${y},${z}`, { x, y, z, color: getColorById(1), isSurface: true, isSupport: false, isBase: false });
    }
  }
}
const solvedSteps = solveBrickLayout({ sizeX: 4, sizeY: 6, sizeZ: 6, voxels: stepVoxels }, {
  brickRatio: 0.7,
  seed: 42,
  useSlopes: true,
  useTiles: true
});
const slopesPlaced = solvedSteps.placedBricks.filter((b) => b.category === 'slope');
assert(slopesPlaced.length > 0, `Treppenpyramide erzeugt echte Slopes (${slopesPlaced.map((s) => s.partId).join(', ')})`);
checkNoOverlapAndFullCoverage(stepVoxels, solvedSteps.placedBricks, 'Treppenpyramide + Slopes + Tiles');

// 5. Infill, Floating-Island Supports & Display Baseplate
console.log('\n[5] Infill, Floating-Island Supports & Baseplate:');
const islandVoxels = new Map();
for (let x = 0; x < 2; x++) {
  for (let y = 0; y < 2; y++) {
    islandVoxels.set(`${x},${y},0`, { x, y, z: 0, color: red, isSurface: true, isSupport: false });
    // Floating island at (6..7, 6..7, 5)
    islandVoxels.set(`${6 + x},${6 + y},5`, { x: 6 + x, y: 6 + y, z: 5, color: yellow, isSurface: true, isSupport: false });
  }
}
const supported = generateSupports({ sizeX: 8, sizeY: 8, sizeZ: 6, voxels: islandVoxels });
assert(supported.hasSupports && supported.supportColumns.length > 0, `Schwebende Insel erhält Stützsäulen (${supported.supportColumns.length} Stütz-Voxel)`);
assert(supported.voxels.has('6,6,0'), 'Stützsäule reicht bis z=0');

const stability = analyzeStabilityAndBase(supported);
const withBase = applyDisplayBaseplate(supported, stability);
assert(withBase.sizeZ === supported.sizeZ + 1, 'Display-Sockel verschiebt Modell sauber um +1 Plate nach oben');
assert(withBase.voxels.has('0,0,0') && withBase.voxels.get('0,0,0').isBase === true, 'Schwarzer Display-Sockel liegt auf z=0');

// 6. Local Area Repair (repack, plates, recolor, delete)
console.log('\n[6] Area Repair (Inpainting / Recolor / Delete):');
const repairedPlates = repairMarkedArea(solvedBlock.placedBricks, new Set([solvedBlock.placedBricks[0].key]), {
  action: 'plates',
  seed: 123
});
assert(repairedPlates.placedBricks.length >= 3, `Plates-Reparatur teilt 2x4x3 Brick in Plates auf (${repairedPlates.placedBricks.length} Teile)`);

const repairedColor = repairMarkedArea(solvedBlock.placedBricks, new Set([solvedBlock.placedBricks[0].key]), {
  action: 'recolor',
  color: yellow
});
assert(repairedColor.placedBricks[0].color.id === 14 && repairedColor.partsSummary[0].color.id === 14, 'Umfärben aktualisiert Stein und BOM');

const repairedDel = repairMarkedArea(solvedBlock.placedBricks, new Set([solvedBlock.placedBricks[0].key]), {
  action: 'delete'
});
assert(repairedDel.totalParts === 0, 'Löschen entfernt markierten Stein vollständig');

// 7. Mosaic Generator
console.log('\n[7] Mosaic Generator Completeness:');
const mW = 8, mH = 8;
const rgba = new Uint8Array(mW * mH * 4);
for (let i = 0; i < mW * mH; i++) {
  rgba[i * 4] = i % 2 === 0 ? 201 : 0;
  rgba[i * 4 + 1] = i % 2 === 0 ? 26 : 85;
  rgba[i * 4 + 2] = i % 2 === 0 ? 9 : 191;
  rgba[i * 4 + 3] = 255;
}
const mosaic = buildMosaicFromPixels(rgba, mW, mH, { partType: 'ROUND_PLATE_1x1', useDithering: true });
assert(typeof mosaic.totalWeight === 'number' && mosaic.totalWeight > 0, `Mosaik totalWeight vorhanden (${mosaic.totalWeight} g)`);
assert(typeof mosaic.estimatedCostLego === 'number' && mosaic.estimatedCostLego > 0, `Mosaik LEGO-Kosten vorhanden (${mosaic.estimatedCostLego} €)`);
assert(typeof mosaic.estimatedCostGoBricks === 'number' && mosaic.estimatedCostGoBricks > 0, `Mosaik GoBricks-Kosten vorhanden (${mosaic.estimatedCostGoBricks} €)`);
assert(mosaic.placedBricks.some((b) => b.z === 0 && b.isBase), 'Mosaik enthält echte Grundplatten-Schicht auf z=0');
assert(mosaic.maxSteps >= 2, `Mosaik besitzt sinnvolle Bauschritte (${mosaic.maxSteps} Schritte)`);

// 8. Exporters (LDraw Y-Origin & Rotation, BOM, STL exact binary size, Printable HTML Instructions)
console.log('\n[8] Exporters:');
const ldrawText = exportToLDraw(solvedBlock.placedBricks, { includeSteps: true });
// 2x4x3 brick at z=0 -> top plane Y = -(0+3)*8 = -24.0, rotated 90° -> matrix 0 0 1 0 1 0 -1 0 0
assert(ldrawText.includes('1 4 20.0 -24.0 40.0 0 0 1 0 1 0 -1 0 0 3001.dat'), 'LDraw Export nutzt korrekten Y-Origin (-24.0) und 90°-Matrix für 3001.dat');

const xml = exportToBrickLinkXML(solvedBlock.partsSummary);
assert(xml.includes('<ITEMID>3001</ITEMID>') && xml.includes('<COLOR>5</COLOR>'), 'BrickLink XML enthält 3001 & Color 5 (Red)');

const csv = exportToGoBricksCSV(solvedBlock.partsSummary);
assert(csv.includes('"3001"') && csv.includes('BrickLink Color ID'), 'GoBricks CSV enthält Teilenummer 3001 und BrickLink Color ID');

const bomHtml = exportToPrintableBOMHTML(solvedBlock.partsSummary, 'TestModel');
assert(bomHtml.includes('<!DOCTYPE html>') && bomHtml.includes('3001'), 'Druckbare BOM-HTML generiert');

const stlBlob = exportToSTL(solvedSteps.placedBricks);
const stlBuf = await stlBlob.arrayBuffer();
const stlView = new DataView(stlBuf);
const triCount = stlView.getUint32(80, true);
assert(stlBuf.byteLength === 84 + triCount * 50, `Binäres STL exakt gültig (${triCount} Dreiecke, ${stlBuf.byteLength} Bytes)`);

const instHtml = exportInstructionsHTML(solvedSteps.placedBricks, solvedSteps, 'TestPyramid');
assert(instHtml.includes('<svg') && instHtml.includes('Schritt 1'), 'Druckbare Bauanleitung enthält Inline-SVG-Pläne');

// 9. Fusion 360 (.f3d) Zstandard Parser & Spatial Voxelizer Test
console.log('\n[9] Fusion 360 (.f3d) Loader (Zstd + OGS):');
{
  const encodeToken = (str) => {
    const b = Buffer.alloc(4 + str.length * 2);
    b.writeUInt32LE(str.length, 0);
    for (let i = 0; i < str.length; i++) b.writeUInt16LE(str.charCodeAt(i), 4 + i * 2);
    return b;
  };
  const makeZipZstd = (files) => {
    const localParts = [];
    const cdParts = [];
    let offset = 0;
    for (const f of files) {
      const nameBuf = Buffer.from(f.name, 'utf8');
      const comp = zlib.zstdCompressSync(f.data);
      const lfh = Buffer.alloc(30);
      lfh.writeUInt32LE(0x04034b50, 0);
      lfh.writeUInt16LE(20, 4);
      lfh.writeUInt16LE(93, 8);
      lfh.writeUInt32LE(comp.length, 18);
      lfh.writeUInt32LE(f.data.length, 22);
      lfh.writeUInt16LE(nameBuf.length, 26);
      localParts.push(lfh, nameBuf, comp);

      const cdh = Buffer.alloc(46);
      cdh.writeUInt32LE(0x02014b50, 0);
      cdh.writeUInt16LE(20, 4);
      cdh.writeUInt16LE(20, 6);
      cdh.writeUInt16LE(93, 10);
      cdh.writeUInt32LE(comp.length, 20);
      cdh.writeUInt32LE(f.data.length, 24);
      cdh.writeUInt16LE(nameBuf.length, 28);
      cdh.writeUInt32LE(offset, 42);
      cdParts.push(cdh, nameBuf);

      offset += lfh.length + nameBuf.length + comp.length;
    }
    const cdBuf = Buffer.concat(cdParts);
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(files.length, 8);
    eocd.writeUInt16LE(files.length, 10);
    eocd.writeUInt32LE(cdBuf.length, 12);
    eocd.writeUInt32LE(offset, 16);
    return Buffer.concat([...localParts, cdBuf, eocd]);
  };

  // Build synthetic unit-cube stream_mesh_000 (stride 12 bytes = pos float3, 8 verts, 12 tris)
  const verts = [
    0, 0, 0,  10, 0, 0,  10, 10, 0,  0, 10, 0,
    0, 0, 10, 10, 0, 10, 10, 10, 10, 0, 10, 10
  ];
  const tris = [
    0, 2, 1, 0, 3, 2,
    4, 5, 6, 4, 6, 7,
    0, 1, 5, 0, 5, 4,
    2, 3, 7, 2, 7, 6,
    0, 4, 7, 0, 7, 3,
    1, 2, 6, 1, 6, 5
  ];
  const vb = Buffer.alloc(verts.length * 4);
  verts.forEach((v, i) => vb.writeFloatLE(v, i * 4));
  const ib = Buffer.alloc(tris.length * 4);
  tris.forEach((idx, i) => ib.writeUInt32LE(idx, i * 4));
  const streamBuf = Buffer.concat([vb, ib]);

  // Build synthetic OGS world matching real Fusion layout
  const vfAttr = Buffer.alloc(4 + 24);
  vfAttr.writeUInt32LE(1, 0);
  vfAttr.writeUInt32LE(2, 4); // float3
  vfAttr.writeUInt32LE(0, 8); // position semantic
  vfAttr.writeUInt32LE(0, 12); // offset 0

  const meshHeader = Buffer.alloc(28);
  meshHeader.writeUInt32LE(4, 24); // primType = TRIANGLES

  const vbRef = Buffer.alloc(10);
  vbRef[0] = 0; // stream 0
  vbRef.writeUInt32LE(0, 1); // vbOff
  vbRef.writeUInt32LE(vb.length, 5); // vbSize

  const ibRef = Buffer.alloc(13);
  ibRef.writeUInt32LE(0, 0); // u32 format
  ibRef[4] = 0; // stream 0
  ibRef.writeUInt32LE(vb.length, 5); // ibOff
  ibRef.writeUInt32LE(ib.length, 9); // ibSize

  const worldBuf = Buffer.concat([
    encodeToken('Face'),
    Buffer.alloc(4),
    encodeToken('OgsSimpleMesh'),
    meshHeader,
    Buffer.alloc(2),
    encodeToken('VertexFormat'),
    encodeToken('0000000000000001'),
    vfAttr,
    vbRef,
    encodeToken('AIndexBuffer'),
    encodeToken('0000000000000002'),
    ibRef
  ]);

  const fakeF3D = makeZipZstd([
    { name: 'FusionAssetName[Active]/OGS.BlobFolder/OGS/DefaultScene/world', data: worldBuf },
    { name: 'FusionAssetName[Active]/OGS.BlobFolder/OGS/DefaultScene/stream_mesh_000', data: streamBuf }
  ]);

  const f3dGroup = await parseF3D(fakeF3D);
  assert(f3dGroup.userData.isF3DMesh && f3dGroup.userData.triangleCount === 12, `Zstd-.f3d geparst (12 Dreiecke, ${f3dGroup.userData.faceCount} Fläche)`);
  const f3dGrid = voxelizeMesh(f3dGroup, { maxStuds: 8, upAxis: 'z' });
  assert(f3dGrid.totalVoxels > 50, `Geparstes .f3d-Modell sauber voxelisiert (${f3dGrid.totalVoxels} Voxel)`);
}

// 10. Transparent Glass Palette, 3-Axis Thin Wall Voxelization & Smart Supports
console.log('\n[10] Glas-Farben, dünne XZ-Wand & brückenfreundliche Stützen:');
{
  const glassLight = findClosestTransLDrawColor(190, 210, 225);
  assert(glassLight.id === 43 && glassLight.isTrans, `Bläuliches Glas -> 43 Trans-Light Blue [erhalten: ${glassLight.id}]`);
  const glassClear = findClosestTransLDrawColor(230, 230, 230);
  assert(glassClear.id === 47 && glassClear.isTrans, `Klares Glas -> 47 Trans-Clear [erhalten: ${glassClear.id}]`);
  const glassDark = findClosestTransLDrawColor(40, 42, 44);
  assert(glassDark.id === 40 && glassDark.isTrans, `Rauchglas -> 40 Trans-Black [erhalten: ${glassDark.id}]`);
  assert(getTransColors().length >= 9, `Mindestens 9 transparente Standardfarben vorhanden (${getTransColors().length})`);

  // Thin XZ glass plane (thickness 0.02 in Y, wide in X & Z)
  const gGroup = new THREE.Group();
  const glassPane = new THREE.Mesh(
    new THREE.BoxGeometry(10, 0.02, 6),
    new THREE.MeshStandardMaterial({ color: 0xb4d2e3, transparent: true, opacity: 0.45 })
  );
  glassPane.position.set(5, 0, 3);
  const frameBase = new THREE.Mesh(
    new THREE.BoxGeometry(10, 2, 1),
    new THREE.MeshStandardMaterial({ color: 0xe4cd9e })
  );
  frameBase.position.set(5, 0, 0.5);
  gGroup.add(glassPane, frameBase);

  const gGrid = voxelizeMesh(gGroup, { maxStuds: 12, upAxis: 'z' });
  const glassVoxels = Array.from(gGrid.voxels.values()).filter((v) => v.color?.isTrans);
  assert(glassVoxels.length > 0, `Dünne XZ-Glasscheibe erkannt & als transparent voxelisiert (${glassVoxels.length} Glas-Voxel)`);

  // Arch/bridge should get 0 support pillars in default 'islands' mode
  const bridgeVoxels = new Map();
  for (let z = 0; z < 4; z++) {
    bridgeVoxels.set(`0,0,${z}`, { x: 0, y: 0, z, color: red, isSurface: true });
    bridgeVoxels.set(`5,0,${z}`, { x: 5, y: 0, z, color: red, isSurface: true });
  }
  for (let x = 0; x <= 5; x++) {
    bridgeVoxels.set(`${x},0,4`, { x, y: 0, z: 4, color: yellow, isSurface: true });
  }
  const bridgeSup = generateSupports({ sizeX: 6, sizeY: 1, sizeZ: 5, voxels: bridgeVoxels });
  assert(!bridgeSup.hasSupports && bridgeSup.supportColumns.length === 0, 'Bogen-/Fenster-Überbrückung bekommt 0 Stützpfeiler (islands mode)');
}

// 11. LDraw Round-Trip (exportToLDraw -> parseLDraw)
console.log('\n[11] LDraw Round-Trip (Bricks, Slopes N/S/E/W, Cheese, Panels, Glas, Schritt-Titel):');
{
  const sampleBricks = [
    { key: 'b1', type: 'BRICK_2x4', partId: '3001', color: getColorById(19), x: 0, y: 0, z: 0, width: 2, depth: 4, heightPlates: 3, rotation: 90, weight: 2.32, category: 'brick', step: 0 },
    { key: 'b2', type: 'PLATE_2x4', partId: '3020', color: getColorById(28), x: 2, y: 0, z: 0, width: 4, depth: 2, heightPlates: 1, rotation: 0, weight: 0.96, category: 'plate', step: 0 },
    { key: 'b3', type: 'TILE_1x4', partId: '2431', color: getColorById(70), x: 2, y: 0, z: 1, width: 4, depth: 1, heightPlates: 1, rotation: 0, weight: 0.49, category: 'tile', step: 1 },
    { key: 'b4', type: 'PANEL_1x4x3', partId: '60581', color: getColorById(43), x: 2, y: 1, z: 1, width: 4, depth: 1, heightPlates: 9, rotation: 0, weight: 1.95, category: 'panel', step: 1 },
    { key: 'sN', type: 'SLOPE_45_1x2', partId: '3040b', color: getColorById(4), x: 0, y: 4, z: 0, width: 1, depth: 2, heightPlates: 3, slopeDir: 'N', rotation: 180, weight: 0.56, category: 'slope', step: 2 },
    { key: 'sS', type: 'SLOPE_45_1x2', partId: '3040b', color: getColorById(4), x: 1, y: 4, z: 0, width: 1, depth: 2, heightPlates: 3, slopeDir: 'S', rotation: 0, weight: 0.56, category: 'slope', step: 2 },
    { key: 'sE', type: 'SLOPE_45_2x2', partId: '3039', color: getColorById(1), x: 2, y: 4, z: 0, width: 2, depth: 2, heightPlates: 3, slopeDir: 'E', rotation: 270, weight: 1.05, category: 'slope', step: 2 },
    { key: 'sW', type: 'SLOPE_45_2x4', partId: '3037', color: getColorById(2), x: 4, y: 2, z: 0, width: 2, depth: 4, heightPlates: 3, slopeDir: 'W', rotation: 90, weight: 1.95, category: 'slope', step: 2 },
    { key: 'c1', type: 'SLOPE_30_1x1', partId: '54200', color: getColorById(14), x: 0, y: 0, z: 3, width: 1, depth: 1, heightPlates: 2, slopeDir: 'E', rotation: 270, weight: 0.22, category: 'slope', step: 2 }
  ];

  const titles = { 0: 'Basis', 1: 'Glas & Fliesen', 2: 'Schrägen' };
  const ldr = exportToLDraw(sampleBricks, { modelName: 'RoundTrip_Test', includeSteps: true, stepTitles: titles });
  const imported = parseLDraw(ldr, { fallbackName: 'Fallback' });

  assert(imported.totalParts === sampleBricks.length, `Round-Trip Teilezahl identisch (${imported.totalParts}/${sampleBricks.length})`);
  assert(imported.maxSteps === 3, `Round-Trip Schrittanzahl identisch (${imported.maxSteps}/3)`);
  assert(imported.stepTitles[0] === 'Basis' && imported.stepTitles[1] === 'Glas & Fliesen', 'Schritt-Titel exakt erhalten');
  assert(imported.unknownPartsCount === 0, 'Alle Teile im Round-Trip erkannt (0 unknown)');

  let allExact = true;
  for (let i = 0; i < sampleBricks.length; i++) {
    const a = sampleBricks[i];
    const b = imported.placedBricks[i];
    const same = b &&
      a.partId === b.partId &&
      a.color.id === b.color.id &&
      a.x === b.x && a.y === b.y && a.z === b.z &&
      a.width === b.width && a.depth === b.depth &&
      a.heightPlates === b.heightPlates &&
      (a.slopeDir || '') === (b.slopeDir || '') &&
      a.step === b.step;
    if (!same) {
      allExact = false;
      console.error('  Mismatch:', { expected: a, got: b });
    }
  }
  assert(allExact, 'Alle 9 Teststeine (inkl. Slopes N/S/E/W, Cheese, Panel, Glas) im LDraw Round-Trip exakt identisch');
}

console.log(`\n================================================`);
console.log(`Ergebnis: ${passed} bestanden, ${failed} fehlgeschlagen.`);
if (failed > 0) process.exit(1);
