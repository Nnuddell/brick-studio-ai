import React, { useRef, useState } from 'react';
import { Upload, Image as ImageIcon, Box, RefreshCw, Plus, X, RotateCw, Camera, ChevronDown, ChevronRight, BookOpen } from 'lucide-react';
import { BASEPLATE_PRESETS } from '../core/constants.js';
import { getStandardColors } from '../core/palette.js';

const STL_COLORS = getStandardColors().slice(0, 18);

const SIZE_PRESETS = [
  { label: 'Klein', studs: 24 },
  { label: 'Mittel', studs: 36 },
  { label: 'Groß', studs: 48 }
];

const STYLE_PRESETS = [
  {
    id: 'standard',
    label: 'Standard',
    desc: 'Saubere 90°-Kanten, glatte Oberseite'
  },
  {
    id: 'organic',
    label: 'Abgerundet',
    desc: 'Mit 45°- & 30°-Schrägen für Figuren'
  },
  {
    id: 'fine',
    label: 'Fein',
    desc: 'Mehr Plates für höhere Detailtiefe'
  }
];

export default function ControlPanel({
  mode,
  onModeChange,
  settings,
  onSettingChange,
  onStylePresetChange,
  onFilesUpload,
  sourceType, // null | 'ldr' | 'photo' | 'mesh' | 'mosaic'
  modelName = '',
  modelData = null,
  onOpenInstructions,
  hasNativeColors = true,
  photos = [],
  onAddMorePhotos,
  onRemovePhoto,
  onRotateMesh,
  hasSource = false,
  isDirty = false,
  isProcessing = false,
  progress = { percent: 0, message: '' },
  onRegenerate,
  isMobile = false
}) {
  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);
  const addPhotoInputRef = useRef(null);
  const addPhotoCameraRef = useRef(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const handleFileInput = (e) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    if (files.length > 0) onFilesUpload(files);
    e.target.value = '';
  };

  const handleAddPhotoInput = (e) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    if (files.length > 0 && onAddMorePhotos) onAddMorePhotos(files);
    e.target.value = '';
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    if (!isDragOver) setIsDragOver(true);
  };

  const handleDragLeave = (e) => {
    if (!e.currentTarget.contains(e.relatedTarget)) setIsDragOver(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragOver(false);
    const files = e.dataTransfer?.files ? Array.from(e.dataTransfer.files) : [];
    if (files.length > 0) onFilesUpload(files);
  };

  const dims = modelData?.dimensionsStuds || { width: 0, depth: 0, heightPlates: 0 };
  const cmW = (dims.width * 0.8).toFixed(1);
  const cmD = (dims.depth * 0.8).toFixed(1);
  const cmH = (dims.heightPlates * 0.32).toFixed(1);

  return (
    <div style={{ ...panelContainerStyle, width: isMobile ? '100%' : 288, borderRight: isMobile ? 'none' : '1px solid #cbd5e1' }}>
      {/* Primary Upload Zone */}
      <div style={{ padding: '14px 14px 10px' }}>
        <div
          onClick={() => fileInputRef.current && fileInputRef.current.click()}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          style={{
            ...dropZoneStyle,
            borderColor: isDragOver ? '#0284c7' : '#cbd5e1',
            backgroundColor: isDragOver ? '#e0f2fe' : '#f8fafc'
          }}
        >
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileInput}
            multiple={mode === '3d'}
            accept={isMobile ? undefined : '.ldr,.mpd,.stl,.obj,.gltf,.glb,.f3d,.png,.jpg,.jpeg,.webp'}
            style={{ display: 'none' }}
          />
          <div style={uploadIconStyle}>
            <Upload size={20} color="#0284c7" />
          </div>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 13.5, fontWeight: 700, color: '#0f172a' }}>
              Datei öffnen
            </div>
            <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2, lineHeight: 1.35 }}>
              .ldr (MOC / Studio), .f3d, .stl, .glb oder Foto
            </div>
          </div>
        </div>

        <input
          type="file"
          ref={cameraInputRef}
          onChange={handleFileInput}
          accept="image/*"
          capture="environment"
          style={{ display: 'none' }}
        />
        <button
          onClick={() => cameraInputRef.current && cameraInputRef.current.click()}
          style={{ ...cameraBtnStyle, minHeight: isMobile ? 42 : 34 }}
        >
          <Camera size={15} />
          <span>Foto mit Kamera</span>
        </button>
      </div>

      {/* Progress Bar */}
      {isProcessing && (
        <div style={progressBoxStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 5 }}>
            <span style={{ color: '#0284c7', fontWeight: 600 }}>{progress.message || 'Verarbeite...'}</span>
            <span style={{ fontWeight: 700, color: '#0f172a' }}>{Math.round(progress.percent || 0)}%</span>
          </div>
          <div style={progressBarBgStyle}>
            <div style={{ ...progressBarFillStyle, width: `${progress.percent || 0}%` }} />
          </div>
        </div>
      )}

      {/* Scrollable Context-Sensitive Controls */}
      <div style={{ ...controlsScrollStyle, paddingBottom: isMobile ? 28 : 20 }}>
        {/* Case A: Imported LDraw / MOC Viewer Mode */}
        {sourceType === 'ldr' && modelData && (
          <div style={mocCardStyle}>
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.4, color: '#0284c7' }}>
              Geladenes MOC (.ldr)
            </div>
            <div style={{ fontSize: 15, fontWeight: 700, color: '#0f172a', wordBreak: 'break-word' }}>
              {modelData.modelName || modelName}
            </div>
            {modelData.author && (
              <div style={{ fontSize: 11.5, color: '#64748b' }}>von {modelData.author}</div>
            )}

            <div style={mocStatsGridStyle}>
              <div style={mocStatBoxStyle}>
                <div style={mocStatLabelStyle}>Teile</div>
                <div style={mocStatValStyle}>{modelData.totalParts}</div>
              </div>
              <div style={mocStatBoxStyle}>
                <div style={mocStatLabelStyle}>Bauschritte</div>
                <div style={mocStatValStyle}>{modelData.maxSteps || 1}</div>
              </div>
              <div style={mocStatBoxStyle}>
                <div style={mocStatLabelStyle}>Maße (cm)</div>
                <div style={{ ...mocStatValStyle, fontSize: 12.5 }}>{cmW}×{cmD}×{cmH}</div>
              </div>
              <div style={mocStatBoxStyle}>
                <div style={mocStatLabelStyle}>Gewicht</div>
                <div style={mocStatValStyle}>{Number(modelData.totalWeight || 0).toFixed(0)} g</div>
              </div>
            </div>

            <div style={mocPriceRowStyle}>
              <span>GoBricks: <strong>ca. {Number(modelData.estimatedCostGoBricks || 0).toFixed(2)} €</strong></span>
              <span>LEGO: <strong>ca. {Number(modelData.estimatedCostLego || 0).toFixed(2)} €</strong></span>
            </div>

            {modelData.unknownPartsCount > 0 && (
              <div style={{ fontSize: 11, color: '#92400e', backgroundColor: '#fffbeb', border: '1px solid #fcd34d', borderRadius: 6, padding: '6px 8px' }}>
                {modelData.unknownPartsCount} Sonderteile werden vereinfacht als 1×1-Steine dargestellt (Original-ID bleibt in der Teileliste).
              </div>
            )}

            <button onClick={onOpenInstructions} style={primaryActionBtnStyle}>
              <BookOpen size={16} />
              <span>Bauanleitung öffnen</span>
            </button>
          </div>
        )}

        {/* Case B: Empty Hint */}
        {!sourceType && (
          <div style={emptyHintStyle}>
            <div style={{ fontWeight: 700, fontSize: 13, color: '#0f172a', marginBottom: 4 }}>
              So geht&apos;s:
            </div>
            <ul style={{ paddingLeft: 16, margin: 0, fontSize: 12.5, color: '#475569', lineHeight: 1.55, display: 'flex', flexDirection: 'column', gap: 4 }}>
              <li><strong>.ldr / .mpd</strong> öffnen für fertige Bauanleitungen &amp; Teilelisten</li>
              <li><strong>.f3d / .stl / .glb</strong> hochladen für automatische Umwandlung</li>
              <li><strong>Foto</strong> aufnehmen für 3D-Figur oder 2D-Mosaik</li>
            </ul>
          </div>
        )}

        {/* Case C: Auto-Converter (Photo / 3D Mesh / Mosaic) */}
        {(sourceType === 'photo' || sourceType === 'mesh' || sourceType === 'mosaic') && (
          <>
            {/* Show 3D / Mosaic toggle only for image inputs */}
            {(sourceType === 'photo' || sourceType === 'mosaic') && (
              <div style={segmentedControlStyle}>
                <button
                  onClick={() => onModeChange('3d')}
                  style={{
                    ...segmentBtnStyle,
                    backgroundColor: mode === '3d' ? '#ffffff' : 'transparent',
                    color: mode === '3d' ? '#0284c7' : '#64748b',
                    boxShadow: mode === '3d' ? '0 1px 3px rgba(15,23,42,0.1)' : 'none'
                  }}
                >
                  <Box size={14} />
                  <span>3D-Modell</span>
                </button>
                <button
                  onClick={() => onModeChange('mosaic')}
                  style={{
                    ...segmentBtnStyle,
                    backgroundColor: mode === 'mosaic' ? '#ffffff' : 'transparent',
                    color: mode === 'mosaic' ? '#0284c7' : '#64748b',
                    boxShadow: mode === 'mosaic' ? '0 1px 3px rgba(15,23,42,0.1)' : 'none'
                  }}
                >
                  <ImageIcon size={14} />
                  <span>2D-Mosaik</span>
                </button>
              </div>
            )}

            {mode === '3d' ? (
              <>
                {/* Core Control 1: Size */}
                <div style={controlGroupStyle}>
                  <div style={labelRowStyle}>
                    <label style={labelStyle}>Größe</label>
                    <span style={valueBadgeStyle}>{settings.maxStuds} Noppen</span>
                  </div>
                  <div style={segmentedControlStyle}>
                    {SIZE_PRESETS.map((p) => {
                      const active = settings.maxStuds === p.studs;
                      return (
                        <button
                          key={p.studs}
                          onClick={() => onSettingChange('maxStuds', p.studs)}
                          style={{
                            ...segmentBtnStyle,
                            backgroundColor: active ? '#ffffff' : 'transparent',
                            color: active ? '#0284c7' : '#64748b',
                            boxShadow: active ? '0 1px 3px rgba(15,23,42,0.1)' : 'none'
                          }}
                        >
                          {p.label}
                        </button>
                      );
                    })}
                  </div>
                  <input
                    type="range"
                    min="16"
                    max="64"
                    step="4"
                    value={settings.maxStuds}
                    onChange={(e) => onSettingChange('maxStuds', parseInt(e.target.value, 10))}
                    style={rangeInputStyle}
                  />
                </div>

                {/* Core Control 2: Style Preset */}
                <div style={controlGroupStyle}>
                  <label style={labelStyle}>Stil</label>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {STYLE_PRESETS.map((st) => {
                      const active = settings.stylePreset === st.id;
                      return (
                        <button
                          key={st.id}
                          onClick={() => onStylePresetChange && onStylePresetChange(st.id)}
                          style={{
                            ...styleOptionBtnStyle,
                            borderColor: active ? '#0284c7' : '#e2e8f0',
                            backgroundColor: active ? '#f0f9ff' : '#ffffff'
                          }}
                        >
                          <div style={{ fontSize: 12.5, fontWeight: 700, color: active ? '#0369a1' : '#0f172a' }}>{st.label}</div>
                          <div style={{ fontSize: 11, color: '#64748b' }}>{st.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Collapsed Advanced Options */}
                <div style={accordionWrapStyle}>
                  <button
                    onClick={() => setShowAdvanced((v) => !v)}
                    style={accordionHeaderStyle}
                  >
                    {showAdvanced ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                    <span>Erweiterte Optionen</span>
                  </button>

                  {showAdvanced && (
                    <div style={accordionBodyStyle}>
                      {sourceType === 'photo' && photos.length > 0 && (
                        <div style={subSectionStyle}>
                          <div style={labelRowStyle}>
                            <span style={subLabelStyle}>Fotos ({photos.length})</span>
                            <div style={{ display: 'flex', gap: 5 }}>
                              <button onClick={() => addPhotoCameraRef.current?.click()} style={miniActionBtnStyle} title="Foto aufnehmen">
                                <Camera size={12} />
                              </button>
                              <button onClick={() => addPhotoInputRef.current?.click()} style={miniActionBtnStyle} title="Foto hinzufügen">
                                <Plus size={12} /> Foto
                              </button>
                            </div>
                            <input type="file" ref={addPhotoCameraRef} onChange={handleAddPhotoInput} accept="image/*" capture="environment" style={{ display: 'none' }} />
                            <input type="file" ref={addPhotoInputRef} onChange={handleAddPhotoInput} multiple accept=".png,.jpg,.jpeg,.webp" style={{ display: 'none' }} />
                          </div>

                          <div style={thumbStripStyle}>
                            {photos.map((p, idx) => (
                              <div key={p.id} style={thumbItemStyle}>
                                <img src={p.cutoutUrl || p.rawUrl} alt={p.name} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                                <span style={thumbLabelStyle}>{idx === 0 ? 'Front' : (idx === 1 ? 'Rück' : `S${idx - 1}`)}</span>
                                {photos.length > 1 && (
                                  <button onClick={() => onRemovePhoto?.(p.id)} style={thumbRemoveBtnStyle} title="Entfernen">
                                    <X size={10} />
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>

                          <label style={checkboxLabelStyle}>
                            <input type="checkbox" checked={settings.removeBg} onChange={(e) => onSettingChange('removeBg', e.target.checked)} style={{ accentColor: '#0284c7' }} />
                            <span>Hintergrund freistellen</span>
                          </label>

                          {settings.removeBg && (
                            <div>
                              <div style={labelRowStyle}>
                                <span style={subLabelStyle}>Empfindlichkeit</span>
                                <span style={valueBadgeStyle}>{settings.bgTolerance}</span>
                              </div>
                              <input type="range" min="12" max="65" step="2" value={settings.bgTolerance} onChange={(e) => onSettingChange('bgTolerance', parseInt(e.target.value, 10))} style={rangeInputStyle} />
                            </div>
                          )}

                          <div style={segmentedControlStyle}>
                            <button
                              onClick={() => onSettingChange('photoOrientation', 'standing')}
                              style={{ ...segmentBtnStyle, backgroundColor: settings.photoOrientation === 'standing' ? '#ffffff' : 'transparent', color: settings.photoOrientation === 'standing' ? '#0284c7' : '#64748b' }}
                            >
                              Stehend
                            </button>
                            <button
                              onClick={() => onSettingChange('photoOrientation', 'relief')}
                              style={{ ...segmentBtnStyle, backgroundColor: settings.photoOrientation === 'relief' ? '#ffffff' : 'transparent', color: settings.photoOrientation === 'relief' ? '#0284c7' : '#64748b' }}
                            >
                              Relief
                            </button>
                          </div>

                          <div>
                            <div style={labelRowStyle}>
                              <span style={subLabelStyle}>Tiefe</span>
                              <span style={valueBadgeStyle}>{Math.round(settings.depthScale * 100)}%</span>
                            </div>
                            <input type="range" min="0.4" max="1.8" step="0.1" value={settings.depthScale} onChange={(e) => onSettingChange('depthScale', parseFloat(e.target.value))} style={rangeInputStyle} />
                          </div>
                        </div>
                      )}

                      {sourceType === 'mesh' && (
                        <div style={subSectionStyle}>
                          <span style={subLabelStyle}>3D-Ausrichtung (90° drehen)</span>
                          <div style={{ display: 'flex', gap: 6 }}>
                            {['x', 'y', 'z'].map((axis) => (
                              <button key={axis} onClick={() => onRotateMesh?.(axis)} style={rotateBtnStyle}>
                                <RotateCw size={12} />
                                <span>{axis.toUpperCase()}</span>
                              </button>
                            ))}
                          </div>

                          {!hasNativeColors && (
                            <>
                              <span style={subLabelStyle}>Grundfarbe (farbloses STL)</span>
                              <div style={colorGridStyle}>
                                {STL_COLORS.map((c) => (
                                  <button
                                    key={c.id}
                                    title={c.name}
                                    onClick={() => onSettingChange('defaultColorHex', c.hex)}
                                    style={{
                                      width: 21,
                                      height: 21,
                                      borderRadius: 4,
                                      backgroundColor: c.hex,
                                      border: settings.defaultColorHex === c.hex ? '2px solid #0284c7' : '1px solid rgba(15,23,42,0.2)',
                                      cursor: 'pointer'
                                    }}
                                  />
                                ))}
                              </div>
                            </>
                          )}
                        </div>
                      )}

                      <div>
                        <span style={subLabelStyle}>Innenleben</span>
                        <div style={{ ...segmentedControlStyle, marginTop: 4 }}>
                          {[
                            { id: 'hollow', label: 'Hohl' },
                            { id: 'solid', label: 'Massiv' },
                            { id: 'shell', label: 'Schale' }
                          ].map((item) => (
                            <button
                              key={item.id}
                              onClick={() => onSettingChange('infillMode', item.id)}
                              style={{
                                ...segmentBtnStyle,
                                backgroundColor: settings.infillMode === item.id ? '#ffffff' : 'transparent',
                                color: settings.infillMode === item.id ? '#0284c7' : '#64748b'
                              }}
                            >
                              {item.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <label style={checkboxLabelStyle}>
                          <input type="checkbox" checked={settings.useSlopes} onChange={(e) => onSettingChange('useSlopes', e.target.checked)} style={{ accentColor: '#0284c7' }} />
                          <span>45°-Schrägen verwenden</span>
                        </label>
                        <label style={checkboxLabelStyle}>
                          <input type="checkbox" checked={settings.useCheeseSlopes} onChange={(e) => onSettingChange('useCheeseSlopes', e.target.checked)} style={{ accentColor: '#0284c7' }} />
                          <span>30°-Mini-Schrägen (Cheese)</span>
                        </label>
                        <label style={checkboxLabelStyle}>
                          <input type="checkbox" checked={settings.useTiles} onChange={(e) => onSettingChange('useTiles', e.target.checked)} style={{ accentColor: '#0284c7' }} />
                          <span>Glatte Fliesen oben</span>
                        </label>
                        <label style={checkboxLabelStyle}>
                          <input type="checkbox" checked={settings.showSupports} onChange={(e) => onSettingChange('showSupports', e.target.checked)} style={{ accentColor: '#0284c7' }} />
                          <span>Insel-Stützen anzeigen</span>
                        </label>
                        <label style={checkboxLabelStyle}>
                          <input type="checkbox" checked={settings.addBaseplate} onChange={(e) => onSettingChange('addBaseplate', e.target.checked)} style={{ accentColor: '#0284c7' }} />
                          <span>Display-Sockel untersetzen</span>
                        </label>
                        <label style={checkboxLabelStyle}>
                          <input type="checkbox" checked={settings.allowExoticColors} onChange={(e) => onSettingChange('allowExoticColors', e.target.checked)} style={{ accentColor: '#0284c7' }} />
                          <span>Seltene Farben erlauben</span>
                        </label>
                      </div>
                    </div>
                  )}
                </div>
              </>
            ) : (
              /* Mosaic Controls */
              <>
                <div style={controlGroupStyle}>
                  <label style={labelStyle}>Grundplatte</label>
                  <select
                    value={settings.mosaicPreset}
                    onChange={(e) => {
                      const id = e.target.value;
                      onSettingChange('mosaicPreset', id);
                      const found = BASEPLATE_PRESETS.find((p) => p.id === id);
                      if (found && found.width) {
                        onSettingChange('mosaicWidth', found.width);
                        onSettingChange('mosaicHeight', found.depth);
                      }
                    }}
                    style={selectStyle}
                  >
                    {BASEPLATE_PRESETS.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                </div>

                {settings.mosaicPreset === 'custom' && (
                  <div style={{ display: 'flex', gap: 8 }}>
                    <div style={{ flex: 1 }}>
                      <span style={subLabelStyle}>Breite</span>
                      <input type="number" min="8" max="96" value={settings.mosaicWidth} onChange={(e) => onSettingChange('mosaicWidth', Math.max(8, Math.min(96, parseInt(e.target.value, 10) || 16)))} style={{ ...selectStyle, marginTop: 4 }} />
                    </div>
                    <div style={{ flex: 1 }}>
                      <span style={subLabelStyle}>Höhe</span>
                      <input type="number" min="8" max="96" value={settings.mosaicHeight} onChange={(e) => onSettingChange('mosaicHeight', Math.max(8, Math.min(96, parseInt(e.target.value, 10) || 16)))} style={{ ...selectStyle, marginTop: 4 }} />
                    </div>
                  </div>
                )}

                <div style={controlGroupStyle}>
                  <label style={labelStyle}>Steintyp</label>
                  <select value={settings.mosaicPartType} onChange={(e) => onSettingChange('mosaicPartType', e.target.value)} style={selectStyle}>
                    <option value="ROUND_PLATE_1x1">1×1 Runde Plates (LEGO Art)</option>
                    <option value="ROUND_TILE_1x1">1×1 Runde Fliesen (Glatt)</option>
                    <option value="PLATE_1x1">1×1 Eckige Plates</option>
                    <option value="TILE_1x1">1×1 Eckige Fliesen</option>
                  </select>
                </div>

                <label style={checkboxLabelStyle}>
                  <input type="checkbox" checked={settings.useDithering} onChange={(e) => onSettingChange('useDithering', e.target.checked)} style={{ accentColor: '#0284c7' }} />
                  <span>Weiche Farbübergänge (Dithering)</span>
                </label>
              </>
            )}

            {/* Update Model Button */}
            <button
              onClick={onRegenerate}
              disabled={isProcessing || !hasSource}
              style={{
                ...primaryActionBtnStyle,
                backgroundColor: isDirty ? '#d97706' : '#0284c7',
                borderColor: isDirty ? '#d97706' : '#0284c7',
                opacity: isProcessing || !hasSource ? 0.6 : 1,
                cursor: isProcessing || !hasSource ? 'not-allowed' : 'pointer'
              }}
            >
              <RefreshCw size={15} />
              <span>{isDirty ? 'Änderungen übernehmen' : 'Modell aktualisieren'}</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}

const panelContainerStyle = {
  height: '100%',
  backgroundColor: '#ffffff',
  display: 'flex',
  flexDirection: 'column',
  zIndex: 10,
  flexShrink: 0
};

const dropZoneStyle = {
  padding: '16px 12px',
  border: '2px dashed #cbd5e1',
  borderRadius: 12,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 8,
  cursor: 'pointer',
  transition: 'all 0.15s ease'
};

const uploadIconStyle = {
  width: 40,
  height: 40,
  borderRadius: 10,
  backgroundColor: '#e0f2fe',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center'
};

const cameraBtnStyle = {
  width: '100%',
  marginTop: 8,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 7,
  padding: '7px 12px',
  backgroundColor: '#f8fafc',
  border: '1px solid #cbd5e1',
  borderRadius: 8,
  color: '#334155',
  fontSize: 12.5,
  fontWeight: 600,
  cursor: 'pointer'
};

const progressBoxStyle = {
  margin: '0 14px 10px',
  padding: 10,
  backgroundColor: '#f0f9ff',
  borderRadius: 8,
  border: '1px solid #bae6fd'
};

const progressBarBgStyle = {
  height: 6,
  backgroundColor: '#e2e8f0',
  borderRadius: 3,
  overflow: 'hidden'
};

const progressBarFillStyle = {
  height: '100%',
  backgroundColor: '#0284c7',
  transition: 'width 0.2s ease'
};

const controlsScrollStyle = {
  flex: 1,
  overflowY: 'auto',
  padding: '4px 14px 20px',
  display: 'flex',
  flexDirection: 'column',
  gap: 14
};

const mocCardStyle = {
  backgroundColor: '#f8fafc',
  border: '1px solid #e2e8f0',
  borderRadius: 12,
  padding: 14,
  display: 'flex',
  flexDirection: 'column',
  gap: 10
};

const mocStatsGridStyle = {
  display: 'grid',
  gridTemplateColumns: '1fr 1fr',
  gap: 8
};

const mocStatBoxStyle = {
  backgroundColor: '#ffffff',
  border: '1px solid #e2e8f0',
  borderRadius: 8,
  padding: '8px 10px'
};

const mocStatLabelStyle = {
  fontSize: 10.5,
  color: '#64748b',
  fontWeight: 600
};

const mocStatValStyle = {
  fontSize: 15,
  fontWeight: 700,
  color: '#0f172a',
  marginTop: 1
};

const mocPriceRowStyle = {
  display: 'flex',
  flexDirection: 'column',
  gap: 2,
  fontSize: 12,
  color: '#334155',
  paddingTop: 2
};

const emptyHintStyle = {
  backgroundColor: '#f8fafc',
  border: '1px solid #e2e8f0',
  borderRadius: 12,
  padding: 14
};

const controlGroupStyle = {
  display: 'flex',
  flexDirection: 'column',
  gap: 6
};

const labelRowStyle = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 6
};

const labelStyle = {
  fontSize: 12.5,
  fontWeight: 700,
  color: '#0f172a'
};

const subLabelStyle = {
  fontSize: 11.5,
  fontWeight: 600,
  color: '#475569'
};

const valueBadgeStyle = {
  fontSize: 11.5,
  fontWeight: 700,
  color: '#0284c7'
};

const segmentedControlStyle = {
  display: 'flex',
  backgroundColor: '#f1f5f9',
  border: '1px solid #e2e8f0',
  borderRadius: 8,
  padding: 3,
  gap: 3
};

const segmentBtnStyle = {
  flex: 1,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 5,
  padding: '6px 0',
  border: 'none',
  borderRadius: 6,
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer'
};

const rangeInputStyle = {
  width: '100%',
  accentColor: '#0284c7',
  cursor: 'pointer'
};

const styleOptionBtnStyle = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-start',
  gap: 1,
  padding: '8px 10px',
  border: '1.5px solid #e2e8f0',
  borderRadius: 9,
  cursor: 'pointer',
  textAlign: 'left'
};

const accordionWrapStyle = {
  border: '1px solid #e2e8f0',
  borderRadius: 10,
  backgroundColor: '#f8fafc',
  overflow: 'hidden'
};

const accordionHeaderStyle = {
  width: '100%',
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  padding: '9px 10px',
  background: 'none',
  border: 'none',
  color: '#334155',
  fontSize: 12.5,
  fontWeight: 600,
  cursor: 'pointer'
};

const accordionBodyStyle = {
  padding: '4px 10px 12px',
  borderTop: '1px solid #e2e8f0',
  display: 'flex',
  flexDirection: 'column',
  gap: 12
};

const subSectionStyle = {
  paddingTop: 8,
  display: 'flex',
  flexDirection: 'column',
  gap: 8
};

const checkboxLabelStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  fontSize: 12.5,
  color: '#334155',
  cursor: 'pointer'
};

const selectStyle = {
  width: '100%',
  padding: '8px 10px',
  backgroundColor: '#f8fafc',
  border: '1px solid #cbd5e1',
  borderRadius: 7,
  color: '#0f172a',
  fontSize: 12.5
};

const primaryActionBtnStyle = {
  width: '100%',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 7,
  padding: '10px 14px',
  backgroundColor: '#0284c7',
  border: '1px solid #0284c7',
  borderRadius: 9,
  color: '#ffffff',
  fontSize: 13,
  fontWeight: 700,
  cursor: 'pointer',
  boxShadow: '0 2px 8px rgba(2, 132, 199, 0.2)'
};

const thumbStripStyle = {
  display: 'flex',
  gap: 6,
  flexWrap: 'wrap'
};

const thumbItemStyle = {
  position: 'relative',
  width: 54,
  height: 54,
  borderRadius: 6,
  overflow: 'hidden',
  backgroundColor: '#e2e8f0',
  border: '1px solid #cbd5e1'
};

const thumbLabelStyle = {
  position: 'absolute',
  bottom: 0,
  left: 0,
  right: 0,
  backgroundColor: 'rgba(15, 23, 42, 0.72)',
  color: '#ffffff',
  fontSize: 9,
  fontWeight: 700,
  textAlign: 'center',
  padding: '1px 0'
};

const thumbRemoveBtnStyle = {
  position: 'absolute',
  top: 2,
  right: 2,
  width: 15,
  height: 15,
  borderRadius: '50%',
  border: 'none',
  backgroundColor: '#ef4444',
  color: '#fff',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  cursor: 'pointer',
  padding: 0
};

const miniActionBtnStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: 3,
  padding: '2px 7px',
  backgroundColor: '#ffffff',
  border: '1px solid #cbd5e1',
  borderRadius: 4,
  color: '#0284c7',
  fontSize: 11,
  fontWeight: 600,
  cursor: 'pointer'
};

const rotateBtnStyle = {
  flex: 1,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 4,
  padding: '6px 0',
  backgroundColor: '#ffffff',
  border: '1px solid #cbd5e1',
  borderRadius: 6,
  color: '#334155',
  fontSize: 11.5,
  fontWeight: 600,
  cursor: 'pointer'
};

const colorGridStyle = {
  display: 'grid',
  gridTemplateColumns: 'repeat(6, 1fr)',
  gap: 5
};
