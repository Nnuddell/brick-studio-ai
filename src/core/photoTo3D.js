import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * Photo-to-3D Generator
 * Supports Tripo3D & Meshy Cloud APIs (via Vite dev proxy to avoid CORS)
 * and an upgraded offline 3D inflation engine using 2D Euclidean Distance Transform.
 */

export async function convertPhotoTo3D(primaryImage, options = {}) {
  const {
    additionalImages = [],
    apiKey = '',
    provider = 'auto', // 'tripo', 'meshy', or 'offline'
    orientation = 'standing', // 'standing' | 'relief'
    depthScale = 1.0,
    onProgress = () => {}
  } = options;

  onProgress({ stage: 'preprocessing', percent: 10, message: 'Bilddaten werden vorbereitet...' });

  let fallbackReason = null;

  // 1. Tripo3D Cloud API
  if (apiKey && (provider === 'tripo' || provider === 'auto') && apiKey.startsWith('tsk_')) {
    try {
      const mesh = await generateViaTripo(primaryImage, additionalImages, apiKey, onProgress);
      return { mesh, usedFallback: false, fallbackReason: null };
    } catch (err) {
      fallbackReason = `Tripo3D API nicht erreichbar (${err.message}). Lokaler 3D-Modus wurde verwendet.`;
      console.warn(fallbackReason);
    }
  }

  // 2. Meshy Cloud API
  if (apiKey && (provider === 'meshy' || provider === 'auto') && apiKey.startsWith('msy_')) {
    try {
      const mesh = await generateViaMeshy(primaryImage, apiKey, onProgress);
      return { mesh, usedFallback: false, fallbackReason: null };
    } catch (err) {
      fallbackReason = `Meshy API nicht erreichbar (${err.message}). Lokaler 3D-Modus wurde verwendet.`;
      console.warn(fallbackReason);
    }
  }

  // 3. Upgraded Free Offline Mode: 2D EDT Inflated 3D Shape / Multi-View Coloring
  onProgress({ stage: 'local_mesh', percent: 45, message: 'Berechne 3D-Volumen im Browser...' });
  const mesh = await generateLocalDepthMesh(primaryImage, {
    additionalImages,
    orientation,
    depthScale
  });

  if (fallbackReason) {
    mesh.userData.fallbackReason = fallbackReason;
  }

  onProgress({ stage: 'completed', percent: 100, message: '3D-Volumen erfolgreich erstellt!' });
  return {
    mesh,
    usedFallback: Boolean(fallbackReason),
    fallbackReason
  };
}

/**
 * Generates a smooth, inflatable 3D depth volume from foreground silhouette using
 * two-pass Euclidean/Chamfer Distance Transform + luminance modulation + 3x3 Gaussian blur.
 * Supports optional 2nd photo (back colors) and 3rd photo (side thickness profile).
 */
