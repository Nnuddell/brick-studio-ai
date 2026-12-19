import React, { useRef, useState } from 'react';
import { Upload, Image as ImageIcon, Box, RefreshCw, Plus, X, RotateCw, Camera } from 'lucide-react';
import { BASEPLATE_PRESETS } from '../core/constants.js';
import { getStandardColors } from '../core/palette.js';

const STL_COLORS = getStandardColors().slice(0, 18);

export default function ControlPanel({
  mode,
  onModeChange,
  settings,
  onSettingChange,
  onFilesUpload,
  sourceType, // null | 'photo' | 'mesh' | 'mosaic'
  hasNativeColors = true,
  photos = [], // [{ id, name, rawUrl, cutoutUrl }]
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

  const handleFileInput = (e) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    if (files.length > 0) {
      onFilesUpload(files);
    }
    e.target.value = ''; // Allow re-selecting the exact same file
  };

  const handleAddPhotoInput = (e) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    if (files.length > 0 && onAddMorePhotos) {
      onAddMorePhotos(files);
    }
    e.target.value = '';
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    if (!isDragOver) setIsDragOver(true);
  };

  const handleDragLeave = (e) => {
    if (!e.currentTarget.contains(e.relatedTarget)) {
      setIsDragOver(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragOver(false);
    const files = e.dataTransfer?.files ? Array.from(e.dataTransfer.files) : [];
    if (files.length > 0) {
      onFilesUpload(files);
    }
  };

  return (
    <div style={{ ...panelContainerStyle, width: isMobile ? '100%' : 318, borderRight: isMobile ? 'none' : '1px solid #334155' }}>
      {/* 1. Mode Switcher */}
      <div style={modeTabContainerStyle}>
        <button
          onClick={() => onModeChange('3d')}
          style={{
            ...modeBtnStyle,
            minHeight: isMobile ? 42 : undefined,
            backgroundColor: mode === '3d' ? '#0284c7' : 'transparent',
            color: mode === '3d' ? '#ffffff' : '#94a3b8'
          }}
        >
          <Box size={16} />
          <span>3D-Modell</span>
        </button>
        <button
          onClick={() => onModeChange('mosaic')}
          style={{
            ...modeBtnStyle,
            minHeight: isMobile ? 42 : undefined,
            backgroundColor: mode === 'mosaic' ? '#0284c7' : 'transparent',
            color: mode === 'mosaic' ? '#ffffff' : '#94a3b8'
          }}
        >
          <ImageIcon size={16} />
          <span>2D-Mosaik</span>
        </button>
      </div>

      {/* Direct Rear Camera Capture Button */}
      <div style={{ padding: '10px 14px 0' }}>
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
          style={{ ...cameraBtnStyle, minHeight: isMobile ? 44 : 36 }}
        >
          <Camera size={17} />
          <span>Foto mit Kamera aufnehmen</span>
        </button>
      </div>

      {/* 2. Real Drag & Drop Upload Zone */}
      <div
        onClick={() => fileInputRef.current && fileInputRef.current.click()}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        style={{
          ...dropZoneStyle,
          margin: '10px 14px 12px',
          borderColor: isDragOver ? '#38bdf8' : '#475569',
          backgroundColor: isDragOver ? 'rgba(56, 189, 248, 0.12)' : '#0f172a'
        }}
      >
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileInput}
          multiple={mode === '3d'}
          accept={isMobile ? (mode === 'mosaic' ? 'image/*' : undefined) : (mode === '3d' ? '.stl,.obj,.gltf,.glb,.f3d,.png,.jpg,.jpeg,.webp' : '.png,.jpg,.jpeg,.webp')}
          style={{ display: 'none' }}
        />
        <Upload size={26} color="#38bdf8" />
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: '#f8fafc' }}>
            {mode === '3d' ? 'Foto(s) oder 3D-Datei' : 'Foto / Bild für Mosaik'}
          </div>
          <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>
            {mode === '3d' ? 'Klicken oder hierher ziehen (STL, OBJ, GLB, F3D, Foto)' : 'Klicken oder hierher ziehen (PNG, JPG, WEBP)'}
          </div>
        </div>
      </div>

      {/* Progress Bar */}
      {isProcessing && (
        <div style={progressBoxStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
            <span style={{ color: '#38bdf8' }}>{progress.message || 'Verarbeite...'}</span>
            <span style={{ fontWeight: 600 }}>{Math.round(progress.percent || 0)}%</span>
          </div>
          <div style={progressBarBgStyle}>
            <div style={{ ...progressBarFillStyle, width: `${progress.percent || 0}%` }} />
          </div>
        </div>
      )}

      {/* 3. Scrollable Settings Area */}
      <div style={{ ...controlsScrollStyle, paddingBottom: isMobile ? 28 : 20 }}>
        {mode === '3d' ? (
          <>
            {/* Uploaded Photos Strip & Photo Options */}
            {sourceType === 'photo' && photos.length > 0 && (
              <div style={sectionCardStyle}>
                <div style={labelRowStyle}>
                  <span style={labelStyle}>Fotos ({photos.length})</span>
                  <div style={{ display: 'flex', gap: 5 }}>
                    <button
                      onClick={() => addPhotoCameraRef.current && addPhotoCameraRef.current.click()}
                      style={miniActionBtnStyle}
                      title="Zusatzfoto mit Kamera aufnehmen (Rückseite / Seite)"
                    >
                      <Camera size={12} />
                    </button>
                    <button
                      onClick={() => addPhotoInputRef.current && addPhotoInputRef.current.click()}
                      style={miniActionBtnStyle}
                      title="Rückseite oder Seitenansicht aus Galerie hinzufügen"
                    >
                      <Plus size={12} /> Foto
                    </button>
                  </div>
                  <input
                    type="file"
                    ref={addPhotoCameraRef}
                    onChange={handleAddPhotoInput}
                    accept="image/*"
                    capture="environment"
                    style={{ display: 'none' }}
                  />
                  <input
                    type="file"
                    ref={addPhotoInputRef}
                    onChange={handleAddPhotoInput}
                    multiple
                    accept=".png,.jpg,.jpeg,.webp"
                    style={{ display: 'none' }}
                  />
                </div>

                <div style={thumbStripStyle}>
                  {photos.map((p, idx) => (
                    <div key={p.id} style={thumbItemStyle}>
                      <img
                        src={p.cutoutUrl || p.rawUrl}
                        alt={p.name}
                        style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                      />
                      <span style={thumbLabelStyle}>
                        {idx === 0 ? 'Front' : (idx === 1 ? 'Rück' : `S${idx - 1}`)}
                      </span>
                      {photos.length > 1 && (
                        <button
                          onClick={() => onRemovePhoto && onRemovePhoto(p.id)}
                          style={thumbRemoveBtnStyle}
                          title="Foto entfernen"
                        >
                          <X size={10} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                <label style={checkboxLabelStyle}>
                  <input
                    type="checkbox"
                    checked={settings.removeBg}
                    onChange={(e) => onSettingChange('removeBg', e.target.checked)}
                    style={{ accentColor: '#38bdf8' }}
                  />
                  <span>Hintergrund automatisch freistellen</span>
                </label>

                {settings.removeBg && (
                  <div>
                    <div style={labelRowStyle}>
                      <span style={subLabelStyle}>Freistell-Empfindlichkeit</span>
                      <span style={valueBadgeStyle}>{settings.bgTolerance}</span>
                    </div>
                    <input
                      type="range"
                      min="12"
                      max="65"
                      step="2"
                      value={settings.bgTolerance}
                      onChange={(e) => onSettingChange('bgTolerance', parseInt(e.target.value, 10))}
                      style={rangeInputStyle}
                    />
                  </div>
                )}

                <div>
                  <span style={subLabelStyle}>3D-Form</span>
                  <div style={{ ...segmentedControlStyle, marginTop: 4 }}>
                    <button
                      onClick={() => onSettingChange('photoOrientation', 'standing')}
                      style={{
                        ...segmentBtnStyle,
                        backgroundColor: settings.photoOrientation === 'standing' ? '#0284c7' : 'transparent',
                        color: settings.photoOrientation === 'standing' ? '#fff' : '#94a3b8'
                      }}
                    >
                      Stehend (3D)
                    </button>
                    <button
                      onClick={() => onSettingChange('photoOrientation', 'relief')}
                      style={{
                        ...segmentBtnStyle,
                        backgroundColor: settings.photoOrientation === 'relief' ? '#0284c7' : 'transparent',
                        color: settings.photoOrientation === 'relief' ? '#fff' : '#94a3b8'
                      }}
                    >
                      Wandrelief (2.5D)
                    </button>
                  </div>
                </div>

                <div>
                  <div style={labelRowStyle}>
                    <span style={subLabelStyle}>Tiefe / Plastizität</span>
                    <span style={valueBadgeStyle}>{Math.round(settings.depthScale * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min="0.4"
                    max="1.8"
                    step="0.1"
                    value={settings.depthScale}
                    onChange={(e) => onSettingChange('depthScale', parseFloat(e.target.value))}
                    style={rangeInputStyle}
                  />
                </div>
              </div>
            )}

            {/* 3D Mesh Controls (Rotate + STL Color Picker) */}
            {sourceType === 'mesh' && (
              <div style={sectionCardStyle}>
                <span style={labelStyle}>3D-Ausrichtung (90° drehen)</span>
                <div style={{ display: 'flex', gap: 6 }}>
                  {['x', 'y', 'z'].map((axis) => (
                    <button
                      key={axis}
                      onClick={() => onRotateMesh && onRotateMesh(axis)}
                      style={rotateBtnStyle}
                    >
                      <RotateCw size={12} />
                      <span>{axis.toUpperCase()} 90°</span>
                    </button>
                  ))}
                </div>

                {!hasNativeColors && (
                  <>
                    <span style={{ ...labelStyle, marginTop: 4 }}>Grundfarbe (farbloses STL)</span>
                    <div style={colorGridStyle}>
                      {STL_COLORS.map((c) => (
                        <button
                          key={c.id}
                          title={c.name}
                          onClick={() => onSettingChange('defaultColorHex', c.hex)}
                          style={{
                            width: 22,
                            height: 22,
                            borderRadius: 4,
                            backgroundColor: c.hex,
                            border: settings.defaultColorHex === c.hex ? '2px solid #38bdf8' : '1px solid rgba(255,255,255,0.2)',
                            cursor: 'pointer'
                          }}
                        />
                      ))}
                    </div>

                    <span style={subLabelStyle}>Farbschema</span>
                    <div style={segmentedControlStyle}>
                      {[
                        { id: 'solid', label: 'Einfarbig' },
                        { id: 'height-gradient', label: 'Verlauf' },
                        { id: 'two-tone', label: 'Zweifarbig' }
                      ].map((s) => (
                        <button
                          key={s.id}
                          onClick={() => onSettingChange('colorScheme', s.id)}
                          style={{
                            ...segmentBtnStyle,
                            backgroundColor: settings.colorScheme === s.id ? '#0284c7' : 'transparent',
                            color: settings.colorScheme === s.id ? '#fff' : '#94a3b8'
                          }}
                        >
                          {s.label}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Stud Resolution */}
            <div style={controlGroupStyle}>
              <div style={labelRowStyle}>
                <label style={labelStyle}>Modellgröße (Noppen)</label>
                <span style={valueBadgeStyle}>{settings.maxStuds} Studs</span>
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

            {/* Infill Mode */}
            <div style={controlGroupStyle}>
              <label style={labelStyle}>Innenleben (Infill)</label>
              <div style={segmentedControlStyle}>
                {[
                  { id: 'hollow', label: 'Hohlkörper' },
                  { id: 'solid', label: 'Massiv' },
                  { id: 'shell', label: 'Schale' }
                ].map((item) => (
                  <button
                    key={item.id}
                    onClick={() => onSettingChange('infillMode', item.id)}
                    style={{
                      ...segmentBtnStyle,
                      backgroundColor: settings.infillMode === item.id ? '#0284c7' : 'transparent',
                      color: settings.infillMode === item.id ? '#ffffff' : '#94a3b8'
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Bricks vs Plates Ratio */}
            <div style={controlGroupStyle}>
              <div style={labelRowStyle}>
                <label style={labelStyle}>Höhenraster</label>
                <span style={valueBadgeStyle}>
                  {settings.brickRatio > 0.7 ? 'Schnell (Bricks)' : (settings.brickRatio < 0.3 ? 'Detail (Plates)' : 'Hybrid')}
                </span>
              </div>
              <input
                type="range"
                min="0.0"
                max="1.0"
                step="0.1"
                value={settings.brickRatio}
                onChange={(e) => onSettingChange('brickRatio', parseFloat(e.target.value))}
                style={rangeInputStyle}
              />
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: '#64748b' }}>
                <span>Nur Plates</span>
                <span>Hybrid</span>
                <span>Max. Bricks</span>
              </div>
            </div>

            {/* Feature Toggles */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
              <label style={checkboxLabelStyle}>
                <input
                  type="checkbox"
                  checked={settings.useSlopes}
                  onChange={(e) => onSettingChange('useSlopes', e.target.checked)}
                  style={{ accentColor: '#38bdf8' }}
                />
                <span>Schrägen (45° & 30° Slopes)</span>
              </label>

              <label style={checkboxLabelStyle}>
                <input
                  type="checkbox"
                  checked={settings.useTiles}
                  onChange={(e) => onSettingChange('useTiles', e.target.checked)}
                  style={{ accentColor: '#38bdf8' }}
                />
                <span>Glatte Fliesen oben (Tiles)</span>
              </label>

              <label style={checkboxLabelStyle}>
                <input
                  type="checkbox"
                  checked={settings.showSupports}
                  onChange={(e) => onSettingChange('showSupports', e.target.checked)}
                  style={{ accentColor: '#38bdf8' }}
                />
                <span>Überhang-Stützen anzeigen</span>
              </label>

              <label style={checkboxLabelStyle}>
                <input
                  type="checkbox"
                  checked={settings.addBaseplate}
                  onChange={(e) => onSettingChange('addBaseplate', e.target.checked)}
                  style={{ accentColor: '#38bdf8' }}
                />
                <span>Display-Sockel untersetzen</span>
              </label>

              <label style={checkboxLabelStyle}>
                <input
                  type="checkbox"
                  checked={settings.allowExoticColors}
                  onChange={(e) => onSettingChange('allowExoticColors', e.target.checked)}
                  style={{ accentColor: '#38bdf8' }}
                />
                <span>Erweiterte/Seltene Farben</span>
              </label>
            </div>
          </>
        ) : (
          <>
            {/* Mosaic Preset */}
            <div style={controlGroupStyle}>
              <label style={labelStyle}>Grundplatten-Raster</label>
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
                  <span style={subLabelStyle}>Breite (Studs)</span>
                  <input
                    type="number"
                    min="8"
                    max="96"
                    value={settings.mosaicWidth}
                    onChange={(e) => onSettingChange('mosaicWidth', Math.max(8, Math.min(96, parseInt(e.target.value, 10) || 16)))}
                    style={{ ...selectStyle, marginTop: 4 }}
                  />
                </div>
                <div style={{ flex: 1 }}>
                  <span style={subLabelStyle}>Höhe (Studs)</span>
                  <input
                    type="number"
                    min="8"
                    max="96"
                    value={settings.mosaicHeight}
                    onChange={(e) => onSettingChange('mosaicHeight', Math.max(8, Math.min(96, parseInt(e.target.value, 10) || 16)))}
                    style={{ ...selectStyle, marginTop: 4 }}
                  />
                </div>
              </div>
            )}

            {/* Aspect Ratio Handling */}
            <div style={controlGroupStyle}>
              <label style={labelStyle}>Seitenverhältnis</label>
              <div style={segmentedControlStyle}>
                <button
                  onClick={() => onSettingChange('mosaicAspectMode', 'cover')}
                  style={{
                    ...segmentBtnStyle,
                    backgroundColor: settings.mosaicAspectMode === 'cover' ? '#0284c7' : 'transparent',
                    color: settings.mosaicAspectMode === 'cover' ? '#fff' : '#94a3b8'
                  }}
                >
                  Zuschneiden
                </button>
                <button
                  onClick={() => onSettingChange('mosaicAspectMode', 'fit')}
                  style={{
                    ...segmentBtnStyle,
                    backgroundColor: settings.mosaicAspectMode === 'fit' ? '#0284c7' : 'transparent',
                    color: settings.mosaicAspectMode === 'fit' ? '#fff' : '#94a3b8'
                  }}
                >
                  Proportion behalten
                </button>
              </div>
            </div>

            {/* Mosaic Part Type */}
            <div style={controlGroupStyle}>
              <label style={labelStyle}>Mosaik-Steinart</label>
              <select
                value={settings.mosaicPartType}
                onChange={(e) => onSettingChange('mosaicPartType', e.target.value)}
                style={selectStyle}
              >
                <option value="ROUND_PLATE_1x1">1x1 Round Plates (LEGO Art Stil)</option>
                <option value="ROUND_TILE_1x1">1x1 Round Tiles (Glatt)</option>
                <option value="PLATE_1x1">1x1 Square Plates (Eckige Noppen)</option>
                <option value="TILE_1x1">1x1 Square Tiles (Glatte Fliesen)</option>
              </select>
            </div>

            {/* Toggles */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
              <label style={checkboxLabelStyle}>
                <input
                  type="checkbox"
                  checked={settings.useDithering}
                  onChange={(e) => onSettingChange('useDithering', e.target.checked)}
                  style={{ accentColor: '#38bdf8' }}
                />
                <span>Floyd-Steinberg Farbdithering</span>
              </label>

              <label style={checkboxLabelStyle}>
                <input
                  type="checkbox"
                  checked={settings.allowExoticColors}
                  onChange={(e) => onSettingChange('allowExoticColors', e.target.checked)}
                  style={{ accentColor: '#38bdf8' }}
                />
                <span>Erweiterte/Seltene Farben</span>
              </label>
            </div>
          </>
        )}

        {/* Regenerate Button */}
        <button
          onClick={onRegenerate}
          disabled={isProcessing || !hasSource}
          style={{
            ...regenerateBtnStyle,
            backgroundColor: !hasSource ? '#334155' : (isDirty ? '#d97706' : '#0284c7'),
            opacity: isProcessing || !hasSource ? 0.65 : 1,
            cursor: isProcessing || !hasSource ? 'not-allowed' : 'pointer',
            boxShadow: isDirty && hasSource ? '0 0 14px rgba(245, 158, 11, 0.55)' : '0 4px 12px rgba(2, 132, 199, 0.3)'
          }}
        >
          <RefreshCw size={16} />
          <span>{isDirty && hasSource ? 'Änderungen anwenden' : 'Neu berechnen'}</span>
        </button>
      </div>
    </div>
  );
}

const panelContainerStyle = {
  width: 318,
  height: '100%',
  backgroundColor: '#1e293b',
  borderRight: '1px solid #334155',
  display: 'flex',
  flexDirection: 'column',
  zIndex: 10,
  flexShrink: 0
};

const cameraBtnStyle = {
  width: '100%',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 8,
  padding: '8px 12px',
  backgroundColor: '#0284c7',
  border: '1px solid #38bdf8',
  borderRadius: 8,
  color: '#ffffff',
  fontSize: 13,
  fontWeight: 600,
  cursor: 'pointer'
};

const modeTabContainerStyle = {
  display: 'flex',
  padding: 10,
  backgroundColor: '#0f172a',
  borderBottom: '1px solid #334155',
  gap: 6
};

const modeBtnStyle = {
  flex: 1,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 6,
  padding: '8px 0',
  border: 'none',
  borderRadius: 6,
  fontSize: 13,
  fontWeight: 600,
  cursor: 'pointer'
};

const dropZoneStyle = {
  margin: '12px 14px',
  padding: '14px 12px',
  border: '2px dashed #475569',
  borderRadius: 10,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 6,
  cursor: 'pointer',
  transition: 'all 0.15s ease'
};

const progressBoxStyle = {
  margin: '0 14px 10px',
  padding: 10,
  backgroundColor: '#0f172a',
  borderRadius: 6,
  border: '1px solid #334155'
};

const progressBarBgStyle = {
  height: 6,
  backgroundColor: '#334155',
  borderRadius: 3,
  overflow: 'hidden'
};

const progressBarFillStyle = {
  height: '100%',
  backgroundColor: '#38bdf8',
  transition: 'width 0.25s ease'
};

const controlsScrollStyle = {
  flex: 1,
  overflowY: 'auto',
  padding: '0 14px 20px',
  display: 'flex',
  flexDirection: 'column',
  gap: 14
};

const sectionCardStyle = {
  backgroundColor: '#0f172a',
  border: '1px solid #334155',
  borderRadius: 8,
  padding: 10,
  display: 'flex',
  flexDirection: 'column',
  gap: 10
};

const thumbStripStyle = {
  display: 'flex',
  gap: 6,
  flexWrap: 'wrap'
};

const thumbItemStyle = {
  position: 'relative',
  width: 58,
  height: 58,
  borderRadius: 6,
  overflow: 'hidden',
  backgroundColor: '#1e293b',
  backgroundImage: 'linear-gradient(45deg, #334155 25%, transparent 25%), linear-gradient(-45deg, #334155 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #334155 75%), linear-gradient(-45deg, transparent 75%, #334155 75%)',
  backgroundSize: '10px 10px',
  backgroundPosition: '0 0, 0 5px, 5px -5px, -5px 0',
  border: '1px solid #475569'
};

const thumbLabelStyle = {
  position: 'absolute',
  bottom: 0,
  left: 0,
  right: 0,
  backgroundColor: 'rgba(15, 23, 42, 0.85)',
  color: '#e2e8f0',
  fontSize: 9,
  fontWeight: 700,
  textAlign: 'center',
  padding: '1px 0'
};

const thumbRemoveBtnStyle = {
  position: 'absolute',
  top: 2,
  right: 2,
  width: 16,
  height: 16,
  borderRadius: '50%',
  border: 'none',
  backgroundColor: 'rgba(239, 68, 68, 0.9)',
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
  backgroundColor: '#1e293b',
  border: '1px solid #334155',
  borderRadius: 4,
  color: '#38bdf8',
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
  backgroundColor: '#1e293b',
  border: '1px solid #334155',
  borderRadius: 6,
  color: '#e2e8f0',
  fontSize: 11,
  fontWeight: 600,
  cursor: 'pointer'
};

const colorGridStyle = {
  display: 'grid',
  gridTemplateColumns: 'repeat(9, 1fr)',
  gap: 4
};

const controlGroupStyle = {
  display: 'flex',
  flexDirection: 'column',
  gap: 6
};

const labelRowStyle = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center'
};

const labelStyle = {
  fontSize: 12,
  fontWeight: 600,
  color: '#cbd5e1'
};

const subLabelStyle = {
  fontSize: 11,
  fontWeight: 500,
  color: '#94a3b8'
};

const valueBadgeStyle = {
  fontSize: 11,
  fontWeight: 700,
  color: '#38bdf8',
  backgroundColor: 'rgba(56, 189, 248, 0.1)',
  padding: '2px 6px',
  borderRadius: 4
};

const rangeInputStyle = {
  width: '100%',
  accentColor: '#38bdf8',
  cursor: 'pointer'
};

const segmentedControlStyle = {
  display: 'flex',
  backgroundColor: '#0f172a',
  border: '1px solid #334155',
  borderRadius: 6,
  padding: 2,
  gap: 2
};

const segmentBtnStyle = {
  flex: 1,
  padding: '6px 2px',
  border: 'none',
  borderRadius: 4,
  fontSize: 11,
  fontWeight: 600,
  cursor: 'pointer'
};

const checkboxLabelStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  fontSize: 12,
  color: '#cbd5e1',
  cursor: 'pointer'
};

const selectStyle = {
  width: '100%',
  padding: '8px 10px',
  backgroundColor: '#0f172a',
  border: '1px solid #334155',
  borderRadius: 6,
  color: '#f8fafc',
  fontSize: 12,
  outline: 'none'
};

const regenerateBtnStyle = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 8,
  padding: 11,
  border: 'none',
  borderRadius: 8,
  color: '#ffffff',
  fontSize: 13,
  fontWeight: 700,
  marginTop: 6
};
