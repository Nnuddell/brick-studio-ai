import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RotateCcw, Upload, Trash2, X, Camera } from 'lucide-react';
import { getStandardColors } from '../core/palette.js';
import { getCleanPartName } from '../core/constants.js';

const STUD_MM = 8.0;
const PLATE_MM = 3.2;
const STUD_RADIUS = 2.4;
const STUD_HEIGHT = 1.6;
const QUICK_COLORS = getStandardColors();

function getSlopeHighChecker(b) {
  const dir = b.slopeDir || 'S';
  if (dir === 'S') return (_sx, sy) => sy === b.depth - 1;
  if (dir === 'N') return (_sx, sy) => sy === 0;
  if (dir === 'E') return (sx, _sy) => sx === 0;
  return (sx, _sy) => sx === b.width - 1;
}

function buildSlopeGeometryUnit(dir, isCheese) {
  // Normalized unit wedge occupying [0..1]x[0..1]x[0..1] centered around origin
  const lipH = isCheese ? 0.22 : 0.25;
  const flatLen = isCheese ? 0 : 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(1, 0);
  shape.lineTo(1, 1);
  if (!isCheese) shape.lineTo(1 - flatLen, 1);
  shape.lineTo(0, lipH);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false });
  geo.translate(-0.5, -0.5, -0.5);

  if (dir === 'S') geo.rotateY(-Math.PI / 2);
  else if (dir === 'N') geo.rotateY(Math.PI / 2);
  else if (dir === 'E') geo.rotateY(Math.PI);
  // dir === 'W' stays unrotated (+X high, -X low)
  geo.computeVertexNormals();
  return geo;
}

