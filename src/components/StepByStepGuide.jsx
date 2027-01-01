import React, { useState, useEffect, useMemo } from 'react';
import { ChevronLeft, ChevronRight, Play, Pause, RotateCcw, Box, Printer, ChevronDown, ChevronUp } from 'lucide-react';
import { getCleanPartName } from '../core/constants.js';
import { openPrintableInstructions } from '../exporters/instructionsExporter.js';

export default function StepByStepGuide({
  currentStep,
  maxSteps,
  onStepChange,
  placedBricks = [],
  modelData = null,
  modelName = 'BrickStudio_Model',
  isMobile = false
}) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPartsExpanded, setIsPartsExpanded] = useState(!isMobile);

  useEffect(() => {
    setIsPartsExpanded(!isMobile);
  }, [isMobile]);

  const safeMax = Math.max(1, maxSteps || 1);
  const clampedStep = Math.max(0, Math.min(safeMax - 1, currentStep || 0));

  useEffect(() => {
    if (isMobile) return;
    const onKeyDown = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA') return;
      if (e.key === 'ArrowLeft') onStepChange((s) => Math.max(0, s - 1));
      else if (e.key === 'ArrowRight') onStepChange((s) => Math.min(safeMax - 1, s + 1));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMobile, safeMax, onStepChange]);

  useEffect(() => {
    let timer;
    if (isPlaying) {
      timer = setInterval(() => {
        onStepChange((prev) => {
          if (prev >= safeMax - 1) {
            setIsPlaying(false);
            return prev;
          }
          return prev + 1;
        });
      }, 1400);
    }
    return () => clearInterval(timer);
  }, [isPlaying, safeMax, onStepChange]);

  const currentStepParts = useMemo(() => {
    if (!placedBricks || placedBricks.length === 0) return [];
    const stepBricks = placedBricks.filter((b) => (b.step ?? 0) === clampedStep);

    const map = new Map();
    for (const b of stepBricks) {
      const key = `${b.partId}_${b.color.id}`;
      if (!map.has(key)) {
        map.set(key, {
          name: getCleanPartName(b),
          partId: b.partId,
          color: b.color,
          count: 0
        });
      }
      map.get(key).count++;
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [placedBricks, clampedStep]);

  const totalStepBricks = currentStepParts.reduce((s, p) => s + p.count, 0);
  const stepTitle = modelData?.stepTitles?.[clampedStep] || '';

  if (!placedBricks || placedBricks.length === 0) {
    return null;
  }

  return (
    <>
      {/* Teilebox */}
      <div
        style={{
          ...calloutBoxStyle,
          top: isMobile ? 12 : 16,
          left: isMobile ? 12 : 16,
          width: isMobile ? (isPartsExpanded ? 'calc(100vw - 72px)' : 'auto') : 300,
          maxHeight: isMobile ? 220 : 300,
          padding: isMobile && !isPartsExpanded ? '7px 10px' : '12px 14px'
        }}
      >
        <div
          style={{
            ...calloutHeaderStyle,
            borderBottom: isPartsExpanded ? '1px solid #e2e8f0' : 'none',
            paddingBottom: isPartsExpanded ? 8 : 0,
            marginBottom: isPartsExpanded ? 8 : 0
          }}
        >
          <button
            onClick={() => isMobile && setIsPartsExpanded((v) => !v)}
            style={headerToggleBtnStyle}
          >
            <Box size={15} color="#0284c7" />
            <span style={{ fontWeight: 700, fontSize: 12.5, color: '#0f172a' }}>
              {isMobile ? `Schritt ${clampedStep + 1} (${totalStepBricks})` : `Schritt ${clampedStep + 1} – Teile`}
            </span>
            {isMobile && (isPartsExpanded ? <ChevronUp size={14} color="#64748b" /> : <ChevronDown size={14} color="#64748b" />)}
          </button>

          <button
            onClick={() => openPrintableInstructions(placedBricks, modelData, modelName)}
            style={printBtnStyle}
            title="Druckbare Bauanleitung (HTML / PDF) öffnen"
          >
            <Printer size={13} />
            {!isMobile && <span>PDF</span>}
          </button>
        </div>

        {stepTitle && isPartsExpanded && (
          <div style={stepTitleStyle}>{stepTitle}</div>
        )}

        {isPartsExpanded && (
          currentStepParts.length === 0 ? (
            <div style={{ fontSize: 12, color: '#64748b', padding: '6px 0' }}>
              Keine neuen Steine in diesem Schritt
            </div>
          ) : (
            <div style={calloutItemsContainerStyle}>
              {currentStepParts.map((item, idx) => (
                <div key={idx} style={calloutItemStyle}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                    <span
                      style={{
                        width: 14,
                        height: 14,
                        borderRadius: 3,
                        backgroundColor: item.color.hex,
                        border: '1px solid rgba(15,23,42,0.25)',
                        display: 'inline-block',
                        flexShrink: 0
                      }}
                    />
                    <span style={{ fontSize: 12, color: '#1e293b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {item.name} <span style={{ color: '#64748b' }}>({item.color.name})</span>
                    </span>
                  </div>
                  <span style={countPillStyle}>{item.count}×</span>
                </div>
              ))}
            </div>
          )
        )}
      </div>

      {/* Bottom Step Player Controls */}
      <div
        style={{
          ...bottomControlsStyle,
          bottom: isMobile ? 12 : 24,
          width: isMobile ? 'calc(100vw - 16px)' : 'auto',
          gap: isMobile ? 7 : 12,
          padding: isMobile ? '8px 10px' : '9px 18px'
        }}
      >
        <button
          onClick={() => onStepChange(Math.max(0, clampedStep - 1))}
          disabled={clampedStep <= 0}
          style={{ ...playerBtnStyle, width: isMobile ? 32 : 34, height: isMobile ? 32 : 34, opacity: clampedStep <= 0 ? 0.4 : 1 }}
          title="Vorheriger Schritt (Pfeil links)"
        >
          <ChevronLeft size={17} />
        </button>

        <button
          onClick={() => {
            if (!isPlaying && clampedStep >= safeMax - 1) onStepChange(0);
            setIsPlaying((v) => !v);
          }}
          style={{
            ...playerBtnStyle,
            width: isMobile ? 32 : 34,
            height: isMobile ? 32 : 34,
            backgroundColor: isPlaying ? '#0284c7' : '#f8fafc',
            color: isPlaying ? '#ffffff' : '#0f172a',
            borderColor: isPlaying ? '#0284c7' : '#cbd5e1'
          }}
          title={isPlaying ? 'Pausieren' : 'Automatisch abspielen'}
        >
          {isPlaying ? <Pause size={15} /> : <Play size={15} />}
        </button>

        <div style={{ ...stepDisplayContainerStyle, minWidth: isMobile ? 50 : 82 }}>
          {!isMobile && <span style={{ fontSize: 10.5, color: '#64748b', fontWeight: 600 }}>Schritt</span>}
          <span style={{ fontSize: isMobile ? 13 : 15, fontWeight: 800, color: '#0f172a', whiteSpace: 'nowrap' }}>
            {clampedStep + 1}<span style={{ color: '#94a3b8', fontWeight: 500 }}>/{safeMax}</span>
          </span>
        </div>

        <input
          type="range"
          min="0"
          max={Math.max(0, safeMax - 1)}
          value={clampedStep}
          onChange={(e) => onStepChange(parseInt(e.target.value, 10))}
          style={{ ...sliderStyle, width: isMobile ? undefined : 190, flex: isMobile ? 1 : 'none', minWidth: 60 }}
        />

        <button
          onClick={() => onStepChange(Math.min(safeMax - 1, clampedStep + 1))}
          disabled={clampedStep >= safeMax - 1}
          style={{ ...playerBtnStyle, width: isMobile ? 32 : 34, height: isMobile ? 32 : 34, opacity: clampedStep >= safeMax - 1 ? 0.4 : 1 }}
          title="Nächster Schritt (Pfeil rechts)"
        >
          <ChevronRight size={17} />
        </button>

        {!isMobile && (
          <button
            onClick={() => { setIsPlaying(false); onStepChange(safeMax - 1); }}
            style={playerBtnStyle}
            title="Fertiges Gesamtmodell anzeigen"
          >
            <RotateCcw size={15} />
          </button>
        )}
      </div>
    </>
  );
}

const calloutBoxStyle = {
  position: 'absolute',
  backgroundColor: 'rgba(255, 255, 255, 0.95)',
  backdropFilter: 'blur(10px)',
  border: '1px solid #cbd5e1',
  borderRadius: 12,
  overflowY: 'auto',
  boxShadow: '0 8px 24px rgba(15, 23, 42, 0.12)',
  zIndex: 20
};

const calloutHeaderStyle = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 8
};

const headerToggleBtnStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  background: 'none',
  border: 'none',
  padding: 0,
  cursor: 'pointer'
};

const stepTitleStyle = {
  fontSize: 12,
  fontWeight: 700,
  color: '#0369a1',
  backgroundColor: '#f0f9ff',
  border: '1px solid #bae6fd',
  borderRadius: 6,
  padding: '5px 8px',
  marginBottom: 8
};

const printBtnStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: 4,
  padding: '4px 8px',
  backgroundColor: '#0284c7',
  border: 'none',
  borderRadius: 6,
  color: '#ffffff',
  fontSize: 11,
  fontWeight: 600,
  cursor: 'pointer',
  flexShrink: 0
};

