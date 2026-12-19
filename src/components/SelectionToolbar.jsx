import React, { useState } from 'react';
import { Paintbrush, Dices, Sparkles, Trash2, RotateCcw, Undo2, Redo2, Grid, Palette } from 'lucide-react';
import { getStandardColors } from '../core/palette.js';

const QUICK_COLORS = getStandardColors().slice(0, 18);

export default function SelectionToolbar({
  hasModel = false,
  isSelectionMode,
  onToggleSelectionMode,
  brushRadius = 0,
  onBrushRadiusChange,
  markedCount,
  onRepackMarkedArea,
  onReseedAll,
  onClearSelection,
  canUndo = false,
  canRedo = false,
  onUndo,
  onRedo,
  isMobile = false
}) {
  const [showColorPicker, setShowColorPicker] = useState(false);

  if (!hasModel) return null;

  return (
    <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, maxWidth: isMobile ? 'calc(100vw - 16px)' : undefined }}>
      {/* Optional Color Picker Popover for Marked Bricks */}
      {showColorPicker && markedCount > 0 && (
        <div style={colorPopoverStyle}>
          {QUICK_COLORS.map((c) => (
            <button
              key={c.id}
              title={c.name}
              onClick={() => {
                onRepackMarkedArea('recolor', c);
                setShowColorPicker(false);
              }}
              style={{
                width: isMobile ? 26 : 22,
                height: isMobile ? 26 : 22,
                borderRadius: 4,
                backgroundColor: c.hex,
                border: '1px solid rgba(255,255,255,0.28)',
                cursor: 'pointer'
              }}
            />
          ))}
        </div>
      )}

      <div
        className="no-scrollbar"
        style={{
          ...containerStyle,
          maxWidth: isMobile ? 'calc(100vw - 16px)' : undefined,
          overflowX: isMobile ? 'auto' : 'visible',
          padding: isMobile ? '7px 10px' : '7px 12px',
          gap: isMobile ? 6 : 7
        }}
      >
        {/* Undo / Redo */}
        <button
          onClick={onUndo}
          disabled={!canUndo}
          style={{ ...iconBtnStyle, opacity: canUndo ? 1 : 0.4, cursor: canUndo ? 'pointer' : 'not-allowed' }}
          title="Rückgängig"
        >
          <Undo2 size={15} />
        </button>
        <button
          onClick={onRedo}
          disabled={!canRedo}
          style={{ ...iconBtnStyle, opacity: canRedo ? 1 : 0.4, cursor: canRedo ? 'pointer' : 'not-allowed' }}
          title="Wiederholen"
        >
          <Redo2 size={15} />
        </button>

        <div style={dividerStyle} />

        {/* Toggle Selection / Brush Mode */}
        <button
          onClick={onToggleSelectionMode}
          style={{
            ...btnStyle,
            backgroundColor: isSelectionMode ? '#ef4444' : '#1e293b',
            color: isSelectionMode ? '#ffffff' : '#cbd5e1',
            borderColor: isSelectionMode ? '#dc2626' : '#334155'
          }}
          title="Markier-Pinsel aktivieren, um Stellen rot zu markieren"
        >
          <Paintbrush size={15} />
          <span>{isSelectionMode ? 'Pinsel aktiv' : 'Stellen markieren'}</span>
        </button>

        {/* Brush Size Selector */}
        {isSelectionMode && (
          <div style={brushGroupStyle}>
            {[
              { r: 0, label: '1' },
              { r: 1, label: 'S' },
              { r: 2, label: 'M' }
            ].map((b) => (
              <button
                key={b.r}
                onClick={() => onBrushRadiusChange && onBrushRadiusChange(b.r)}
                title={b.r === 0 ? 'Einzelner Stein' : (b.r === 1 ? 'Kleiner Pinsel' : 'Mittlerer Pinsel')}
                style={{
                  ...brushBtnStyle,
                  backgroundColor: brushRadius === b.r ? '#ef4444' : 'transparent',
                  color: brushRadius === b.r ? '#fff' : '#94a3b8'
                }}
              >
                {b.label}
              </button>
            ))}
          </div>
        )}

        {/* Actions for Marked Bricks */}
        {markedCount > 0 && (
          <>
            <div style={countBadgeStyle}>{markedCount} markiert</div>

            <button
              onClick={() => onRepackMarkedArea('repack')}
              style={primaryBtnStyle}
              title="Nur die markierten Steine mit neuen Steinkombinationen neu packen"
            >
              <Sparkles size={14} />
              <span>Neu packen</span>
            </button>

            <button
              onClick={() => onRepackMarkedArea('plates')}
              style={btnStyle}
              title="Markierten Bereich feiner in 1-Platte-hohe Plates aufteilen"
            >
              <Grid size={14} color="#38bdf8" />
              <span>Feiner</span>
            </button>

            <button
              onClick={() => setShowColorPicker((v) => !v)}
              style={btnStyle}
              title="Markierte Steine umfärben"
            >
              <Palette size={14} color="#a78bfa" />
              <span>Färben</span>
            </button>

            <button
              onClick={() => {
                setShowColorPicker(false);
                onRepackMarkedArea('delete');
              }}
              style={{ ...iconBtnStyle, borderColor: '#ef4444', color: '#fca5a5' }}
              title="Markierte Steine löschen"
            >
              <Trash2 size={14} />
            </button>

            <button
              onClick={() => {
                setShowColorPicker(false);
                onClearSelection();
              }}
              style={iconBtnStyle}
              title="Markierung aufheben"
            >
              <RotateCcw size={14} />
            </button>
          </>
        )}

        <div style={dividerStyle} />

        {/* Global Re-Seed Button */}
        <button
          onClick={onReseedAll}
          style={btnStyle}
          title="Gesamtes Modell mit neuem Zufallswert (Seed) neu packen"
        >
          <Dices size={15} color="#38bdf8" />
          <span>Neu würfeln</span>
        </button>
      </div>
    </div>
  );
}

const containerStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: 7,
  padding: '7px 12px',
  backgroundColor: 'rgba(15, 23, 42, 0.92)',
  backdropFilter: 'blur(10px)',
  border: '1px solid #334155',
  borderRadius: 12,
  boxShadow: '0 6px 20px rgba(0, 0, 0, 0.45)',
  whiteSpace: 'nowrap'
};

const dividerStyle = {
  width: 1,
  height: 20,
  backgroundColor: '#334155',
  margin: '0 2px'
};

const btnStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: 5,
  padding: '6px 10px',
  backgroundColor: '#1e293b',
  border: '1px solid #334155',
  borderRadius: 7,
  color: '#cbd5e1',
  fontSize: 12,
  fontWeight: 500,
  cursor: 'pointer'
};

const primaryBtnStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: 5,
  padding: '6px 12px',
  backgroundColor: '#0284c7',
  border: '1px solid #38bdf8',
  borderRadius: 7,
  color: '#ffffff',
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer'
};

const brushGroupStyle = {
  display: 'flex',
  backgroundColor: '#0f172a',
  border: '1px solid #334155',
  borderRadius: 6,
  padding: 2,
  gap: 2
};

const brushBtnStyle = {
  width: 24,
  height: 24,
  border: 'none',
  borderRadius: 4,
  fontSize: 11,
  fontWeight: 700,
  cursor: 'pointer'
};

const countBadgeStyle = {
  padding: '4px 8px',
  backgroundColor: 'rgba(239, 68, 68, 0.2)',
  border: '1px solid #ef4444',
  color: '#fca5a5',
  borderRadius: 6,
  fontSize: 11,
  fontWeight: 700
};

const iconBtnStyle = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: 6,
  backgroundColor: '#1e293b',
  border: '1px solid #334155',
  borderRadius: 7,
  color: '#94a3b8',
  cursor: 'pointer'
};

const colorPopoverStyle = {
  display: 'grid',
  gridTemplateColumns: 'repeat(9, 1fr)',
  gap: 5,
  padding: 10,
  backgroundColor: 'rgba(15, 23, 42, 0.96)',
  backdropFilter: 'blur(10px)',
  border: '1px solid #334155',
  borderRadius: 10,
  boxShadow: '0 8px 24px rgba(0, 0, 0, 0.5)'
};
