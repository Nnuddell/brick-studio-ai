import React, { useState, useRef, useCallback } from 'react';
import * as THREE from 'three';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Settings, Box, BookOpen, ListOrdered, X, AlertCircle, CheckCircle2, Info, Smartphone, Sliders } from 'lucide-react';

import ControlPanel from './components/ControlPanel.jsx';
import Canvas3D from './components/Canvas3D.jsx';
import StepByStepGuide from './components/StepByStepGuide.jsx';
import SelectionToolbar from './components/SelectionToolbar.jsx';
import CostWeightBadge from './components/CostWeightBadge.jsx';
import PartsTable from './components/PartsTable.jsx';
import ExportBar from './components/ExportBar.jsx';
import SettingsModal from './components/SettingsModal.jsx';
import MobileConnectModal from './components/MobileConnectModal.jsx';
import { useIsMobile } from './hooks/useIsMobile.js';

import { removeBackground } from './core/bgRemoval.js';
import { convertPhotoTo3D } from './core/photoTo3D.js';
import { voxelizeMesh } from './core/voxelizer.js';
import { applyInfill } from './core/infill.js';
import { generateSupports } from './core/supports.js';
import { analyzeStabilityAndBase, applyDisplayBaseplate } from './core/stability.js';
import { solveBrickLayout } from './core/solver.js';
import { repairMarkedArea } from './core/areaRepair.js';
import { generateMosaic } from './core/mosaic.js';
import { parseF3D } from './core/f3dLoader.js';
import { getCleanPartName, normalizeSteps, summarizeBricks } from './core/constants.js';

const yieldFrame = () => new Promise((resolve) => setTimeout(resolve, 16));

const DEFAULT_SETTINGS = {
  maxStuds: 32,
  infillMode: 'hollow',
  brickRatio: 0.7,
  useSlopes: true,
  useTiles: true,
  showSupports: true,
  addBaseplate: false,
  allowExoticColors: false,
  defaultColorHex: '#A0A5A9',
  colorScheme: 'solid',
  removeBg: true,
  bgTolerance: 32,
  photoOrientation: 'standing',
  depthScale: 1.0,
  mosaicPreset: '32x32',
  mosaicWidth: 32,
  mosaicHeight: 32,
  mosaicAspectMode: 'cover',
  mosaicPartType: 'ROUND_PLATE_1x1',
  useDithering: true
};

const MESH_EXTENSIONS = ['.stl', '.obj', '.gltf', '.glb', '.f3d'];

function isMeshFile(file) {
  const name = (file?.name || '').toLowerCase();
  return MESH_EXTENSIONS.some((ext) => name.endsWith(ext));
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve(e.target.result);
    reader.onerror = () => reject(new Error('Datei konnte nicht gelesen werden.'));
    reader.readAsDataURL(file);
  });
}

