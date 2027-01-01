import { LDU } from '../core/constants.js';

/**
 * LDraw (.ldr) Exporter — Official LDraw Coordinate & Origin Rules
 *
 * Official LDraw conventions:
 *   - Right-handed Cartesian, Y points DOWN (so upward model uses negative Y).
 *   - Origin (0,0,0) of bricks, plates, tiles, round plates sits at the TOP stud-base plane (Y=0)
 *     centered horizontally on X and Z. Therefore:
 *       ldrawY = -(b.z + b.heightPlates) * 8 LDU
 *   - Long axis of rectangular bricks/plates/tiles (e.g. 3001.dat 2x4) is along X.
 *     So when depth > width in grid coords, rotate 90° around Y.
 *   - Slopes 3040b.dat (1x2 45°) & 3039.dat (2x2 45°) have origin at the HIGH stud row (Y=0),
 *     dropping downward toward -Z (slopeDir = 'S' in our grid where LDraw Z = +gridY).
 *   - Cheese slope 54200.dat (1x1 30°) is centered at (b.x+0.5)*20, (b.y+0.5)*20, Y=-(b.z+2)*8.
 */

export function exportToLDraw(placedBricks, options = {}) {
  const {
    modelName = 'BrickStudio_Model',
    author = 'Brick Studio AI',
    includeSteps = true,
    stepTitles = {}
  } = options;

  const lines = [
    `0 ${modelName}`,
    `0 Name: ${modelName}.ldr`,
    `0 Author: ${author}`,
    `0 !LICENSE Redistributable under CCAL version 2.0`,
    `0 BFC CERTIFY CCW`,
    ''
  ];

  // Group bricks by step if steps are enabled
  const stepMap = new Map();
  for (const brick of placedBricks || []) {
    const s = includeSteps ? (brick.step ?? 0) : 0;
    if (!stepMap.has(s)) stepMap.set(s, []);
    stepMap.get(s).push(brick);
  }

  const sortedSteps = Array.from(stepMap.keys()).sort((a, b) => a - b);

  for (let i = 0; i < sortedSteps.length; i++) {
    const s = sortedSteps[i];
    const bricksInStep = stepMap.get(s);

    if (includeSteps) {
      const title = stepTitles && stepTitles[s] ? `: ${stepTitles[s]}` : '';
      lines.push(`0 // STEP ${i + 1}${title}`);
    }

    for (const b of bricksInStep) {
      const colorCode = b.color ? b.color.id : 15;
      const partFile = `${b.partId}.dat`;

      // Official LDraw top-stud-plane origin: Y = -(z + heightPlates) * 8
      const ldrawY = -(b.z + b.heightPlates) * LDU.PLATE_HEIGHT;

      let ldrawX;
      let ldrawZ;
      let rotDeg;

      if (b.type === 'SLOPE_45_1x2' || b.type === 'SLOPE_45_2x2' || b.type === 'SLOPE_45_2x4') {
        // High stud center offset inside bounding box based on slope drop direction
        const dir = b.slopeDir || 'S';
        if (dir === 'S') {
          // Drops toward -Y (grid -y == LDraw -Z), so high row is at +y end
          ldrawX = (b.x + b.width / 2) * LDU.STUD_WIDTH;
          ldrawZ = (b.y + b.depth - 0.5) * LDU.STUD_DEPTH;
          rotDeg = 0;
        } else if (dir === 'N') {
          // Drops toward +y (LDraw +Z), so high row is at y + 0.5
          ldrawX = (b.x + b.width / 2) * LDU.STUD_WIDTH;
          ldrawZ = (b.y + 0.5) * LDU.STUD_DEPTH;
          rotDeg = 180;
        } else if (dir === 'E') {
          // Drops toward +x (LDraw +X), so high row is at x + 0.5
          ldrawX = (b.x + 0.5) * LDU.STUD_WIDTH;
          ldrawZ = (b.y + b.depth / 2) * LDU.STUD_DEPTH;
          rotDeg = 270;
        } else {
          // dir === 'W': drops toward -x (LDraw -X), so high row is at x + width - 0.5
          ldrawX = (b.x + b.width - 0.5) * LDU.STUD_WIDTH;
          ldrawZ = (b.y + b.depth / 2) * LDU.STUD_DEPTH;
          rotDeg = 90;
        }
      } else if (b.type === 'SLOPE_30_1x1') {
        ldrawX = (b.x + 0.5) * LDU.STUD_WIDTH;
        ldrawZ = (b.y + 0.5) * LDU.STUD_DEPTH;
        const dir = b.slopeDir || 'S';
        rotDeg = dir === 'S' ? 0 : (dir === 'W' ? 90 : (dir === 'N' ? 180 : 270));
      } else {
        // Standard brick, plate, tile, round plate, round tile, support
        ldrawX = (b.x + b.width / 2) * LDU.STUD_WIDTH;
        ldrawZ = (b.y + b.depth / 2) * LDU.STUD_DEPTH;
        rotDeg = b.rotation !== undefined ? b.rotation : (b.width < b.depth ? 90 : 0);
      }

      // 3x3 rotation matrix around LDraw Y axis
      let m00 = 1, m01 = 0, m02 = 0;
      let m10 = 0, m11 = 1, m12 = 0;
      let m20 = 0, m21 = 0, m22 = 1;

      const normRot = ((rotDeg % 360) + 360) % 360;
      if (normRot === 90) {
        m00 = 0; m02 = 1;
        m20 = -1; m22 = 0;
      } else if (normRot === 180) {
        m00 = -1; m02 = 0;
        m20 = 0; m22 = -1;
      } else if (normRot === 270) {
        m00 = 0; m02 = -1;
        m20 = 1; m22 = 0;
      }

      // Format: 1 <color> <x> <y> <z> <a> <b> <c> <d> <e> <f> <g> <h> <i> <part.dat>
      lines.push(
        `1 ${colorCode} ${ldrawX.toFixed(1)} ${ldrawY.toFixed(1)} ${ldrawZ.toFixed(1)} ${m00} ${m01} ${m02} ${m10} ${m11} ${m12} ${m20} ${m21} ${m22} ${partFile}`
      );
    }

    if (includeSteps && i < sortedSteps.length - 1) {
      lines.push('0 STEP');
    }
  }

  lines.push('0 NOFILE');
  return lines.join('\r\n');
}

export function downloadLDraw(placedBricks, options = {}) {
  const content = exportToLDraw(placedBricks, options);
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${options.modelName || 'BrickStudio_Model'}.ldr`;
  a.click();
  URL.revokeObjectURL(url);
}
