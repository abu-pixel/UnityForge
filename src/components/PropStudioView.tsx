import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { OBJExporter } from 'three/examples/jsm/exporters/OBJExporter.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import {
  Box,
  ChevronDown,
  ChevronUp,
  Download,
  Grid,
  PackagePlus,
  RotateCw,
} from 'lucide-react';
import type { CameraPreset, PropConfig, PropMetrics } from '../types/unityAssets';
import {
  applyExplodeToProp,
  buildProceduralProp,
  FINISH_PALETTES,
  PROP_PRESETS,
} from '../engine/propBuilder';

interface PropStudioViewProps {
  config: PropConfig;
  onChange: (updater: (prev: PropConfig) => PropConfig) => void;
  onStageProp: (objText: string, metrics: PropMetrics) => void;
  onMetricsUpdate: (metrics: PropMetrics) => void;
  exportTriggerRef: React.MutableRefObject<(() => { objText: string; metrics: PropMetrics } | null) | null>;
}

type DockTab = 'model' | 'finish' | 'export';

const CAMERA_VIEWS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  iso: { pos: [2.6, 2.0, 2.9], target: [0, 0.72, 0] },
  front: { pos: [0, 0.85, 3.6], target: [0, 0.72, 0] },
  top: { pos: [0, 4.1, 0.35], target: [0, 0.4, 0] },
  reset: { pos: [2.6, 2.0, 2.9], target: [0, 0.72, 0] },
};