async function generateLocalDepthMesh(primaryImage, { additionalImages = [], orientation = 'standing', depthScale = 1.0 } = {}) {
  const img = await loadHtmlImage(primaryImage);

  const maxDim = 96;
  let w = img.width;
  let h = img.height;
  if (w > maxDim || h > maxDim) {
    if (w >= h) {
      h = Math.max(2, Math.round((h * maxDim) / w));
      w = maxDim;
    } else {
      w = Math.max(2, Math.round((w * maxDim) / h));
      h = maxDim;
    }
  }

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  canvas.width = w;
  canvas.height = h;
  ctx.drawImage(img, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h).data;

  const total = w * h;
  const maskGrid = new Uint8Array(total);
  const lumGrid = new Float32Array(total);
  const colorGrid = new Array(total).fill(null);

  for (let i = 0; i < total; i++) {
    const p = i * 4;
    const r = imgData[p];
    const g = imgData[p + 1];
    const b = imgData[p + 2];
    const a = imgData[p + 3];

    if (a > 40) {
      maskGrid[i] = 1;
      lumGrid[i] = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      colorGrid[i] = { r, g, b };
    }
  }

  // Optional 2nd photo: Back view color mapping (mirrored horizontally)
  let backColorGrid = null;
  if (additionalImages.length >= 1 && additionalImages[0]) {
    try {
      const backImg = await loadHtmlImage(additionalImages[0]);
      const bc = document.createElement('canvas');
      bc.width = w;
      bc.height = h;
      const bctx = bc.getContext('2d', { willReadFrequently: true });
      bctx.translate(w, 0);
      bctx.scale(-1, 1);
      bctx.drawImage(backImg, 0, 0, w, h);
      const bData = bctx.getImageData(0, 0, w, h).data;
      backColorGrid = new Array(total).fill(null);
      for (let i = 0; i < total; i++) {
        const p = i * 4;
        if (bData[p + 3] > 40) {
          backColorGrid[i] = { r: bData[p], g: bData[p + 1], b: bData[p + 2] };
        }
      }
    } catch {
      backColorGrid = null;
    }
  }

  // Optional 3rd photo: Side view silhouette width profile per row
  let sideWidthProfile = null;
  if (additionalImages.length >= 2 && additionalImages[1]) {
    try {
      const sideImg = await loadHtmlImage(additionalImages[1]);
      const sc = document.createElement('canvas');
      sc.width = w;
      sc.height = h;
      const sctx = sc.getContext('2d', { willReadFrequently: true });
      sctx.drawImage(sideImg, 0, 0, w, h);
      const sData = sctx.getImageData(0, 0, w, h).data;
      sideWidthProfile = new Float32Array(h);
      let maxRowWidth = 1;
      for (let y = 0; y < h; y++) {
        let minSx = w, maxSx = -1;
        for (let x = 0; x < w; x++) {
          if (sData[(y * w + x) * 4 + 3] > 40) {
            if (x < minSx) minSx = x;
            if (x > maxSx) maxSx = x;
          }
        }
        const rw = maxSx >= minSx ? (maxSx - minSx + 1) : 0;
        sideWidthProfile[y] = rw;
        if (rw > maxRowWidth) maxRowWidth = rw;
      }
      for (let y = 0; y < h; y++) {
        sideWidthProfile[y] = sideWidthProfile[y] > 0
          ? Math.max(0.25, sideWidthProfile[y] / maxRowWidth)
          : 0.25;
      }
    } catch {
      sideWidthProfile = null;
    }
  }

  // Compute exact-like 2D Distance Transform (Chamfer 3-4 / two-pass Euclidean approximation)
  const distGrid = computeDistanceTransform(maskGrid, w, h);

  let maxDist = 0;
  for (let i = 0; i < total; i++) {
    if (distGrid[i] > maxDist) maxDist = distGrid[i];
  }
  maxDist = Math.max(1, maxDist);

  // Convert distance transform into inflatable ellipsoidal dome modulated by luminance
  const rawDepth = new Float32Array(total);
  for (let y = 0; y < h; y++) {
    const rowScale = sideWidthProfile ? sideWidthProfile[y] : 1.0;
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!maskGrid[i]) continue;

      const dNorm = Math.min(1, distGrid[i] / maxDist);
      const dome = Math.sqrt(Math.max(0, 1 - Math.pow(1 - dNorm, 2)));
      const lumMod = 0.82 + 0.30 * lumGrid[i];
      rawDepth[i] = dome * lumMod * rowScale;
    }
  }

  // Smooth depth map with 3x3 Gaussian blur (foreground only)
  const depthGrid = gaussianSmooth3x3(rawDepth, maskGrid, w, h);

  // Normalize final depth values into [0..1] range (scaled later by voxelizer)
  let maxFinal = 0;
  for (let i = 0; i < total; i++) {
    if (depthGrid[i] > maxFinal) maxFinal = depthGrid[i];
  }
  if (maxFinal > 0) {
    for (let i = 0; i < total; i++) {
      depthGrid[i] = maskGrid[i] ? Math.max(0.08, depthGrid[i] / maxFinal) : 0;
    }
  }

  const geometry = new THREE.BoxGeometry(w, h, 10);
  const material = new THREE.MeshStandardMaterial({ color: 0xcccccc });
  const mesh = new THREE.Mesh(geometry, material);

  mesh.userData = {
    isLocalDepthMesh: true,
    orientation,
    depthScale,
    width: w,
    height: h,
    depthGrid,
    maskGrid,
    colorGrid,
    backColorGrid
  };

  return mesh;
}

