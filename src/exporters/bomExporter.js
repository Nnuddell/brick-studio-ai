/**
 * Multi-Platform BOM Exporter
 * Complete LDraw -> BrickLink color ID mapping, BrickLink Wanted List XML, GoBricks CSV, and printable HTML table.
 */

// Complete LDraw Color ID -> BrickLink Color ID mapping for every color in LDRAW_COLORS
const LDRAW_TO_BRICKLINK_COLOR = {
  0: 11,    // Black
  1: 7,     // Blue
  2: 6,     // Green
  3: 39,    // Dark Turquoise
  4: 5,     // Red
  5: 47,    // Dark Pink
  6: 8,     // Brown
  7: 9,     // Light Gray
  8: 10,    // Dark Gray
  9: 62,    // Light Blue
  10: 36,   // Bright Green
  11: 40,   // Light Turquoise
  12: 25,   // Salmon
  13: 23,   // Pink
  14: 3,    // Yellow
  15: 1,    // White
  17: 38,   // Light Green
  18: 33,   // Light Yellow
  19: 2,    // Tan
  20: 44,   // Light Violet
  22: 24,   // Purple
  23: 97,   // Dark Blue-Violet
  25: 4,    // Orange
  26: 71,   // Magenta
  27: 34,   // Lime
  28: 69,   // Dark Tan
  29: 104,  // Bright Pink
  31: 157,  // Medium Lavender
  33: 14,   // Trans-Dark Blue
  34: 20,   // Trans-Green
  36: 17,   // Trans-Red
  40: 13,   // Trans-Black
  42: 16,   // Trans-Neon Green
  43: 15,   // Trans-Light Blue
  46: 19,   // Trans-Yellow
  47: 12,   // Trans-Clear
  57: 18,   // Trans-Neon Orange
  70: 88,   // Reddish Brown
  71: 86,   // Light Bluish Gray
  72: 85,   // Dark Bluish Gray
  73: 42,   // Medium Blue
  74: 37,   // Medium Green
  84: 150,  // Medium Dark Flesh / Medium Nougat
  85: 89,   // Dark Purple
  86: 120,  // Dark Brown
  89: 109,  // Royal Blue
  92: 28,   // Nougat / Flesh
  100: 90,  // Light Flesh / Light Nougat
  110: 43,  // Violet
  118: 41,  // Aqua
  212: 105, // Bright Light Blue
  226: 103, // Bright Light Yellow
  288: 80,  // Dark Green
  308: 63,  // Dark Blue
  320: 59,  // Dark Red
  373: 54,  // Sand Purple
  378: 48,  // Sand Green
  379: 55,  // Sand Blue
  383: 22,  // Chrome Silver / Silver
  484: 68,  // Dark Orange
  503: 49   // Very Light Gray
};

/**
 * Strip duplicate " (ColorName)" suffix if present
 */
function cleanName(name) {
  const s = String(name || '');
  const idx = s.lastIndexOf(' (');
  return idx > 0 && s.endsWith(')') ? s.slice(0, idx) : s;
}

/**
 * Escape XML/HTML special characters
 */
function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Generate BrickLink Wanted List XML
 */
export function exportToBrickLinkXML(partsSummary) {
  let xml = '<?xml version="1.0" encoding="UTF-8"?>\r\n<INVENTORY>\r\n';

  for (const part of partsSummary || []) {
    const blColorId = LDRAW_TO_BRICKLINK_COLOR[part.color.id] ?? part.color.id;
    // BrickLink uses base mold ID without 'b' suffix for some grooved tiles/slopes
    const blItemId = String(part.partId || '');
    xml += '  <ITEM>\r\n';
    xml += '    <ITEMTYPE>P</ITEMTYPE>\r\n';
    xml += `    <ITEMID>${escapeXml(blItemId)}</ITEMID>\r\n`;
    xml += `    <COLOR>${blColorId}</COLOR>\r\n`;
    xml += `    <MINQTY>${part.count}</MINQTY>\r\n`;
    xml += '  </ITEM>\r\n';
  }

  xml += '</INVENTORY>\r\n';
  return xml;
}

/**
 * Generate GoBricks / Webrick CSV
 */