const _camTargetPos = new THREE.Vector3();
const _camTargetLook = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createRadialShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.22)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export const PropStudioView: React.FC<PropStudioViewProps> = ({
  config,
  onChange,
  onStageProp,
  onMetricsUpdate,
  exportTriggerRef,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [dockOpen, setDockOpen] = useState(true);
  const [dockTab, setDockTab] = useState<DockTab>('model');
  const [contextLost, setContextLost] = useState(false);
  const [metrics, setMetrics] = useState<PropMetrics>({
    triangles: 0,
    vertices: 0,
    submeshes: 0,
    boundsSize: [1, 1, 1],
    boundsCenter: [0, 0.5, 0],
  });
  const [stagedFlash, setStagedFlash] = useState(false);

  const configRef = useRef(config);
  configRef.current = config;

  const sceneRefs = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    controls: OrbitControls;
    propRoot: THREE.Group;
    colliderHelper: THREE.Box3Helper | null;
    currentProp: THREE.Group | null;
    disposeProp: (() => void) | null;
    currentExplode: number;
    targetExplode: number;
    cameraAnimating: boolean;
    isSoftwareGl: boolean;
    requestRender: () => void;
    latestMetrics: PropMetrics;
  } | null>(null);

  // Keyboard shortcut H to toggle Cinema / Zen Mode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.key === 'h' || e.key === 'H') {
        setDockOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Initialize Three.js Scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    const bgHex = 0x111317;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, 0.048);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(...CAMERA_VIEWS.iso.pos);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setContextLost(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    // Mandatory studio environment reflection
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // Three-point warm/cool studio lighting
    const hemiLight = new THREE.HemisphereLight(0xcbd5e1, 0x1e222a, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4e6, 2.2);
    keyLight.position.set(4.5, 6.5, 4.0);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 20;
      const d = 3.2;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 1.15);
    rimLight.position.set(-4.0, 3.2, -4.5);
    scene.add(rimLight);

    // Studio softbox highlights on hardware GPUs
    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const softbox = new THREE.RectAreaLight(0xffffff, 2.4, 3.2, 1.6);
      softbox.position.set(-3.2, 3.0, 2.4);
      softbox.lookAt(0, 0.7, 0);
      scene.add(softbox);
    }

    // Ground plane + Unity 1m grid + radial contact shadow
    const floorGeo = new THREE.PlaneGeometry(36, 36);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x15181e,
      roughness: 0.88,
      metalness: 0.08,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.002;
    floor.receiveShadow = true;
    scene.add(floor);

    const grid = new THREE.GridHelper(18, 18, 0x3b82f6, 0x262b35);
    grid.position.y = 0.002;
    const gridMats = Array.isArray(grid.material) ? grid.material : [grid.material];
    gridMats.forEach((m) => {
      m.transparent = true;
      m.opacity = 0.36;
      m.polygonOffset = true;
      m.polygonOffsetFactor = -1;
      m.polygonOffsetUnits = -1;
    });
    scene.add(grid);

    const shadowTex = createRadialShadowTexture();
    const contactPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 3.4),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.72,
      }),
    );
    contactPlane.rotation.x = -Math.PI / 2;
    contactPlane.position.y = 0.004;
    scene.add(contactPlane);

    const propRoot = new THREE.Group();
    scene.add(propRoot);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 1.4;
    controls.maxDistance = 10.5;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.target.set(...CAMERA_VIEWS.iso.target);
    controls.update();

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;
    let lastTime = performance.now();

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame((now) => {
        if (disposed) return;
        renderDirty = false;
        const delta = Math.min(0.1, (now - lastTime) / 1000);
        lastTime = now;

        const st = sceneRefs.current;
        let keepAnimating = false;

        if (st) {
          // Smooth exponential explode damping
          if (Math.abs(st.currentExplode - st.targetExplode) > 0.001 && st.currentProp) {
            st.currentExplode = THREE.MathUtils.damp(st.currentExplode, st.targetExplode, 10, delta);
            applyExplodeToProp(st.currentProp, st.currentExplode);
            keepAnimating = true;
          } else if (st.currentProp && st.currentExplode !== st.targetExplode) {
            st.currentExplode = st.targetExplode;
            applyExplodeToProp(st.currentProp, st.currentExplode);
          }

          // Smooth camera preset damping
          if (st.cameraAnimating) {
            camera.position.x = THREE.MathUtils.damp(camera.position.x, _camTargetPos.x, 8, delta);
            camera.position.y = THREE.MathUtils.damp(camera.position.y, _camTargetPos.y, 8, delta);
            camera.position.z = THREE.MathUtils.damp(camera.position.z, _camTargetPos.z, 8, delta);
            controls.target.x = THREE.MathUtils.damp(controls.target.x, _camTargetLook.x, 8, delta);
            controls.target.y = THREE.MathUtils.damp(controls.target.y, _camTargetLook.y, 8, delta);
            controls.target.z = THREE.MathUtils.damp(controls.target.z, _camTargetLook.z, 8, delta);
            if (
              camera.position.distanceTo(_camTargetPos) < 0.01 &&
              controls.target.distanceTo(_camTargetLook) < 0.01
            ) {
              camera.position.copy(_camTargetPos);
              controls.target.copy(_camTargetLook);
              st.cameraAnimating = false;
            } else {
              keepAnimating = true;
            }
          }

          // Turntable rotation
          if (configRef.current.turntable) {
            st.propRoot.rotation.y += delta * 0.55;
            keepAnimating = true;
          }
        }

        const controlsChanged = controls.update();
        if (controlsChanged && controls.enableDamping) {
          keepAnimating = true;
        }

        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (disposed) return;
          if (renderDirty || keepAnimating) {
            requestRender();
          }
        };

        if (isSoftwareGl) {
          afterDraw(done);
        } else {
          done();
        }
      });
    };

    controls.addEventListener('change', requestRender);
    controls.addEventListener('start', () => {
      if (sceneRefs.current) {
        sceneRefs.current.cameraAnimating = false;
      }
    });

    const handleResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    sceneRefs.current = {
      scene,
      camera,
      renderer,
      controls,
      propRoot,
      colliderHelper: null,
      currentProp: null,
      disposeProp: null,
      currentExplode: configRef.current.explodeFactor,
      targetExplode: configRef.current.explodeFactor,
      cameraAnimating: false,
      isSoftwareGl,
      requestRender,
      latestMetrics: {
        triangles: 0,
        vertices: 0,
        submeshes: 0,
        boundsSize: [1, 1, 1],
        boundsCenter: [0, 0.5, 0],
      },
    };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    exportTriggerRef.current = () => {
      const st = sceneRefs.current;
      if (!st || !st.currentProp) return null;
      const wasExploded = st.currentExplode;
      applyExplodeToProp(st.currentProp, 0);
      st.currentProp.updateMatrixWorld(true);
      const exporter = new OBJExporter();
      const objText = exporter.parse(st.currentProp);
      applyExplodeToProp(st.currentProp, wasExploded);
      return { objText, metrics: st.latestMetrics };
    };

    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      if (sceneRefs.current?.disposeProp) {
        sceneRefs.current.disposeProp();
      }
      floorGeo.dispose();
      floorMat.dispose();
      shadowTex.dispose();
      contactPlane.geometry.dispose();
      (contactPlane.material as THREE.Material).dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneRefs.current = null;
      exportTriggerRef.current = null;
    };
  }, [exportTriggerRef]);

  // Rebuild prop geometry/materials when structural parameters change
  useEffect(() => {
    const st = sceneRefs.current;
    if (!st) return;

    if (st.currentProp) {
      st.propRoot.remove(st.currentProp);
    }
    if (st.disposeProp) {
      st.disposeProp();
    }
    if (st.colliderHelper) {
      st.scene.remove(st.colliderHelper);
      st.colliderHelper.dispose();
      st.colliderHelper = null;
    }

    const maxAniso = st.renderer.capabilities.getMaxAnisotropy();
    const built = buildProceduralProp(
      { ...config, explodeFactor: st.currentExplode },
      st.isSoftwareGl,
      maxAniso,
    );

    st.currentProp = built.group;
    st.disposeProp = built.dispose;
    st.propRoot.add(built.group);
    st.latestMetrics = built.metrics;
    setMetrics(built.metrics);
    onMetricsUpdate(built.metrics);

    if (config.showCollider) {
      const box = new THREE.Box3(
        new THREE.Vector3(
          built.metrics.boundsCenter[0] - built.metrics.boundsSize[0] / 2,
          built.metrics.boundsCenter[1] - built.metrics.boundsSize[1] / 2,
          built.metrics.boundsCenter[2] - built.metrics.boundsSize[2] / 2,
        ),
        new THREE.Vector3(
          built.metrics.boundsCenter[0] + built.metrics.boundsSize[0] / 2,
          built.metrics.boundsCenter[1] + built.metrics.boundsSize[1] / 2,
          built.metrics.boundsCenter[2] + built.metrics.boundsSize[2] / 2,
        ),
      );
      st.colliderHelper = new THREE.Box3Helper(box, new THREE.Color(0x22c55e));
      st.scene.add(st.colliderHelper);
    }

    st.requestRender();
  }, [
    config.preset,
    config.name,
    config.finish,
    config.widthScale,
    config.heightScale,
    config.detailSegments,
    config.wearLevel,
    config.emissiveBoost,
    config.showWireframe,
    config.showCollider,
    onMetricsUpdate,
  ]);

  // Update explode target smoothly
  useEffect(() => {
    const st = sceneRefs.current;
    if (!st) return;
    st.targetExplode = config.explodeFactor;
    st.requestRender();
  }, [config.explodeFactor]);

  // Start/stop turntable spin
  useEffect(() => {
    const st = sceneRefs.current;
    if (!st) return;
    st.requestRender();
  }, [config.turntable]);

  const handleCameraPreset = (preset: CameraPreset) => {
    const st = sceneRefs.current;
    if (!st) return;
    const view = CAMERA_VIEWS[preset];
    _camTargetPos.set(...view.pos);
    _camTargetLook.set(...view.target);
    if (preset === 'reset') {
      st.propRoot.rotation.y = 0;
    }
    st.cameraAnimating = true;
    st.requestRender();
  };

  const downloadObj = () => {
    const st = sceneRefs.current;
    if (!st || !st.currentProp) return;
    const prevExplode = st.currentExplode;
    applyExplodeToProp(st.currentProp, 0);
    st.currentProp.updateMatrixWorld(true);
    const exporter = new OBJExporter();
    const result = exporter.parse(st.currentProp);
    applyExplodeToProp(st.currentProp, prevExplode);
    const blob = new Blob([result], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${config.name || 'UnityProp'}.obj`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const downloadGlb = () => {
    const st = sceneRefs.current;
    const propGroup = st?.currentProp;
    if (!st || !propGroup) return;
    const prevExplode = st.currentExplode;
    applyExplodeToProp(propGroup, 0);
    propGroup.updateMatrixWorld(true);
    const exporter = new GLTFExporter();
    exporter.parse(
      propGroup,
      (result) => {
        applyExplodeToProp(propGroup, prevExplode);
        if (result instanceof ArrayBuffer) {
          const blob = new Blob([result], { type: 'model/gltf-binary' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${config.name || 'UnityProp'}.glb`;
          a.click();
          window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        }
      },
      () => {
        applyExplodeToProp(propGroup, prevExplode);
      },
      { binary: true },
    );
  };

  const handleStageToPackage = () => {
    const st = sceneRefs.current;
    if (!st || !st.currentProp) return;
    const prevExplode = st.currentExplode;
    applyExplodeToProp(st.currentProp, 0);
    st.currentProp.updateMatrixWorld(true);
    const exporter = new OBJExporter();
    const objText = exporter.parse(st.currentProp);
    applyExplodeToProp(st.currentProp, prevExplode);
    onStageProp(objText, st.latestMetrics);
    setStagedFlash(true);
    window.setTimeout(() => setStagedFlash(false), 1800);
  };

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#111317]">
      {/* Dedicated WebGL Mount */}
      <div ref={mountRef} className="w-full h-full" />

      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#111317] text-center p-6 z-20">
          <div className="max-w-md border border-white/10 bg-[#181B21] rounded-xl p-6">
            <h2 className="text-lg font-semibold text-white mb-2">3D Viewport Paused</h2>
            <p className="text-sm text-[#9CA3AF]">
              WebGL rendering context is unavailable or paused by the browser. You can still bake PBR maps, generate C# scripts, and export packages.
            </p>
          </div>
        </div>
      )}

      {/* Top-Left Minimal Spec Readout (unboxed metadata, no pill cards, no backdrop-blur) */}
      <div className="pointer-events-none absolute top-4 left-5 z-10 flex flex-col gap-0.5">
        <h1 className="text-base font-semibold text-[#F3F4F6] tracking-tight">
          {config.name || 'UntitledProp'}
        </h1>
        <p className="text-xs font-mono tabular-nums text-[#9CA3AF]">
          {metrics.triangles.toLocaleString()} Tris
          <span aria-hidden="true" className="mx-1.5 text-white/25">·</span>
          {metrics.submeshes} Submeshes
          <span aria-hidden="true" className="mx-1.5 text-white/25">·</span>
          Bounds {metrics.boundsSize[0]}×{metrics.boundsSize[1]}×{metrics.boundsSize[2]} m
        </p>
      </div>

      {/* Collapsible Bottom Control Dock (Zero Mid-Screen Occlusion, No backdrop-blur over WebGL) */}
      <div
        className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-20 w-[min(940px,94vw)] transition-transform duration-200 ease-out ${
          dockOpen ? 'translate-y-0' : 'translate-y-[calc(100%-36px)]'
        }`}
      >
        {/* Collapse Toggle Handle */}
        <div className="flex justify-center mb-1.5">
          <button
            type="button"
            onClick={() => setDockOpen((prev) => !prev)}
            className="flex items-center gap-1.5 px-3 py-1 rounded-md bg-[#191C22] border border-white/10 text-xs font-medium text-[#D1D5DB] hover:text-white hover:border-white/20 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
            <span>{dockOpen ? 'Hide Controls (H)' : 'Show Controls (H)'}</span>
          </button>
        </div>

        {/* Main Dock Panel */}
        <div
          className={`rounded-xl bg-[#16191F]/95 border border-white/10 shadow-2xl overflow-hidden transition-opacity duration-200 ${
            dockOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
          }`}
        >
          {/* Dock Header Bar: Segmented Tabs + Quick Viewport Toggles */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-b border-white/[0.08]">
            <div className="flex items-center gap-1 bg-[#111317] p-1 rounded-lg border border-white/[0.06]">
              {(
                [
                  { id: 'model', label: 'Geometry & Parts' },
                  { id: 'finish', label: 'Finish & Lighting' },
                  { id: 'export', label: 'Camera & Export' },
                ] as Array<{ id: DockTab; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setDockTab(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    dockTab === tab.id
                      ? 'bg-[#2563EB] text-white'
                      : 'text-[#9CA3AF] hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onChange((p) => ({ ...p, showWireframe: !p.showWireframe }))}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  config.showWireframe
                    ? 'bg-[#2563EB]/20 border-[#3B82F6]/50 text-[#93C5FD]'
                    : 'bg-[#111317] border-white/10 text-[#9CA3AF] hover:text-white'
                }`}
              >
                <Grid className="w-3.5 h-3.5" />
                <span>Wireframe</span>
              </button>

              <button
                type="button"
                onClick={() => onChange((p) => ({ ...p, showCollider: !p.showCollider }))}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  config.showCollider
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-[#111317] border-white/10 text-[#9CA3AF] hover:text-white'
                }`}
              >
                <Box className="w-3.5 h-3.5" />
                <span>BoxCollider</span>
              </button>

              <button
                type="button"
                onClick={() => onChange((p) => ({ ...p, turntable: !p.turntable }))}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  config.turntable
                    ? 'bg-[#2563EB]/20 border-[#3B82F6]/50 text-[#93C5FD]'
                    : 'bg-[#111317] border-white/10 text-[#9CA3AF] hover:text-white'
                }`}
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>Turntable</span>
              </button>

              <button
                type="button"
                onClick={handleStageToPackage}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <PackagePlus className="w-3.5 h-3.5" />
                <span>{stagedFlash ? 'Added to Pack' : 'Stage Prefab'}</span>
              </button>
            </div>
          </div>

          {/* Dock Tab Body */}
          <div className="p-4">
            {dockTab === 'model' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {PROP_PRESETS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() =>
                          onChange((prev) => ({
                            ...prev,
                            preset: p.id,
                            name: p.defaultName,
                          }))
                        }
                        className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          config.preset === p.id
                            ? 'bg-white/12 border-white/25 text-white'
                            : 'bg-[#111317] border-white/[0.08] text-[#9CA3AF] hover:text-white'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <label htmlFor="prop-name-input" className="text-xs text-[#9CA3AF] whitespace-nowrap">
                      Asset Name
                    </label>
                    <input
                      id="prop-name-input"
                      type="text"
                      value={config.name}
                      onChange={(e) => onChange((prev) => ({ ...prev, name: e.target.value }))}
                      className="w-40 px-2.5 py-1 rounded-md bg-[#111317] border border-white/10 text-xs font-mono text-white focus:outline-none focus:border-[#3B82F6]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <label className="flex flex-col gap-1.5">
                    <span className="flex items-center justify-between text-xs text-[#D1D5DB]">
                      <span>Width Scale</span>
                      <span className="font-mono tabular-nums text-[#9CA3AF]">{config.widthScale.toFixed(2)}x</span>
                    </span>
                    <input
                      type="range"
                      min={0.65}
                      max={1.5}
                      step={0.05}
                      value={config.widthScale}
                      onChange={(e) =>
                        onChange((prev) => ({ ...prev, widthScale: parseFloat(e.target.value) }))
                      }
                      className="studio-slider"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="flex items-center justify-between text-xs text-[#D1D5DB]">
                      <span>Height Scale</span>
                      <span className="font-mono tabular-nums text-[#9CA3AF]">{config.heightScale.toFixed(2)}x</span>
                    </span>
                    <input
                      type="range"
                      min={0.65}
                      max={1.5}
                      step={0.05}
                      value={config.heightScale}
                      onChange={(e) =>
                        onChange((prev) => ({ ...prev, heightScale: parseFloat(e.target.value) }))
                      }
                      className="studio-slider"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="flex items-center justify-between text-xs text-[#D1D5DB]">
                      <span>Mesh Detail</span>
                      <span className="font-mono tabular-nums text-[#9CA3AF]">{config.detailSegments} seg</span>
                    </span>
                    <input
                      type="range"
                      min={8}
                      max={36}
                      step={4}
                      value={config.detailSegments}
                      onChange={(e) =>
                        onChange((prev) => ({ ...prev, detailSegments: parseInt(e.target.value, 10) }))
                      }
                      className="studio-slider"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="flex items-center justify-between text-xs text-[#D1D5DB]">
                      <span>Exploded View</span>
                      <span className="font-mono tabular-nums text-[#9CA3AF]">
                        {Math.round(config.explodeFactor * 100)}%
                      </span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={config.explodeFactor}
                      onChange={(e) =>
                        onChange((prev) => ({ ...prev, explodeFactor: parseFloat(e.target.value) }))
                      }
                      className="studio-slider"
                    />
                  </label>
                </div>
              </div>
            )}

            {dockTab === 'finish' && (
              <div className="space-y-4">
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {FINISH_PALETTES.map((pal) => {
                    const active = config.finish === pal.id;
                    return (
                      <button
                        key={pal.id}
                        type="button"
                        onClick={() => onChange((prev) => ({ ...prev, finish: pal.id }))}
                        className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                          active
                            ? 'bg-white/10 border-[#3B82F6] text-white'
                            : 'bg-[#111317] border-white/[0.08] text-[#9CA3AF] hover:text-white'
                        }`}
                      >
                        <span
                          className="w-4 h-4 rounded-sm shrink-0 border border-white/20"
                          style={{ backgroundColor: pal.primary }}
                        />
                        <span className="text-xs font-medium truncate">{pal.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="flex flex-col gap-1.5">
                    <span className="flex items-center justify-between text-xs text-[#D1D5DB]">
                      <span>Surface Edge Wear</span>
                      <span className="font-mono tabular-nums text-[#9CA3AF]">
                        {Math.round(config.wearLevel * 100)}%
                      </span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={config.wearLevel}
                      onChange={(e) =>
                        onChange((prev) => ({ ...prev, wearLevel: parseFloat(e.target.value) }))
                      }
                      className="studio-slider"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="flex items-center justify-between text-xs text-[#D1D5DB]">
                      <span>Emissive Glow</span>
                      <span className="font-mono tabular-nums text-[#9CA3AF]">
                        {(config.emissiveBoost * 100).toFixed(0)}%
                      </span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={config.emissiveBoost}
                      onChange={(e) =>
                        onChange((prev) => ({ ...prev, emissiveBoost: parseFloat(e.target.value) }))
                      }
                      className="studio-slider"
                    />
                  </label>
                </div>
              </div>
            )}

            {dockTab === 'export' && (
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-[#9CA3AF] mr-1">Camera Views</span>
                  {(
                    [
                      { id: 'iso', label: 'Isometric' },
                      { id: 'front', label: 'Front' },
                      { id: 'top', label: 'Top' },
                      { id: 'reset', label: 'Reset' },
                    ] as Array<{ id: CameraPreset; label: string }>
                  ).map((cam) => (
                    <button
                      key={cam.id}
                      type="button"
                      onClick={() => handleCameraPreset(cam.id)}
                      className="px-3 py-1.5 rounded-md bg-[#111317] border border-white/10 text-xs font-medium text-[#D1D5DB] hover:text-white hover:border-white/25 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {cam.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={downloadObj}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#111317] border border-white/15 text-xs font-medium text-white hover:border-white/30 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download .OBJ</span>
                  </button>
                  <button
                    type="button"
                    onClick={downloadGlb}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#111317] border border-white/15 text-xs font-medium text-white hover:border-white/30 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download .GLB</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