export default function Canvas3D({
  placedBricks = [],
  modelVersion = 0,
  activeStep = null, // null = full model, number = instruction step
  showSupports = true,
  isSelectionMode = false,
  brushRadius = 0,
  markedKeys = new Set(),
  onMarkBricks, // (keys: string[], mode: 'add' | 'toggle') => void
  onDeleteBrick,
  onChangeBrickColor,
  onFileDrop,
  isMobile = false
}) {
  const mountRef = useRef(null);
  const cameraInputRef = useRef(null);
  const filePickInputRef = useRef(null);
  const sceneRef = useRef(null);
  const rendererRef = useRef(null);
  const cameraRef = useRef(null);
  const controlsRef = useRef(null);
  const contentGroupRef = useRef(null);
  const sharedRef = useRef(null);

  // Interactive picking metadata
  const pickTargetsRef = useRef([]); // [{ mesh, getBrick(intersect) }]
  const visibleBricksRef = useRef([]);
  const isPaintingRef = useRef(false);
  const activePointersRef = useRef(new Set());
  const pointerDownRef = useRef({ x: 0, y: 0, button: -1 });
  const paintedInStrokeRef = useRef(new Set());
  const modelBoundsRef = useRef({ center: new THREE.Vector3(0, 20, 0), radius: 120 });

  // Latest props kept in refs for stable pointer listeners
  const propsRef = useRef({});
  propsRef.current = { isSelectionMode, brushRadius, onMarkBricks, markedKeys, isMobile };

  const [inspectedBrick, setInspectedBrick] = useState(null);
  const [popupPos, setPopupPos] = useState({ x: 0, y: 0 });
  const [isDragOver, setIsDragOver] = useState(false);

  const resetCamera = useCallback(() => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    const { center, radius } = modelBoundsRef.current;
    const dist = Math.max(90, radius * 2.55);
    cam.position.set(center.x + dist * 0.72, center.y + dist * 0.62, center.z + dist * 0.85);
    ctrl.target.copy(center);
    ctrl.update();
  }, []);

  // 1. Initialize Three.js Scene & Cached Shared Geometries/Materials
  useEffect(() => {
    const el = mountRef.current;
    const width = Math.max(1, el.clientWidth);
    const height = Math.max(1, el.clientHeight);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xeef2f7);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(42, width / height, 1, 5000);
    camera.position.set(160, 170, 220);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    const mobileGpu = window.innerWidth < 768;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobileGpu ? 1.5 : 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    rendererRef.current = renderer;
    el.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2 + 0.08;
    controls.minDistance = 20;
    controls.maxDistance = 2500;
    controlsRef.current = controls;

    // Bright BrickLink-Studio 3-point lighting for crisp glossy ABS bricks
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0xdbeafe, 1.15);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfffdf8, 1.25);
    keyLight.position.set(180, 320, 220);
    keyLight.castShadow = true;
    const shadowRes = mobileGpu ? 1024 : 2048;
    keyLight.shadow.mapSize.width = shadowRes;
    keyLight.shadow.mapSize.height = shadowRes;
    keyLight.shadow.camera.near = 20;
    keyLight.shadow.camera.far = 1200;
    const sc = 260;
    keyLight.shadow.camera.left = -sc;
    keyLight.shadow.camera.right = sc;
    keyLight.shadow.camera.top = sc;
    keyLight.shadow.camera.bottom = -sc;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xe0f2fe, 0.55);
    rimLight.position.set(-200, 140, -180);
    scene.add(rimLight);

    // Subtle bright studio grid + soft shadow receiver plane
    const grid = new THREE.GridHelper(640, 80, 0xcbd5e1, 0xe2e8f0);
    grid.position.y = -0.1;
    scene.add(grid);

    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(1200, 1200),
      new THREE.ShadowMaterial({ opacity: 0.16 })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -0.05;
    shadowPlane.receiveShadow = true;
    scene.add(shadowPlane);

    const contentGroup = new THREE.Group();
    scene.add(contentGroup);
    contentGroupRef.current = contentGroup;

    // Shared cached geometries & materials (disposed only on unmount)
    const slopeGeos = {};
    for (const d of ['N', 'S', 'E', 'W']) {
      slopeGeos[`45_${d}`] = buildSlopeGeometryUnit(d, false);
      slopeGeos[`30_${d}`] = buildSlopeGeometryUnit(d, true);
    }

    sharedRef.current = {
      boxGeo: new THREE.BoxGeometry(1, 1, 1),
      studGeo: new THREE.CylinderGeometry(STUD_RADIUS, STUD_RADIUS, STUD_HEIGHT, 16),
      roundBodyGeo: new THREE.CylinderGeometry(STUD_MM * 0.48, STUD_MM * 0.48, 1, 18),
      slopeGeos,
      opaqueMat: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.24,
        metalness: 0.03
      }),
      glassMat: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.08,
        metalness: 0.08,
        transparent: true,
        opacity: 0.44,
        depthWrite: false
      }),
      highlightMat: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.2,
        metalness: 0.04,
        emissive: new THREE.Color(0x0284c7),
        emissiveIntensity: 0.16
      }),
      markedMat: new THREE.MeshStandardMaterial({
        color: 0xef4444,
        roughness: 0.25,
        metalness: 0.05,
        emissive: new THREE.Color(0x991b1b),
        emissiveIntensity: 0.45
      }),
      ghostMat: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.48,
        metalness: 0.0,
        transparent: true,
        opacity: 0.26,
        depthWrite: false
      }),
      supportMat: new THREE.MeshStandardMaterial({
        color: 0xbae6fd,
        roughness: 0.12,
        metalness: 0.05,
        transparent: true,
        opacity: 0.3,
        depthWrite: false
      }),
      shadowPlaneGeo: shadowPlane.geometry,
      shadowPlaneMat: shadowPlane.material
    };

    let animId;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!mountRef.current) return;
      const w = Math.max(1, mountRef.current.clientWidth);
      const h = Math.max(1, mountRef.current.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(el);

    return () => {
      cancelAnimationFrame(animId);
      resizeObserver.disconnect();
      controls.dispose();
      const sh = sharedRef.current;
      if (sh) {
        sh.boxGeo.dispose();
        sh.studGeo.dispose();
        sh.roundBodyGeo.dispose();
        Object.values(sh.slopeGeos).forEach((g) => g.dispose());
        sh.opaqueMat.dispose();
        sh.glassMat.dispose();
        sh.highlightMat.dispose();
        sh.markedMat.dispose();
        sh.ghostMat.dispose();
        sh.supportMat.dispose();
        sh.shadowPlaneGeo.dispose();
        sh.shadowPlaneMat.dispose();
      }
      renderer.dispose();
      if (renderer.domElement && renderer.domElement.parentNode) {
        renderer.domElement.parentNode.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Toggle OrbitControls mouse & touch gestures cleanly in Brush Selection Mode
  useEffect(() => {
    const ctrl = controlsRef.current;
    if (!ctrl) return;
    if (isSelectionMode) {
      // Left mouse / 1 finger reserved for brush painting; Right mouse / 2 fingers rotate & zoom
      ctrl.mouseButtons = {
        LEFT: null,
        MIDDLE: THREE.MOUSE.DOLLY,
        RIGHT: THREE.MOUSE.ROTATE
      };
      ctrl.touches = {
        ONE: null,
        TWO: THREE.TOUCH.DOLLY_ROTATE
      };
    } else {
      ctrl.mouseButtons = {
        LEFT: THREE.MOUSE.ROTATE,
        MIDDLE: THREE.MOUSE.DOLLY,
        RIGHT: THREE.MOUSE.PAN
      };
      ctrl.touches = {
        ONE: THREE.TOUCH.ROTATE,
        TWO: THREE.TOUCH.DOLLY_PAN
      };
    }
  }, [isSelectionMode]);

  // 2. Rebuild Instanced 3D Meshes when bricks / visibility / step / selection change
  useEffect(() => {
    const group = contentGroupRef.current;
    const sh = sharedRef.current;
    if (!group || !sh) return;

    // Clear previous instanced meshes cleanly (without disposing shared geometries/materials!)
    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
      if (child.isInstancedMesh) child.dispose();
    }
    pickTargetsRef.current = [];

    if (!placedBricks || placedBricks.length === 0) {
      visibleBricksRef.current = [];
      return;
    }

    // Build occupancy lookup to skip covered hidden studs for huge FPS win
    const occupied = new Set();
    for (const b of placedBricks) {
      if (b.isSupport && !showSupports) continue;
      if (activeStep !== null && (b.step ?? 0) > activeStep) continue;
      for (let dx = 0; dx < b.width; dx++) {
        for (let dy = 0; dy < b.depth; dy++) {
          for (let dz = 0; dz < b.heightPlates; dz++) {
            occupied.add(`${b.x + dx},${b.y + dy},${b.z + dz}`);
          }
        }
      }
    }

    // Compute horizontal & vertical bounds to center model on ground grid
    let minX = Infinity, maxX = -Infinity;
    let minY = Infinity, maxY = -Infinity;
    let maxZ = -Infinity;
    for (const b of placedBricks) {
      minX = Math.min(minX, b.x * STUD_MM);
      maxX = Math.max(maxX, (b.x + b.width) * STUD_MM);
      minY = Math.min(minY, b.y * STUD_MM);
      maxY = Math.max(maxY, (b.y + b.depth) * STUD_MM);
      maxZ = Math.max(maxZ, (b.z + b.heightPlates) * PLATE_MM);
    }
    const centerX = (minX + maxX) / 2;
    const centerZ = (minY + maxY) / 2;
    const spanX = maxX - minX;
    const spanZ = maxY - minY;
    const spanY = maxZ;
    modelBoundsRef.current = {
      center: new THREE.Vector3(0, spanY / 2, 0),
      radius: Math.max(20, Math.hypot(spanX, spanY, spanZ) / 2)
    };

    // Bucket instances by (geometryType, materialBucket)
    const buckets = {
      opaqueBox: [],
      glassBox: [],
      highlightBox: [],
      markedBox: [],
      ghostBox: [],
      supportBox: [],
      opaqueRound: [],
      glassRound: [],
      highlightRound: [],
      markedRound: [],
      ghostRound: [],
      opaqueStud: [],
      glassStud: [],
      highlightStud: [],
      markedStud: [],
      ghostStud: [],
      supportStud: []
    };
    const slopeBuckets = new Map(); // `${key}_${bucketName}` -> array

    const visibleBricks = [];
    const dummyColor = new THREE.Color();

    for (const b of placedBricks) {
      if (b.isSupport && !showSupports) continue;
      if (activeStep !== null && (b.step ?? 0) > activeStep) continue;

      visibleBricks.push(b);

      const isMarked = markedKeys.has(b.key);
      const isCurrentStep = activeStep !== null && (b.step ?? 0) === activeStep;
      const isPastStep = activeStep !== null && (b.step ?? 0) < activeStep;
      const isGlass = Boolean(b.color?.isTrans) && !b.isSupport;

      const matBucket = isMarked
        ? 'marked'
        : (b.isSupport
            ? 'support'
            : (isPastStep
                ? 'ghost'
                : (isGlass
                    ? 'glass'
                    : (isCurrentStep ? 'highlight' : 'opaque'))));

      const bw = b.width * STUD_MM;
      const bh = b.heightPlates * PLATE_MM;
      const bd = b.depth * STUD_MM;
      const px = b.x * STUD_MM + bw / 2 - centerX;
      const py = b.z * PLATE_MM + bh / 2;
      const pz = b.y * STUD_MM + bd / 2 - centerZ;
      const hex = isMarked ? '#ef4444' : (b.color?.hex || '#ffffff');

      const entry = { brick: b, px, py, pz, sx: bw - 0.24, sy: bh - 0.12, sz: bd - 0.24, hex };

      if (b.category === 'round_plate' || b.category === 'round_tile' || b.category === 'round_brick') {
        entry.sx = Math.min(b.width, b.depth);
        entry.sz = Math.min(b.width, b.depth);
        const bk = `${matBucket === 'support' ? 'ghost' : matBucket}Round`;
        buckets[bk].push(entry);
      } else if (b.category === 'panel') {
        const isThinX = b.width === 1 && b.depth >= b.width;
        entry.sx = isThinX ? STUD_MM * 0.34 : bw - 0.22;
        entry.sz = isThinX ? bd - 0.22 : (b.depth === 1 ? STUD_MM * 0.34 : bd - 0.22);
        buckets[`${matBucket}Box`].push(entry);
      } else if (b.category === 'slope') {
        const geoKey = `${b.type === 'SLOPE_30_1x1' ? '30' : '45'}_${b.slopeDir || 'S'}`;
        const sk = `${geoKey}__${matBucket}`;
        if (!slopeBuckets.has(sk)) slopeBuckets.set(sk, { geoKey, matBucket, items: [] });
        slopeBuckets.get(sk).items.push(entry);
      } else {
        buckets[`${matBucket}Box`].push(entry);
      }

      // Collect visible uncovered studs (skip smooth tiles, panels & 30° cheese slopes)
      if (b.category !== 'tile' && b.category !== 'round_tile' && b.category !== 'panel' && b.type !== 'SLOPE_30_1x1') {
        const highCheck = b.category === 'slope' ? getSlopeHighChecker(b) : null;
        for (let sx = 0; sx < b.width; sx++) {
          for (let sy = 0; sy < b.depth; sy++) {
            if (highCheck && !highCheck(sx, sy)) continue;
            if (occupied.has(`${b.x + sx},${b.y + sy},${b.z + b.heightPlates}`)) continue;
            buckets[`${matBucket}Stud`].push({
              brick: b,
              px: b.x * STUD_MM + (sx + 0.5) * STUD_MM - centerX,
              py: b.z * PLATE_MM + bh + STUD_HEIGHT / 2 - 0.06,
              pz: b.y * STUD_MM + (sy + 0.5) * STUD_MM - centerZ,
              sx: 1,
              sy: 1,
              sz: 1,
              hex
            });
          }
        }
      }
    }

    visibleBricksRef.current = visibleBricks;

    const dummy = new THREE.Object3D();
    const matForBucket = (name) => {
      if (name === 'marked') return sh.markedMat;
      if (name === 'highlight') return sh.highlightMat;
      if (name === 'glass') return sh.glassMat;
      if (name === 'ghost') return sh.ghostMat;
      if (name === 'support') return sh.supportMat;
      return sh.opaqueMat;
    };

    const addInstanced = (geo, mat, items, castShadow, receiveShadow, useInstanceColor) => {
      if (!items || items.length === 0) return;
      const im = new THREE.InstancedMesh(geo, mat, items.length);
      im.castShadow = castShadow;
      im.receiveShadow = receiveShadow;

      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        dummy.position.set(it.px, it.py, it.pz);
        dummy.scale.set(it.sx, it.sy, it.sz);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
        if (useInstanceColor) {
          dummyColor.set(it.hex);
          im.setColorAt(i, dummyColor);
        }
      }
      im.instanceMatrix.needsUpdate = true;
      if (useInstanceColor && im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere();

      group.add(im);
      pickTargetsRef.current.push({
        mesh: im,
        getBrick: (hit) => (hit.instanceId !== undefined ? items[hit.instanceId]?.brick : null)
      });
    };

    // Boxes
    addInstanced(sh.boxGeo, sh.opaqueMat, buckets.opaqueBox, true, true, true);
    addInstanced(sh.boxGeo, sh.glassMat, buckets.glassBox, false, false, true);
    addInstanced(sh.boxGeo, sh.highlightMat, buckets.highlightBox, true, true, true);
    addInstanced(sh.boxGeo, sh.markedMat, buckets.markedBox, false, false, false);
    addInstanced(sh.boxGeo, sh.ghostMat, buckets.ghostBox, false, false, true);
    addInstanced(sh.boxGeo, sh.supportMat, buckets.supportBox, false, false, false);

    // Round mosaic plates/tiles/bricks
    addInstanced(sh.roundBodyGeo, sh.opaqueMat, buckets.opaqueRound, true, true, true);
    addInstanced(sh.roundBodyGeo, sh.glassMat, buckets.glassRound, false, false, true);
    addInstanced(sh.roundBodyGeo, sh.highlightMat, buckets.highlightRound, true, true, true);
    addInstanced(sh.roundBodyGeo, sh.markedMat, buckets.markedRound, false, false, false);
    addInstanced(sh.roundBodyGeo, sh.ghostMat, buckets.ghostRound, false, false, true);

    // Studs
    addInstanced(sh.studGeo, sh.opaqueMat, buckets.opaqueStud, true, true, true);
    addInstanced(sh.studGeo, sh.glassMat, buckets.glassStud, false, false, true);
    addInstanced(sh.studGeo, sh.highlightMat, buckets.highlightStud, false, true, true);
    addInstanced(sh.studGeo, sh.markedMat, buckets.markedStud, false, false, false);
    addInstanced(sh.studGeo, sh.ghostMat, buckets.ghostStud, false, false, true);
    addInstanced(sh.studGeo, sh.supportMat, buckets.supportStud, false, false, false);

    // Slopes (grouped by wedge geometry + material bucket)
    for (const sb of slopeBuckets.values()) {
      const geo = sh.slopeGeos[sb.geoKey];
      const mat = matForBucket(sb.matBucket);
      const isSolid = sb.matBucket === 'opaque' || sb.matBucket === 'highlight';
      addInstanced(geo, mat, sb.items, isSolid, isSolid, sb.matBucket !== 'marked' && sb.matBucket !== 'support');
    }
  }, [placedBricks, activeStep, showSupports, markedKeys]);

  // 3. Auto-fit camera ONLY when a new model is loaded (never while scrubbing or clicking!)
  useEffect(() => {
    if (placedBricks && placedBricks.length > 0 && modelVersion > 0) {
      resetCamera();
    }
  }, [modelVersion, resetCamera]); // eslint-disable-line react-hooks/exhaustive-deps

  // Raycast helper for both clicks and brush drags
  const pickBrickAtClientPos = (clientX, clientY) => {
    const el = mountRef.current;
    const cam = cameraRef.current;
    if (!el || !cam || pickTargetsRef.current.length === 0) return null;

    const rect = el.getBoundingClientRect();
    const mouse = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );

    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(mouse, cam);
    const meshes = pickTargetsRef.current.map((t) => t.mesh);
    const intersects = raycaster.intersectObjects(meshes, false);
    if (intersects.length === 0) return null;

    const hit = intersects[0];
    const target = pickTargetsRef.current.find((t) => t.mesh === hit.object);
    return target ? target.getBrick(hit) : null;
  };

  const applyBrushAt = (brick, mode) => {
    const { brushRadius: rad, onMarkBricks: markFn } = propsRef.current;
    if (!brick || !markFn) return;

    const keys = [];
    if (rad <= 0) {
      if (!paintedInStrokeRef.current.has(brick.key)) {
        paintedInStrokeRef.current.add(brick.key);
        keys.push(brick.key);
      }
    } else {
      const cx = brick.x + brick.width / 2;
      const cy = brick.y + brick.depth / 2;
      const cz = brick.z + brick.heightPlates / 2;
      const maxDist = rad * 1.65 + 0.5;
      for (const vb of visibleBricksRef.current) {
        if (paintedInStrokeRef.current.has(vb.key)) continue;
        const vx = vb.x + vb.width / 2;
        const vy = vb.y + vb.depth / 2;
        const vz = vb.z + vb.heightPlates / 2;
        if (Math.abs(vx - cx) <= maxDist && Math.abs(vy - cy) <= maxDist && Math.abs(vz - cz) <= maxDist * 1.5) {
          paintedInStrokeRef.current.add(vb.key);
          keys.push(vb.key);
        }
      }
    }

    if (keys.length > 0) {
      markFn(keys, mode);
    }
  };

  const handlePointerDown = (e) => {
    activePointersRef.current.add(e.pointerId);
    // Cancel brush painting as soon as a 2nd finger touches (pinch/zoom/rotate)
    if (activePointersRef.current.size > 1) {
      isPaintingRef.current = false;
      return;
    }

    pointerDownRef.current = { x: e.clientX, y: e.clientY, button: e.button };
    if (propsRef.current.isSelectionMode && (e.button === 0 || e.pointerType === 'touch')) {
      isPaintingRef.current = true;
      paintedInStrokeRef.current.clear();
      setInspectedBrick(null);
      const brick = pickBrickAtClientPos(e.clientX, e.clientY);
      if (brick) {
        const initialMode = propsRef.current.brushRadius === 0 ? 'toggle' : 'add';
        applyBrushAt(brick, initialMode);
      }
    }
  };

  const handlePointerMove = (e) => {
    if (activePointersRef.current.size > 1) {
      isPaintingRef.current = false;
      return;
    }
    if (!isPaintingRef.current || !propsRef.current.isSelectionMode) return;
    const brick = pickBrickAtClientPos(e.clientX, e.clientY);
    if (brick) {
      applyBrushAt(brick, 'add');
    }
  };

  const handlePointerUp = (e) => {
    const wasMultiTouch = activePointersRef.current.size > 1;
    activePointersRef.current.delete(e.pointerId);
    const down = pointerDownRef.current;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    const tapThreshold = e.pointerType === 'touch' ? 12 : 5;
    isPaintingRef.current = false;
    paintedInStrokeRef.current.clear();

    // Only open brick inspector on a genuine short tap/click (not orbiting or pinching!)
    if (!wasMultiTouch && !propsRef.current.isSelectionMode && (down.button === 0 || e.pointerType === 'touch') && moved < tapThreshold) {
      const brick = pickBrickAtClientPos(e.clientX, e.clientY);
      if (brick) {
        setInspectedBrick(brick);
        setPopupPos({ x: e.clientX, y: e.clientY });
      } else {
        setInspectedBrick(null);
      }
    }
  };

  const handlePointerCancel = (e) => {
    activePointersRef.current.delete(e.pointerId);
    isPaintingRef.current = false;
    paintedInStrokeRef.current.clear();
  };

  const handlePickedFiles = (e) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    if (files.length > 0 && onFileDrop) {
      onFileDrop(files);
    }
    e.target.value = '';
  };

  // Drag & Drop directly onto 3D viewport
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
    if (onFileDrop && e.dataTransfer?.files?.length > 0) {
      onFileDrop(Array.from(e.dataTransfer.files));
    }
  };

  const isEmpty = !placedBricks || placedBricks.length === 0;

  return (
    <div
      ref={mountRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onPointerLeave={handlePointerCancel}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      style={{
        width: '100%',
        height: '100%',
        position: 'relative',
        overflow: 'hidden',
        touchAction: 'none',
        cursor: isSelectionMode ? 'crosshair' : 'grab',
        outline: isDragOver ? '3px dashed #38bdf8' : 'none',
        outlineOffset: -8
      }}
    >
      {/* Empty State Overlay */}
      {isEmpty && (
        <div style={emptyOverlayStyle}>
          <div
            onPointerDown={(e) => e.stopPropagation()}
            style={{
              ...emptyCardStyle,
              padding: isMobile ? '24px 20px' : '34px 40px',
              margin: isMobile ? 16 : 0,
              pointerEvents: 'auto'
            }}
          >
            <div style={emptyIconWrapStyle}>
              <Upload size={isMobile ? 28 : 32} color="#0284c7" />
            </div>
            <h2 style={{ margin: '14px 0 6px', fontSize: isMobile ? 18 : 21, fontWeight: 700, color: '#0f172a' }}>
              Klemmbaustein-Modell öffnen
            </h2>
            <p style={{ margin: 0, fontSize: 13.5, color: '#475569', lineHeight: 1.55, maxWidth: 360 }}>
              {isMobile
                ? 'Öffne eine fertige .ldr-Bauanleitung, eine 3D-Datei (F3D, STL, GLB) oder fotografiere ein Objekt.'
                : <>Ziehe eine <strong>.ldr / .mpd</strong> (MOC / Studio), eine <strong>3D-Datei</strong> (F3D, STL, OBJ, GLB) oder ein <strong>Foto</strong> hierher.</>}
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center', marginTop: 18, width: '100%' }}>
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handlePickedFiles}
                style={{ display: 'none' }}
              />
              <input
                ref={filePickInputRef}
                type="file"
                multiple
                accept={isMobile ? undefined : '.ldr,.mpd,.stl,.obj,.gltf,.glb,.f3d,.png,.jpg,.jpeg,.webp'}
                onChange={handlePickedFiles}
                style={{ display: 'none' }}
              />
              <button
                onClick={() => filePickInputRef.current && filePickInputRef.current.click()}
                style={emptyPrimaryBtnStyle}
              >
                <Upload size={16} />
                <span>Datei öffnen</span>
              </button>
              <button
                onClick={() => cameraInputRef.current && cameraInputRef.current.click()}
                style={emptySecondaryBtnStyle}
              >
                <Camera size={16} />
                <span>Kamera</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Selection Mode Hint Pill */}
      {isSelectionMode && !isEmpty && (
        <div style={{ ...hintPillStyle, top: isMobile ? 58 : 66, fontSize: isMobile ? 11 : 12, maxWidth: 'calc(100vw - 24px)', textAlign: 'center' }}>
          {isMobile
            ? '1 Finger = Markieren • 2 Finger = Drehen & Zoomen'
            : 'Linksklick / Ziehen = Markieren • Rechtsklick = Kamera drehen'}
        </div>
      )}

      {/* Reset Camera Button */}
      {!isEmpty && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            resetCamera();
          }}
          style={{ ...resetCamBtnStyle, top: isMobile ? 12 : 16, right: isMobile ? 12 : 16, padding: isMobile ? '7px 10px' : '7px 12px' }}
          title="Kamera auf Modell zentrieren"
        >
          <RotateCcw size={15} />
          {!isMobile && <span>Ansicht zentrieren</span>}
        </button>
      )}

      {/* Enhanced Floating Brick Inspector Popup (or Bottom Sheet Card on Mobile) */}
      {inspectedBrick && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onPointerUp={(e) => e.stopPropagation()}
          style={
            isMobile
              ? {
                  position: 'fixed',
                  left: 12,
                  right: 12,
                  bottom: 72,
                  backgroundColor: 'rgba(255, 255, 255, 0.97)',
                  backdropFilter: 'blur(10px)',
                  border: '1px solid #cbd5e1',
                  borderRadius: 12,
                  padding: 14,
                  boxShadow: '0 12px 32px rgba(15, 23, 42, 0.16)',
                  zIndex: 100,
                  fontSize: 12,
                  color: '#0f172a'
                }
              : {
                  position: 'fixed',
                  left: Math.min(window.innerWidth - 260, Math.max(12, popupPos.x + 12)),
                  top: Math.min(window.innerHeight - 280, Math.max(12, popupPos.y + 12)),
                  backgroundColor: 'rgba(255, 255, 255, 0.97)',
                  backdropFilter: 'blur(10px)',
                  border: '1px solid #cbd5e1',
                  borderRadius: 10,
                  padding: 14,
                  width: 248,
                  boxShadow: '0 12px 32px rgba(15, 23, 42, 0.16)',
                  zIndex: 100,
                  fontSize: 12,
                  color: '#0f172a'
                }
          }
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', marginBottom: 6 }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: 13 }}>{getCleanPartName(inspectedBrick)}</div>
              <div style={{ color: '#64748b', fontSize: 11, marginTop: 2 }}>
                Teil <span style={{ color: '#0284c7', fontFamily: 'monospace', fontWeight: 600 }}>{inspectedBrick.partId}</span> &bull; {inspectedBrick.width}×{inspectedBrick.depth} &bull; Ebene {inspectedBrick.z + 1}
              </div>
              <div style={{ color: '#334155', fontSize: 11, marginTop: 3, display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ width: 11, height: 11, borderRadius: 2, backgroundColor: inspectedBrick.color?.hex, border: '1px solid rgba(15,23,42,0.2)' }} />
                <span>{inspectedBrick.color?.name}{inspectedBrick.color?.isTrans ? ' (Transparent)' : ''}</span>
              </div>
            </div>
            <button onClick={() => setInspectedBrick(null)} style={closeIconBtn}>
              <X size={14} />
            </button>
          </div>

          <div style={{ fontSize: 11, fontWeight: 600, color: '#64748b', marginTop: 10, marginBottom: 6 }}>
            Farbe ändern:
          </div>
          <div style={swatchGridStyle}>
            {QUICK_COLORS.map((c) => (
              <button
                key={c.id}
                title={c.name}
                onClick={() => {
                  if (onChangeBrickColor) onChangeBrickColor(inspectedBrick.key, c);
                  setInspectedBrick((prev) => (prev ? { ...prev, color: c } : null));
                }}
                style={{
                  width: 18,
                  height: 18,
                  borderRadius: 4,
                  backgroundColor: c.hex,
                  border: inspectedBrick.color?.id === c.id ? '2px solid #0284c7' : '1px solid rgba(15,23,42,0.2)',
                  cursor: 'pointer',
                  padding: 0
                }}
              />
            ))}
          </div>

          <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
            <button
              onClick={() => {
                if (onDeleteBrick) onDeleteBrick(inspectedBrick.key);
                setInspectedBrick(null);
              }}
              style={deleteBtnStyle}
            >
              <Trash2 size={13} />
              <span>Stein löschen</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const emptyOverlayStyle = {
  position: 'absolute',
  inset: 0,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  pointerEvents: 'none',
  zIndex: 5
};

const emptyCardStyle = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  textAlign: 'center',
  padding: '34px 40px',
  borderRadius: 18,
  backgroundColor: 'rgba(255, 255, 255, 0.92)',
  backdropFilter: 'blur(10px)',
  border: '1px solid #cbd5e1',
  boxShadow: '0 18px 48px rgba(15, 23, 42, 0.12)'
};

