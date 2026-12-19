import JSZip from 'jszip';
import { exportToLDraw } from './ldrawExporter.js';

/**
 * BrickLink Studio (.io) Exporter
 * Bundles model.ldr and manifest.xml into a valid .io ZIP archive.
 */

export async function exportToStudioIO(placedBricks, options = {}) {
  const {
    modelName = 'BrickStudio_Model',
    author = 'Brick Studio AI',
    includeSteps = true
  } = options;

  const zip = new JSZip();

  // 1. Generate LDraw content
  const ldrawContent = exportToLDraw(placedBricks, {
    modelName,
    author,
    includeSteps
  });
  zip.file('model.ldr', ldrawContent);

  // 2. Generate manifest.xml
  const manifestContent = `<?xml version="1.0" encoding="utf-8"?>
<StudioModel Version="2.0">
  <ModelMetadata>
    <Name>${modelName}</Name>
    <Author>${author}</Author>
    <Description>Created with Brick Studio AI</Description>
  </ModelMetadata>
</StudioModel>`;
  zip.file('manifest.xml', manifestContent);

  // 3. Generate Blob
  const blob = await zip.generateAsync({
    type: 'blob',
    mimeType: 'application/octet-stream',
    compression: 'DEFLATE'
  });

  return blob;
}

export async function downloadStudioIO(placedBricks, options = {}) {
  const blob = await exportToStudioIO(placedBricks, options);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${options.modelName || 'BrickStudio_Model'}.io`;
  a.click();
  URL.revokeObjectURL(url);
}
