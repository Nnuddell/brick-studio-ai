import { rgbToLab } from './palette.js';

/**
 * Smart Client-side Background Removal & Auto-Crop for Smartphone Photos.
 * Uses multi-cluster CIELAB border sampling + adaptive BFS flood-fill +
 * largest connected foreground component filtering.
 */

const MAX_WORK_DIM = 600;

export async function removeBackground(imageSource, options = {}) {
  // Support legacy numeric tolerance argument gracefully
  const opts = typeof options === 'number' ? { tolerance: options } : options;
  const {
    enabled = true,
    tolerance = 32,
    autoCrop = true
  } = opts;

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';

    img.onload = () => {
      try {
        // 1. Downscale working canvas for speed & memory safety
        let w = img.width;
        let h = img.height;
        if (w > MAX_WORK_DIM || h > MAX_WORK_DIM) {
          if (w >= h) {
            h = Math.max(1, Math.round((h * MAX_WORK_DIM) / w));
            w = MAX_WORK_DIM;
          } else {
            w = Math.max(1, Math.round((w * MAX_WORK_DIM) / h));
            h = MAX_WORK_DIM;
          }
        }

        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        canvas.width = w;
        canvas.height = h;
        ctx.drawImage(img, 0, 0, w, h);

        const imgData = ctx.getImageData(0, 0, w, h);
        const data = imgData.data;

        if (!enabled) {
          resolve({
            dataUrl: canvas.toDataURL('image/png'),
            width: w,
            height: h,
            foregroundRatio: 1
          });
          return;
        }

        // 2. Check if image already has significant transparent border (pre-cutout PNG/WebP)
        let borderTotal = 0;
        let borderTransparent = 0;
        for (let x = 0; x < w; x++) {
          borderTotal += 2;
          if (data[x * 4 + 3] < 32) borderTransparent++;
          if (data[((h - 1) * w + x) * 4 + 3] < 32) borderTransparent++;
        }
        for (let y = 1; y < h - 1; y++) {
          borderTotal += 2;
          if (data[(y * w) * 4 + 3] < 32) borderTransparent++;
          if (data[(y * w + (w - 1)) * 4 + 3] < 32) borderTransparent++;
        }

        const hasExistingAlpha = borderTransparent > borderTotal * 0.05;

        if (!hasExistingAlpha) {
          // 3. Precompute CIELAB per pixel for perceptually accurate flood-fill
          const labL = new Float32Array(w * h);
          const labA = new Float32Array(w * h);
          const labB = new Float32Array(w * h);
          for (let i = 0; i < w * h; i++) {
            const p = i * 4;
            const lab = rgbToLab(data[p], data[p + 1], data[p + 2]);
            labL[i] = lab.L;
            labA[i] = lab.a;
            labB[i] = lab.b;
          }

          // 4. Sample border pixels & build color clusters (handles gradients/tables/walls)
          const clusters = sampleBorderClusters(labL, labA, labB, w, h);

          // 5. Run BFS flood-fill (retry with stricter tolerance if almost everything disappears)
          let bgMask = floodFillBackground(labL, labA, labB, w, h, clusters, tolerance);
          let bgCount = countOnes(bgMask);

          if (bgCount > w * h * 0.92) {
            bgMask = floodFillBackground(labL, labA, labB, w, h, clusters, tolerance * 0.5);
            bgCount = countOnes(bgMask);
          }

          if (bgCount <= w * h * 0.95) {
            for (let i = 0; i < w * h; i++) {
              if (bgMask[i] === 1) {
                data[i * 4 + 3] = 0;
              }
            }
          }
        }

        // 6. Remove tiny floating background specks (keep largest component + >= 5% area)
        removeSmallSpecks(data, w, h);

        // Compute foreground ratio & bounding box
        let fgCount = 0;
        let minX = w, maxX = -1, minY = h, maxY = -1;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            if (data[(y * w + x) * 4 + 3] > 32) {
              fgCount++;
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
          }
        }

        ctx.putImageData(imgData, 0, 0);

        const fgRatio = fgCount / (w * h);
        if (fgCount === 0) {
          // Safety fallback: return uncropped original
          ctx.drawImage(img, 0, 0, w, h);
          resolve({
            dataUrl: canvas.toDataURL('image/png'),
            width: w,
            height: h,
            foregroundRatio: 1
          });
          return;
        }

        // 7. Auto-crop tightly around foreground subject (+ 2% margin)
        if (autoCrop && maxX >= minX && maxY >= minY) {
          const padX = Math.max(2, Math.round((maxX - minX + 1) * 0.02));
          const padY = Math.max(2, Math.round((maxY - minY + 1) * 0.02));
          const cx1 = Math.max(0, minX - padX);
          const cy1 = Math.max(0, minY - padY);
          const cx2 = Math.min(w - 1, maxX + padX);
          const cy2 = Math.min(h - 1, maxY + padY);
          const cw = cx2 - cx1 + 1;
          const ch = cy2 - cy1 + 1;

          const cropCanvas = document.createElement('canvas');
          cropCanvas.width = cw;
          cropCanvas.height = ch;
          cropCanvas.getContext('2d').drawImage(canvas, cx1, cy1, cw, ch, 0, 0, cw, ch);

          resolve({
            dataUrl: cropCanvas.toDataURL('image/png'),
            width: cw,
            height: ch,
            foregroundRatio: fgRatio
          });
          return;
        }

        resolve({
          dataUrl: canvas.toDataURL('image/png'),
          width: w,
          height: h,
          foregroundRatio: fgRatio
        });
      } catch (err) {
        reject(new Error('Fehler bei der Hintergrundentfernung: ' + err.message));
      }
    };

    img.onerror = () => reject(new Error('Bild konnte nicht geladen werden.'));

    if (imageSource instanceof File || imageSource instanceof Blob) {
      const reader = new FileReader();
      reader.onload = (e) => { img.src = e.target.result; };
      reader.onerror = () => reject(new Error('Datei konnte nicht gelesen werden.'));
      reader.readAsDataURL(imageSource);
    } else {
      img.src = imageSource;
    }
  });
}

