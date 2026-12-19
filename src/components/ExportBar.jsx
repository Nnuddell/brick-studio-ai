import React, { useState } from 'react';
import { Printer, Box, FileText, Download, X, BookOpen } from 'lucide-react';
import { downloadLDraw } from '../exporters/ldrawExporter.js';
import { downloadSTL, downloadGLB } from '../exporters/meshExporter.js';
import { openPrintableInstructions } from '../exporters/instructionsExporter.js';

export default function ExportBar({
  placedBricks,
  modelData = null,
  modelName = 'BrickStudio_Model',
  showSupports = true,
  isMobile = false
}) {
  const [includeSteps, setIncludeSteps] = useState(true);
  const [isExportingGLB, setIsExportingGLB] = useState(false);
  const [isSheetOpen, setIsSheetOpen] = useState(false);

  if (!placedBricks || placedBricks.length === 0) return null;

  const handleExportGLB = async () => {
    setIsExportingGLB(true);
    try {
      await downloadGLB(placedBricks, modelName, { includeSupports: showSupports });
      setIsSheetOpen(false);
    } catch (err) {
      console.error('GLB Export fehlgeschlagen:', err);
    } finally {
      setIsExportingGLB(false);
    }
  };

  if (isMobile) {
    return (
      <>
        <button
          onClick={() => setIsSheetOpen(true)}
          style={mobileTriggerBtnStyle}
          title="Modell exportieren"
        >
          <Download size={16} />
          <span>Export</span>
        </button>

        {isSheetOpen && (
          <div style={sheetOverlayStyle} onClick={() => setIsSheetOpen(false)}>
            <div style={sheetCardStyle} onClick={(e) => e.stopPropagation()}>
              <div style={sheetHeaderStyle}>
                <span style={{ fontWeight: 700, fontSize: 16 }}>Modell exportieren</span>
                <button onClick={() => setIsSheetOpen(false)} style={closeBtnStyle}><X size={18} /></button>
              </div>

              <label style={sheetToggleStyle}>
                <input
                  type="checkbox"
                  checked={includeSteps}
                  onChange={(e) => setIncludeSteps(e.target.checked)}
                  style={{ accentColor: '#38bdf8', width: 16, height: 16 }}
                />
                <span>LDraw mit 0 STEP Bauschritten</span>
              </label>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <button
                  onClick={() => {
                    downloadLDraw(placedBricks, { modelName, includeSteps });
                    setIsSheetOpen(false);
                  }}
                  style={{ ...sheetBtnStyle, backgroundColor: '#0284c7', borderColor: '#38bdf8' }}
                >
                  <FileText size={18} />
                  <span>Studio / LDraw (.ldr)</span>
                </button>

                <button
                  onClick={handleExportGLB}
                  disabled={isExportingGLB}
                  style={sheetBtnStyle}
                >
                  <Box size={18} color="#34d399" />
                  <span>{isExportingGLB ? 'Erzeuge GLB...' : 'Farbiges 3D-Modell (.glb)'}</span>
                </button>

                <button
                  onClick={() => {
                    downloadSTL(placedBricks, modelName);
                    setIsSheetOpen(false);
                  }}
                  style={sheetBtnStyle}
                >
                  <Printer size={18} color="#a78bfa" />
                  <span>3D-Druck Datei (.stl)</span>
                </button>

                <button
                  onClick={() => {
                    openPrintableInstructions(placedBricks, modelData, modelName);
                    setIsSheetOpen(false);
                  }}
                  style={sheetBtnStyle}
                >
                  <BookOpen size={18} color="#fbbf24" />
                  <span>Bauanleitung drucken (HTML/PDF)</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  return (
    <div style={containerStyle}>
      {/* 0 STEP Toggle */}
      <label style={toggleLabelStyle} title="Schreibt '0 STEP' Anweisungen in die LDraw-Datei für BrickLink Studio & LPub3D">
        <input
          type="checkbox"
          checked={includeSteps}
          onChange={(e) => setIncludeSteps(e.target.checked)}
          style={{ accentColor: '#38bdf8' }}
        />
        <span>0 STEP</span>
      </label>

      <div style={dividerStyle} />

      <button
        onClick={() => downloadLDraw(placedBricks, { modelName, includeSteps })}
        style={{ ...exportBtnStyle, backgroundColor: '#0284c7', borderColor: '#38bdf8' }}
        title="Öffnet direkt in BrickLink Studio, LeoCAD und LPub3D"
      >
        <FileText size={14} color="#ffffff" />
        <span style={{ fontWeight: 600 }}>Studio / LDraw (.ldr)</span>
      </button>

      <button
        onClick={handleExportGLB}
        disabled={isExportingGLB}
        style={exportBtnStyle}
        title="Farbiges 3D-Modell (.glb) für Blender, Windows 3D-Viewer oder Web"
      >
        <Box size={14} color="#34d399" />
        <span>{isExportingGLB ? 'Export...' : '3D (.glb)'}</span>
      </button>

      <button
        onClick={() => downloadSTL(placedBricks, modelName)}
        style={exportBtnStyle}
        title="Druckfertiges 3D-Druck Mesh (.stl) mit Noppen und Schrägen im mm-Maßstab"
      >
        <Printer size={14} color="#a78bfa" />
        <span>3D-Druck (.stl)</span>
      </button>
    </div>
  );
}

const containerStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  padding: '5px 12px',
  backgroundColor: 'rgba(15, 23, 42, 0.92)',
  backdropFilter: 'blur(8px)',
  border: '1px solid #334155',
  borderRadius: 30,
  boxShadow: '0 4px 16px rgba(0, 0, 0, 0.4)'
};

const toggleLabelStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: 5,
  fontSize: 11,
  color: '#cbd5e1',
  cursor: 'pointer',
  whiteSpace: 'nowrap'
};

const dividerStyle = {
  width: 1,
  height: 18,
  backgroundColor: '#334155'
};

const exportBtnStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: 5,
  padding: '6px 11px',
  backgroundColor: '#1e293b',
  border: '1px solid #334155',
  borderRadius: 20,
  color: '#f8fafc',
  fontSize: 12,
  fontWeight: 500,
  cursor: 'pointer',
  whiteSpace: 'nowrap'
};

const mobileTriggerBtnStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: 5,
  padding: '7px 11px',
  backgroundColor: '#0284c7',
  border: '1px solid #38bdf8',
  borderRadius: 8,
  color: '#ffffff',
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer'
};

