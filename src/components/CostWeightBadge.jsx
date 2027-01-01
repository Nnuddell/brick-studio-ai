import React, { useState } from 'react';
import { Layers, Weight, Tag, AlertTriangle, CheckCircle2, ShieldPlus, ChevronDown, ChevronUp } from 'lucide-react';

export default function CostWeightBadge({
  modelData,
  stabilityData,
  hasBaseplate = false,
  onAddBaseplate,
  isMobile = false
}) {
  const [expanded, setExpanded] = useState(false);

  if (!modelData || !modelData.totalParts) return null;

  const totalParts = Number(modelData.totalParts || 0);
  const totalWeight = Number(modelData.totalWeight ?? 0);
  const costLego = Number(modelData.estimatedCostLego ?? totalParts * 0.085);
  const costGoBricks = Number(modelData.estimatedCostGoBricks ?? totalParts * 0.032);
  const isTippingRisk = Boolean(stabilityData?.isTippingRisk) && !hasBaseplate;
  const showStability = !modelData.isMosaic && stabilityData !== null;

  if (isMobile) {
    return (
      <div style={mobileCardStyle}>
        <button onClick={() => setExpanded((v) => !v)} style={mobileSummaryBtnStyle}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <Layers size={14} color="#0284c7" />
            <span><strong>{totalParts}</strong> Teile</span>
            <span style={{ color: '#cbd5e1' }}>&bull;</span>
            <span><strong>{totalWeight.toFixed(0)}</strong> g</span>
            {showStability && isTippingRisk && (
              <AlertTriangle size={14} color="#d97706" />
            )}
          </div>
          {expanded ? <ChevronUp size={15} color="#64748b" /> : <ChevronDown size={15} color="#64748b" />}
        </button>

        {expanded && (
          <div style={mobileDetailsStyle}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#334155' }}>
              <Tag size={14} color="#059669" />
              <span>GoBricks: <strong>ca. {costGoBricks.toFixed(2)} €</strong> | LEGO: <strong>ca. {costLego.toFixed(2)} €</strong></span>
            </div>

            {showStability && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, color: isTippingRisk ? '#b45309' : '#047857' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  {isTippingRisk ? <AlertTriangle size={14} /> : <CheckCircle2 size={14} />}
                  <span>{isTippingRisk ? 'Kippgefahr erkannt' : (hasBaseplate ? 'Mit Sockel gesichert' : 'Standfest')}</span>
                </div>
                {isTippingRisk && onAddBaseplate && (
                  <button onClick={onAddBaseplate} style={baseplateBtnStyle}>
                    <ShieldPlus size={12} />
                    <span>Sockel</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div style={containerStyle}>
      <div style={itemStyle}>
        <Layers size={14} color="#0284c7" />
        <span><strong>{totalParts}</strong> Teile</span>
      </div>

      <div style={dividerStyle} />

      <div style={itemStyle}>
        <Weight size={14} color="#7c3aed" />
        <span><strong>{totalWeight.toFixed(1)}</strong> g</span>
      </div>

      <div style={dividerStyle} />

      <div style={itemStyle}>
        <Tag size={14} color="#059669" />
        <span title="Durchschnittlicher Richtwert für Einzelteile">
          GoBricks <strong>ca. {costGoBricks.toFixed(2)} €</strong> &bull; LEGO <strong>ca. {costLego.toFixed(2)} €</strong>
        </span>
      </div>

      {showStability && (
        <>
          <div style={dividerStyle} />
          <div style={{ ...itemStyle, color: isTippingRisk ? '#b45309' : '#047857' }}>
            {isTippingRisk ? (
              <>
                <AlertTriangle size={14} />
                <span>Kippgefahr</span>
                {onAddBaseplate && (
                  <button onClick={onAddBaseplate} style={baseplateBtnStyle} title="Schwarze Präsentations-Grundplatte untersetzen">
                    <ShieldPlus size={12} />
                    <span>Sockel</span>
                  </button>
                )}
              </>
            ) : (
              <>
                <CheckCircle2 size={14} />
                <span>{hasBaseplate ? 'Mit Sockel' : 'Standfest'}</span>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}

const containerStyle = {
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: 10,
  padding: '7px 14px',
  backgroundColor: 'rgba(255, 255, 255, 0.92)',
  backdropFilter: 'blur(8px)',
  border: '1px solid #cbd5e1',
  borderRadius: 24,
  fontSize: 12,
  color: '#1e293b',
  boxShadow: '0 4px 14px rgba(15, 23, 42, 0.08)'
};

const itemStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: 6
};

const dividerStyle = {
  width: 1,
  height: 14,
  backgroundColor: '#e2e8f0'
};

const baseplateBtnStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: 4,
  marginLeft: 2,
  padding: '3px 8px',
  backgroundColor: '#fef3c7',
  border: '1px solid #f59e0b',
  borderRadius: 12,
  color: '#92400e',
  fontSize: 11,
  fontWeight: 600,
  cursor: 'pointer'
};

const mobileCardStyle = {
  backgroundColor: 'rgba(255, 255, 255, 0.94)',
  backdropFilter: 'blur(8px)',
  border: '1px solid #cbd5e1',
  borderRadius: 12,
  boxShadow: '0 4px 14px rgba(15, 23, 42, 0.08)',
  overflow: 'hidden',
  maxWidth: 'calc(100vw - 74px)'
};

const mobileSummaryBtnStyle = {
  width: '100%',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 8,
  padding: '7px 11px',
  background: 'none',
  border: 'none',
  color: '#0f172a',
  fontSize: 12,
  cursor: 'pointer'
};

const mobileDetailsStyle = {
  padding: '8px 11px 10px',
  borderTop: '1px solid #e2e8f0',
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  fontSize: 12
};
