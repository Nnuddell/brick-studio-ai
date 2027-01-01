import React, { useState } from 'react';
import { Search, FileSpreadsheet, Code, Printer } from 'lucide-react';
import { downloadBOM } from '../exporters/bomExporter.js';

export default function PartsTable({ partsSummary = [], modelName = 'BrickStudio_Parts', isMobile = false }) {
  const [searchTerm, setSearchTerm] = useState('');

  const filteredParts = partsSummary.filter((p) =>
    p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    String(p.partId).toLowerCase().includes(searchTerm.toLowerCase()) ||
    p.color.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const totalParts = partsSummary.reduce((sum, p) => sum + p.count, 0);
  const totalWeight = partsSummary.reduce((sum, p) => sum + p.weightEach * p.count, 0);

  return (
    <div style={containerStyle}>
      <div style={{ ...topBarStyle, padding: isMobile ? '12px 14px' : '16px 24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <h2 style={{ fontSize: isMobile ? 16 : 18, fontWeight: 700, color: '#0f172a', margin: 0 }}>
            Teileliste
          </h2>
          <span style={badgeStyle}>{totalParts} Teile &bull; {totalWeight.toFixed(1)} g</span>
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', width: isMobile ? '100%' : 'auto' }}>
          <div style={{ ...searchBoxStyle, width: isMobile ? '100%' : 210 }}>
            <Search size={15} color="#64748b" />
            <input
              type="text"
              placeholder="Teil oder Farbe suchen..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={searchInputStyle}
            />
          </div>

          <button
            onClick={() => downloadBOM(partsSummary, 'bricklink', modelName)}
            disabled={partsSummary.length === 0}
            style={{ ...exportBtnStyle, opacity: partsSummary.length === 0 ? 0.5 : 1 }}
          >
            <Code size={15} color="#0284c7" />
            <span>BrickLink XML</span>
          </button>

          <button
            onClick={() => downloadBOM(partsSummary, 'gobricks', modelName)}
            disabled={partsSummary.length === 0}
            style={{ ...exportBtnStyle, opacity: partsSummary.length === 0 ? 0.5 : 1 }}
          >
            <FileSpreadsheet size={15} color="#059669" />
            <span>GoBricks CSV</span>
          </button>

          <button
            onClick={() => downloadBOM(partsSummary, 'html', modelName)}
            disabled={partsSummary.length === 0}
            style={{ ...exportBtnStyle, opacity: partsSummary.length === 0 ? 0.5 : 1 }}
          >
            <Printer size={15} color="#7c3aed" />
            <span>Drucken</span>
          </button>
        </div>
      </div>

      <div style={tableWrapperStyle}>
        {isMobile ? (
          filteredParts.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 40, color: '#64748b', fontSize: 13 }}>
              {partsSummary.length === 0 ? 'Noch kein Modell geladen.' : 'Keine passenden Teile gefunden.'}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 12 }}>
              {filteredParts.map((item, idx) => (
                <div key={idx} style={mobilePartCardStyle}>
                  <span
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: 6,
                      backgroundColor: item.color.hex,
                      border: '1px solid rgba(15,23,42,0.22)',
                      flexShrink: 0
                    }}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 13, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {item.name}
                    </div>
                    <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                      <span style={{ color: '#0284c7', fontFamily: 'monospace', fontWeight: 600 }}>{item.partId}</span> &bull; {item.color.name} &bull; {(item.weightEach * item.count).toFixed(1)} g
                    </div>
                  </div>
                  <span style={mobileCountPillStyle}>{item.count}×</span>
                </div>
              ))}
            </div>
          )
        ) : (
          <table style={tableStyle}>
            <thead>
              <tr style={thRowStyle}>
                <th style={thStyle}>Farbe</th>
                <th style={thStyle}>Teilenummer</th>
                <th style={thStyle}>Bezeichnung</th>
                <th style={thStyle}>Kategorie</th>
                <th style={{ ...thStyle, textAlign: 'right' }}>Anzahl</th>
                <th style={{ ...thStyle, textAlign: 'right' }}>Einzelgewicht</th>
                <th style={{ ...thStyle, textAlign: 'right' }}>Gesamtgewicht</th>
              </tr>
            </thead>
            <tbody>
              {filteredParts.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: 40, color: '#64748b' }}>
                    {partsSummary.length === 0 ? 'Noch kein Modell geladen.' : 'Keine passenden Teile gefunden.'}
                  </td>
                </tr>
              ) : (
                filteredParts.map((item, idx) => (
                  <tr key={idx} style={trStyle}>
                    <td style={tdStyle}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span
                          style={{
                            width: 16,
                            height: 16,
                            borderRadius: 3,
                            backgroundColor: item.color.hex,
                            border: '1px solid rgba(15,23,42,0.22)',
                            display: 'inline-block'
                          }}
                        />
                        <span style={{ color: '#0f172a' }}>{item.color.name}</span>
                      </div>
                    </td>
                    <td style={{ ...tdStyle, fontFamily: 'monospace', color: '#0284c7', fontWeight: 600 }}>
                      {item.partId}
                    </td>
                    <td style={{ ...tdStyle, fontWeight: 500, color: '#0f172a' }}>
                      {item.name}
                    </td>
                    <td style={{ ...tdStyle, textTransform: 'capitalize', color: '#64748b' }}>
                      {item.category}
                    </td>
                    <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 700, color: '#0f172a' }}>
                      {item.count}×
                    </td>
                    <td style={{ ...tdStyle, textAlign: 'right', color: '#64748b' }}>
                      {Number(item.weightEach).toFixed(2)} g
                    </td>
                    <td style={{ ...tdStyle, textAlign: 'right', color: '#334155', fontWeight: 500 }}>
                      {(item.weightEach * item.count).toFixed(1)} g
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

const containerStyle = {
  flex: 1,
  height: '100%',
  backgroundColor: '#f8fafc',
  display: 'flex',
  flexDirection: 'column',
  overflow: 'hidden'
};

const topBarStyle = {
  backgroundColor: '#ffffff',
  borderBottom: '1px solid #cbd5e1',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  flexWrap: 'wrap',
  gap: 10
};

const badgeStyle = {
  padding: '3px 10px',
  backgroundColor: '#e0f2fe',
  border: '1px solid #bae6fd',
  borderRadius: 12,
  fontSize: 12,
  color: '#0369a1',
  fontWeight: 700
};

const searchBoxStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  padding: '6px 12px',
  backgroundColor: '#f8fafc',
  border: '1px solid #cbd5e1',
  borderRadius: 7
};

