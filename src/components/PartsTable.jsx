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
      {/* Top Header & Search */}
      <div style={{ ...topBarStyle, padding: isMobile ? '12px 14px' : '16px 24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <h2 style={{ fontSize: isMobile ? 16 : 18, fontWeight: 700, color: '#f8fafc', margin: 0 }}>
            Stückliste (BOM)
          </h2>
          <span style={badgeStyle}>{totalParts} Teile &bull; {totalWeight.toFixed(1)} g</span>
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', width: isMobile ? '100%' : 'auto' }}>
          <div style={{ ...searchBoxStyle, width: isMobile ? '100%' : 210 }}>
            <Search size={15} color="#94a3b8" />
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
            title="BrickLink Wanted List XML für direkten Import bei BrickLink"
          >
            <Code size={15} color="#38bdf8" />
            <span>BrickLink XML</span>
          </button>

          <button
            onClick={() => downloadBOM(partsSummary, 'gobricks', modelName)}
            disabled={partsSummary.length === 0}
            style={{ ...exportBtnStyle, opacity: partsSummary.length === 0 ? 0.5 : 1 }}
            title="CSV-Stückliste für alternative Hersteller (GoBricks / Webrick)"
          >
            <FileSpreadsheet size={15} color="#34d399" />
            <span>GoBricks CSV</span>
          </button>

          <button
            onClick={() => downloadBOM(partsSummary, 'html', modelName)}
            disabled={partsSummary.length === 0}
            style={{ ...exportBtnStyle, opacity: partsSummary.length === 0 ? 0.5 : 1 }}
            title="Druckbare HTML-Übersichtstabelle herunterladen"
          >
            <Printer size={15} color="#a78bfa" />
            <span>HTML / Drucken</span>
          </button>
        </div>
      </div>

      {/* Table Content (or Card List on Mobile) */}
      <div style={tableWrapperStyle}>
        {isMobile ? (
          filteredParts.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 40, color: '#64748b', fontSize: 13 }}>
              {partsSummary.length === 0 ? 'Noch kein Modell generiert.' : 'Keine passenden Teile gefunden.'}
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
                      border: '1px solid rgba(255,255,255,0.28)',
                      flexShrink: 0
                    }}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 13, color: '#f8fafc', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {item.name}
                    </div>
                    <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>
                      <span style={{ color: '#38bdf8', fontFamily: 'monospace' }}>{item.partId}</span> &bull; {item.color.name} &bull; {(item.weightEach * item.count).toFixed(1)} g
                    </div>
                  </div>
                  <span style={mobileCountPillStyle}>{item.count}x</span>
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
                  {partsSummary.length === 0 ? 'Noch kein Modell generiert.' : 'Keine passenden Teile gefunden.'}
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
                          border: '1px solid rgba(255,255,255,0.22)',
                          display: 'inline-block'
                        }}
                      />
                      <span>{item.color.name}</span>
                    </div>
                  </td>
                  <td style={{ ...tdStyle, fontFamily: 'monospace', color: '#38bdf8' }}>
                    {item.partId}
                  </td>
                  <td style={{ ...tdStyle, fontWeight: 500 }}>
                    {item.name}
                  </td>
                  <td style={{ ...tdStyle, textTransform: 'capitalize', color: '#94a3b8' }}>
                    {item.category}
                  </td>
                  <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 700, color: '#f8fafc' }}>
                    {item.count}x
                  </td>
                  <td style={{ ...tdStyle, textAlign: 'right', color: '#94a3b8' }}>
                    {Number(item.weightEach).toFixed(2)} g
                  </td>
                  <td style={{ ...tdStyle, textAlign: 'right', color: '#cbd5e1' }}>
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
  backgroundColor: '#0f172a',
  display: 'flex',
  flexDirection: 'column',
  overflow: 'hidden'
};

const topBarStyle = {
  padding: '16px 24px',
  borderBottom: '1px solid #334155',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  flexWrap: 'wrap',
  gap: 10
};

const badgeStyle = {
  padding: '3px 10px',
  backgroundColor: '#1e293b',
  border: '1px solid #334155',
  borderRadius: 12,
  fontSize: 12,
  color: '#38bdf8',
  fontWeight: 600
};

const searchBoxStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  padding: '6px 12px',
  backgroundColor: '#1e293b',
  border: '1px solid #334155',
  borderRadius: 6,
  width: 210
};

const searchInputStyle = {
  background: 'none',
  border: 'none',
  color: '#f8fafc',
  fontSize: 13,
  outline: 'none',
  width: '100%'
};

const exportBtnStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  padding: '7px 11px',
  backgroundColor: '#1e293b',
  border: '1px solid #334155',
  borderRadius: 6,
  color: '#f8fafc',
  fontSize: 12,
  fontWeight: 500,
  cursor: 'pointer'
};

const tableWrapperStyle = {
  flex: 1,
  overflowY: 'auto'
};

const tableStyle = {
  width: '100%',
  borderCollapse: 'collapse',
  fontSize: 13
};

const thRowStyle = {
  backgroundColor: '#1e293b',
  borderBottom: '1px solid #334155',
  position: 'sticky',
  top: 0
};

const thStyle = {
  padding: '12px 18px',
  textAlign: 'left',
  fontWeight: 600,
  color: '#94a3b8',
  fontSize: 12
};

const trStyle = {
  borderBottom: '1px solid #1e293b'
};

const tdStyle = {
  padding: '10px 18px',
  color: '#cbd5e1'
};

const mobilePartCardStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  padding: '10px 12px',
  backgroundColor: '#1e293b',
  border: '1px solid #334155',
  borderRadius: 10
};

const mobileCountPillStyle = {
  padding: '4px 9px',
  backgroundColor: 'rgba(56, 189, 248, 0.16)',
  border: '1px solid rgba(56, 189, 248, 0.35)',
  color: '#38bdf8',
  borderRadius: 8,
  fontSize: 13,
  fontWeight: 700,
  flexShrink: 0
};