const emptyIconWrapStyle = {
  width: 62,
  height: 62,
  borderRadius: 16,
  backgroundColor: '#e0f2fe',
  border: '1px solid #bae6fd',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center'
};

const emptyPrimaryBtnStyle = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 7,
  padding: '10px 18px',
  backgroundColor: '#0284c7',
  border: '1px solid #0284c7',
  borderRadius: 9,
  color: '#ffffff',
  fontSize: 13.5,
  fontWeight: 600,
  cursor: 'pointer'
};

const emptySecondaryBtnStyle = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 7,
  padding: '10px 16px',
  backgroundColor: '#f8fafc',
  border: '1px solid #cbd5e1',
  borderRadius: 9,
  color: '#0f172a',
  fontSize: 13.5,
  fontWeight: 600,
  cursor: 'pointer'
};

const hintPillStyle = {
  position: 'absolute',
  top: 66,
  left: '50%',
  transform: 'translateX(-50%)',
  padding: '6px 14px',
  borderRadius: 20,
  backgroundColor: '#fef2f2',
  border: '1px solid #fca5a5',
  color: '#b91c1c',
  fontSize: 12,
  fontWeight: 600,
  pointerEvents: 'none',
  zIndex: 15,
  boxShadow: '0 4px 12px rgba(15, 23, 42, 0.08)'
};

const resetCamBtnStyle = {
  position: 'absolute',
  top: 16,
  right: 16,
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  padding: '7px 12px',
  backgroundColor: 'rgba(255, 255, 255, 0.92)',
  backdropFilter: 'blur(8px)',
  border: '1px solid #cbd5e1',
  borderRadius: 8,
  color: '#334155',
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer',
  zIndex: 20,
  boxShadow: '0 4px 12px rgba(15, 23, 42, 0.08)'
};

const closeIconBtn = {
  background: 'none',
  border: 'none',
  color: '#64748b',
  cursor: 'pointer',
  padding: 2
};

const swatchGridStyle = {
  display: 'grid',
  gridTemplateColumns: 'repeat(9, 1fr)',
  gap: 4
};

const deleteBtnStyle = {
  flex: 1,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 6,
  padding: '7px 10px',
  backgroundColor: '#fef2f2',
  border: '1px solid #fca5a5',
  color: '#b91c1c',
  borderRadius: 6,
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer'
};