export function exportToGoBricksCSV(partsSummary) {
  let csv = 'Part ID,Part Name,LDraw Color ID,BrickLink Color ID,Color Name,Quantity,Weight Each (g),Total Weight (g)\r\n';

  for (const part of partsSummary || []) {
    const blColorId = LDRAW_TO_BRICKLINK_COLOR[part.color.id] ?? part.color.id;
    const totalW = (part.weightEach * part.count).toFixed(2);
    const pName = cleanName(part.name).replace(/"/g, '""');
    const cName = String(part.color.name || '').replace(/"/g, '""');
    csv += `"${part.partId}","${pName}",${part.color.id},${blColorId},"${cName}",${part.count},${part.weightEach},${totalW}\r\n`;
  }

  return csv;
}

/**
 * Generate standalone printable HTML parts list
 */
export function exportToPrintableBOMHTML(partsSummary, modelName = 'BrickStudio_Parts') {
  const totalParts = (partsSummary || []).reduce((s, p) => s + p.count, 0);
  const totalWeight = (partsSummary || []).reduce((s, p) => s + p.weightEach * p.count, 0);

  const rows = (partsSummary || []).map((p) => `
    <tr>
      <td><span class="swatch" style="background:${escapeXml(p.color.hex)}"></span>${escapeXml(p.color.name)}</td>
      <td class="mono">${escapeXml(p.partId)}</td>
      <td>${escapeXml(cleanName(p.name))}</td>
      <td>${escapeXml(p.category)}</td>
      <td class="num"><strong>${p.count}x</strong></td>
      <td class="num">${p.weightEach.toFixed(2)} g</td>
      <td class="num">${(p.weightEach * p.count).toFixed(1)} g</td>
    </tr>
  `).join('');

  return `<!DOCTYPE html>
<html lang="de">
<head>
  <meta charset="UTF-8" />
  <title>Stückliste - ${escapeXml(modelName)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; margin: 32px; background: #fff; }
    h1 { margin: 0 0 4px; font-size: 22px; }
    .meta { color: #475569; font-size: 13px; margin-bottom: 20px; }
    .print-btn { padding: 8px 16px; background: #0284c7; color: #fff; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; margin-bottom: 16px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { border-bottom: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; }
    th { background: #f1f5f9; font-size: 12px; color: #334155; }
    .num { text-align: right; }
    .mono { font-family: monospace; color: #0369a1; }
    .swatch { display: inline-block; width: 14px; height: 14px; border-radius: 3px; border: 1px solid rgba(0,0,0,0.25); vertical-align: middle; margin-right: 8px; }
    @media print { .print-btn { display: none; } body { margin: 12px; } }
  </style>
</head>
<body>
  <button class="print-btn" onclick="window.print()">Als PDF drucken / speichern</button>
  <h1>Stückliste: ${escapeXml(modelName)}</h1>
  <div class="meta">${totalParts} Teile gesamt &bull; ca. ${totalWeight.toFixed(1)} g Gesamtgewicht</div>
  <table>
    <thead>
      <tr>
        <th>Farbe</th>
        <th>Teilenummer</th>
        <th>Bezeichnung</th>
        <th>Kategorie</th>
        <th class="num">Anzahl</th>
        <th class="num">Einzelgewicht</th>
        <th class="num">Gesamtgewicht</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>
</body>
</html>`;
}

/**
 * Trigger download for BOM file
 */
export function downloadBOM(partsSummary, format = 'bricklink', modelName = 'BrickStudio_Parts') {
  let content = '';
  let filename = '';
  let mimeType = '';

  if (format === 'bricklink') {
    content = exportToBrickLinkXML(partsSummary);
    filename = `${modelName}_WantedList.xml`;
    mimeType = 'application/xml;charset=utf-8';
  } else if (format === 'gobricks') {
    content = exportToGoBricksCSV(partsSummary);
    filename = `${modelName}_GoBricks.csv`;
    mimeType = 'text/csv;charset=utf-8';
  } else if (format === 'html') {
    content = exportToPrintableBOMHTML(partsSummary, modelName);
    filename = `${modelName}_Teileliste.html`;
    mimeType = 'text/html;charset=utf-8';
  }

  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
