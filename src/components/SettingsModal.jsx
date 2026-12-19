import React, { useState } from 'react';
import { X, Key, ShieldCheck, ExternalLink, HelpCircle } from 'lucide-react';

export default function SettingsModal({ isOpen, onClose, apiKey, onSaveApiKey }) {
  const [keyInput, setKeyInput] = useState(apiKey || '');
  const [provider, setProvider] = useState('auto');

  if (!isOpen) return null;

  const handleSave = () => {
    onSaveApiKey(keyInput.trim());
    onClose();
  };

  return (
    <div style={overlayStyle}>
      <div style={modalStyle}>
        <div style={headerStyle}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Key size={20} color="#38bdf8" />
            <h3 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>Foto-zu-3D KI Einstellungen</h3>
          </div>
          <button onClick={onClose} style={closeBtnStyle}><X size={18} /></button>
        </div>

        <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={infoBoxStyle}>
            <ShieldCheck size={20} color="#10b981" style={{ flexShrink: 0 }} />
            <div style={{ fontSize: 13, lineHeight: 1.4 }}>
              <strong>Gratis-Modus aktiv:</strong> Wenn kein API-Key hinterlegt ist, nutzt Brick Studio automatisch den integrierten lokalen Browser-Tiefenschätzer (komplett kostenlos & offline).
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 6, color: '#94a3b8' }}>
              Cloud-KI API-Key (Optional für hochauflösende 3D-Rekonstruktion)
            </label>
            <input
              type="password"
              placeholder="z.B. tsk_... (Tripo3D) oder msy_... (Meshy)"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              style={inputStyle}
            />
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6, fontSize: 12, color: '#64748b' }}>
              <span>Wird sicher lokal in deinem Browser gespeichert.</span>
              <a
                href="https://platform.tripo3d.ai/"
                target="_blank"
                rel="noreferrer"
                style={{ color: '#38bdf8', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 4 }}
              >
                Kostenlosen Tripo3D Key holen <ExternalLink size={12} />
              </a>
            </div>
          </div>
        </div>

        <div style={footerStyle}>
          <button onClick={onClose} style={cancelBtnStyle}>Abbrechen</button>
          <button onClick={handleSave} style={saveBtnStyle}>Speichern</button>
        </div>
      </div>
    </div>
  );
}

const overlayStyle = {
  position: 'fixed',
  inset: 0,
  backgroundColor: 'rgba(0, 0, 0, 0.7)',
  backdropFilter: 'blur(4px)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: 16,
  zIndex: 1200
};

const modalStyle = {
  backgroundColor: '#1e293b',
  border: '1px solid #334155',
  borderRadius: 12,
  width: '100%',
  maxWidth: 520,
  maxHeight: '90dvh',
  overflowY: 'auto',
  boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)'
};

const headerStyle = {
  padding: '16px 24px',
  borderBottom: '1px solid #334155',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between'
};

const closeBtnStyle = {
  background: 'none',
  border: 'none',
  color: '#94a3b8',
  cursor: 'pointer',
  padding: 4,
  borderRadius: 4
};

const infoBoxStyle = {
  display: 'flex',
  gap: 12,
  padding: 12,
  backgroundColor: 'rgba(16, 185, 129, 0.1)',
  border: '1px solid rgba(16, 185, 129, 0.2)',
  borderRadius: 8,
  color: '#a7f3d0'
};

const inputStyle = {
  width: '100%',
  padding: '10px 12px',
  backgroundColor: '#0f172a',
  border: '1px solid #334155',
  borderRadius: 6,
  color: '#f8fafc',
  fontSize: 14,
  outline: 'none'
};

const footerStyle = {
  padding: '14px 24px',
  backgroundColor: '#0f172a',
  borderTop: '1px solid #334155',
  display: 'flex',
  justifyContent: 'flex-end',
  gap: 10
};

const cancelBtnStyle = {
  padding: '8px 16px',
  backgroundColor: 'transparent',
  border: '1px solid #475569',
  borderRadius: 6,
  color: '#cbd5e1',
  cursor: 'pointer',
  fontSize: 13
};

const saveBtnStyle = {
  padding: '8px 18px',
  backgroundColor: '#0284c7',
  border: 'none',
  borderRadius: 6,
  color: '#ffffff',
  fontWeight: 600,
  cursor: 'pointer',
  fontSize: 13
};
