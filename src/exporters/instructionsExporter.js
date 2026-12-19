import { getCleanPartName, summarizeBricks } from '../core/constants.js';

/**
 * Printable Step-by-Step Instructions Booklet Exporter (Standalone HTML with Inline SVG Schematics)
 */

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildStepSVG(stepBricks, prevBricks, minX, minY, spanX, spanY) {
  const cell = Math.max(8, Math.min(20, Math.floor(420 / Math.max(1, spanX, spanY))));
  const pad = 12;
  const svgW = spanX * cell + pad * 2;
  const svgH = spanY * cell + pad * 2;

  const parts = [
    `<svg viewBox="0 0 ${svgW} ${svgH}" width="${svgW}" height="${svgH}" xmlns="http://www.w3.org/2000/svg" style="max-width:100%;height:auto;background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;">`
  ];

  // Faint background stud grid
  for (let gx = 0; gx < spanX; gx++) {
    for (let gy = 0; gy < spanY; gy++) {
      const px = pad + (gx + 0.5) * cell;
      const py = pad + (spanY - 1 - gy + 0.5) * cell;
      parts.push(`<circle cx="${px}" cy="${py}" r="${Math.max(1, cell * 0.1)}" fill="#e2e8f0" />`);
    }
  }

  // Previous layers drawn faintly in grey outline for alignment context
  for (const b of prevBricks) {
    const rx = pad + (b.x - minX) * cell;
    const ry = pad + (spanY - (b.y - minY) - b.depth) * cell;
    const rw = b.width * cell;
    const rh = b.depth * cell;
    parts.push(`<rect x="${rx}" y="${ry}" width="${rw}" height="${rh}" fill="#e2e8f0" fill-opacity="0.45" stroke="#94a3b8" stroke-width="0.6" />`);
  }

  // Current step bricks drawn vividly with studs and crisp dark borders
  for (const b of stepBricks) {
    const rx = pad + (b.x - minX) * cell;
    const ry = pad + (spanY - (b.y - minY) - b.depth) * cell;
    const rw = b.width * cell;
    const rh = b.depth * cell;
    const fill = escapeHtml(b.color?.hex || '#ffffff');
    const isRound = b.category === 'round_plate' || b.category === 'round_tile';
    const isTile = b.category === 'tile' || b.category === 'round_tile';

    if (isRound) {
      const cx = rx + rw / 2;
      const cy = ry + rh / 2;
      parts.push(`<circle cx="${cx}" cy="${cy}" r="${cell * 0.44}" fill="${fill}" stroke="#0f172a" stroke-width="1.2" opacity="${b.isSupport ? '0.45' : '1'}" />`);
      if (!isTile) {
        parts.push(`<circle cx="${cx}" cy="${cy}" r="${cell * 0.24}" fill="${fill}" stroke="rgba(0,0,0,0.4)" stroke-width="0.8" />`);
      }
    } else {
      parts.push(`<rect x="${rx + 0.6}" y="${ry + 0.6}" width="${rw - 1.2}" height="${rh - 1.2}" rx="1.5" fill="${fill}" stroke="#0f172a" stroke-width="1.2" opacity="${b.isSupport ? '0.45' : '1'}" />`);
      if (!isTile && b.type !== 'SLOPE_30_1x1') {
        for (let sx = 0; sx < b.width; sx++) {
          for (let sy = 0; sy < b.depth; sy++) {
            const cx = rx + (sx + 0.5) * cell;
            const cy = ry + (sy + 0.5) * cell;
            parts.push(`<circle cx="${cx}" cy="${cy}" r="${cell * 0.22}" fill="${fill}" stroke="rgba(0,0,0,0.35)" stroke-width="0.8" />`);
          }
        }
      }
      if (b.category === 'slope') {
        const mx = rx + rw / 2;
        const my = ry + rh / 2;
        parts.push(`<text x="${mx}" y="${my + 3}" text-anchor="middle" font-size="${Math.max(6, Math.round(cell * 0.45))}" font-weight="700" fill="#0f172a" stroke="#fff" stroke-width="0.4">/</text>`);
      }
    }
  }

  parts.push('</svg>');
  return parts.join('');
}

