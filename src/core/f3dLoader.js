import * as THREE from 'three';
import JSZip from 'jszip';
import { decompress as zstdDecompress } from 'fzstd';

/**
 * Native Client-Side Autodesk Fusion 360 (.f3d) Parser
 *
 * Works 100% in both browsers (Desktop, Mobile, GitHub Pages) and Node.js without any server:
 *   1. Reads multi-compression ZIP archives (Store=0, Deflate=8, Zstandard=93 via fzstd)
 *   2. Extracts embedded OGS display meshes (`DefaultScene/world` + `stream_mesh_N`)
 *   3. Extracts appearance colors/materials from `.protein` asset package (`InstanceProperties.bin`
 *      + `DefinitionIteratorProperties.bin`)
 *   4. Merges faces per material into a clean colored `THREE.Group` (Z-up, cm units)
 */

const utf8Decoder = new TextDecoder('utf-8');
const latin1Decoder = new TextDecoder('latin1');
const GENERIC_MARKER_BYTES = encodeAscii('314DE259-5443-4621-BFBD-1730C6CC9AE9');

export async function parseF3D(arrayBuffer) {
  const bytes = arrayBuffer instanceof Uint8Array
    ? arrayBuffer
    : new Uint8Array(arrayBuffer);

  const entries = readZipCentralDirectory(bytes);
  if (entries.length === 0) {
    throw new Error('Ungültige .f3d-Datei (kein ZIP-Archiv gefunden).');
  }

  // Locate OGS world, mesh streams, and optional .protein appearance archive
  let worldEntry = null;
  const meshEntries = new Map();
  let proteinEntry = null;

  for (const e of entries) {
    const lower = e.name.toLowerCase();
    if (lower.endsWith('/ogs/defaultscene/world') || lower.endsWith('/defaultscene/world')) {
      worldEntry = e;
    } else if (lower.endsWith('.protein')) {
      proteinEntry = e;
    } else {
      const m = e.name.match(/(?:stream_mesh|Fusion_mesh)_(\d+)$/i);
      if (m && lower.includes('defaultscene/')) {
        meshEntries.set(parseInt(m[1], 10), e);
      }
    }
  }

  if (!worldEntry || meshEntries.size === 0) {
    throw new Error(
      'Diese .f3d-Datei enthält keine eingebetteten 3D-Ansichtsdaten (OGS). Bitte exportiere sie in Autodesk Fusion als .stl, .obj oder .glb.'
    );
  }

  const worldBytes = await extractZipEntry(bytes, worldEntry);
  const meshStreams = new Map();
  for (const [id, entry] of meshEntries.entries()) {
    meshStreams.set(id, await extractZipEntry(bytes, entry));
  }

  // Parse material GUID timeline & vertex formats from OGS world
  const parsedWorld = scanOGSWorld(worldBytes);

  // Extract appearance colors from .protein package if present
  const targetGuids = new Set(parsedWorld.materialEvents.map((ev) => ev.guid));
  let colorMap = new Map();
  if (proteinEntry && targetGuids.size > 0) {
    try {
      const proteinBytes = await extractZipEntry(bytes, proteinEntry);
      colorMap = await extractProteinColors(proteinBytes, targetGuids);
    } catch {
      colorMap = new Map();
    }
  }

  // Build merged per-material triangle buckets
  const primaryMeshes = parsedWorld.meshes.filter((m) => m.tag === 'Face');
  const fallbackMeshes = parsedWorld.meshes.filter(
    (m) => m.tag !== 'Face' && m.tag !== 'OriginPoint' && m.tag !== 'WorkGeometryClientType' && m.tag !== 'ProfileFace'
  );
  const chosenMeshes = primaryMeshes.length > 0 ? primaryMeshes : fallbackMeshes;

  const buckets = new Map(); // bucketKey -> { hex, isTransparent, positions, indices, vertCount }
  const seenRanges = new Set();
  let faceCount = 0;
  let triangleCount = 0;

  for (const m of chosenMeshes) {
    const vbStream = meshStreams.get(m.vbStreamId);
    const ibStream = meshStreams.get(m.ibStreamId);
    if (!vbStream || !ibStream) continue;

    const dedupeKey = `${m.vbStreamId}:${m.vbOff}:${m.vbSize}:${m.ibStreamId}:${m.ibOff}:${m.ibSize}`;
    if (seenRanges.has(dedupeKey)) continue;

    if (m.vbOff + m.vbSize > vbStream.byteLength || m.ibOff + m.ibSize > ibStream.byteLength) continue;
    if (m.stride <= 0 || m.vbSize % m.stride !== 0) continue;

    const indexBytes = m.ibFormat === 1 ? 2 : 4;
    if (m.ibSize % indexBytes !== 0) continue;
    const vCount = m.vbSize / m.stride;
    const iCount = m.ibSize / indexBytes;
    if (vCount <= 0 || iCount < 3) continue;

    // Validate indices fit vertex buffer
    const ibView = new DataView(ibStream.buffer, ibStream.byteOffset + m.ibOff, m.ibSize);
    let valid = true;
    const checkCount = Math.min(iCount, 60);
    for (let k = 0; k < checkCount; k++) {
      const idx = indexBytes === 4 ? ibView.getUint32(k * 4, true) : ibView.getUint16(k * 2, true);
      if (idx >= vCount) { valid = false; break; }
    }
    if (!valid) continue;

    seenRanges.add(dedupeKey);

    // Resolve nearest preceding material GUID
    const matGuid = findPrecedingMaterialGuid(parsedWorld.materialEvents, m.offset);
    const style = (matGuid && colorMap.get(matGuid)) || { hex: '#A0A5A9', isTransparent: false };
    const bKey = `${style.hex}_${style.isTransparent ? 't' : 'o'}`;

    let bucket = buckets.get(bKey);
    if (!bucket) {
      bucket = {
        hex: style.hex,
        isTransparent: style.isTransparent,
        positions: [],
        indices: [],
        vertCount: 0
      };
      buckets.set(bKey, bucket);
    }

    const baseVert = bucket.vertCount;
    const vbView = new DataView(vbStream.buffer, vbStream.byteOffset + m.vbOff, m.vbSize);
    for (let v = 0; v < vCount; v++) {
      const off = v * m.stride + m.posOffset;
      bucket.positions.push(
        vbView.getFloat32(off, true),
        vbView.getFloat32(off + 4, true),
        vbView.getFloat32(off + 8, true)
      );
    }
    bucket.vertCount += vCount;

    const triLen = Math.floor(iCount / 3) * 3;
    for (let k = 0; k < triLen; k++) {
      const idx = indexBytes === 4 ? ibView.getUint32(k * 4, true) : ibView.getUint16(k * 2, true);
      bucket.indices.push(baseVert + idx);
    }

    faceCount++;
    triangleCount += triLen / 3;
  }

  if (triangleCount === 0) {
    throw new Error('In der .f3d-Datei wurden keine verwertbaren 3D-Körperflächen gefunden.');
  }

  const group = new THREE.Group();
  group.name = 'Fusion360_Model';

  for (const [bKey, bucket] of buckets.entries()) {
    if (bucket.indices.length === 0) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(bucket.positions, 3));
    geo.setIndex(bucket.indices);
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(bucket.hex),
      roughness: bucket.isTransparent ? 0.15 : 0.6,
      metalness: 0.05,
      transparent: bucket.isTransparent,
      opacity: bucket.isTransparent ? 0.45 : 1.0
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = `F3D_${bKey}`;
    group.add(mesh);
  }

  group.userData = {
    isF3DMesh: true,
    faceCount,
    triangleCount,
    hasNativeColors: true
  };

  return group;
}

