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

  if (!placedBricks || placedBricks.length === 0) {
    return null;
  }

  return (
    <>
      {/* 1. TEILEBOX (Collapsible pill on mobile so 3D view stays clear!) */}
      <div
        style={{
          ...calloutBoxStyle,
          top: isMobile ? 12 : 16,
          left: isMobile ? 12 : 16,
          width: isMobile ? (isPartsExpanded ? 'calc(100vw - 72px)' : 'auto') : 300,
          maxHeight: isMobile ? 220 : 280,
          padding: isMobile && !isPartsExpanded ? '7px 10px' : '12px 14px'
        }}
      >
        <div
          style={{
            ...calloutHeaderStyle,
            borderBottom: isPartsExpanded ? '1px solid #334155' : 'none',
            paddingBottom: isPartsExpanded ? 8 : 0,
            marginBottom: isPartsExpanded ? 8 : 0
          }}
        >
          <button
            onClick={() => isMobile && setIsPartsExpanded((v) => !v)}
            style={headerToggleBtnStyle}
          >
            <Box size={15} color="#38bdf8" />
            <span style={{ fontWeight: 700, fontSize: 12, color: '#f8fafc' }}>
              {isMobile ? `Schritt ${clampedStep + 1} (${totalStepBricks} Teile)` : `Schritt ${clampedStep + 1} – Teile`}
            </span>
            {isMobile && (isPartsExpanded ? <ChevronUp size={14} color="#94a3b8" /> : <ChevronDown size={14} color="#94a3b8" />)}
          </button>

          <button
            onClick={() => openPrintableInstructions(placedBricks, modelData)}
            style={printBtnStyle}
            title="Komplette druckbare Bauanleitung als HTML/PDF öffnen"
          >
            <Printer size={13} />
            {!isMobile && <span>Drucken / PDF</span>}
          </button>
        </div>

        {isPartsExpanded && (
          currentStepParts.length === 0 ? (
            <div style={{ fontSize: 12, color: '#64748b', padding: '6px 0' }}>
              Keine neuen Steine in diesem Schritt
            </div>
          ) : (
            <div style={calloutItemsContainerStyle}>
              {currentStepParts.map((item, idx) => (
                <div key={idx} style={calloutItemStyle}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                    <span
                      style={{
                        width: 14,
                        height: 14,
                        borderRadius: 3,
                        backgroundColor: item.color.hex,
                        border: '1px solid rgba(255,255,255,0.3)',
                        display: 'inline-block',
                        flexShrink: 0
                      }}
                    />
                    <span style={{ fontSize: 12, color: '#cbd5e1', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {item.name} <span style={{ color: '#94a3b8' }}>({item.color.name})</span>
                    </span>
                  </div>
                  <span style={countPillStyle}>{item.count}x</span>
                </div>
              ))}
            </div>
          )
        )}
      </div>

      {/* 2. BOTTOM STEP PLAYER CONTROLS */}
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
          style={{ ...playerBtnStyle, width: isMobile ? 32 : 34, height: isMobile ? 32 : 34, opacity: clampedStep <= 0 ? 0.45 : 1 }}
          title="Vorheriger Bauschritt"
        >
          <ChevronLeft size={17} />
        </button>

        <button
          onClick={() => {
            if (!isPlaying && clampedStep >= safeMax - 1) onStepChange(0);
            setIsPlaying((v) => !v);
          }}
          style={{ ...playerBtnStyle, width: isMobile ? 32 : 34, height: isMobile ? 32 : 34, backgroundColor: isPlaying ? '#0284c7' : '#1e293b' }}
          title={isPlaying ? 'Pausieren' : 'Automatisch abspielen'}
        >
          {isPlaying ? <Pause size={15} /> : <Play size={15} />}
        </button>

        <div style={{ ...stepDisplayContainerStyle, minWidth: isMobile ? 54 : 85 }}>
          {!isMobile && <span style={{ fontSize: 11, color: '#94a3b8' }}>Bauschritt</span>}
          <span style={{ fontSize: isMobile ? 13 : 15, fontWeight: 700, color: '#f8fafc', whiteSpace: 'nowrap' }}>
            {clampedStep + 1}<span style={{ color: '#64748b', fontWeight: 400 }}>/{safeMax}</span>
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
          style={{ ...playerBtnStyle, width: isMobile ? 32 : 34, height: isMobile ? 32 : 34, opacity: clampedStep >= safeMax - 1 ? 0.45 : 1 }}
          title="Nächster Bauschritt"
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
  backgroundColor: 'rgba(15, 23, 42, 0.92)',
  backdropFilter: 'blur(10px)',
  border: '1px solid #334155',
  borderRadius: 12,
  overflowY: 'auto',
  boxShadow: '0 8px 24px rgba(0, 0, 0, 0.4)',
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

const printBtnStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: 4,
  padding: '4px 8px',
  backgroundColor: '#0284c7',
  border: 'none',
  borderRadius: 6,
  color: '#fff',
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
  padding: '2px 6px',
  backgroundColor: 'rgba(56, 189, 248, 0.15)',
  border: '1px solid rgba(56, 189, 248, 0.3)',
  color: '#38bdf8',
  borderRadius: 4,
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
  backgroundColor: 'rgba(15, 23, 42, 0.92)',
  backdropFilter: 'blur(10px)',
  border: '1px solid #334155',
  borderRadius: 30,
  boxShadow: '0 8px 30px rgba(0, 0, 0, 0.5)',
  zIndex: 20
};

const playerBtnStyle = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  borderRadius: '50%',
  backgroundColor: '#1e293b',
  border: '1px solid #334155',
  color: '#f8fafc',
  cursor: 'pointer',
  flexShrink: 0
};

const stepDisplayContainerStyle = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center'
};

const sliderStyle = {
  accentColor: '#38bdf8',
  cursor: 'pointer'
};
