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

  if (isMobile) {
    return (
      <div style={mobileCardStyle}>
        <button onClick={() => setExpanded((v) => !v)} style={mobileSummaryBtnStyle}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Layers size={14} color="#38bdf8" />
            <span><strong>{totalParts}</strong> Teile</span>
            <span style={{ color: '#475569' }}>&bull;</span>
            <span><strong>{totalWeight.toFixed(0)}</strong> g</span>
            {!modelData.isMosaic && isTippingRisk && (
              <AlertTriangle size={14} color="#fbbf24" />
            )}
          </div>
          {expanded ? <ChevronUp size={15} color="#94a3b8" /> : <ChevronDown size={15} color="#94a3b8" />}
        </button>

        {expanded && (
          <div style={mobileDetailsStyle}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#cbd5e1' }}>
              <Tag size={14} color="#34d399" />
              <span>LEGO: <strong>ca. {costLego.toFixed(2)} €</strong> | GoBricks: <strong>ca. {costGoBricks.toFixed(2)} €</strong></span>
            </div>

            {!modelData.isMosaic && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, color: isTippingRisk ? '#fbbf24' : '#4ade80' }}>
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
        <Layers size={15} color="#38bdf8" />
        <span><strong>{totalParts}</strong> Teile</span>
      </div>

      <div style={dividerStyle} />

      <div style={itemStyle}>
        <Weight size={15} color="#a78bfa" />
        <span><strong>{totalWeight.toFixed(1)}</strong> g</span>
      </div>

      <div style={dividerStyle} />

      <div style={itemStyle}>
        <Tag size={15} color="#34d399" />
        <span title="Durchschnittlicher Richtwert für Einzelteile">
          LEGO: <strong>ca. {costLego.toFixed(2)} €</strong> | GoBricks: <strong>ca. {costGoBricks.toFixed(2)} €</strong>
        </span>
      </div>

      {!modelData.isMosaic && (
        <>
          <div style={dividerStyle} />
          <div style={{ ...itemStyle, color: isTippingRisk ? '#fbbf24' : '#4ade80' }}>
            {isTippingRisk ? (
              <>
                <AlertTriangle size={15} />
                <span style={{ fontSize: 12 }}>Kippgefahr</span>
                {onAddBaseplate && (
                  <button onClick={onAddBaseplate} style={baseplateBtnStyle} title="Schwarze Präsentations-Grundplatte untersetzen">
                    <ShieldPlus size={12} />
                    <span>Sockel hinzufügen</span>
                  </button>
                )}
              </>
            ) : (
              <>
                <CheckCircle2 size={15} />
                <span style={{ fontSize: 12 }}>{hasBaseplate ? 'Mit Sockel gesichert' : 'Standfest'}</span>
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
  backgroundColor: 'rgba(15, 23, 42, 0.88)',
  backdropFilter: 'blur(8px)',
  border: '1px solid #334155',
  borderRadius: 24,
  fontSize: 12,
  color: '#e2e8f0',
  boxShadow: '0 4px 14px rgba(0, 0, 0, 0.35)'
};

const itemStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: 6
};

const dividerStyle = {
  width: 1,
  height: 15,
  backgroundColor: '#334155'
};

const baseplateBtnStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: 4,
  marginLeft: 4,
  padding: '3px 8px',
  backgroundColor: 'rgba(245, 158, 11, 0.18)',
  border: '1px solid #f59e0b',
  borderRadius: 12,
  color: '#fde68a',
  fontSize: 11,
  fontWeight: 600,
  cursor: 'pointer'
};

const mobileCardStyle = {
  backgroundColor: 'rgba(15, 23, 42, 0.92)',
  backdropFilter: 'blur(8px)',
  border: '1px solid #334155',
  borderRadius: 12,
  boxShadow: '0 4px 14px rgba(0, 0, 0, 0.4)',
  overflow: 'hidden',
  maxWidth: 'calc(100vw - 74px)'
};

const mobileSummaryBtnStyle = {
  width: '100%',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 10,
  padding: '8px 12px',
  background: 'none',
  border: 'none',
  color: '#e2e8f0',
  fontSize: 12,
  cursor: 'pointer'
};

const mobileDetailsStyle = {
  padding: '8px 12px 10px',
  borderTop: '1px solid #334155',
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  fontSize: 12
};
