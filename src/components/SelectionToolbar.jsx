import React, { useState } from 'react';
import { Paintbrush, Dices, Sparkles, Trash2, RotateCcw, Undo2, Redo2, Grid, Palette } from 'lucide-react';
import { getStandardColors } from '../core/palette.js';

const QUICK_COLORS = getStandardColors().slice(0, 18);

export default function SelectionToolbar({
  hasModel = false,
  canReseed = true,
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
                border: '1px solid rgba(15,23,42,0.2)',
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
          padding: isMobile ? '6px 9px' : '6px 10px',
          gap: 6
        }}
      >
        <button
          onClick={onUndo}
          disabled={!canUndo}
          style={{ ...iconBtnStyle, opacity: canUndo ? 1 : 0.35, cursor: canUndo ? 'pointer' : 'not-allowed' }}
          title="Rückgängig"
        >
          <Undo2 size={15} />
        </button>
        <button
          onClick={onRedo}
          disabled={!canRedo}
          style={{ ...iconBtnStyle, opacity: canRedo ? 1 : 0.35, cursor: canRedo ? 'pointer' : 'not-allowed' }}
          title="Wiederholen"
        >
          <Redo2 size={15} />
        </button>

        <div style={dividerStyle} />

        <button
          onClick={onToggleSelectionMode}
          style={{
            ...btnStyle,
            backgroundColor: isSelectionMode ? '#ef4444' : '#f8fafc',
            color: isSelectionMode ? '#ffffff' : '#334155',
            borderColor: isSelectionMode ? '#dc2626' : '#cbd5e1'
          }}
          title="Stellen markieren, um sie umzufärben, neu zu packen oder zu löschen"
        >
          <Paintbrush size={14} />
          <span>{isSelectionMode ? 'Fertig' : 'Bearbeiten'}</span>
        </button>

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
                  color: brushRadius === b.r ? '#fff' : '#64748b'
                }}
              >
                {b.label}
              </button>
            ))}
          </div>
        )}

        {isSelectionMode && markedCount > 0 && (
          <>
            <div style={countBadgeStyle}>{markedCount} markiert</div>

            <button
              onClick={() => onRepackMarkedArea('repack')}
              style={primaryBtnStyle}
              title="Markierte Steine mit neuen Steinkombinationen neu packen"
            >
              <Sparkles size={13} />
              <span>Neu packen</span>
            </button>

            <button
              onClick={() => onRepackMarkedArea('plates')}
              style={btnStyle}
              title="Markierten Bereich feiner in Plates aufteilen"
            >
              <Grid size={13} color="#0284c7" />
              <span>Feiner</span>
            </button>

            <button
              onClick={() => setShowColorPicker((v) => !v)}
              style={btnStyle}
              title="Markierte Steine umfärben"
            >
              <Palette size={13} color="#7c3aed" />
              <span>Färben</span>
            </button>

            <button
              onClick={() => {
                setShowColorPicker(false);
                onRepackMarkedArea('delete');
              }}
              style={{ ...iconBtnStyle, borderColor: '#fca5a5', color: '#dc2626', backgroundColor: '#fef2f2' }}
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

        {canReseed && (
          <>
            <div style={dividerStyle} />
            <button
              onClick={onReseedAll}
              style={btnStyle}
              title="Steinkombinationen mit neuem Zufallswert neu packen"
            >
              <Dices size={14} color="#0284c7" />
              <span>Neu würfeln</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}

const containerStyle = {
  display: 'flex',
  alignItems: 'center',
  backgroundColor: 'rgba(255, 255, 255, 0.94)',
  backdropFilter: 'blur(10px)',
  border: '1px solid #cbd5e1',
  borderRadius: 12,
  boxShadow: '0 8px 24px rgba(15, 23, 42, 0.12)',
  whiteSpace: 'nowrap'
};

const dividerStyle = {
  width: 1,
  height: 18,
  backgroundColor: '#e2e8f0',
  margin: '0 2px'
};

const btnStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: 5,
  padding: '6px 10px',
  backgroundColor: '#f8fafc',
  border: '1px solid #cbd5e1',
  borderRadius: 7,
  color: '#334155',
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer'
};

const primaryBtnStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: 5,
  padding: '6px 11px',
  backgroundColor: '#0284c7',
  border: '1px solid #0284c7',
  borderRadius: 7,
  color: '#ffffff',
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer'
};

const brushGroupStyle = {
  display: 'flex',
  backgroundColor: '#f1f5f9',
  border: '1px solid #cbd5e1',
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
  backgroundColor: '#fef2f2',
  border: '1px solid #fca5a5',
  color: '#b91c1c',
  borderRadius: 6,
  fontSize: 11,
  fontWeight: 700
};

const iconBtnStyle = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: 6,
  backgroundColor: '#f8fafc',
  border: '1px solid #cbd5e1',
  borderRadius: 7,
  color: '#475569',
  cursor: 'pointer'
};

const colorPopoverStyle = {
  display: 'grid',
  gridTemplateColumns: 'repeat(9, 1fr)',
  gap: 5,
  padding: 10,
  backgroundColor: 'rgba(255, 255, 255, 0.97)',
  backdropFilter: 'blur(10px)',
  border: '1px solid #cbd5e1',
  borderRadius: 10,
  boxShadow: '0 8px 24px rgba(15, 23, 42, 0.14)'
};