// ============================================================
// Multi-Compression ZIP Reader (Store=0, Deflate=8, Zstd=93)
// ============================================================

function readZipCentralDirectory(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  const minScan = Math.max(0, bytes.byteLength - 65557);

  for (let i = bytes.byteLength - 22; i >= minScan; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd === -1) return [];

  const cdCount = view.getUint16(eocd + 10, true);
  let pos = view.getUint32(eocd + 16, true);
  const entries = [];

  for (let i = 0; i < cdCount; i++) {
    if (pos + 46 > bytes.byteLength) break;
    if (view.getUint32(pos, true) !== 0x02014b50) break;

    const method = view.getUint16(pos + 10, true);
    const compSize = view.getUint32(pos + 20, true);
    const uncompSize = view.getUint32(pos + 24, true);
    const nameLen = view.getUint16(pos + 28, true);
    const extraLen = view.getUint16(pos + 30, true);
    const commLen = view.getUint16(pos + 32, true);
    const lfhOffset = view.getUint32(pos + 42, true);
    const name = utf8Decoder.decode(bytes.subarray(pos + 46, pos + 46 + nameLen));

    entries.push({ name, method, compSize, uncompSize, lfhOffset });
    pos += 46 + nameLen + extraLen + commLen;
  }

  return entries;
}