const sheetOverlayStyle = {
  position: 'fixed',
  inset: 0,
  backgroundColor: 'rgba(0, 0, 0, 0.72)',
  backdropFilter: 'blur(4px)',
  display: 'flex',
  alignItems: 'flex-end',
  justifyContent: 'center',
  padding: 12,
  zIndex: 1300
};

const sheetCardStyle = {
  width: '100%',
  maxWidth: 420,
  backgroundColor: '#1e293b',
  border: '1px solid #334155',
  borderRadius: 16,
  padding: 18,
  paddingBottom: 'calc(18px + env(safe-area-inset-bottom))',
  display: 'flex',
  flexDirection: 'column',
  gap: 14,
  boxShadow: '0 -10px 30px rgba(0,0,0,0.5)'
};

const sheetHeaderStyle = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between'
};

const closeBtnStyle = {
  background: 'none',
  border: 'none',
  color: '#94a3b8',
  cursor: 'pointer',
  padding: 4
};

const sheetToggleStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  fontSize: 13,
  color: '#cbd5e1',
  padding: '8px 10px',
  backgroundColor: '#0f172a',
  borderRadius: 8,
  border: '1px solid #334155'
};

const sheetBtnStyle = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 9,
  padding: '13px 16px',
  backgroundColor: '#0f172a',
  border: '1px solid #334155',
  borderRadius: 10,
  color: '#f8fafc',
  fontSize: 14,
  fontWeight: 600,
  cursor: 'pointer'
};
