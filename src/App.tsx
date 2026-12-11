import { useCallback, useEffect, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import type {
  MaterialConfig,
  PropConfig,
  PropMetrics,
  ScriptConfig,
  StagedUnityAsset,
  StudioSection,
} from './types/unityAssets';
import { PropStudioView } from './components/PropStudioView';
import { MaterialBakerView } from './components/MaterialBakerView';
import { ScriptStudioView } from './components/ScriptStudioView';
import { PackageManagerView } from './components/PackageManagerView';
import { bakePbrMaps, generateUnityMaterialYaml, generateUrpShaderCode, type BakedPbrMaps } from './engine/pbrBaker';
import { generateUnityCSharp } from './engine/scriptGenerator';
import {
  buildUnityPackageArchive,
  createUnityGuid,
  generateUnityMeta,
  generateUnityPrefabYaml,
  triggerDownload,
} from './engine/unityPackager';

const STORAGE_KEY = 'unityforge_staged_assets_v1';

interface SerializedAsset {
  id: string;
  name: string;
  unityPath: string;
  guid: string;
  kind: StagedUnityAsset['kind'];
  isBinary: boolean;
  data: string;
  metaContent: string;
  byteSize: number;
  createdAt: number;
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToUint8(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function saveAssetsToStorage(assets: StagedUnityAsset[]) {
  try {
    const serialized: SerializedAsset[] = assets.map((a) => ({
      id: a.id,
      name: a.name,
      unityPath: a.unityPath,
      guid: a.guid,
      kind: a.kind,
      isBinary: a.content instanceof Uint8Array,
      data: a.content instanceof Uint8Array ? uint8ToBase64(a.content) : a.content,
      metaContent: a.metaContent,
      byteSize: a.byteSize,
      createdAt: a.createdAt,
    }));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(serialized));
  } catch {
    // Storage quota exceeded safely ignored
  }
}

function loadAssetsFromStorage(): StagedUnityAsset[] | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SerializedAsset[];
    if (!Array.isArray(parsed) || parsed.length === 0) return null;
    return parsed.map((item) => ({
      id: item.id,
      name: item.name,
      unityPath: item.unityPath,
      guid: item.guid,
      kind: item.kind,
      content: item.isBinary ? base64ToUint8(item.data) : item.data,
      metaContent: item.metaContent,
      byteSize: item.byteSize,
      createdAt: item.createdAt,
    }));
  } catch {
    return null;
  }
}

const DEFAULT_PROP: PropConfig = {
  preset: 'supply_crate',
  name: 'SupplyCrate_01',
  finish: 'brushed_titanium',
  widthScale: 1,
  heightScale: 1,
  detailSegments: 16,
  wearLevel: 0.25,
  emissiveBoost: 0.55,
  explodeFactor: 0,
  showWireframe: false,
  showCollider: false,
  turntable: false,
};

const DEFAULT_MATERIAL: MaterialConfig = {
  name: 'IndustrialDeck_01',
  pattern: 'diamond_plate',
  pipeline: 'URP',
  baseColor: '#4B5563',
  accentColor: '#9CA3AF',
  tiling: 2,
  wear: 0.3,
  normalStrength: 1.2,
  metallic: 0.78,
  smoothness: 0.56,
  emissionColor: '#3B82F6',
  emissionIntensity: 0,
  resolution: 512,
};

const DEFAULT_SCRIPT: ScriptConfig = {
  template: 'interactable_prop',
  className: 'ForgeInteractableProp',
  namespaceName: 'UnityForge.Gameplay',
  useNewInputSystem: true,
  includeXmlDocs: true,
  addRequireComponent: true,
  moveSpeed: 6.5,
  interactionRange: 3.0,
  poolDefaultCapacity: 24,
};