function sampleBorderClusters(labL, labA, labB, w, h) {
  const step = Math.max(1, Math.floor(Math.min(w, h) / 28));
  const samples = [];

  for (let x = 0; x < w; x += step) {
    samples.push(x);
    samples.push((h - 1) * w + x);
  }
  for (let y = 0; y < h; y += step) {
    samples.push(y * w);
    samples.push(y * w + (w - 1));
  }

  // Greedy clustering with Lab radius 12 (up to 10 clusters for table/wall/shadow variety)
  const clusters = [];
  const mergeRadiusSq = 12 * 12;

  for (const idx of samples) {
    const L = labL[idx], a = labA[idx], b = labB[idx];
    let merged = false;
    for (const c of clusters) {
      const dL = L - c.L, da = a - c.a, db = b - c.b;
      if (dL * dL + da * da + db * db <= mergeRadiusSq) {
        const n = c.count + 1;
        c.L = (c.L * c.count + L) / n;
        c.a = (c.a * c.count + a) / n;
        c.b = (c.b * c.count + b) / n;
        c.count = n;
        merged = true;
        break;
      }
    }
    if (!merged && clusters.length < 10) {
      clusters.push({ L, a, b, count: 1 });
    }
  }

  return clusters;
}

function floodFillBackground(labL, labA, labB, w, h, clusters, tolerance) {
  const total = w * h;
  const bgMask = new Uint8Array(total);
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const clusterTolSq = tolerance * tolerance;
  const stepTolSq = (tolerance * 0.42) * (tolerance * 0.42);

  const enqueueBorder = (idx) => {
    if (visited[idx]) return;
    visited[idx] = 1;
    bgMask[idx] = 1;
    queue[tail++] = idx;
  };

  for (let x = 0; x < w; x++) {
    enqueueBorder(x);
    enqueueBorder((h - 1) * w + x);
  }
  for (let y = 1; y < h - 1; y++) {
    enqueueBorder(y * w);
    enqueueBorder(y * w + (w - 1));
  }

  while (head < tail) {
    const idx = queue[head++];
    const px = idx % w;
    const py = (idx - px) / w;
    const pL = labL[idx], pa = labA[idx], pb = labB[idx];

    const checkNeighbor = (nIdx) => {
      if (visited[nIdx]) return;
      visited[nIdx] = 1;

      const nL = labL[nIdx], na = labA[nIdx], nb = labB[nIdx];

      // Compare against BFS parent (handles smooth gradients & soft shadows)
      const pdL = nL - pL, pda = na - pa, pdb = nb - pb;
      let isBg = (pdL * pdL + pda * pda + pdb * pdb) < stepTolSq;

      // Also compare against any border background cluster
      if (!isBg) {
        for (let c = 0; c < clusters.length; c++) {
          const cl = clusters[c];
          const dL = nL - cl.L, da = na - cl.a, db = nb - cl.b;
          if (dL * dL + da * da + db * db < clusterTolSq) {
            isBg = true;
            break;
          }
        }
      }

      if (isBg) {
        bgMask[nIdx] = 1;
        queue[tail++] = nIdx;
      }
    };

    if (px + 1 < w) checkNeighbor(idx + 1);
    if (px - 1 >= 0) checkNeighbor(idx - 1);
    if (py + 1 < h) checkNeighbor(idx + w);
    if (py - 1 >= 0) checkNeighbor(idx - w);
  }

  return bgMask;
}

function removeSmallSpecks(data, w, h) {
  const total = w * h;
  const labels = new Int32Array(total);
  const compSizes = [0]; // label 0 unused
  const queue = new Int32Array(total);
  let nextLabel = 1;
  let maxCompSize = 0;

  for (let i = 0; i < total; i++) {
    if (labels[i] !== 0 || data[i * 4 + 3] <= 32) continue;

    const label = nextLabel++;
    let head = 0;
    let tail = 0;
    queue[tail++] = i;
    labels[i] = label;

    while (head < tail) {
      const idx = queue[head++];
      const px = idx % w;
      const py = (idx - px) / w;

      const tryPush = (nIdx) => {
        if (labels[nIdx] === 0 && data[nIdx * 4 + 3] > 32) {
          labels[nIdx] = label;
          queue[tail++] = nIdx;
        }
      };

      if (px + 1 < w) tryPush(idx + 1);
      if (px - 1 >= 0) tryPush(idx - 1);
      if (py + 1 < h) tryPush(idx + w);
      if (py - 1 >= 0) tryPush(idx - w);
    }

    compSizes.push(tail);
    if (tail > maxCompSize) maxCompSize = tail;
  }

  if (maxCompSize === 0) return;
  const minKeep = Math.max(10, Math.floor(maxCompSize * 0.05));

  for (let i = 0; i < total; i++) {
    const lbl = labels[i];
    if (lbl > 0 && compSizes[lbl] < minKeep) {
      data[i * 4 + 3] = 0;
    }
  }
}

function countOnes(arr) {
  let c = 0;
  for (let i = 0; i < arr.length; i++) {
    if (arr[i] === 1) c++;
  }
  return c;
}