export function exportInstructionsHTML(placedBricks, modelData = null, modelName = 'BrickStudio_Model') {
  const bricks = placedBricks || [];
  const summary = modelData && modelData.partsSummary ? modelData : summarizeBricks(bricks);

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const b of bricks) {
    minX = Math.min(minX, b.x);
    maxX = Math.max(maxX, b.x + b.width);
    minY = Math.min(minY, b.y);
    maxY = Math.max(maxY, b.y + b.depth);
  }
  if (!isFinite(minX)) {
    minX = 0; maxX = 1; minY = 0; maxY = 1;
  }
  const spanX = Math.max(1, maxX - minX);
  const spanY = Math.max(1, maxY - minY);

  const dims = summary.dimensionsStuds || { width: spanX, depth: spanY, heightPlates: 1 };
  const cmW = (dims.width * 0.8).toFixed(1);
  const cmD = (dims.depth * 0.8).toFixed(1);
  const cmH = (dims.heightPlates * 0.32).toFixed(1);

  const stepMap = new Map();
  for (const b of bricks) {
    const s = b.step ?? 0;
    if (!stepMap.has(s)) stepMap.set(s, []);
    stepMap.get(s).push(b);
  }
  const sortedSteps = Array.from(stepMap.keys()).sort((a, b) => a - b);

  const accumulatedPrev = [];
  const stepCardsHtml = sortedSteps.map((s, idx) => {
    const stepBricks = stepMap.get(s);

    // Build parts callout for this step
    const partMap = new Map();
    for (const b of stepBricks) {
      const pk = `${b.partId}_${b.color.id}`;
      if (!partMap.has(pk)) {
        partMap.set(pk, {
          name: getCleanPartName(b),
          partId: b.partId,
          color: b.color,
          count: 0
        });
      }
      partMap.get(pk).count++;
    }

    const calloutRows = Array.from(partMap.values())
      .sort((a, b) => b.count - a.count)
      .map((item) => `
        <div class="callout-item">
          <span class="swatch" style="background:${escapeHtml(item.color.hex)}"></span>
          <span class="part-label">${escapeHtml(item.name)} <small>(${escapeHtml(item.partId)}, ${escapeHtml(item.color.name)})</small></span>
          <span class="qty">${item.count}x</span>
        </div>
      `).join('');

    const svg = buildStepSVG(stepBricks, accumulatedPrev, minX, minY, spanX, spanY);
    accumulatedPrev.push(...stepBricks);

    return `
      <section class="step-card">
        <div class="step-header">
          <span class="step-num">Schritt ${idx + 1} / ${sortedSteps.length}</span>
          <span class="step-count">${stepBricks.length} neue ${stepBricks.length === 1 ? 'Stein' : 'Steine'}</span>
        </div>
        <div class="step-body">
          <div class="callout-box">
            <div class="callout-title">Benötigte Teile</div>
            ${calloutRows}
          </div>
          <div class="diagram-box">${svg}</div>
        </div>
      </section>
    `;
  }).join('');

  const bomRows = (summary.partsSummary || []).map((p) => `
    <tr>
      <td><span class="swatch" style="background:${escapeHtml(p.color.hex)}"></span>${escapeHtml(p.color.name)}</td>
      <td class="mono">${escapeHtml(p.partId)}</td>
      <td>${escapeHtml(getCleanPartName(p))}</td>
      <td class="num"><strong>${p.count}x</strong></td>
      <td class="num">${(p.weightEach * p.count).toFixed(1)} g</td>
    </tr>
  `).join('');

  return `<!DOCTYPE html>
<html lang="de">
<head>
  <meta charset="UTF-8" />
  <title>Bauanleitung - ${escapeHtml(modelName)}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: system-ui, -apple-system, 'Segoe UI', sans-serif; color: #0f172a; background: #e2e8f0; margin: 0; padding: 24px; }
    .toolbar { max-width: 900px; margin: 0 auto 16px; display: flex; justify-content: space-between; align-items: center; }
    .print-btn { padding: 10px 20px; background: #0284c7; color: #fff; border: none; border-radius: 8px; font-weight: 700; font-size: 14px; cursor: pointer; }
    .cover, .step-card, .bom-card { max-width: 900px; margin: 0 auto 20px; background: #fff; border-radius: 12px; padding: 24px; box-shadow: 0 4px 14px rgba(15,23,42,0.08); page-break-inside: avoid; }
    .cover h1 { margin: 0 0 8px; font-size: 28px; color: #0f172a; }
    .cover-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-top: 16px; }
    .stat { background: #f1f5f9; border-radius: 8px; padding: 12px; }
    .stat-label { font-size: 11px; text-transform: uppercase; color: #64748b; font-weight: 600; }
    .stat-val { font-size: 18px; font-weight: 700; margin-top: 2px; color: #0f172a; }
    .step-header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #0284c7; padding-bottom: 8px; margin-bottom: 16px; }
    .step-num { font-size: 20px; font-weight: 800; color: #0284c7; }
    .step-count { font-size: 13px; color: #475569; font-weight: 600; }
    .step-body { display: grid; grid-template-columns: 270px 1fr; gap: 20px; align-items: start; }
    .callout-box { background: #f8fafc; border: 1.5px solid #94a3b8; border-radius: 8px; padding: 12px; }
    .callout-title { font-size: 12px; font-weight: 700; text-transform: uppercase; color: #334155; margin-bottom: 8px; }
    .callout-item { display: flex; align-items: center; gap: 8px; padding: 4px 0; border-bottom: 1px solid #e2e8f0; font-size: 12px; }
    .callout-item:last-child { border-bottom: none; }
    .part-label { flex: 1; }
    .qty { font-weight: 800; background: #e0f2fe; color: #0369a1; padding: 2px 6px; border-radius: 4px; }
    .swatch { display: inline-block; width: 14px; height: 14px; border-radius: 3px; border: 1px solid rgba(0,0,0,0.3); flex-shrink: 0; vertical-align: middle; margin-right: 6px; }
    .diagram-box { display: flex; justify-content: center; align-items: center; min-height: 180px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { border-bottom: 1px solid #cbd5e1; padding: 8px; text-align: left; }
    th { background: #f1f5f9; }
    .num { text-align: right; }
    .mono { font-family: monospace; color: #0369a1; }
    @media print {
      body { background: #fff; padding: 0; }
      .toolbar { display: none; }
      .cover, .step-card, .bom-card { box-shadow: none; border: 1px solid #cbd5e1; margin-bottom: 12px; break-inside: avoid; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <div style="font-weight:700;color:#334155;">Brick Studio AI — Druckbare Bauanleitung</div>
    <button class="print-btn" onclick="window.print()">Als PDF drucken / speichern</button>
  </div>

  <header class="cover">
    <h1>${escapeHtml(modelName)}</h1>
    <div style="color:#475569;font-size:14px;">Erstellt mit Brick Studio AI &bull; ${sortedSteps.length} Bauschritte</div>
    <div class="cover-grid">
      <div class="stat"><div class="stat-label">Teile gesamt</div><div class="stat-val">${summary.totalParts}</div></div>
      <div class="stat"><div class="stat-label">Gewicht</div><div class="stat-val">${summary.totalWeight} g</div></div>
      <div class="stat"><div class="stat-label">Maße (cm)</div><div class="stat-val">${cmW} × ${cmD} × ${cmH}</div></div>
      <div class="stat"><div class="stat-label">Richtwert (GoBricks / LEGO)</div><div class="stat-val">${summary.estimatedCostGoBricks.toFixed(2)} € / ${summary.estimatedCostLego.toFixed(2)} €</div></div>
    </div>
  </header>

  ${stepCardsHtml}

  <section class="bom-card">
    <h2 style="margin-top:0;">Gesamte Stückliste (BOM)</h2>
    <table>
      <thead>
        <tr>
          <th>Farbe</th>
          <th>Teilenummer</th>
          <th>Bezeichnung</th>
          <th class="num">Anzahl</th>
          <th class="num">Gewicht</th>
        </tr>
      </thead>
      <tbody>${bomRows}</tbody>
    </table>
  </section>
</body>
</html>`;
}

export function openPrintableInstructions(placedBricks, modelData = null, modelName = 'BrickStudio_Model') {
  const html = exportInstructionsHTML(placedBricks, modelData, modelName);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const win = window.open(url, '_blank');
  if (!win) {
    // Fallback download if popup blocker blocks window.open
    const a = document.createElement('a');
    a.href = url;
    a.download = `${modelName}_Bauanleitung.html`;
    a.click();
  }
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