const calloutItemsContainerStyle = {
  display: 'flex',
  flexDirection: 'column',
  gap: 5
};

const calloutItemStyle = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 8,
  padding: '2px 0'
};

const countPillStyle = {
  padding: '2px 7px',
  backgroundColor: '#e0f2fe',
  border: '1px solid #bae6fd',
  color: '#0369a1',
  borderRadius: 5,
  fontSize: 11,
  fontWeight: 700,
  flexShrink: 0
};

const bottomControlsStyle = {
  position: 'absolute',
  left: '50%',
  transform: 'translateX(-50%)',
  display: 'flex',
  alignItems: 'center',
  backgroundColor: 'rgba(255, 255, 255, 0.95)',
  backdropFilter: 'blur(10px)',
  border: '1px solid #cbd5e1',
  borderRadius: 30,
  boxShadow: '0 8px 28px rgba(15, 23, 42, 0.14)',
  zIndex: 20
};

const playerBtnStyle = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: 34,
  height: 34,
  borderRadius: '50%',
  backgroundColor: '#f8fafc',
  border: '1px solid #cbd5e1',
  color: '#0f172a',
  cursor: 'pointer',
  flexShrink: 0
};

const stepDisplayContainerStyle = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center'
};

const sliderStyle = {
  accentColor: '#0284c7',
  cursor: 'pointer'
};
