import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { X, Smartphone, Globe, Wifi, Copy, Check, ShieldAlert } from 'lucide-react';

export default function MobileConnectModal({ isOpen, onClose }) {
  const [urls, setUrls] = useState([]);
  const [selectedUrl, setSelectedUrl] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);
  const [isLocalMode, setIsLocalMode] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setCopied(false);

    const host = window.location.hostname;
    const isLocalHost =
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host.startsWith('192.168.') ||
      host.startsWith('10.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host);

    setIsLocalMode(isLocalHost);

    if (!isLocalHost) {
      const publicUrl = window.location.href.split('#')[0].split('?')[0];
      setUrls([{ name: 'GitHub Pages', address: host, url: publicUrl }]);
      setSelectedUrl(publicUrl);
      setLoading(false);
      return;
    }

    setLoading(true);
    fetch('/api/network-info', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((info) => {
        if (cancelled) return;
        if (info && info.urls && info.urls.length > 0) {
          setUrls(info.urls);
          setSelectedUrl(info.primaryUrl || info.urls[0].url);
        } else {
          const fallback = window.location.href.split('#')[0].split('?')[0];
          setUrls([{ name: 'Aktuelle Adresse', address: host, url: fallback }]);
          setSelectedUrl(fallback);
        }
      })
      .catch(() => {
        if (cancelled) return;
        const fallback = window.location.href.split('#')[0].split('?')[0];
        setUrls([{ name: 'Aktuelle Adresse', address: host, url: fallback }]);
        setSelectedUrl(fallback);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => { cancelled = true; };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !selectedUrl) return;
    let cancelled = false;
    QRCode.toDataURL(selectedUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' }
    })
      .then((dataUrl) => {
        if (!cancelled) setQrDataUrl(dataUrl);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });

    return () => { cancelled = true; };
  }, [isOpen, selectedUrl]);

  if (!isOpen) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(selectedUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div style={overlayStyle} onClick={onClose}>
      <div style={modalStyle} onClick={(e) => e.stopPropagation()}>
        <div style={headerStyle}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Smartphone size={19} color="#0284c7" />
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#0f172a' }}>Auf dem Handy öffnen</h3>
          </div>
          <button onClick={onClose} style={closeBtnStyle}><X size={18} /></button>
        </div>

        <div style={bodyStyle}>
          <div style={qrWrapperStyle}>
            {loading || !qrDataUrl ? (
              <div style={{ width: 200, height: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b', fontSize: 13 }}>
                Erzeuge QR-Code...
              </div>
            ) : (
              <img
                src={qrDataUrl}
                alt={`QR-Code für ${selectedUrl}`}
                style={{ width: 200, height: 200, display: 'block', borderRadius: 6 }}
              />
            )}
          </div>

          {urls.length > 1 && (
            <div style={{ width: '100%' }}>
              <label style={{ display: 'block', fontSize: 11, color: '#64748b', marginBottom: 4 }}>Netzwerkadresse wählen</label>
              <select
                value={selectedUrl}
                onChange={(e) => setSelectedUrl(e.target.value)}
                style={selectStyle}
              >
                {urls.map((u) => (
                  <option key={u.url} value={u.url}>{u.name}: {u.url}</option>
                ))}
              </select>
            </div>
          )}

          <div style={urlBoxStyle}>
            {isLocalMode
              ? <Wifi size={15} color="#0284c7" style={{ flexShrink: 0 }} />
              : <Globe size={15} color="#0284c7" style={{ flexShrink: 0 }} />}
            <span style={urlTextStyle}>{selectedUrl}</span>
            <button onClick={handleCopy} style={copyBtnStyle}>
              {copied ? <Check size={14} color="#059669" /> : <Copy size={14} />}
              <span>{copied ? 'Kopiert!' : 'Kopieren'}</span>
            </button>
          </div>

          <ol style={stepsStyle}>
            {isLocalMode && <li>Handy und PC mit <strong>demselben WLAN</strong> verbinden.</li>}
            <li>Handykamera auf den QR-Code richten und Link öffnen.</li>
            <li>Tipp: Im Handy-Browser <strong>„Zum Home-Bildschirm hinzufügen“</strong> wählen, um Brick Studio wie eine App zu nutzen.</li>
          </ol>

          {isLocalMode && (
            <div style={firewallNoteStyle}>
              <ShieldAlert size={16} color="#d97706" style={{ flexShrink: 0, marginTop: 1 }} />
              <span>
                <strong>Falls der Link lokal nicht lädt:</strong> Prüfe die Windows-Firewall oder nutze die GitHub-Pages-URL direkt.
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const overlayStyle = {
  position: 'fixed',
  inset: 0,
  backgroundColor: 'rgba(15, 23, 42, 0.45)',
  backdropFilter: 'blur(4px)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: 16,
  zIndex: 1200
};

const modalStyle = {
  backgroundColor: '#ffffff',
  border: '1px solid #cbd5e1',
  borderRadius: 14,
  width: '100%',
  maxWidth: 420,
  maxHeight: '90dvh',
  overflowY: 'auto',
  boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.22)'
};

const headerStyle = {
  padding: '14px 18px',
  borderBottom: '1px solid #e2e8f0',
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

const bodyStyle = {
  padding: '18px 20px 22px',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 14
};

const qrWrapperStyle = {
  backgroundColor: '#ffffff',
  padding: 10,
  borderRadius: 12,
  border: '1px solid #e2e8f0',
  boxShadow: '0 6px 20px rgba(15, 23, 42, 0.08)'
};

const selectStyle = {
  width: '100%',
  padding: '8px 10px',
  backgroundColor: '#f8fafc',
  border: '1px solid #cbd5e1',
  borderRadius: 7,
  color: '#0f172a',
  fontSize: 12
};

const urlBoxStyle = {
  width: '100%',
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  padding: '8px 10px',
  backgroundColor: '#f8fafc',
  border: '1px solid #cbd5e1',
  borderRadius: 8
};

const urlTextStyle = {
  flex: 1,
  fontFamily: 'monospace',
  fontSize: 12.5,
  color: '#0f172a',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap'
};

const copyBtnStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: 4,
  padding: '5px 9px',
  backgroundColor: '#ffffff',
  border: '1px solid #cbd5e1',
  borderRadius: 6,
  color: '#334155',
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer',
  flexShrink: 0
};

const stepsStyle = {
  width: '100%',
  paddingLeft: 18,
  fontSize: 13,
  color: '#475569',
  lineHeight: 1.55,
  display: 'flex',
  flexDirection: 'column',
  gap: 4
};

const firewallNoteStyle = {
  width: '100%',
  display: 'flex',
  gap: 8,
  padding: '10px 12px',
  backgroundColor: '#fffbeb',
  border: '1px solid #fcd34d',
  borderRadius: 8,
  fontSize: 12,
  color: '#92400e',
  lineHeight: 1.4
};