export default function App() {
  const [section, setSection] = useState<StudioSection>('props');
  const [propConfig, setPropConfig] = useState<PropConfig>(DEFAULT_PROP);
  const [materialConfig, setMaterialConfig] = useState<MaterialConfig>(DEFAULT_MATERIAL);
  const [scriptConfig, setScriptConfig] = useState<ScriptConfig>(DEFAULT_SCRIPT);
  const [packageName, setPackageName] = useState('UnityForge_AssetPack');
  const [stagedAssets, setStagedAssets] = useState<StagedUnityAsset[]>(() => loadAssetsFromStorage() ?? []);
  const latestMetricsRef = useRef<PropMetrics>({
    triangles: 0,
    vertices: 0,
    submeshes: 0,
    boundsSize: [1.35, 0.95, 1.0],
    boundsCenter: [0, 0.48, 0],
  });
  const propExportRef = useRef<(() => { objText: string; metrics: PropMetrics } | null) | null>(null);

  const upsertAssets = useCallback((incoming: StagedUnityAsset[]) => {
    setStagedAssets((prev) => {
      const map = new Map(prev.map((a) => [a.unityPath, a]));
      for (const item of incoming) {
        map.set(item.unityPath, item);
      }
      const next = Array.from(map.values());
      saveAssetsToStorage(next);
      return next;
    });
  }, []);

  const buildStarterAssets = useCallback(async () => {
    const baked = await bakePbrMaps(DEFAULT_MATERIAL, 256);
    URL.revokeObjectURL(baked.albedoUrl);
    URL.revokeObjectURL(baked.normalUrl);
    URL.revokeObjectURL(baked.metallicUrl);
    URL.revokeObjectURL(baked.aoUrl);

    const gAlbedo = createUnityGuid(`${DEFAULT_MATERIAL.name}_albedo`);
    const gNormal = createUnityGuid(`${DEFAULT_MATERIAL.name}_normal`);
    const gMetallic = createUnityGuid(`${DEFAULT_MATERIAL.name}_metallic`);
    const gAo = createUnityGuid(`${DEFAULT_MATERIAL.name}_ao`);
    const gMat = createUnityGuid(`${DEFAULT_MATERIAL.name}_mat`);
    const gShader = createUnityGuid(`${DEFAULT_MATERIAL.name}_shader`);
    const gScript = createUnityGuid(`script_${DEFAULT_SCRIPT.className}`);

    const matYaml = generateUnityMaterialYaml(DEFAULT_MATERIAL, {
      albedo: gAlbedo,
      normal: gNormal,
      metallic: gMetallic,
      ao: gAo,
    });
    const shaderCode = generateUrpShaderCode(DEFAULT_MATERIAL);
    const csCode = generateUnityCSharp(DEFAULT_SCRIPT);
    const enc = new TextEncoder();

    const initial: StagedUnityAsset[] = [
      {
        id: gAlbedo,
        name: `${DEFAULT_MATERIAL.name}_BaseMap.png`,
        unityPath: `Assets/UnityForge/Textures/${DEFAULT_MATERIAL.name}_BaseMap.png`,
        guid: gAlbedo,
        kind: 'texture',
        content: baked.albedoBytes,
        metaContent: generateUnityMeta(gAlbedo, 'texture'),
        byteSize: baked.albedoBytes.byteLength,
        createdAt: Date.now(),
      },
      {
        id: gNormal,
        name: `${DEFAULT_MATERIAL.name}_Normal.png`,
        unityPath: `Assets/UnityForge/Textures/${DEFAULT_MATERIAL.name}_Normal.png`,
        guid: gNormal,
        kind: 'texture',
        content: baked.normalBytes,
        metaContent: generateUnityMeta(gNormal, 'texture', { isNormalMap: true }),
        byteSize: baked.normalBytes.byteLength,
        createdAt: Date.now(),
      },
      {
        id: gMetallic,
        name: `${DEFAULT_MATERIAL.name}_MetallicSmoothness.png`,
        unityPath: `Assets/UnityForge/Textures/${DEFAULT_MATERIAL.name}_MetallicSmoothness.png`,
        guid: gMetallic,
        kind: 'texture',
        content: baked.metallicBytes,
        metaContent: generateUnityMeta(gMetallic, 'texture', { isLinearData: true }),
        byteSize: baked.metallicBytes.byteLength,
        createdAt: Date.now(),
      },
      {
        id: gAo,
        name: `${DEFAULT_MATERIAL.name}_AO.png`,
        unityPath: `Assets/UnityForge/Textures/${DEFAULT_MATERIAL.name}_AO.png`,
        guid: gAo,
        kind: 'texture',
        content: baked.aoBytes,
        metaContent: generateUnityMeta(gAo, 'texture', { isLinearData: true }),
        byteSize: baked.aoBytes.byteLength,
        createdAt: Date.now(),
      },
      {
        id: gMat,
        name: `${DEFAULT_MATERIAL.name}.mat`,
        unityPath: `Assets/UnityForge/Materials/${DEFAULT_MATERIAL.name}.mat`,
        guid: gMat,
        kind: 'material',
        content: matYaml,
        metaContent: generateUnityMeta(gMat, 'material'),
        byteSize: enc.encode(matYaml).byteLength,
        createdAt: Date.now(),
      },
      {
        id: gShader,
        name: `${DEFAULT_MATERIAL.name}_Lit.shader`,
        unityPath: `Assets/UnityForge/Shaders/${DEFAULT_MATERIAL.name}_Lit.shader`,
        guid: gShader,
        kind: 'shader',
        content: shaderCode,
        metaContent: generateUnityMeta(gShader, 'shader'),
        byteSize: enc.encode(shaderCode).byteLength,
        createdAt: Date.now(),
      },
      {
        id: gScript,
        name: `${DEFAULT_SCRIPT.className}.cs`,
        unityPath: `Assets/UnityForge/Scripts/${DEFAULT_SCRIPT.className}.cs`,
        guid: gScript,
        kind: 'script',
        content: csCode,
        metaContent: generateUnityMeta(gScript, 'script'),
        byteSize: enc.encode(csCode).byteLength,
        createdAt: Date.now(),
      },
    ];

    setStagedAssets(initial);
    saveAssetsToStorage(initial);
    return initial;
  }, []);

  // Populate starter pack on first visit
  useEffect(() => {
    if (stagedAssets.length === 0 && !localStorage.getItem(STORAGE_KEY)) {
      buildStarterAssets();
    }
  }, [stagedAssets.length, buildStarterAssets]);

  const handleStageProp = useCallback(
    (objText: string, metrics: PropMetrics) => {
      const safeName = propConfig.name.replace(/[^A-Za-z0-9_-]/g, '') || 'UnityProp';
      const meshGuid = createUnityGuid(`mesh_${safeName}`);
      const prefabGuid = createUnityGuid(`prefab_${safeName}`);
      const activeMat = stagedAssets.find((a) => a.kind === 'material');
      const prefabYaml = generateUnityPrefabYaml(
        safeName,
        meshGuid,
        activeMat?.guid ?? null,
        metrics,
      );
      const enc = new TextEncoder();

      upsertAssets([
        {
          id: meshGuid,
          name: `${safeName}.obj`,
          unityPath: `Assets/UnityForge/Models/${safeName}.obj`,
          guid: meshGuid,
          kind: 'model',
          content: objText,
          metaContent: generateUnityMeta(meshGuid, 'model'),
          byteSize: enc.encode(objText).byteLength,
          createdAt: Date.now(),
        },
        {
          id: prefabGuid,
          name: `${safeName}.prefab`,
          unityPath: `Assets/UnityForge/Prefabs/${safeName}.prefab`,
          guid: prefabGuid,
          kind: 'prefab',
          content: prefabYaml,
          metaContent: generateUnityMeta(prefabGuid, 'prefab'),
          byteSize: enc.encode(prefabYaml).byteLength,
          createdAt: Date.now(),
        },
      ]);
    },
    [propConfig.name, stagedAssets, upsertAssets],
  );

  const handleStageMaterial = useCallback(
    (maps: BakedPbrMaps, matYaml: string, shaderCode: string) => {
      const safeName = materialConfig.name.replace(/[^A-Za-z0-9_-]/g, '') || 'ForgeMaterial';
      const gAlbedo = createUnityGuid(`${safeName}_albedo`);
      const gNormal = createUnityGuid(`${safeName}_normal`);
      const gMetallic = createUnityGuid(`${safeName}_metallic`);
      const gAo = createUnityGuid(`${safeName}_ao`);
      const gMat = createUnityGuid(`${safeName}_mat`);
      const gShader = createUnityGuid(`${safeName}_shader`);
      const enc = new TextEncoder();

      upsertAssets([
        {
          id: gAlbedo,
          name: `${safeName}_BaseMap.png`,
          unityPath: `Assets/UnityForge/Textures/${safeName}_BaseMap.png`,
          guid: gAlbedo,
          kind: 'texture',
          content: maps.albedoBytes,
          metaContent: generateUnityMeta(gAlbedo, 'texture'),
          byteSize: maps.albedoBytes.byteLength,
          createdAt: Date.now(),
        },
        {
          id: gNormal,
          name: `${safeName}_Normal.png`,
          unityPath: `Assets/UnityForge/Textures/${safeName}_Normal.png`,
          guid: gNormal,
          kind: 'texture',
          content: maps.normalBytes,
          metaContent: generateUnityMeta(gNormal, 'texture', { isNormalMap: true }),
          byteSize: maps.normalBytes.byteLength,
          createdAt: Date.now(),
        },
        {
          id: gMetallic,
          name: `${safeName}_MetallicSmoothness.png`,
          unityPath: `Assets/UnityForge/Textures/${safeName}_MetallicSmoothness.png`,
          guid: gMetallic,
          kind: 'texture',
          content: maps.metallicBytes,
          metaContent: generateUnityMeta(gMetallic, 'texture', { isLinearData: true }),
          byteSize: maps.metallicBytes.byteLength,
          createdAt: Date.now(),
        },
        {
          id: gAo,
          name: `${safeName}_AO.png`,
          unityPath: `Assets/UnityForge/Textures/${safeName}_AO.png`,
          guid: gAo,
          kind: 'texture',
          content: maps.aoBytes,
          metaContent: generateUnityMeta(gAo, 'texture', { isLinearData: true }),
          byteSize: maps.aoBytes.byteLength,
          createdAt: Date.now(),
        },
        {
          id: gMat,
          name: `${safeName}.mat`,
          unityPath: `Assets/UnityForge/Materials/${safeName}.mat`,
          guid: gMat,
          kind: 'material',
          content: matYaml,
          metaContent: generateUnityMeta(gMat, 'material'),
          byteSize: enc.encode(matYaml).byteLength,
          createdAt: Date.now(),
        },
        {
          id: gShader,
          name: `${safeName}_Lit.shader`,
          unityPath: `Assets/UnityForge/Shaders/${safeName}_Lit.shader`,
          guid: gShader,
          kind: 'shader',
          content: shaderCode,
          metaContent: generateUnityMeta(gShader, 'shader'),
          byteSize: enc.encode(shaderCode).byteLength,
          createdAt: Date.now(),
        },
      ]);
    },
    [materialConfig.name, upsertAssets],
  );

  const handleStageScript = useCallback(
    (code: string, meta: string, className: string) => {
      const guid = createUnityGuid(`script_${className}`);
      const enc = new TextEncoder();
      upsertAssets([
        {
          id: guid,
          name: `${className}.cs`,
          unityPath: `Assets/UnityForge/Scripts/${className}.cs`,
          guid,
          kind: 'script',
          content: code,
          metaContent: meta,
          byteSize: enc.encode(code).byteLength,
          createdAt: Date.now(),
        },
      ]);
    },
    [upsertAssets],
  );

  const handleRemoveAsset = useCallback((id: string) => {
    setStagedAssets((prev) => {
      const next = prev.filter((a) => a.id !== id);
      saveAssetsToStorage(next);
      return next;
    });
  }, []);

  const handleGlobalExport = async () => {
    let assetsToExport = stagedAssets;
    // Include current live 3D prop automatically if not yet staged
    if (propExportRef.current) {
      const exported = propExportRef.current();
      if (exported) {
        const safeName = propConfig.name.replace(/[^A-Za-z0-9_-]/g, '') || 'UnityProp';
        const meshPath = `Assets/UnityForge/Models/${safeName}.obj`;
        if (!assetsToExport.some((a) => a.unityPath === meshPath)) {
          handleStageProp(exported.objText, exported.metrics);
          const meshGuid = createUnityGuid(`mesh_${safeName}`);
          const prefabGuid = createUnityGuid(`prefab_${safeName}`);
          const activeMat = assetsToExport.find((a) => a.kind === 'material');
          const prefabYaml = generateUnityPrefabYaml(
            safeName,
            meshGuid,
            activeMat?.guid ?? null,
            exported.metrics,
          );
          const enc = new TextEncoder();
          assetsToExport = [
            ...assetsToExport,
            {
              id: meshGuid,
              name: `${safeName}.obj`,
              unityPath: meshPath,
              guid: meshGuid,
              kind: 'model',
              content: exported.objText,
              metaContent: generateUnityMeta(meshGuid, 'model'),
              byteSize: enc.encode(exported.objText).byteLength,
              createdAt: Date.now(),
            },
            {
              id: prefabGuid,
              name: `${safeName}.prefab`,
              unityPath: `Assets/UnityForge/Prefabs/${safeName}.prefab`,
              guid: prefabGuid,
              kind: 'prefab',
              content: prefabYaml,
              metaContent: generateUnityMeta(prefabGuid, 'prefab'),
              byteSize: enc.encode(prefabYaml).byteLength,
              createdAt: Date.now(),
            },
          ];
        }
      }
    }

    if (assetsToExport.length === 0) {
      assetsToExport = await buildStarterAssets();
    }

    const pkgBytes = buildUnityPackageArchive(assetsToExport);
    const safePkg = packageName.replace(/[^A-Za-z0-9_-]/g, '') || 'UnityForge_AssetPack';
    triggerDownload(pkgBytes, `${safePkg}.unitypackage`, 'application/gzip');
  };

  const navItems: Array<{ id: StudioSection; label: string }> = [
    { id: 'props', label: '3D Props' },
    { id: 'materials', label: 'PBR Materials' },
    { id: 'scripts', label: 'C# Scripts' },
    { id: 'package', label: 'Asset Package' },
  ];

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-[#111317] text-[#F3F4F6]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="flex items-center justify-between gap-8 px-6 h-14 border-b border-white/[0.08] bg-[#14171D] shrink-0 z-30">
        {/* Zone 1: Single-element brand wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setSection('props');
          }}
          className="text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          UnityForge
        </a>

        {/* Zone 2: 4 concise single-line text nav links */}
        <nav className="flex items-center gap-6 overflow-x-auto">
          {navItems.map((item) => {
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 border-b-2 cursor-pointer ${
                  active
                    ? 'text-white border-[#3B82F6]'
                    : 'text-[#9CA3AF] border-transparent hover:text-white'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action CTA */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={handleGlobalExport}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export .unitypackage</span>
          </button>
        </div>
      </header>

      {/* Main Studio Workspace */}
      <main className="flex-1 min-h-0 relative">
        {section === 'props' && (
          <PropStudioView
            config={propConfig}
            onChange={setPropConfig}
            onStageProp={handleStageProp}
            onMetricsUpdate={(m) => {
              latestMetricsRef.current = m;
            }}
            exportTriggerRef={propExportRef}
          />
        )}

        {section === 'materials' && (
          <MaterialBakerView
            config={materialConfig}
            onChange={setMaterialConfig}
            onStageMaterial={handleStageMaterial}
          />
        )}

        {section === 'scripts' && (
          <ScriptStudioView
            config={scriptConfig}
            onChange={setScriptConfig}
            onStageScript={handleStageScript}
          />
        )}

        {section === 'package' && (
          <PackageManagerView
            assets={stagedAssets}
            packageName={packageName}
            onChangePackageName={setPackageName}
            onRemoveAsset={handleRemoveAsset}
            onResetPack={buildStarterAssets}
          />
        )}
      </main>
    </div>
  );
}