/**
 * Two-pass 2D Euclidean-like Distance Transform (5x7 Chamfer metric normalized to pixels)
 */
function computeDistanceTransform(mask, w, h) {
  const INF = 1e6;
  const dist = new Float32Array(w * h);
  const SQRT2 = Math.SQRT2;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const isEdge = x === 0 || y === 0 || x === w - 1 || y === h - 1;
      if (!mask[i]) {
        dist[i] = 0;
      } else if (isEdge) {
        dist[i] = 1;
      } else {
        dist[i] = INF;
      }
    }
  }

  // Forward pass
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      let d = dist[i];
      if (d === 0) continue;

      if (x > 0) d = Math.min(d, dist[i - 1] + 1);
      if (y > 0) {
        d = Math.min(d, dist[i - w] + 1);
        if (x > 0) d = Math.min(d, dist[i - w - 1] + SQRT2);
        if (x + 1 < w) d = Math.min(d, dist[i - w + 1] + SQRT2);
      }
      dist[i] = d;
    }
  }

  // Backward pass
  for (let y = h - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x;
      let d = dist[i];
      if (d === 0) continue;

      if (x + 1 < w) d = Math.min(d, dist[i + 1] + 1);
      if (y + 1 < h) {
        d = Math.min(d, dist[i + w] + 1);
        if (x + 1 < w) d = Math.min(d, dist[i + w + 1] + SQRT2);
        if (x > 0) d = Math.min(d, dist[i + w - 1] + SQRT2);
      }
      dist[i] = d;
    }
  }

  return dist;
}

function gaussianSmooth3x3(src, mask, w, h) {
  const dst = new Float32Array(w * h);
  const kernel = [
    1, 2, 1,
    2, 4, 2,
    1, 2, 1
  ];

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!mask[i]) continue;

      let sum = 0;
      let weightSum = 0;
      let ki = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          const kw = kernel[ki++];
          if (nx >= 0 && nx < w && ny >= 0 && ny < h) {
            const ni = ny * w + nx;
            sum += src[ni] * kw;
            weightSum += kw;
          }
        }
      }
      dst[i] = weightSum > 0 ? sum / weightSum : src[i];
    }
  }

  return dst;
}

/**
 * Tripo3D Cloud API Handler (uses Vite proxy /api/tripo to avoid browser CORS)
 */
async function generateViaTripo(primaryImage, additionalImages, apiKey, onProgress) {
  onProgress({ stage: 'cloud_upload', percent: 20, message: 'Lade Bild zu Tripo3D hoch...' });

  const primaryToken = await uploadImageToTripo(primaryImage, apiKey);

  let taskBody;
  if (additionalImages && additionalImages.length > 0) {
    const viewFiles = [{ type: 'png', file_token: primaryToken }];
    for (const extra of additionalImages.slice(0, 3)) {
      const tok = await uploadImageToTripo(extra, apiKey);
      viewFiles.push({ type: 'png', file_token: tok });
    }
    taskBody = {
      type: 'multiview_to_model',
      files: viewFiles
    };
  } else {
    taskBody = {
      type: 'image_to_model',
      file: {
        type: 'png',
        file_token: primaryToken
      }
    };
  }

  const createRes = await fetch('/api/tripo/v2/openapi/task', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`
    },
    body: JSON.stringify(taskBody)
  });

  if (!createRes.ok) {
    throw new Error(`HTTP ${createRes.status}`);
  }
  const createData = await createRes.json();
  if (createData.code !== 0) {
    throw new Error(createData.message || 'Tripo3D Task-Erstellung fehlgeschlagen');
  }

  const taskId = createData.data.task_id;
  let status = 'running';
  let attempts = 0;

  while (status === 'running' || status === 'queued') {
    await new Promise((r) => setTimeout(r, 2500));
    attempts++;
    onProgress({
      stage: 'cloud_processing',
      percent: Math.min(90, 25 + attempts * 4),
      message: 'Tripo3D KI generiert 3D-Geometrie...'
    });

    const statusRes = await fetch(`/api/tripo/v2/openapi/task/${taskId}`, {
      headers: { 'Authorization': `Bearer ${apiKey}` }
    });
    if (!statusRes.ok) throw new Error(`HTTP ${statusRes.status}`);
    const statusData = await statusRes.json();
    status = statusData.data.status;

    if (status === 'success') {
      const modelUrl = statusData.data.output?.pbr_model || statusData.data.output?.model;
      if (!modelUrl) throw new Error('Kein Modell-Link in der Tripo3D-Antwort');
      return await loadRemoteGLTF(modelUrl);
    } else if (status === 'failed' || status === 'cancelled') {
      throw new Error('Tripo3D Generierung fehlgeschlagen');
    }
    if (attempts > 60) {
      throw new Error('Zeitüberschreitung bei Tripo3D');
    }
  }
}

async function uploadImageToTripo(imageSource, apiKey) {
  const blob = await sourceToBlob(imageSource);
  const formData = new FormData();
  formData.append('file', blob, 'input.png');

  const res = await fetch('/api/tripo/v2/openapi/upload', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${apiKey}` },
    body: formData
  });
  if (!res.ok) throw new Error(`Upload HTTP ${res.status}`);
  const data = await res.json();
  if (data.code !== 0 || !data.data?.image_token) {
    throw new Error(data.message || 'Kein image_token erhalten');
  }
  return data.data.image_token;
}

