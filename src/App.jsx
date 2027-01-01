import React, { useState, useRef, useCallback } from 'react';
import * as THREE from 'three';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Box, BookOpen, ListOrdered, X, AlertCircle, CheckCircle2, Info, Smartphone, Sliders } from 'lucide-react';

import ControlPanel from './components/ControlPanel.jsx';
import Canvas3D from './components/Canvas3D.jsx';
import StepByStepGuide from './components/StepByStepGuide.jsx';
import SelectionToolbar from './components/SelectionToolbar.jsx';
import CostWeightBadge from './components/CostWeightBadge.jsx';
import PartsTable from './components/PartsTable.jsx';
import ExportBar from './components/ExportBar.jsx';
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
import { parseLDraw } from './core/ldrawLoader.js';
import { getCleanPartName, normalizeSteps, summarizeBricks } from './core/constants.js';

const yieldFrame = () => new Promise((resolve) => setTimeout(resolve, 16));

const DEFAULT_SETTINGS = {
  stylePreset: 'standard', // 'standard' | 'organic' | 'fine'
  maxStuds: 36,
  infillMode: 'hollow',
  brickRatio: 0.75,
  useSlopes: false,
  useCheeseSlopes: false,
  useTiles: true,
  showSupports: false,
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
const LDRAW_EXTENSIONS = ['.ldr', '.mpd'];

function hasExt(file, list) {
  const name = (file?.name || '').toLowerCase();
  return list.some((ext) => name.endsWith(ext));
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
  const [activeTab, setActiveTab] = useState('studio');
  const [mobileTab, setMobileTab] = useState('studio');
  const [mode, setMode] = useState('3d');
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);

  const [isMobileConnectOpen, setIsMobileConnectOpen] = useState(false);

  // Source state: null | 'ldr' | 'photo' | 'mesh' | 'mosaic'
  const [sourceType, setSourceType] = useState(null);
  const [modelName, setModelName] = useState('BrickStudio_Model');
  const [photos, setPhotos] = useState([]);
  const [meshUpAxis, setMeshUpAxis] = useState('y');
  const [meshRotation, setMeshRotation] = useState({ x: 0, y: 0, z: 0 });
  const [hasNativeColors, setHasNativeColors] = useState(true);

  const rawMeshRef = useRef(null);
  const mosaicFileRef = useRef(null);
  const voxelCacheRef = useRef({ signature: '', grid: null, stability: null });

  const [isProcessing, setIsProcessing] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [progress, setProgress] = useState({ stage: 'idle', percent: 0, message: '' });
  const [toast, setToast] = useState(null);

  const [modelData, setModelData] = useState(null);
  const [modelVersion, setModelVersion] = useState(0);
  const [stabilityData, setStabilityData] = useState(null);
  const [activeStep, setActiveStep] = useState(0);
  const [history, setHistory] = useState([]);
  const [future, setFuture] = useState([]);

  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [brushRadius, setBrushRadius] = useState(0);
  const [markedKeys, setMarkedKeys] = useState(new Set());

  const showToast = useCallback((type, message) => {
    setToast({ type, message });
    setTimeout(() => {
      setToast((curr) => (curr && curr.message === message ? null : curr));
    }, 5200);
  }, []);

  const pushUndoSnapshot = useCallback((prevModel) => {
    if (!prevModel) return;
    setHistory((h) => [...h.slice(-19), prevModel]);
    setFuture([]);
  }, []);

  const handleSettingChange = (key, value) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
    if (key !== 'showSupports') {
      setIsDirty(true);
    }
  };

  const handleStylePresetChange = (presetId) => {
    setSettings((prev) => {
      if (presetId === 'organic') {
        return { ...prev, stylePreset: 'organic', brickRatio: 0.6, useSlopes: true, useCheeseSlopes: true, useTiles: true };
      }
      if (presetId === 'fine') {
        return { ...prev, stylePreset: 'fine', brickRatio: 0.25, useSlopes: false, useCheeseSlopes: false, useTiles: true };
      }
      return { ...prev, stylePreset: 'standard', brickRatio: 0.75, useSlopes: false, useCheeseSlopes: false, useTiles: true };
    });
    setIsDirty(true);
  };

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
      setProgress({ stage: 'solving', percent: 75, message: 'Optimiere Steine-Layout...' });
      await yieldFrame();
    } else {
      setProgress({ stage: 'voxelizing', percent: 52, message: 'Voxelung & Glas-Erkennung...' });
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

      setProgress({ stage: 'infill', percent: 70, message: 'Prüfe Stabilität & schwebende Teile...' });
      await yieldFrame();

      const infilled = applyInfill(rawVoxels, cfg.infillMode);
      const withSupports = generateSupports(infilled, { mode: 'islands' });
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

    setProgress({ stage: 'solving', percent: 88, message: 'Baue Steine-Verbund...' });
    await yieldFrame();

    const solved = solveBrickLayout(workingGrid, {
      brickRatio: cfg.brickRatio,
      seed,
      useSlopes: cfg.useSlopes,
      useCheeseSlopes: cfg.useCheeseSlopes,
      useTiles: cfg.useTiles
    });

    setModelData(solved);
    setModelVersion((v) => v + 1);
    setActiveStep(Math.max(0, (solved.maxSteps || 1) - 1));
    setHistory([]);
    setFuture([]);
    setMarkedKeys(new Set());
    setIsDirty(false);
    setProgress({ stage: 'done', percent: 100, message: 'Fertig!' });
  }, []);

  const processPhotosPipeline = useCallback(async (photoItems, cfg, seed = 42) => {
    if (!photoItems || photoItems.length === 0) return;

    setProgress({
      stage: 'bg_removal',
      percent: 18,
      message: cfg.removeBg ? 'Stelle Objekt frei...' : 'Bereite Foto vor...'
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

    setProgress({ stage: 'photo_to_3d', percent: 36, message: 'Erzeuge 3D-Form aus Foto...' });
    await yieldFrame();

    const savedApiKey = localStorage.getItem('brick_studio_api_key') || '';
    const { mesh, usedFallback, fallbackReason } = await convertPhotoTo3D(primaryUrl, {
      additionalImages: extraUrls,
      apiKey: savedApiKey,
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
  }, [run3DPipeline, showToast]);

  const processMosaicPipeline = useCallback(async (imgSource, cfg) => {
    setProgress({ stage: 'mosaic', percent: 45, message: 'Erzeuge Mosaik...' });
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

  const handleFilesUpload = async (fileList) => {
    const files = Array.isArray(fileList) ? fileList : [fileList];
    if (files.length === 0) return;

    setIsProcessing(true);
    setProgress({ stage: 'upload', percent: 10, message: 'Datei wird geladen...' });
    setMarkedKeys(new Set());
    setIsSelectionMode(false);

    try {
      const first = files[0];
      const baseName = first.name.replace(/\.[^.]+$/, '') || 'BrickStudio_Model';
      setModelName(baseName);

      if (hasExt(first, LDRAW_EXTENSIONS)) {
        const text = await first.text();
        const parsed = parseLDraw(text, { fallbackName: baseName });
        rawMeshRef.current = null;
        mosaicFileRef.current = null;
        setPhotos([]);
        setSourceType('ldr');
        setModelName(parsed.modelName || baseName);
        setModelData(parsed);
        setStabilityData(null);
        setModelVersion((v) => v + 1);
        setActiveStep(Math.max(0, (parsed.maxSteps || 1) - 1));
        setHistory([]);
        setFuture([]);
        setIsDirty(false);
        if (isMobile) setMobileTab('studio');
        showToast('success', `MOC „${parsed.modelName || baseName}“ geladen (${parsed.totalParts} Teile, ${parsed.maxSteps} Bauschritte).`);
      } else if (hasExt(first, MESH_EXTENSIONS)) {
        setMode('3d');
        setSourceType('mesh');
        setPhotos([]);
        mosaicFileRef.current = null;

        const ext = first.name.split('.').pop().toLowerCase();
        const upAx = (ext === 'stl' || ext === 'f3d') ? 'z' : 'y';
        setMeshUpAxis(upAx);
        setMeshRotation({ x: 0, y: 0, z: 0 });

        setProgress({
          stage: 'mesh_load',
          percent: 25,
          message: ext === 'f3d' ? 'Entpacke Fusion .f3d...' : 'Lade 3D-Geometrie...'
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
        showToast('success', `„${first.name}“ erfolgreich umgewandelt.`);
      } else if (mode === 'mosaic') {
        setSourceType('mosaic');
        mosaicFileRef.current = first;
        await processMosaicPipeline(first, settings);
        if (isMobile) setMobileTab('studio');
        showToast('success', `Mosaik aus „${first.name}“ erstellt.`);
      } else {
        setSourceType('photo');
        mosaicFileRef.current = first;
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
        showToast('success', loadedPhotos.length > 1 ? `${loadedPhotos.length} Fotos kombiniert.` : 'Foto umgewandelt.');
      }
    } catch (err) {
      console.error(err);
      showToast('error', `Fehler beim Öffnen: ${err.message}`);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleModeChange = async (nextMode) => {
    setMode(nextMode);
    setIsDirty(true);
    if (nextMode === 'mosaic' && mosaicFileRef.current) {
      setSourceType('mosaic');
      setIsProcessing(true);
      try {
        await processMosaicPipeline(mosaicFileRef.current, settings);
      } catch (err) {
        showToast('error', err.message);
      } finally {
        setIsProcessing(false);
      }
    } else if (nextMode === '3d' && photos.length > 0) {
      setSourceType('photo');
      setIsProcessing(true);
      try {
        await processPhotosPipeline(photos, settings, 42);
      } catch (err) {
        showToast('error', err.message);
      } finally {
        setIsProcessing(false);
      }
    }
  };

  const handleAddMorePhotos = async (files) => {
    if (!files || files.length === 0) return;
    setIsProcessing(true);
    try {
      const additions = [];
      for (let i = 0; i < files.length; i++) {
        const url = await readFileAsDataUrl(files[i]);
        additions.push({ id: `photo_${Date.now()}_${i}`, name: files[i].name, rawUrl: url, cutoutUrl: null });
      }
      const combined = [...photos, ...additions].slice(0, 4);
      setPhotos(combined);
      await processPhotosPipeline(combined, settings, 42);
      showToast('success', 'Zusatzfoto hinzugefügt.');
    } catch (err) {
      showToast('error', err.message);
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

  const handleRotateMesh = async (axis) => {
    if (!rawMeshRef.current || sourceType !== 'mesh') return;
    const nextRot = { ...meshRotation, [axis]: (meshRotation[axis] + 1) % 4 };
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

  const handleRegenerate = async (customSeed = null) => {
    if (isProcessing || sourceType === 'ldr') return;
    const seed = customSeed !== null ? customSeed : Math.floor(Math.random() * 100000);
    setIsProcessing(true);
    try {
      if (mode === 'mosaic' && mosaicFileRef.current) {
        await processMosaicPipeline(mosaicFileRef.current, settings);
      } else if (sourceType === 'photo' && photos.length > 0) {
        await processPhotosPipeline(photos, settings, seed);
      } else if (rawMeshRef.current) {
        await run3DPipeline({
          mesh: rawMeshRef.current,
          cfg: settings,
          upAxisVal: meshUpAxis,
          rotVal: meshRotation,
          seed,
          forceRevoxelize: isDirty
        });
      }
      if (isMobile) setMobileTab('studio');
    } catch (err) {
      console.error(err);
      showToast('error', `Neuberechnung fehlgeschlagen: ${err.message}`);
    } finally {
      setIsProcessing(false);
    }
  };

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
      showToast('success', 'Display-Sockel hinzugefügt.');
    } catch (err) {
      showToast('error', err.message);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleMarkBricks = useCallback((keys, markMode = 'add') => {
    setMarkedKeys((prev) => {
      const next = new Set(prev);
      for (const k of keys) {
        if (markMode === 'toggle') {
          if (next.has(k)) next.delete(k);
          else next.add(k);
        } else {
          next.add(k);
        }
      }
      return next;
    });
  }, []);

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
    if (action !== 'recolor') setIsSelectionMode(false);
  };

  const handleDeleteBrick = (key) => {
    if (!modelData) return;
    pushUndoSnapshot(modelData);
    const remaining = modelData.placedBricks.filter((b) => b.key !== key);
    const { bricks } = normalizeSteps(remaining);
    const summary = summarizeBricks(bricks);
    setModelData({ ...modelData, ...summary });
    setActiveStep((prev) => Math.min(prev, Math.max(0, (summary.maxSteps || 1) - 1)));
  };

  const handleChangeBrickColor = (key, newColor) => {
    if (!modelData || !newColor) return;
    pushUndoSnapshot(modelData);
    const updated = modelData.placedBricks.map((b) => (
      b.key !== key ? b : { ...b, color: newColor, name: `${getCleanPartName(b)} (${newColor.name})` }
    ));
    const summary = summarizeBricks(updated);
    setModelData({ ...modelData, ...summary });
  };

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

  const hasSource = sourceType === 'ldr'
    ? Boolean(modelData?.placedBricks?.length)
    : (mode === 'mosaic' ? Boolean(mosaicFileRef.current) : Boolean(rawMeshRef.current || photos.length > 0));

  const currentViewTab = isMobile ? mobileTab : activeTab;

  return (
    <div style={appContainerStyle}>
      {/* Clean Bright Header */}
      <header style={{ ...headerStyle, height: isMobile ? 52 : 56, padding: isMobile ? '0 12px' : '0 16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: isMobile ? 8 : 10, minWidth: 0 }}>
          <div style={{ ...logoIconStyle, width: isMobile ? 28 : 30, height: isMobile ? 28 : 30, flexShrink: 0 }}>
            <Box size={isMobile ? 16 : 18} color="#ffffff" />
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: isMobile ? 14 : 15, fontWeight: 800, color: '#0f172a', whiteSpace: 'nowrap', lineHeight: 1.1 }}>
              Brick Studio
            </div>
            {!isMobile && (
              <div style={{ fontSize: 11, color: '#64748b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 220 }}>
                {modelData ? modelName : 'Klemmbaustein-Viewer & Generator'}
              </div>
            )}
          </div>
        </div>

        {/* Desktop Navigation Tabs */}
        {!isMobile && (
          <div style={navTabsStyle}>
            {[
              { id: 'studio', label: '3D-Ansicht', Icon: Box },
              { id: 'instructions', label: 'Bauanleitung', Icon: BookOpen },
              { id: 'bom', label: 'Teileliste', Icon: ListOrdered }
            ].map(({ id, label, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  onClick={() => setActiveTab(id)}
                  style={{
                    ...tabBtnStyle,
                    backgroundColor: active ? '#ffffff' : 'transparent',
                    color: active ? '#0284c7' : '#475569',
                    boxShadow: active ? '0 1px 4px rgba(15, 23, 42, 0.1)' : 'none'
                  }}
                >
                  <Icon size={15} />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        )}

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          {!isMobile && (
            <button
              onClick={() => setIsMobileConnectOpen(true)}
              style={mobileConnectBtnStyle}
              title="Per QR-Code auf dem Handy öffnen"
            >
              <Smartphone size={15} />
              <span>Handy</span>
            </button>
          )}
          <ExportBar
            placedBricks={modelData?.placedBricks}
            modelData={modelData}
            modelName={modelName}
            showSupports={settings.showSupports}
            isMobile={isMobile}
          />
        </div>
      </header>

      {/* Toast Notification */}
      {toast && (
        <div
          style={{
            ...toastStyle,
            top: isMobile ? 60 : 66,
            width: isMobile ? 'calc(100vw - 24px)' : 'auto',
            borderColor: toastColors[toast.type]?.border,
            backgroundColor: toastColors[toast.type]?.bg,
            color: toastColors[toast.type]?.color
          }}
        >
          {toast.type === 'error' ? <AlertCircle size={16} color="#dc2626" /> :
            toast.type === 'success' ? <CheckCircle2 size={16} color="#059669" /> :
            <Info size={16} color="#0284c7" />}
          <span style={{ flex: 1 }}>{toast.message}</span>
          <button onClick={() => setToast(null)} style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer' }}>
            <X size={14} />
          </button>
        </div>
      )}

      {/* Main Viewport Body */}
      <div style={bodyStyle}>
        {(!isMobile || mobileTab === 'create') && (
          <ControlPanel
            mode={mode}
            onModeChange={handleModeChange}
            settings={settings}
            onSettingChange={handleSettingChange}
            onStylePresetChange={handleStylePresetChange}
            onFilesUpload={handleFilesUpload}
            sourceType={sourceType}
            modelName={modelName}
            modelData={modelData}
            onOpenInstructions={() => {
              if (isMobile) setMobileTab('instructions');
              else setActiveTab('instructions');
            }}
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
                        canReseed={sourceType !== 'ldr'}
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
                    modelName={modelName}
                    isMobile={isMobile}
                  />
                )}
              </>
            )}
          </main>
        )}
      </div>

      {/* Mobile Bottom Navigation */}
      {isMobile && (
        <nav style={mobileBottomNavStyle}>
          {[
            { id: 'create', label: 'Datei', Icon: Sliders },
            { id: 'studio', label: '3D', Icon: Box },
            { id: 'instructions', label: 'Anleitung', Icon: BookOpen },
            { id: 'bom', label: 'Teile', Icon: ListOrdered }
          ].map(({ id, label, Icon }) => {
            const active = mobileTab === id;
            return (
              <button
                key={id}
                onClick={() => setMobileTab(id)}
                style={{ ...mobileNavBtnStyle, color: active ? '#0284c7' : '#64748b' }}
              >
                <Icon size={19} />
                <span style={{ fontSize: 10.5, fontWeight: active ? 700 : 500 }}>{label}</span>
              </button>
            );
          })}
        </nav>
      )}

      <MobileConnectModal
        isOpen={isMobileConnectOpen}
        onClose={() => setIsMobileConnectOpen(false)}
      />
    </div>
  );
}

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
      reject(new Error('Nicht unterstütztes Dateiformat: ' + ext));
    }
  });
}

const toastColors = {
  error: { bg: '#fef2f2', border: '#fca5a5', color: '#991b1b' },
  warning: { bg: '#fffbeb', border: '#fcd34d', color: '#92400e' },
  success: { bg: '#ecfdf5', border: '#6ee7b7', color: '#065f46' },
  info: { bg: '#f0f9ff', border: '#7dd3fc', color: '#0c4a6e' }
};

const toastStyle = {
  position: 'fixed',
  top: 66,
  left: '50%',
  transform: 'translateX(-50%)',
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  padding: '10px 16px',
  border: '1px solid',
  borderRadius: 10,
  fontSize: 13,
  fontWeight: 600,
  boxShadow: '0 10px 28px rgba(15, 23, 42, 0.14)',
  zIndex: 2000,
  maxWidth: 540
};

const appContainerStyle = {
  width: '100vw',
  height: '100dvh',
  display: 'flex',
  flexDirection: 'column',
  backgroundColor: '#eef2f7',
  overflow: 'hidden'
};

const mobileConnectBtnStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: 5,
  padding: '7px 11px',
  backgroundColor: '#f8fafc',
  border: '1px solid #cbd5e1',
  borderRadius: 8,
  color: '#334155',
  fontSize: 12.5,
  fontWeight: 600,
  cursor: 'pointer',
  whiteSpace: 'nowrap'
};

const mobileBottomNavStyle = {
  height: 'calc(58px + env(safe-area-inset-bottom))',
  paddingBottom: 'env(safe-area-inset-bottom)',
  backgroundColor: '#ffffff',
  borderTop: '1px solid #cbd5e1',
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
  backgroundColor: '#ffffff',
  borderBottom: '1px solid #cbd5e1',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  padding: '0 16px',
  gap: 12,
  zIndex: 30,
  flexShrink: 0
};

const logoIconStyle = {
  backgroundColor: '#dc2626',
  borderRadius: 7,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center'
};

const navTabsStyle = {
  display: 'flex',
  backgroundColor: '#f1f5f9',
  padding: 3,
  borderRadius: 9,
  border: '1px solid #e2e8f0',
  gap: 3
};

const tabBtnStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  padding: '6px 14px',
  border: 'none',
  borderRadius: 7,
  fontSize: 13,
  fontWeight: 600,
  cursor: 'pointer'
};

const bodyStyle = {
  flex: 1,
  display: 'flex',
  overflow: 'hidden'
};
