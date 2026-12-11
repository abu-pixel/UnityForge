import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Download, PackagePlus } from 'lucide-react';
import type { MaterialConfig, RenderPipelineTarget } from '../types/unityAssets';
import {
  bakePbrMaps,
  generateUnityMaterialYaml,
  generateUrpShaderCode,
  MATERIAL_PATTERNS,
  type BakedPbrMaps,
} from '../engine/pbrBaker';
import { createUnityGuid, triggerDownload } from '../engine/unityPackager';

interface MaterialBakerViewProps {
  config: MaterialConfig;
  onChange: (updater: (prev: MaterialConfig) => MaterialConfig) => void;
  onStageMaterial: (maps: BakedPbrMaps, matYaml: string, shaderCode: string) => void;
}

type PreviewMeshShape = 'sphere' | 'cube' | 'cylinder';
type CodeInspectionTab = 'maps' | 'mat' | 'shader';

export const MaterialBakerView: React.FC<MaterialBakerViewProps> = ({
  config,
  onChange,
  onStageMaterial,
}) => {
  const [maps, setMaps] = useState<BakedPbrMaps | null>(null);
  const [baking, setBaking] = useState(false);
  const [shape, setShape] = useState<PreviewMeshShape>('sphere');
  const [inspectTab, setInspectTab] = useState<CodeInspectionTab>('maps');
  const [stagedNotice, setStagedNotice] = useState(false);

  const previewMountRef = useRef<HTMLDivElement | null>(null);
  const previewThreeRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    controls: OrbitControls;
    mesh: THREE.Mesh;
    material: THREE.MeshStandardMaterial;
    requestRender: () => void;
  } | null>(null);

  const prevUrlsRef = useRef<string[]>([]);

  // Bake PBR textures whenever material parameters change
  useEffect(() => {
    let cancelled = false;
    setBaking(true);
    const timer = window.setTimeout(async () => {
      const baked = await bakePbrMaps(config, 256);
      if (cancelled) {
        URL.revokeObjectURL(baked.albedoUrl);
        URL.revokeObjectURL(baked.normalUrl);
        URL.revokeObjectURL(baked.metallicUrl);
        URL.revokeObjectURL(baked.aoUrl);
        return;
      }
      prevUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
      prevUrlsRef.current = [baked.albedoUrl, baked.normalUrl, baked.metallicUrl, baked.aoUrl];
      setMaps(baked);
      setBaking(false);
    }, 60);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [config]);

  useEffect(() => {
    return () => {
      prevUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  // Initialize lightweight 3D Material Preview Canvas
  useEffect(() => {
    const container = previewMountRef.current;
    if (!container) return;

    const w = container.clientWidth || 420;
    const h = container.clientHeight || 300;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x13161c);

    const camera = new THREE.PerspectiveCamera(38, w / h, 0.1, 30);
    camera.position.set(0, 0.65, 2.75);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(w, h);
    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const key = new THREE.DirectionalLight(0xfff4e6, 2.0);
    key.position.set(3, 4, 3);
    scene.add(key);

    const fill = new THREE.HemisphereLight(0xcbd5e1, 0x1e222a, 0.75);
    scene.add(fill);

    const material = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.4,
      metalness: 0.5,
    });

    const geo = new THREE.SphereGeometry(0.85, 48, 36);
    geo.setAttribute('uv2', geo.attributes.uv);
    const mesh = new THREE.Mesh(geo, material);
    scene.add(mesh);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.minDistance = 1.7;
    controls.maxDistance = 5;

    let raf = 0;
    const requestRender = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        controls.update();
        renderer.render(scene, camera);
      });
    };

    controls.addEventListener('change', requestRender);

    const ro = new ResizeObserver(() => {
      if (!container) return;
      const cw = container.clientWidth;
      const ch = container.clientHeight;
      if (cw > 0 && ch > 0) {
        camera.aspect = cw / ch;
        camera.updateProjectionMatrix();
        renderer.setSize(cw, ch);
        requestRender();
      }
    });
    ro.observe(container);

    previewThreeRef.current = {
      scene,
      camera,
      renderer,
      controls,
      mesh,
      material,
      requestRender,
    };

    requestRender();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      geo.dispose();
      material.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      previewThreeRef.current = null;
    };
  }, []);

  // Swap preview mesh shape
  useEffect(() => {
    const st = previewThreeRef.current;
    if (!st) return;
    st.mesh.geometry.dispose();
    let nextGeo: THREE.BufferGeometry;
    if (shape === 'cube') {
      nextGeo = new THREE.BoxGeometry(1.25, 1.25, 1.25, 2, 2, 2);
    } else if (shape === 'cylinder') {
      nextGeo = new THREE.CylinderGeometry(0.68, 0.68, 1.35, 40, 1);
    } else {
      nextGeo = new THREE.SphereGeometry(0.85, 48, 36);
    }
    nextGeo.setAttribute('uv2', nextGeo.attributes.uv);
    st.mesh.geometry = nextGeo;
    st.requestRender();
  }, [shape]);

  // Apply freshly baked textures onto 3D preview sphere
  useEffect(() => {
    const st = previewThreeRef.current;
    if (!st || !maps) return;

    const loader = new THREE.TextureLoader();
    const aniso = st.renderer.capabilities.getMaxAnisotropy();

    const loadTex = (url: string, isColor: boolean) => {
      const tex = loader.load(url, () => st.requestRender());
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = aniso;
      if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    };

    const oldMaps = [st.material.map, st.material.normalMap, st.material.aoMap];
    const albedoTex = loadTex(maps.albedoUrl, true);
    const normalTex = loadTex(maps.normalUrl, false);
    const aoTex = loadTex(maps.aoUrl, false);

    st.material.map = albedoTex;
    st.material.normalMap = normalTex;
    st.material.normalScale.set(config.normalStrength, config.normalStrength);
    st.material.aoMap = aoTex;
    st.material.aoMapIntensity = 0.85;
    st.material.metalness = config.metallic;
    st.material.roughness = 1 - config.smoothness * 0.92;
    st.material.emissive = new THREE.Color(config.emissionColor);
    st.material.emissiveIntensity = config.emissionIntensity;
    st.material.needsUpdate = true;
    st.requestRender();

    return () => {
      oldMaps.forEach((t) => t?.dispose());
    };
  }, [maps, config.metallic, config.smoothness, config.normalStrength, config.emissionColor, config.emissionIntensity]);

  const previewGuids = useMemo(
    () => ({
      albedo: createUnityGuid(`${config.name}_albedo`),
      normal: createUnityGuid(`${config.name}_normal`),
      metallic: createUnityGuid(`${config.name}_metallic`),
      ao: createUnityGuid(`${config.name}_ao`),
    }),
    [config.name],
  );

  const matYaml = useMemo(
    () => generateUnityMaterialYaml(config, previewGuids),
    [config, previewGuids],
  );

  const shaderCode = useMemo(() => generateUrpShaderCode(config), [config]);

  const handleDownloadFullSet = async () => {
    const hiRes = await bakePbrMaps(config, config.resolution);
    triggerDownload(hiRes.albedoBytes, `${config.name}_BaseMap.png`, 'image/png');
    triggerDownload(hiRes.normalBytes, `${config.name}_Normal.png`, 'image/png');
    triggerDownload(hiRes.metallicBytes, `${config.name}_MetallicSmoothness.png`, 'image/png');
    triggerDownload(hiRes.aoBytes, `${config.name}_AO.png`, 'image/png');
    triggerDownload(matYaml, `${config.name}.mat`, 'text/plain');
    URL.revokeObjectURL(hiRes.albedoUrl);
    URL.revokeObjectURL(hiRes.normalUrl);
    URL.revokeObjectURL(hiRes.metallicUrl);
    URL.revokeObjectURL(hiRes.aoUrl);
  };

  const handleStage = async () => {
    const hiRes = await bakePbrMaps(config, config.resolution);
    onStageMaterial(hiRes, matYaml, shaderCode);
    URL.revokeObjectURL(hiRes.albedoUrl);
    URL.revokeObjectURL(hiRes.normalUrl);
    URL.revokeObjectURL(hiRes.metallicUrl);
    URL.revokeObjectURL(hiRes.aoUrl);
    setStagedNotice(true);
    window.setTimeout(() => setStagedNotice(false), 1800);
  };

  return (
    <div className="h-full overflow-y-auto p-6 max-w-[1400px] mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 mb-6 border-b border-white/[0.08]">
        <div>
          <h1 className="text-xl font-semibold text-[#F3F4F6]">PBR Material & Texture Baker</h1>
          <p className="text-sm text-[#9CA3AF]">
            Bake seamless Unity Albedo, Tangent Normal, MetallicSmoothness (R/A), and AO maps with matching .mat and URP HLSL shaders.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleDownloadFullSet}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#191C22] border border-white/15 text-xs font-medium text-white hover:border-white/30 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download PNGs + .mat</span>
          </button>
          <button
            type="button"
            onClick={handleStage}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <PackagePlus className="w-3.5 h-3.5" />
            <span>{stagedNotice ? 'Staged in Package' : 'Stage Material Pack'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Material Controls */}
        <div className="lg:col-span-5 bg-[#181B21] border border-white/[0.08] rounded-xl p-5 space-y-5">
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-[#D1D5DB]">Material Name</span>
              <input
                type="text"
                value={config.name}
                onChange={(e) => onChange((p) => ({ ...p, name: e.target.value }))}
                className="px-3 py-2 rounded-lg bg-[#111317] border border-white/10 text-xs font-mono text-white focus:outline-none focus:border-[#3B82F6]"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-[#D1D5DB]">Render Pipeline</span>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#111317] border border-white/10">
                {(['URP', 'HDRP', 'BuiltIn'] as RenderPipelineTarget[]).map((pipe) => (
                  <button
                    key={pipe}
                    type="button"
                    onClick={() => onChange((p) => ({ ...p, pipeline: pipe }))}
                    className={`py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      config.pipeline === pipe
                        ? 'bg-[#2563EB] text-white'
                        : 'text-[#9CA3AF] hover:text-white'
                    }`}
                  >
                    {pipe}
                  </button>
                ))}
              </div>
            </label>
          </div>

          <div>
            <span className="block text-xs font-medium text-[#D1D5DB] mb-2">Surface Pattern</span>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {MATERIAL_PATTERNS.map((pat) => (
                <button
                  key={pat.id}
                  type="button"
                  onClick={() => onChange((p) => ({ ...p, pattern: pat.id }))}
                  className={`px-3 py-2 rounded-lg border text-xs font-medium text-left transition-colors cursor-pointer ${
                    config.pattern === pat.id
                      ? 'bg-[#2563EB]/20 border-[#3B82F6] text-white'
                      : 'bg-[#111317] border-white/[0.08] text-[#9CA3AF] hover:text-white'
                  }`}
                >
                  {pat.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs text-[#9CA3AF]">Base Tint</span>
              <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#111317] border border-white/10">
                <input
                  type="color"
                  value={config.baseColor}
                  onChange={(e) => onChange((p) => ({ ...p, baseColor: e.target.value }))}
                  className="w-5 h-5 rounded cursor-pointer bg-transparent border-0"
                />
                <span className="text-xs font-mono text-[#D1D5DB]">{config.baseColor}</span>
              </div>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs text-[#9CA3AF]">Accent / Groove</span>
              <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#111317] border border-white/10">
                <input
                  type="color"
                  value={config.accentColor}
                  onChange={(e) => onChange((p) => ({ ...p, accentColor: e.target.value }))}
                  className="w-5 h-5 rounded cursor-pointer bg-transparent border-0"
                />
                <span className="text-xs font-mono text-[#D1D5DB]">{config.accentColor}</span>
              </div>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs text-[#9CA3AF]">Bake Export</span>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#111317] border border-white/10">
                {([512, 1024] as const).map((res) => (
                  <button
                    key={res}
                    type="button"
                    onClick={() => onChange((p) => ({ ...p, resolution: res }))}
                    className={`py-1 text-xs font-mono rounded-md transition-colors cursor-pointer ${
                      config.resolution === res
                        ? 'bg-[#2563EB] text-white'
                        : 'text-[#9CA3AF] hover:text-white'
                    }`}
                  >
                    {res}
                  </button>
                ))}
              </div>
            </label>
          </div>

          <div className="space-y-3.5 pt-1">
            {[
              {
                label: 'UV Tiling',
                val: config.tiling,
                min: 1,
                max: 6,
                step: 1,
                disp: `${config.tiling}×`,
                key: 'tiling' as const,
              },
              {
                label: 'Normal Bump Strength',
                val: config.normalStrength,
                min: 0.2,
                max: 2.5,
                step: 0.1,
                disp: config.normalStrength.toFixed(1),
                key: 'normalStrength' as const,
              },
              {
                label: 'Metallic',
                val: config.metallic,
                min: 0,
                max: 1,
                step: 0.02,
                disp: `${Math.round(config.metallic * 100)}%`,
                key: 'metallic' as const,
              },
              {
                label: 'Smoothness',
                val: config.smoothness,
                min: 0.05,
                max: 0.98,
                step: 0.02,
                disp: `${Math.round(config.smoothness * 100)}%`,
                key: 'smoothness' as const,
              },
              {
                label: 'Weathering & Wear',
                val: config.wear,
                min: 0,
                max: 1,
                step: 0.05,
                disp: `${Math.round(config.wear * 100)}%`,
                key: 'wear' as const,
              },
            ].map((slider) => (
              <label key={slider.key} className="flex flex-col gap-1.5">
                <span className="flex items-center justify-between text-xs text-[#D1D5DB]">
                  <span>{slider.label}</span>
                  <span className="font-mono tabular-nums text-[#9CA3AF]">{slider.disp}</span>
                </span>
                <input
                  type="range"
                  min={slider.min}
                  max={slider.max}
                  step={slider.step}
                  value={slider.val}
                  onChange={(e) =>
                    onChange((p) => ({ ...p, [slider.key]: parseFloat(e.target.value) }))
                  }
                  className="studio-slider"
                />
              </label>
            ))}
          </div>
        </div>

        {/* Right Column: Live 3D Material Ball + Baked Channels / Shader Code */}
        <div className="lg:col-span-7 space-y-6">
          {/* 3D Preview Card */}
          <div className="bg-[#181B21] border border-white/[0.08] rounded-xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/[0.08]">
              <span className="text-xs font-medium text-[#D1D5DB]">
                Live Shader Preview
                {baking && <span className="ml-2 text-[#9CA3AF]">Updating maps...</span>}
              </span>
              <div className="flex items-center gap-1 bg-[#111317] p-1 rounded-lg border border-white/[0.06]">
                {(['sphere', 'cube', 'cylinder'] as PreviewMeshShape[]).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setShape(s)}
                    className={`px-2.5 py-1 text-xs font-medium capitalize rounded-md transition-colors cursor-pointer ${
                      shape === s ? 'bg-white/12 text-white' : 'text-[#9CA3AF] hover:text-white'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
            <div ref={previewMountRef} className="w-full h-[290px]" />
          </div>

          {/* Texture Channel / .mat / .shader Inspector */}
          <div className="bg-[#181B21] border border-white/[0.08] rounded-xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/[0.08]">
              <div className="flex items-center gap-1 bg-[#111317] p-1 rounded-lg border border-white/[0.06]">
                {(
                  [
                    { id: 'maps', label: 'Baked PBR Maps' },
                    { id: 'mat', label: `${config.name}.mat` },
                    { id: 'shader', label: 'URP Lit HLSL' },
                  ] as Array<{ id: CodeInspectionTab; label: string }>
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setInspectTab(t.id)}
                    className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      inspectTab === t.id ? 'bg-[#2563EB] text-white' : 'text-[#9CA3AF] hover:text-white'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <span className="text-xs font-mono tabular-nums text-[#9CA3AF]">
                {config.resolution}×{config.resolution} PNG · {config.pipeline}
              </span>
            </div>

            {inspectTab === 'maps' && (
              <div className="p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { title: 'Albedo', suffix: '_BaseMap.png', url: maps?.albedoUrl, note: 'sRGB Color' },
                  { title: 'Normal', suffix: '_Normal.png', url: maps?.normalUrl, note: 'Tangent Linear' },
                  {
                    title: 'Metallic / Smooth',
                    suffix: '_MetallicGlossMap.png',
                    url: maps?.metallicUrl,
                    note: 'R: Metal · A: Smooth',
                  },
                  { title: 'Occlusion', suffix: '_AO.png', url: maps?.aoUrl, note: 'Cavity Linear' },
                ].map((ch) => (
                  <div key={ch.title} className="flex flex-col gap-1.5">
                    <div className="aspect-square rounded-lg overflow-hidden bg-[#111317] border border-white/[0.08]">
                      {ch.url ? (
                        <img
                          src={ch.url}
                          alt={`${config.name} ${ch.title} map`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-xs text-[#9CA3AF]">
                          Baking...
                        </div>
                      )}
                    </div>
                    <div className="text-xs font-medium text-[#E5E7EB] truncate">{ch.title}</div>
                    <div className="text-[11px] font-mono text-[#9CA3AF] truncate">{ch.note}</div>
                  </div>
                ))}
              </div>
            )}

            {inspectTab === 'mat' && (
              <pre className="p-4 text-xs font-mono text-[#D1D5DB] overflow-x-auto max-h-[300px] leading-relaxed">
                {matYaml}
              </pre>
            )}

            {inspectTab === 'shader' && (
              <pre className="p-4 text-xs font-mono text-[#D1D5DB] overflow-x-auto max-h-[300px] leading-relaxed">
                {shaderCode}
              </pre>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