async function extractZipEntry(zipBytes, entry) {
  const view = new DataView(zipBytes.buffer, zipBytes.byteOffset, zipBytes.byteLength);
  if (entry.lfhOffset + 30 > zipBytes.byteLength) {
    throw new Error(`Ungültiger ZIP-Header für ${entry.name}`);
  }
  const lfhNameLen = view.getUint16(entry.lfhOffset + 26, true);
  const lfhExtraLen = view.getUint16(entry.lfhOffset + 28, true);
  const dataStart = entry.lfhOffset + 30 + lfhNameLen + lfhExtraLen;
  const compSlice = zipBytes.subarray(dataStart, dataStart + entry.compSize);

  if (entry.method === 0) {
    return compSlice.slice();
  }
  if (entry.method === 93) {
    return zstdDecompress(compSlice);
  }
  if (entry.method === 8) {
    return await inflateRaw(compSlice);
  }

  throw new Error(`Nicht unterstützte ZIP-Kompression (${entry.method}) in ${entry.name}`);
}

async function inflateRaw(compBytes) {
  // Prefer native DecompressionStream when available (Chrome, Safari, Firefox, Node 18+)
  if (typeof DecompressionStream !== 'undefined') {
    const stream = new Blob([compBytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    const ab = await new Response(stream).arrayBuffer();
    return new Uint8Array(ab);
  }

  // Fallback via JSZip synthetic single-entry stored/deflate wrapper
  const name = 'f';
  const header = new Uint8Array(30 + name.length + compBytes.length + 46 + name.length + 22);
  const dv = new DataView(header.buffer);
  dv.setUint32(0, 0x04034b50, true);
  dv.setUint16(4, 20, true);
  dv.setUint16(8, 8, true);
  dv.setUint32(18, compBytes.length, true);
  dv.setUint16(26, name.length, true);
  header[30] = name.charCodeAt(0);
  header.set(compBytes, 31);
  const cdOff = 31 + compBytes.length;
  dv.setUint32(cdOff, 0x02014b50, true);
  dv.setUint16(cdOff + 4, 20, true);
  dv.setUint16(cdOff + 6, 20, true);
  dv.setUint16(cdOff + 10, 8, true);
  dv.setUint32(cdOff + 20, compBytes.length, true);
  dv.setUint16(cdOff + 28, name.length, true);
  header[cdOff + 46] = name.charCodeAt(0);
  const eocdOff = cdOff + 47;
  dv.setUint32(eocdOff, 0x06054b50, true);
  dv.setUint16(eocdOff + 8, 1, true);
  dv.setUint16(eocdOff + 10, 1, true);
  dv.setUint32(eocdOff + 12, 47, true);
  dv.setUint32(eocdOff + 16, cdOff, true);
  const z = await JSZip.loadAsync(header);
  return await z.file(name).async('uint8array');
}

// ============================================================
// OGS Binary `world` Parser
// ============================================================

function encodeAscii(str) {
  const arr = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) arr[i] = str.charCodeAt(i);
  return arr;
}

function encodeUtf16Token(str) {
  const arr = new Uint8Array(4 + str.length * 2);
  const dv = new DataView(arr.buffer);
  dv.setUint32(0, str.length, true);
  for (let i = 0; i < str.length; i++) {
    dv.setUint16(4 + i * 2, str.charCodeAt(i), true);
  }
  return arr;
}

function findBytes(haystack, needle, from = 0, limit = haystack.byteLength) {
  const end = Math.min(limit, haystack.byteLength) - needle.byteLength;
  const first = needle[0];
  const nLen = needle.byteLength;
  for (let i = from; i <= end; i++) {
    if (haystack[i] !== first) continue;
    let match = true;
    for (let j = 1; j < nLen; j++) {
      if (haystack[i + j] !== needle[j]) { match = false; break; }
    }
    if (match) return i;
  }
  return -1;
}

function readUtf16String(view, bytes, offset, charCount) {
  const end = offset + charCount * 2;
  if (end > bytes.byteLength) return '';
  let out = '';
  for (let i = 0; i < charCount; i++) {
    out += String.fromCharCode(view.getUint16(offset + i * 2, true));
  }
  return out;
}

function scanOGSWorld(worldBytes) {
  const view = new DataView(worldBytes.buffer, worldBytes.byteOffset, worldBytes.byteLength);

  const tokVF = encodeUtf16Token('VertexFormat');
  const tokIB = encodeUtf16Token('AIndexBuffer');
  const tokMesh = encodeUtf16Token('OgsSimpleMesh');
  const tokFace = encodeUtf16Token('Face');
  const tokOrigin = encodeUtf16Token('OriginPoint');
  const tokWork = encodeUtf16Token('WorkGeometryClientType');
  const tokProfile = encodeUtf16Token('ProfileFace');
  const tokProt = encodeUtf16Token('FProteinEffectAttribute');
  const tokPrioProt = encodeUtf16Token('FPrioritizedProteinAttribute');

  // Pass 1: VertexFormat table
  const vertexFormats = new Map();
  let pos = 0;
  while ((pos = findBytes(worldBytes, tokVF, pos)) !== -1) {
    const idLenOff = pos + tokVF.byteLength;
    if (idLenOff + 4 <= worldBytes.byteLength) {
      const idLen = view.getUint32(idLenOff, true);
      if (idLen >= 4 && idLen <= 32) {
        const id = readUtf16String(view, worldBytes, idLenOff + 4, idLen);
        const afterId = idLenOff + 4 + idLen * 2;
        if (!vertexFormats.has(id) && afterId + 4 <= worldBytes.byteLength) {
          const numAttrs = view.getUint32(afterId, true);
          if (numAttrs >= 1 && numAttrs <= 16 && afterId + 4 + numAttrs * 24 <= worldBytes.byteLength) {
            let maxEnd = 0;
            let posFloatOff = 0;
            for (let a = 0; a < numAttrs; a++) {
              const ao = afterId + 4 + a * 24;
              const type = view.getUint32(ao, true);
              const sem = view.getUint32(ao + 4, true);
              const floatOff = view.getUint32(ao + 8, true);
              const comps = type === 0 ? 1 : (type === 1 ? 2 : (type === 2 ? 3 : 4));
              if (sem === 0) posFloatOff = floatOff;
              if (floatOff + comps > maxEnd) maxEnd = floatOff + comps;
            }
            vertexFormats.set(id, { stride: maxEnd * 4, posOffset: posFloatOff * 4 });
          }
        }
      }
    }
    pos += tokVF.byteLength;
  }

  // Pass 2: Material GUID timeline
  const materialEvents = [];
  for (const tok of [tokProt, tokPrioProt]) {
    let mp = 0;
    while ((mp = findBytes(worldBytes, tok, mp)) !== -1) {
      const lenOff = mp + tok.byteLength + 5;
      if (lenOff + 4 + 72 <= worldBytes.byteLength && view.getUint32(lenOff, true) === 36) {
        const guid = readUtf16String(view, worldBytes, lenOff + 4, 36);
        materialEvents.push({ offset: mp, guid });
      }
      mp += tok.byteLength;
    }
  }
  materialEvents.sort((a, b) => a.offset - b.offset);

  // Pass 3: Triangle OgsSimpleMesh entries
  const meshes = [];
  let p = 0;
  while ((p = findBytes(worldBytes, tokMesh, p)) !== -1) {
    const dataOff = p + tokMesh.byteLength;
    if (dataOff + 32 > worldBytes.byteLength) break;

    const primType = view.getUint32(dataOff + 24, true);
    if (primType === 4) {
      const backStart = Math.max(0, p - 128);
      let tag = 'Other';
      if (findBytes(worldBytes, tokFace, backStart, p) !== -1) tag = 'Face';
      else if (findBytes(worldBytes, tokOrigin, backStart, p) !== -1) tag = 'OriginPoint';
      else if (findBytes(worldBytes, tokWork, backStart, p) !== -1) tag = 'WorkGeometryClientType';
      else if (findBytes(worldBytes, tokProfile, backStart, p) !== -1) tag = 'ProfileFace';

      const vfPos = findBytes(worldBytes, tokVF, dataOff + 28, dataOff + 96);
      if (vfPos !== -1) {
        const vfIdLen = view.getUint32(vfPos + tokVF.byteLength, true);
        if (vfIdLen >= 4 && vfIdLen <= 32) {
          const vfId = readUtf16String(view, worldBytes, vfPos + tokVF.byteLength + 4, vfIdLen);
          const vfInfo = vertexFormats.get(vfId);
          if (vfInfo) {
            const ibPos = findBytes(worldBytes, tokIB, vfPos + tokVF.byteLength, vfPos + 460);
            if (ibPos !== -1 && ibPos >= 10) {
              const vbStreamId = worldBytes[ibPos - 10];
              const vbOff = view.getUint32(ibPos - 9, true);
              const vbSize = view.getUint32(ibPos - 5, true);

              const ibIdLenOff = ibPos + tokIB.byteLength;
              const ibIdLen = view.getUint32(ibIdLenOff, true);
              const ibAfter = ibIdLenOff + 4 + ibIdLen * 2;
              if (ibAfter + 13 <= worldBytes.byteLength) {
                const ibFormat = view.getUint32(ibAfter, true);
                const ibStreamId = worldBytes[ibAfter + 4];
                const ibOff = view.getUint32(ibAfter + 5, true);
                const ibSize = view.getUint32(ibAfter + 9, true);

                meshes.push({
                  offset: p,
                  tag,
                  stride: vfInfo.stride,
                  posOffset: vfInfo.posOffset,
                  vbStreamId,
                  vbOff,
                  vbSize,
                  ibFormat,
                  ibStreamId,
                  ibOff,
                  ibSize
                });
              }
            }
          }
        }
      }
    }
    p += tokMesh.byteLength;
  }

  return { vertexFormats, materialEvents, meshes };
}

function findPrecedingMaterialGuid(events, offset) {
  if (events.length === 0) return null;
  let lo = 0;
  let hi = events.length - 1;
  let best = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (events[mid].offset < offset) {
      best = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return best >= 0 ? events[best].guid : null;
}

// ============================================================
// Protein Appearance Color Extractor
// ============================================================

async function extractProteinColors(proteinBytes, targetGuids) {
  const result = new Map();
  const pz = await JSZip.loadAsync(proteinBytes);

  const instKey = Object.keys(pz.files).find((k) => k.endsWith('InstanceProperties.bin'));
  const defsKey = Object.keys(pz.files).find((k) => k.endsWith('DefinitionIteratorProperties.bin'));
  if (!instKey) return result;

  const instBytes = await pz.files[instKey].async('uint8array');
  const instView = new DataView(instBytes.buffer, instBytes.byteOffset, instBytes.byteLength);
  const defsText = defsKey ? latin1Decoder.decode(await pz.files[defsKey].async('uint8array')) : '';

  for (const guid of targetGuids) {
    const guidBytes = encodeAscii(guid);
    const idx = findBytes(instBytes, guidBytes);
    const postIdx = findBytes(instBytes, encodeAscii(`${guid}_Post2015`));

    let isTransparent = false;
    let postSnippet = '';
    if (postIdx >= 0) {
      const start = Math.max(0, postIdx - 32);
      postSnippet = latin1Decoder.decode(instBytes.subarray(start, Math.min(instBytes.byteLength, postIdx + 240)));
      if (postSnippet.includes('PrismTransparentSchema')) {
        isTransparent = true;
      }
    }

    // 1. Try reading exact GenericSchema RGB float64 triple
    let hex = null;
    if (idx >= 0) {
      const markerIdx = findBytes(instBytes, GENERIC_MARKER_BYTES, idx, idx + 320);
      if (markerIdx >= 0) {
        const base = markerIdx + GENERIC_MARKER_BYTES.byteLength;
        if (base + 144 <= instBytes.byteLength) {
          const r = instView.getFloat64(base + 120, true);
          const g = instView.getFloat64(base + 128, true);
          const b = instView.getFloat64(base + 136, true);
          const validRange =
            Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b) &&
            r >= 0 && r <= 1 && g >= 0 && g <= 1 && b >= 0 && b <= 1;
          const isPlaceholder =
            Math.abs(r - 0.315) < 0.003 && Math.abs(g - 0.315) < 0.003 && Math.abs(b - 0.315) < 0.003;
          const isZeroWithBitmap = r < 0.001 && g < 0.001 && b < 0.001 && postSnippet.includes('Prism-14');

          if (validRange && !isPlaceholder && !isZeroWithBitmap) {
            hex = rgbToHex(r, g, b);
          }
        }
      }
    }

    // 2. Semantic fallback from Prism schema & DefinitionIteratorProperties metadata
    if (!hex) {
      const matMatches = postSnippet.match(/(PrismMaterial-\d+|PrismWood-\d+|Prism-\d+)/g) || [];
      let defText = postSnippet;
      if (defsText) {
        for (const mm of matMatches) {
          const di = defsText.indexOf(mm);
          if (di >= 0) {
            defText += ' ' + defsText.slice(di, di + 240);
          }
        }
      }
      const lower = defText.toLowerCase();

      if (isTransparent || lower.includes('glass')) {
        hex = '#B4D2E3';
        isTransparent = true;
      } else if (lower.includes('prism-144') || lower.includes('prism-145') || lower.includes('prism-148') || lower.includes('prismwoodschema') || lower.includes('oak') || lower.includes('pine') || lower.includes('birch') || lower.includes('wood')) {
        // Distinguish warm wood (144/148) and darker cork/plywood (145)
        if (lower.includes('prism-145')) hex = '#958A73';
        else hex = '#E4CD9E';
      } else if (lower.includes('cork') || lower.includes('walnut') || lower.includes('mahogany')) {
        hex = '#958A73';
      } else if (lower.includes('prism-130') || lower.includes('black')) {
        hex = '#252A30';
      } else if (lower.includes('prismmetalschema') || lower.includes('steel') || lower.includes('alumin')) {
        hex = '#A0A5A9';
      } else {
        hex = '#A0A5A9';
      }
    }

    result.set(guid, { hex, isTransparent });
  }

  return result;
}

function rgbToHex(r, g, b) {
  const toHex = (v) => Math.max(0, Math.min(255, Math.round(v * 255))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}