export default function App() {
  const { isMobile } = useIsMobile(768);
  const [activeTab, setActiveTab] = useState('studio'); // desktop: 'studio' | 'instructions' | 'bom'
  const [mobileTab, setMobileTab] = useState('create'); // mobile: 'create' | 'studio' | 'instructions' | 'bom'
  const [mode, setMode] = useState('3d'); // '3d' | 'mosaic'
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);

  const [apiKey, setApiKey] = useState(() => localStorage.getItem('brick_studio_api_key') || '');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isMobileConnectOpen, setIsMobileConnectOpen] = useState(false);

  // Source state
  const [sourceType, setSourceType] = useState(null); // null | 'photo' | 'mesh' | 'mosaic'
  const [modelName, setModelName] = useState('BrickStudio_Model');
  const [photos, setPhotos] = useState([]); // [{ id, name, rawUrl, cutoutUrl }]
  const [meshUpAxis, setMeshUpAxis] = useState('y');
  const [meshRotation, setMeshRotation] = useState({ x: 0, y: 0, z: 0 });
  const [hasNativeColors, setHasNativeColors] = useState(true);

  const rawMeshRef = useRef(null);
  const mosaicFileRef = useRef(null);
  const voxelCacheRef = useRef({ signature: '', grid: null, stability: null });

  // Generation & UI status
  const [isProcessing, setIsProcessing] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [progress, setProgress] = useState({ stage: 'idle', percent: 0, message: '' });
  const [toast, setToast] = useState(null); // { type: 'info' | 'warning' | 'error' | 'success', message }

  // Model output & undo/redo history
  const [modelData, setModelData] = useState(null);
  const [modelVersion, setModelVersion] = useState(0);
  const [stabilityData, setStabilityData] = useState(null);
  const [activeStep, setActiveStep] = useState(0);
  const [history, setHistory] = useState([]);
  const [future, setFuture] = useState([]);

  // Area selection & brush
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [brushRadius, setBrushRadius] = useState(0);
  const [markedKeys, setMarkedKeys] = useState(new Set());

  const showToast = useCallback((type, message) => {
    setToast({ type, message });
    setTimeout(() => {
      setToast((curr) => (curr && curr.message === message ? null : curr));
    }, 5500);
  }, []);

  const pushUndoSnapshot = useCallback((prevModel) => {
    if (!prevModel) return;
    setHistory((h) => [...h.slice(-19), prevModel]);
    setFuture([]);
  }, []);

  const handleSaveApiKey = (key) => {
    setApiKey(key);
    localStorage.setItem('brick_studio_api_key', key);
    showToast('success', key ? 'API-Key lokal gespeichert.' : 'API-Key entfernt (Gratis-Offline-Modus aktiv).');
  };

  const handleSettingChange = (key, value) => {
    setSettings((prev) => {
      const next = { ...prev, [key]: value };
      return next;
    });
    if (key !== 'showSupports') {
      setIsDirty(true);
    }
  };

  // Run solver over prepared voxel grid (reuses cached voxel grid when only solver options changed)
  const run3DPipeline = useCallback(async ({
    mesh,
    cfg,
    upAxisVal,
    rotVal,
    seed = 42,
    forceRevoxelize = false
  }) => {
    if (!mesh) return;

    const voxSig = JSON.stringify({
      maxStuds: cfg.maxStuds,
      infillMode: cfg.infillMode,
      addBaseplate: cfg.addBaseplate,
      allowExoticColors: cfg.allowExoticColors,
      defaultColorHex: cfg.defaultColorHex,
      colorScheme: cfg.colorScheme,
      photoOrientation: cfg.photoOrientation,
      depthScale: cfg.depthScale,
      upAxis: upAxisVal,
      rot: rotVal
    });

    let workingGrid;
    let stability;

    if (!forceRevoxelize && voxelCacheRef.current.grid && voxelCacheRef.current.signature === voxSig) {
      workingGrid = voxelCacheRef.current.grid;
      stability = voxelCacheRef.current.stability;
      setProgress({ stage: 'solving', percent: 75, message: 'Optimiere Steine-Layout & Verbund...' });
      await yieldFrame();
    } else {
      setProgress({ stage: 'voxelizing', percent: 55, message: 'Voxelung & LDU-Rasterung...' });
      await yieldFrame();

      const rawVoxels = voxelizeMesh(mesh, {
        maxStuds: cfg.maxStuds,
        defaultColorHex: cfg.defaultColorHex,
        colorScheme: cfg.colorScheme,
        allowExoticColors: cfg.allowExoticColors,
        upAxis: upAxisVal,
        rotationSteps: rotVal,
        orientation: cfg.photoOrientation,
        depthScale: cfg.depthScale
      });

      setHasNativeColors(Boolean(rawVoxels.hasNativeColors));

      setProgress({ stage: 'infill', percent: 72, message: 'Berechne Hohlräume, Stützen & Standfestigkeit...' });
      await yieldFrame();

      const infilled = applyInfill(rawVoxels, cfg.infillMode);
      const withSupports = generateSupports(infilled);
      stability = analyzeStabilityAndBase(withSupports);

      workingGrid = cfg.addBaseplate
        ? applyDisplayBaseplate(withSupports, stability)
        : withSupports;

      voxelCacheRef.current = {
        signature: voxSig,
        grid: workingGrid,
        stability
      };
    }

    setStabilityData(stability);

    setProgress({ stage: 'solving', percent: 88, message: 'Optimiere Steine-Layout, Schrägen & Verbund...' });
    await yieldFrame();

    const solved = solveBrickLayout(workingGrid, {
      brickRatio: cfg.brickRatio,
      seed,
      useSlopes: cfg.useSlopes,
      useTiles: cfg.useTiles
    });

    setModelData(solved);
    setModelVersion((v) => v + 1);
    setActiveStep(Math.max(0, (solved.maxSteps || 1) - 1));
    setHistory([]);
    setFuture([]);
    setMarkedKeys(new Set());
    setIsDirty(false);
    setProgress({ stage: 'done', percent: 100, message: 'Modell fertig!' });
  }, []);

  // Process uploaded photo list into 3D model
  const processPhotosPipeline = useCallback(async (photoItems, cfg, seed = 42) => {
    if (!photoItems || photoItems.length === 0) return;

    setProgress({
      stage: 'bg_removal',
      percent: 18,
      message: cfg.removeBg ? 'Stelle Objekt(e) automatisch frei...' : 'Bereite Foto(s) vor...'
    });
    await yieldFrame();

    const processed = [];
    for (const item of photoItems) {
      const cut = await removeBackground(item.rawUrl, {
        enabled: cfg.removeBg,
        tolerance: cfg.bgTolerance,
        autoCrop: true
      });
      processed.push({ ...item, cutoutUrl: cut.dataUrl });
    }
    setPhotos(processed);

    const primaryUrl = processed[0].cutoutUrl;
    const extraUrls = processed.slice(1).map((p) => p.cutoutUrl);

    setProgress({ stage: 'photo_to_3d', percent: 36, message: 'Erzeuge 3D-Geometrie aus Foto(s)...' });
    await yieldFrame();

    const { mesh, usedFallback, fallbackReason } = await convertPhotoTo3D(primaryUrl, {
      additionalImages: extraUrls,
      apiKey,
      orientation: cfg.photoOrientation,
      depthScale: cfg.depthScale,
      onProgress: (p) => setProgress(p)
    });

    if (usedFallback && fallbackReason) {
      showToast('warning', fallbackReason);
    }

    rawMeshRef.current = mesh;
    const isCloudMesh = !mesh.userData?.isLocalDepthMesh;
    const upAx = isCloudMesh ? 'y' : 'z';
    setMeshUpAxis(upAx);
    setMeshRotation({ x: 0, y: 0, z: 0 });
    setHasNativeColors(true);

    await run3DPipeline({
      mesh,
      cfg,
      upAxisVal: upAx,
      rotVal: { x: 0, y: 0, z: 0 },
      seed,
      forceRevoxelize: true
    });
  }, [apiKey, run3DPipeline, showToast]);

  // Process mosaic image
  const processMosaicPipeline = useCallback(async (imgSource, cfg) => {
    setProgress({ stage: 'mosaic', percent: 45, message: 'Erzeuge Mosaik, Grundplatte & Dithering...' });
    await yieldFrame();

    const result = await generateMosaic(imgSource, {
      targetWidth: cfg.mosaicWidth,
      targetHeight: cfg.mosaicHeight,
      partType: cfg.mosaicPartType,
      useDithering: cfg.useDithering,
      allowExoticColors: cfg.allowExoticColors,
      aspectMode: cfg.mosaicAspectMode
    });

    setModelData(result);
    setStabilityData(null);
    setModelVersion((v) => v + 1);
    setActiveStep(Math.max(0, (result.maxSteps || 1) - 1));
    setHistory([]);
    setFuture([]);
    setMarkedKeys(new Set());
    setIsDirty(false);
    setProgress({ stage: 'done', percent: 100, message: 'Mosaik fertig!' });
  }, []);

  // Main file upload handler (supports 1 file or multiple photos)
  const handleFilesUpload = async (fileList) => {
    const files = Array.isArray(fileList) ? fileList : [fileList];
    if (files.length === 0) return;

    setIsProcessing(true);
    setProgress({ stage: 'upload', percent: 8, message: 'Datei wird analysiert...' });
    setMarkedKeys(new Set());
    setIsSelectionMode(false);

    try {
      const first = files[0];
      const baseName = first.name.replace(/\.[^.]+$/, '') || 'BrickStudio_Model';
      setModelName(baseName);

      if (isMeshFile(first)) {
        // Always switch to 3D mode if user drops a 3D CAD file
        setMode('3d');
        setSourceType('mesh');
        setPhotos([]);

        const ext = first.name.split('.').pop().toLowerCase();
        const upAx = (ext === 'stl' || ext === 'f3d') ? 'z' : 'y';
        setMeshUpAxis(upAx);
        setMeshRotation({ x: 0, y: 0, z: 0 });

        setProgress({
          stage: 'mesh_load',
          percent: 25,
          message: ext === 'f3d' ? 'Entpacke Fusion 360 Datei (.f3d)...' : 'Lade 3D-Geometrie...'
        });
        await yieldFrame();

        const mesh = await load3DFile(first);
        rawMeshRef.current = mesh;

        await run3DPipeline({
          mesh,
          cfg: settings,
          upAxisVal: upAx,
          rotVal: { x: 0, y: 0, z: 0 },
          seed: 42,
          forceRevoxelize: true
        });
        if (isMobile) setMobileTab('studio');
        showToast('success', `3D-Modell „${first.name}“ erfolgreich konvertiert.`);
      } else if (mode === 'mosaic') {
        setSourceType('mosaic');
        mosaicFileRef.current = first;
        await processMosaicPipeline(first, settings);
        if (isMobile) setMobileTab('studio');
        showToast('success', `Mosaik aus „${first.name}“ erstellt.`);
      } else {
        // 3D Mode + 1..N smartphone photo(s)
        setSourceType('photo');
        const loadedPhotos = [];
        for (let i = 0; i < files.length; i++) {
          const url = await readFileAsDataUrl(files[i]);
          loadedPhotos.push({
            id: `photo_${Date.now()}_${i}`,
            name: files[i].name,
            rawUrl: url,
            cutoutUrl: null
          });
        }
        setPhotos(loadedPhotos);
        await processPhotosPipeline(loadedPhotos, settings, 42);
        if (isMobile) setMobileTab('studio');
        showToast(
          'success',
          loadedPhotos.length > 1
            ? `${loadedPhotos.length} Fotos zu 3D-Klemmbausteinmodell kombiniert.`
            : 'Foto erfolgreich in 3D-Klemmbausteinmodell umgewandelt.'
        );
      }
    } catch (err) {
      console.error(err);
      showToast('error', `Fehler beim Verarbeiten: ${err.message}`);
    } finally {
      setIsProcessing(false);
    }
  };

  // Add extra photos (back/side views) in 3D Photo Mode
  const handleAddMorePhotos = async (files) => {
    if (!files || files.length === 0) return;
    setIsProcessing(true);
    try {
      const additions = [];
      for (let i = 0; i < files.length; i++) {
        const url = await readFileAsDataUrl(files[i]);
        additions.push({
          id: `photo_${Date.now()}_${i}`,
          name: files[i].name,
          rawUrl: url,
          cutoutUrl: null
        });
      }
      const combined = [...photos, ...additions].slice(0, 4);
      setPhotos(combined);
      await processPhotosPipeline(combined, settings, 42);
      showToast('success', 'Zusatzfoto hinzugefügt und Modell neu berechnet.');
    } catch (err) {
      showToast('error', `Fehler beim Hinzufügen: ${err.message}`);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRemovePhoto = async (photoId) => {
    const nextPhotos = photos.filter((p) => p.id !== photoId);
    if (nextPhotos.length === 0) return;
    setIsProcessing(true);
    try {
      setPhotos(nextPhotos);
      await processPhotosPipeline(nextPhotos, settings, 42);
    } catch (err) {
      showToast('error', err.message);
    } finally {
      setIsProcessing(false);
    }
  };

  // Rotate 3D mesh 90° around X / Y / Z
  const handleRotateMesh = async (axis) => {
    if (!rawMeshRef.current || sourceType !== 'mesh') return;
    const nextRot = {
      ...meshRotation,
      [axis]: (meshRotation[axis] + 1) % 4
    };
    setMeshRotation(nextRot);
    setIsProcessing(true);
    try {
      await run3DPipeline({
        mesh: rawMeshRef.current,
        cfg: settings,
        upAxisVal: meshUpAxis,
        rotVal: nextRot,
        seed: 42,
        forceRevoxelize: true
      });
    } catch (err) {
      showToast('error', err.message);
    } finally {
      setIsProcessing(false);
    }
  };

  // Regenerate (works in BOTH 3D Mesh, 3D Photo, AND 2D Mosaic mode!)
  const handleRegenerate = async (customSeed = null) => {
    if (isProcessing) return;
    const seed = customSeed !== null ? customSeed : Math.floor(Math.random() * 100000);
    setIsProcessing(true);
    try {
      if (mode === 'mosaic' && mosaicFileRef.current) {
        await processMosaicPipeline(mosaicFileRef.current, settings);
        if (isMobile) setMobileTab('studio');
      } else if (sourceType === 'photo' && photos.length > 0) {
        await processPhotosPipeline(photos, settings, seed);
        if (isMobile) setMobileTab('studio');
      } else if (rawMeshRef.current) {
        await run3DPipeline({
          mesh: rawMeshRef.current,
          cfg: settings,
          upAxisVal: meshUpAxis,
          rotVal: meshRotation,
          seed,
          forceRevoxelize: isDirty
        });
        if (isMobile) setMobileTab('studio');
      }
    } catch (err) {
      console.error(err);
      showToast('error', `Neuberechnung fehlgeschlagen: ${err.message}`);
    } finally {
      setIsProcessing(false);
    }
  };

  // One-click Display Baseplate from stability warning badge
  const handleAddBaseplate = async () => {
    const nextSettings = { ...settings, addBaseplate: true };
    setSettings(nextSettings);
    if (!rawMeshRef.current) return;
    setIsProcessing(true);
    try {
      await run3DPipeline({
        mesh: rawMeshRef.current,
        cfg: nextSettings,
        upAxisVal: meshUpAxis,
        rotVal: meshRotation,
        seed: 42,
        forceRevoxelize: true
      });
      showToast('success', 'Stabiler Display-Sockel wurde unter das Modell gesetzt.');
    } catch (err) {
      showToast('error', err.message);
    } finally {
      setIsProcessing(false);
    }
  };

  // Brush / Selection marking
  const handleMarkBricks = useCallback((keys, mode = 'add') => {
    setMarkedKeys((prev) => {
      const next = new Set(prev);
      for (const k of keys) {
        if (mode === 'toggle') {
          if (next.has(k)) next.delete(k);
          else next.add(k);
        } else {
          next.add(k);
        }
      }
      return next;
    });
  }, []);

  // Area Repair actions ('repack' | 'plates' | 'recolor' | 'delete')
  const handleRepackMarkedArea = (action = 'repack', color = null) => {
    if (!modelData || markedKeys.size === 0) return;
    pushUndoSnapshot(modelData);

    const repaired = repairMarkedArea(modelData.placedBricks, markedKeys, {
      action,
      color,
      seed: Math.floor(Math.random() * 100000),
      brickRatio: settings.brickRatio
    });

    const nextModel = { ...modelData, ...repaired };
    setModelData(nextModel);
    setActiveStep((prev) => Math.min(prev, Math.max(0, (nextModel.maxSteps || 1) - 1)));
    setMarkedKeys(new Set());
    if (action !== 'recolor') {
      setIsSelectionMode(false);
    }

    const msgMap = {
      repack: 'Markierter Bereich wurde neu gepackt.',
      plates: 'Markierter Bereich wurde feiner in Plates unterteilt.',
      recolor: `Markierte Steine in ${color?.name || ''} umgefärbt.`,
      delete: 'Markierte Steine wurden gelöscht.'
    };
    showToast('info', msgMap[action] || 'Bereich aktualisiert.');
  };

  // Individual brick inspector: delete
  const handleDeleteBrick = (key) => {
    if (!modelData) return;
    pushUndoSnapshot(modelData);
    const remaining = modelData.placedBricks.filter((b) => b.key !== key);
    const { bricks } = normalizeSteps(remaining);
    const summary = summarizeBricks(bricks);
    setModelData({ ...modelData, ...summary });
    setActiveStep((prev) => Math.min(prev, Math.max(0, (summary.maxSteps || 1) - 1)));
  };

  // Individual brick inspector: recolor
  const handleChangeBrickColor = (key, newColor) => {
    if (!modelData || !newColor) return;
    pushUndoSnapshot(modelData);
    const updated = modelData.placedBricks.map((b) => {
      if (b.key !== key) return b;
      return {
        ...b,
        color: newColor,
        name: `${getCleanPartName(b)} (${newColor.name})`
      };
    });
    const summary = summarizeBricks(updated);
    setModelData({ ...modelData, ...summary });
  };

  // Undo / Redo
  const handleUndo = () => {
    if (history.length === 0 || !modelData) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setFuture((f) => [modelData, ...f]);
    setModelData(prev);
    setMarkedKeys(new Set());
  };

  const handleRedo = () => {
    if (future.length === 0 || !modelData) return;
    const next = future[0];
    setFuture((f) => f.slice(1));
    setHistory((h) => [...h, modelData]);
    setModelData(next);
    setMarkedKeys(new Set());
  };

  const hasSource = mode === 'mosaic'
    ? Boolean(mosaicFileRef.current)
    : Boolean(rawMeshRef.current || photos.length > 0);

  const currentViewTab = isMobile ? mobileTab : activeTab;

  return (
    <div style={appContainerStyle}>
      {/* TOP NAVBAR */}
      <header style={{ ...headerStyle, height: isMobile ? 52 : 56, padding: isMobile ? '0 12px' : '0 16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: isMobile ? 8 : 10, minWidth: 0 }}>
          <div style={{ ...logoIconStyle, width: isMobile ? 28 : 32, height: isMobile ? 28 : 32, flexShrink: 0 }}>
            <Box size={isMobile ? 17 : 20} color="#ffffff" />
          </div>
          <div style={{ minWidth: 0 }}>
            <h1 style={{ fontSize: isMobile ? 14 : 15, fontWeight: 700, margin: 0, color: '#f8fafc', whiteSpace: 'nowrap' }}>
              Brick Studio <span style={{ color: '#38bdf8' }}>AI</span>
            </h1>
            {!isMobile && (
              <div style={{ fontSize: 10, color: '#94a3b8' }}>Universal Klemmbaustein-Generator</div>
            )}
          </div>
        </div>

        {/* Desktop View Tabs */}
        {!isMobile && (
          <div style={navTabsStyle}>
            {[
              { id: 'studio', label: '3D-Studio', Icon: Box },
              { id: 'instructions', label: 'Bauanleitung', Icon: BookOpen },
              { id: 'bom', label: 'Stückliste', Icon: ListOrdered }
            ].map(({ id, label, Icon }) => (
              <button
                key={id}
                onClick={() => setActiveTab(id)}
                style={{
                  ...tabBtnStyle,
                  backgroundColor: activeTab === id ? '#1e293b' : 'transparent',
                  color: activeTab === id ? '#38bdf8' : '#94a3b8'
                }}
              >
                <Icon size={15} />
                <span>{label}</span>
              </button>
            ))}
          </div>
        )}

        <div style={{ display: 'flex', alignItems: 'center', gap: isMobile ? 6 : 10, flexShrink: 0 }}>
          <ExportBar
            placedBricks={modelData?.placedBricks}
            modelData={modelData}
            modelName={modelName}
            showSupports={settings.showSupports}
            isMobile={isMobile}
          />
          {!isMobile && (
            <button
              onClick={() => setIsMobileConnectOpen(true)}
              style={mobileConnectBtnStyle}
              title="Brick Studio per QR-Code auf dem Handy öffnen"
            >
              <Smartphone size={15} />
              <span>Handy / QR</span>
            </button>
          )}
          <button
            onClick={() => setIsSettingsOpen(true)}
            style={iconBtnStyle}
            title="KI-Einstellungen (API-Key)"
          >
            <Settings size={17} />
          </button>
        </div>
      </header>

      {/* NON-BLOCKING TOAST NOTIFICATION */}
      {toast && (
        <div
          style={{
            ...toastStyle,
            top: isMobile ? 60 : 68,
            width: isMobile ? 'calc(100vw - 24px)' : 'auto',
            borderColor: toastColors[toast.type]?.border,
            backgroundColor: toastColors[toast.type]?.bg
          }}
        >
          {toast.type === 'error' ? <AlertCircle size={16} color="#fca5a5" /> :
            toast.type === 'success' ? <CheckCircle2 size={16} color="#86efac" /> :
            <Info size={16} color="#fde68a" />}
          <span style={{ flex: 1 }}>{toast.message}</span>
          <button onClick={() => setToast(null)} style={{ background: 'none', border: 'none', color: '#cbd5e1', cursor: 'pointer' }}>
            <X size={14} />
          </button>
        </div>
      )}

      {/* MAIN VIEWPORT BODY */}
      <div style={bodyStyle}>
        {(!isMobile || mobileTab === 'create') && (
          <ControlPanel
            mode={mode}
            onModeChange={(nextMode) => {
              setMode(nextMode);
              setIsDirty(true);
            }}
            settings={settings}
            onSettingChange={handleSettingChange}
            onFilesUpload={handleFilesUpload}
            sourceType={sourceType}
            hasNativeColors={hasNativeColors}
            photos={photos}
            onAddMorePhotos={handleAddMorePhotos}
            onRemovePhoto={handleRemovePhoto}
            onRotateMesh={handleRotateMesh}
            hasSource={hasSource}
            isDirty={isDirty}
            isProcessing={isProcessing}
            progress={progress}
            onRegenerate={() => handleRegenerate()}
            isMobile={isMobile}
          />
        )}

        {(!isMobile || mobileTab !== 'create') && (
          <main style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
            {currentViewTab === 'bom' ? (
              <PartsTable partsSummary={modelData?.partsSummary} modelName={modelName} isMobile={isMobile} />
            ) : (
              <>
                <Canvas3D
                  placedBricks={modelData?.placedBricks}
                  modelVersion={modelVersion}
                  activeStep={currentViewTab === 'instructions' ? activeStep : null}
                  showSupports={settings.showSupports}
                  isSelectionMode={currentViewTab === 'studio' && isSelectionMode}
                  brushRadius={brushRadius}
                  markedKeys={markedKeys}
                  onMarkBricks={handleMarkBricks}
                  onDeleteBrick={handleDeleteBrick}
                  onChangeBrickColor={handleChangeBrickColor}
                  onFileDrop={handleFilesUpload}
                  isMobile={isMobile}
                />

                {currentViewTab === 'studio' && modelData?.totalParts > 0 && (
                  <>
                    <div style={{ position: 'absolute', top: isMobile ? 12 : 16, left: isMobile ? 12 : 16, zIndex: 20 }}>
                      <CostWeightBadge
                        modelData={modelData}
                        stabilityData={stabilityData}
                        hasBaseplate={Boolean(settings.addBaseplate)}
                        onAddBaseplate={handleAddBaseplate}
                        isMobile={isMobile}
                      />
                    </div>

                    <div style={{ position: 'absolute', bottom: isMobile ? 12 : 22, left: '50%', transform: 'translateX(-50%)', zIndex: 20 }}>
                      <SelectionToolbar
                        hasModel={Boolean(modelData?.placedBricks?.length)}
                        isSelectionMode={isSelectionMode}
                        onToggleSelectionMode={() => setIsSelectionMode((v) => !v)}
                        brushRadius={brushRadius}
                        onBrushRadiusChange={setBrushRadius}
                        markedCount={markedKeys.size}
                        onRepackMarkedArea={handleRepackMarkedArea}
                        onReseedAll={() => handleRegenerate(Math.floor(Math.random() * 100000))}
                        onClearSelection={() => setMarkedKeys(new Set())}
                        canUndo={history.length > 0}
                        canRedo={future.length > 0}
                        onUndo={handleUndo}
                        onRedo={handleRedo}
                        isMobile={isMobile}
                      />
                    </div>
                  </>
                )}

                {currentViewTab === 'instructions' && (
                  <StepByStepGuide
                    currentStep={activeStep}
                    maxSteps={modelData?.maxSteps || 1}
                    onStepChange={setActiveStep}
                    placedBricks={modelData?.placedBricks}
                    modelData={modelData}
                    isMobile={isMobile}
                  />
                )}
              </>
            )}
          </main>
        )}
      </div>

      {/* Mobile Bottom Navigation Bar */}
      {isMobile && (
        <nav style={mobileBottomNavStyle}>
          {[
            { id: 'create', label: 'Erstellen', Icon: Sliders },
            { id: 'studio', label: '3D-Studio', Icon: Box },
            { id: 'instructions', label: 'Anleitung', Icon: BookOpen },
            { id: 'bom', label: 'Teile', Icon: ListOrdered }
          ].map(({ id, label, Icon }) => {
            const active = mobileTab === id;
            return (
              <button
                key={id}
                onClick={() => setMobileTab(id)}
                style={{
                  ...mobileNavBtnStyle,
                  color: active ? '#38bdf8' : '#94a3b8'
                }}
              >
                <Icon size={19} />
                <span style={{ fontSize: 10, fontWeight: active ? 700 : 500 }}>{label}</span>
              </button>
            );
          })}
        </nav>
      )}

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        apiKey={apiKey}
        onSaveApiKey={handleSaveApiKey}
      />

      <MobileConnectModal
        isOpen={isMobileConnectOpen}
        onClose={() => setIsMobileConnectOpen(false)}
      />
    </div>
  );
}

// 3D File Loader Helper (STL, OBJ, GLTF/GLB, Fusion 360 F3D)
async function load3DFile(file) {
  const ext = file.name.split('.').pop().toLowerCase();

  if (ext === 'f3d') {
    const arrayBuf = await file.arrayBuffer();
    return await parseF3D(arrayBuf);
  }

  const url = URL.createObjectURL(file);

  return new Promise((resolve, reject) => {
    const cleanup = () => URL.revokeObjectURL(url);
    if (ext === 'stl') {
      const loader = new STLLoader();
      loader.load(url, (geo) => {
        cleanup();
        geo.computeVertexNormals();
        const mat = new THREE.MeshStandardMaterial({ color: 0xcccccc });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.userData = { isUntexturedMesh: true, isPlaceholderColor: true };
        resolve(mesh);
      }, undefined, (e) => { cleanup(); reject(e); });
    } else if (ext === 'obj') {
      const loader = new OBJLoader();
      loader.load(url, (obj) => {
        cleanup();
        resolve(obj);
      }, undefined, (e) => { cleanup(); reject(e); });
    } else if (ext === 'gltf' || ext === 'glb') {
      const loader = new GLTFLoader();
      loader.load(url, (gltf) => {
        cleanup();
        resolve(gltf.scene);
      }, undefined, (e) => { cleanup(); reject(e); });
    } else {
      cleanup();
      reject(new Error('Nicht unterstütztes 3D-Format: ' + ext));
    }
  });
}

const toastColors = {
  error: { bg: 'rgba(127, 29, 29, 0.96)', border: '#ef4444' },
  warning: { bg: 'rgba(120, 53, 15, 0.96)', border: '#f59e0b' },
  success: { bg: 'rgba(20, 83, 45, 0.96)', border: '#22c55e' },
  info: { bg: 'rgba(15, 23, 42, 0.96)', border: '#38bdf8' }
};

const toastStyle = {
  position: 'fixed',
  top: 68,
  left: '50%',
  transform: 'translateX(-50%)',
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  padding: '10px 16px',
  border: '1px solid',
  borderRadius: 10,
  color: '#f8fafc',
  fontSize: 13,
  fontWeight: 500,
  boxShadow: '0 10px 30px rgba(0,0,0,0.5)',
  zIndex: 2000,
  maxWidth: 560
};

const appContainerStyle = {
  width: '100vw',
  height: '100dvh',
  display: 'flex',
  flexDirection: 'column',
  backgroundColor: '#0b1220',
  overflow: 'hidden'
};

const mobileConnectBtnStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: 5,
  padding: '6px 10px',
  backgroundColor: '#1e293b',
  border: '1px solid #334155',
  borderRadius: 8,
  color: '#38bdf8',
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer',
  whiteSpace: 'nowrap'
};

const mobileBottomNavStyle = {
  height: 'calc(58px + env(safe-area-inset-bottom))',
  paddingBottom: 'env(safe-area-inset-bottom)',
  backgroundColor: '#0f172a',
  borderTop: '1px solid #334155',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-around',
  flexShrink: 0,
  zIndex: 30
};

const mobileNavBtnStyle = {
  flex: 1,
  height: 58,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 3,
  background: 'none',
  border: 'none',
  cursor: 'pointer'
};

const headerStyle = {
  height: 56,
  backgroundColor: '#0f172a',
  borderBottom: '1px solid #334155',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  padding: '0 16px',
  gap: 12,
  zIndex: 30,
  flexShrink: 0
};

const logoIconStyle = {
  width: 32,
  height: 32,
  backgroundColor: '#e02424',
  borderRadius: 6,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center'
};

const navTabsStyle = {
  display: 'flex',
  backgroundColor: '#020617',
  padding: 3,
  borderRadius: 8,
  border: '1px solid #1e293b',
  gap: 4
};

const tabBtnStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  padding: '6px 13px',
  border: 'none',
  borderRadius: 6,
  fontSize: 13,
  fontWeight: 600,
  cursor: 'pointer'
};

const iconBtnStyle = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: 8,
  backgroundColor: '#1e293b',
  border: '1px solid #334155',
  borderRadius: 8,
  color: '#cbd5e1',
  cursor: 'pointer'
};

const bodyStyle = {
  flex: 1,
  display: 'flex',
  overflow: 'hidden'
};