/**
 * Meshy Cloud API Handler (uses Vite proxy /api/meshy to avoid browser CORS)
 */
async function generateViaMeshy(imageSource, apiKey, onProgress) {
  onProgress({ stage: 'cloud_upload', percent: 20, message: 'Lade Bild zu Meshy hoch...' });
  const base64Image = imageSource instanceof File || imageSource instanceof Blob
    ? await fileToBase64(imageSource)
    : imageSource;

  const createRes = await fetch('/api/meshy/v1/image-to-3d', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      image_url: base64Image,
      enable_pbr: false
    })
  });

  if (!createRes.ok) throw new Error(`HTTP ${createRes.status}`);
  const createData = await createRes.json();
  const taskId = createData.result;
  if (!taskId) throw new Error('Keine Task-ID von Meshy erhalten');

  let status = 'PENDING';
  let attempts = 0;
  while (status === 'IN_PROGRESS' || status === 'PENDING') {
    await new Promise((r) => setTimeout(r, 2500));
    attempts++;
    onProgress({
      stage: 'cloud_processing',
      percent: Math.min(90, 25 + attempts * 4),
      message: 'Meshy KI generiert 3D-Geometrie...'
    });

    const statusRes = await fetch(`/api/meshy/v1/image-to-3d/${taskId}`, {
      headers: { 'Authorization': `Bearer ${apiKey}` }
    });
    if (!statusRes.ok) throw new Error(`HTTP ${statusRes.status}`);
    const statusData = await statusRes.json();
    status = statusData.status;

    if (status === 'SUCCEEDED') {
      return await loadRemoteGLTF(statusData.model_urls.glb);
    } else if (status === 'FAILED' || status === 'EXPIRED') {
      throw new Error('Meshy Generierung fehlgeschlagen');
    }
    if (attempts > 60) {
      throw new Error('Zeitüberschreitung bei Meshy');
    }
  }
}

function loadHtmlImage(source) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Bild konnte nicht geladen werden'));
    if (source instanceof File || source instanceof Blob) {
      const reader = new FileReader();
      reader.onload = (e) => { img.src = e.target.result; };
      reader.onerror = reject;
      reader.readAsDataURL(source);
    } else {
      img.src = source;
    }
  });
}

async function sourceToBlob(source) {
  if (source instanceof Blob) return source;
  const res = await fetch(source);
  return await res.blob();
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function loadRemoteGLTF(url) {
  const loader = new GLTFLoader();
  return new Promise((resolve, reject) => {
    loader.load(url, (gltf) => resolve(gltf.scene), undefined, reject);
  });
}