const searchInputStyle = {
  background: 'none',
  border: 'none',
  color: '#0f172a',
  fontSize: 13,
  outline: 'none',
  width: '100%'
};

const exportBtnStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  padding: '7px 11px',
  backgroundColor: '#ffffff',
  border: '1px solid #cbd5e1',
  borderRadius: 7,
  color: '#0f172a',
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer'
};

const tableWrapperStyle = {
  flex: 1,
  overflowY: 'auto'
};

const tableStyle = {
  width: '100%',
  borderCollapse: 'collapse',
  fontSize: 13,
  backgroundColor: '#ffffff'
};

const thRowStyle = {
  backgroundColor: '#f1f5f9',
  borderBottom: '1px solid #cbd5e1',
  position: 'sticky',
  top: 0
};

const thStyle = {
  padding: '12px 18px',
  textAlign: 'left',
  fontWeight: 700,
  color: '#475569',
  fontSize: 12
};

const trStyle = {
  borderBottom: '1px solid #e2e8f0'
};

const tdStyle = {
  padding: '10px 18px',
  color: '#334155'
};

const mobilePartCardStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  padding: '10px 12px',
  backgroundColor: '#ffffff',
  border: '1px solid #e2e8f0',
  borderRadius: 10,
  boxShadow: '0 1px 3px rgba(15,23,42,0.04)'
};

const mobileCountPillStyle = {
  padding: '4px 9px',
  backgroundColor: '#e0f2fe',
  border: '1px solid #bae6fd',
  color: '#0369a1',
  borderRadius: 8,
  fontSize: 13,
  fontWeight: 700,
  flexShrink: 0
};
