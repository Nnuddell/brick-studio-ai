import React, { useState, useEffect, useRef } from 'react';
import { Printer, Box, FileText, Download, X, BookOpen, Code, FileSpreadsheet, ChevronDown } from 'lucide-react';
import { downloadLDraw } from '../exporters/ldrawExporter.js';
import { downloadSTL, downloadGLB } from '../exporters/meshExporter.js';
import { downloadBOM } from '../exporters/bomExporter.js';
import { openPrintableInstructions } from '../exporters/instructionsExporter.js';

export default function ExportBar({
  placedBricks,
  modelData = null,
  modelName = 'BrickStudio_Model',
  showSupports = false,
  isMobile = false
}) {
  const [includeSteps, setIncludeSteps] = useState(true);
  const [isExportingGLB, setIsExportingGLB] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!isOpen || isMobile) return;
    const onOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    window.addEventListener('mousedown', onOutside);
    return () => window.removeEventListener('mousedown', onOutside);
  }, [isOpen, isMobile]);

  if (!placedBricks || placedBricks.length === 0) return null;

  const handleExportGLB = async () => {
    setIsExportingGLB(true);
    try {
      await downloadGLB(placedBricks, modelName, { includeSupports: showSupports });
      setIsOpen(false);
    } catch (err) {
      console.error('GLB Export fehlgeschlagen:', err);
    } finally {
      setIsExportingGLB(false);
    }
  };

  const partsSummary = modelData?.partsSummary || [];

  const renderMenuItems = (itemStyle) => (
    <>
      <label style={stepToggleStyle}>
        <input
          type="checkbox"
          checked={includeSteps}
          onChange={(e) => setIncludeSteps(e.target.checked)}
          style={{ accentColor: '#0284c7', width: 15, height: 15 }}
        />
        <span>LDraw mit 0 STEP Bauschritten</span>
      </label>

      <button
        onClick={() => {
          downloadLDraw(placedBricks, {
            modelName,
            includeSteps,
            stepTitles: modelData?.stepTitles || {}
          });
          setIsOpen(false);
        }}
        style={{ ...itemStyle, backgroundColor: '#0284c7', borderColor: '#0284c7', color: '#ffffff' }}
      >
        <FileText size={16} />
        <span>Studio / LDraw (.ldr)</span>
      </button>

      <button
        onClick={() => {
          openPrintableInstructions(placedBricks, modelData, modelName);
          setIsOpen(false);
        }}
        style={itemStyle}
      >
        <BookOpen size={16} color="#d97706" />
        <span>Bauanleitung drucken (PDF/HTML)</span>
      </button>

      <div style={sepStyle} />

      <button
        onClick={() => {
          downloadBOM(partsSummary, 'bricklink', modelName);
          setIsOpen(false);
        }}
        style={itemStyle}
      >
        <Code size={16} color="#0284c7" />
        <span>BrickLink Teileliste (.xml)</span>
      </button>

      <button
        onClick={() => {
          downloadBOM(partsSummary, 'gobricks', modelName);
          setIsOpen(false);
        }}
        style={itemStyle}
      >
        <FileSpreadsheet size={16} color="#059669" />
        <span>GoBricks Teileliste (.csv)</span>
      </button>

      <div style={sepStyle} />

      <button onClick={handleExportGLB} disabled={isExportingGLB} style={itemStyle}>
        <Box size={16} color="#0d9488" />
        <span>{isExportingGLB ? 'Erzeuge GLB...' : 'Farbiges 3D-Modell (.glb)'}</span>
      </button>

      <button
        onClick={() => {
          downloadSTL(placedBricks, modelName);
          setIsOpen(false);
        }}
        style={itemStyle}
      >
        <Printer size={16} color="#7c3aed" />
        <span>3D-Druck Datei (.stl)</span>
      </button>
    </>
  );

  return (
    <div ref={menuRef} style={{ position: 'relative' }}>
      <button
        onClick={() => setIsOpen((v) => !v)}
        style={{
          ...triggerBtnStyle,
          padding: isMobile ? '7px 11px' : '7px 13px'
        }}
        title="Modell, Bauanleitung oder Teileliste herunterladen"
      >
        <Download size={15} />
        <span>Export</span>
        {!isMobile && <ChevronDown size={14} />}
      </button>

      {isOpen && isMobile && (
        <div style={sheetOverlayStyle} onClick={() => setIsOpen(false)}>
          <div style={sheetCardStyle} onClick={(e) => e.stopPropagation()}>
            <div style={sheetHeaderStyle}>
              <span style={{ fontWeight: 700, fontSize: 16, color: '#0f172a' }}>Herunterladen / Export</span>
              <button onClick={() => setIsOpen(false)} style={closeBtnStyle}><X size={18} /></button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {renderMenuItems(sheetItemStyle)}
            </div>
          </div>
        </div>
      )}

      {isOpen && !isMobile && (
        <div style={dropdownStyle}>
          {renderMenuItems(dropdownItemStyle)}
        </div>
      )}
    </div>
  );
}

const triggerBtnStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  backgroundColor: '#0284c7',
  border: '1px solid #0284c7',
  borderRadius: 8,
  color: '#ffffff',
  fontSize: 13,
  fontWeight: 600,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  boxShadow: '0 2px 8px rgba(2, 132, 199, 0.22)'
};

const dropdownStyle = {
  position: 'absolute',
  top: 'calc(100% + 8px)',
  right: 0,
  width: 268,
  backgroundColor: '#ffffff',
  border: '1px solid #cbd5e1',
  borderRadius: 12,
  padding: 10,
  display: 'flex',
  flexDirection: 'column',
  gap: 6,
  boxShadow: '0 16px 40px rgba(15, 23, 42, 0.16)',
  zIndex: 1200
};

const dropdownItemStyle = {
  width: '100%',
  display: 'flex',
  alignItems: 'center',
  gap: 9,
  padding: '8px 11px',
  backgroundColor: '#f8fafc',
  border: '1px solid #e2e8f0',
  borderRadius: 8,
  color: '#0f172a',
  fontSize: 12.5,
  fontWeight: 600,
  cursor: 'pointer',
  textAlign: 'left'
};

const sepStyle = {
  height: 1,
  backgroundColor: '#e2e8f0',
  margin: '2px 0'
};

const stepToggleStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  fontSize: 12,
  color: '#475569',
  padding: '6px 8px',
  backgroundColor: '#f1f5f9',
  borderRadius: 7,
  cursor: 'pointer'
};

const sheetOverlayStyle = {
  position: 'fixed',
  inset: 0,
  backgroundColor: 'rgba(15, 23, 42, 0.45)',
  backdropFilter: 'blur(3px)',
  display: 'flex',
  alignItems: 'flex-end',
  justifyContent: 'center',
  padding: 12,
  zIndex: 1300
};

const sheetCardStyle = {
  width: '100%',
  maxWidth: 420,
  backgroundColor: '#ffffff',
  border: '1px solid #cbd5e1',
  borderRadius: 16,
  padding: 18,
  paddingBottom: 'calc(18px + env(safe-area-inset-bottom))',
  display: 'flex',
  flexDirection: 'column',
  gap: 12,
  boxShadow: '0 -10px 30px rgba(15, 23, 42, 0.16)'
};

const sheetHeaderStyle = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between'
};

const closeBtnStyle = {
  background: 'none',
  border: 'none',
  color: '#64748b',
  cursor: 'pointer',
  padding: 4
};

const sheetItemStyle = {
  width: '100%',
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  padding: '12px 14px',
  backgroundColor: '#f8fafc',
  border: '1px solid #e2e8f0',
  borderRadius: 10,
  color: '#0f172a',
  fontSize: 14,
  fontWeight: 600,
  cursor: 'pointer',
  textAlign: 'left'
};
