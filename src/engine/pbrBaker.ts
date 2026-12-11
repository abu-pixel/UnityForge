import type { MaterialConfig, MaterialPatternId } from '../types/unityAssets';

export interface BakedPbrMaps {
  albedoUrl: string;
  normalUrl: string;
  metallicUrl: string;
  aoUrl: string;
  albedoBytes: Uint8Array;
  normalBytes: Uint8Array;
  metallicBytes: Uint8Array;
  aoBytes: Uint8Array;
}

export const MATERIAL_PATTERNS: Array<{ id: MaterialPatternId; label: string }> = [
  { id: 'diamond_plate', label: 'Diamond Tread' },
  { id: 'hex_panel', label: 'Hex Tech Panel' },
  { id: 'weathered_concrete', label: 'Cast Concrete' },
  { id: 'cobblestone', label: 'Stone Masonry' },
  { id: 'rusted_hull', label: 'Industrial Hull' },
  { id: 'timber_planks', label: 'Timber Planks' },
];

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function hash2d(ix: number, iy: number, period: number): number {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function tileableNoise(u: number, v: number, freq: number): number {
  const x = u * freq;
  const y = v * freq;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const a = hash2d(ix, iy, freq);
  const b = hash2d(ix + 1, iy, freq);
  const c = hash2d(ix, iy + 1, freq);
  const d = hash2d(ix + 1, iy + 1, freq);

  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(u: number, v: number, baseFreq: number): number {
  return (
    tileableNoise(u, v, baseFreq) * 0.55 +
    tileableNoise(u, v, baseFreq * 2) * 0.3 +
    tileableNoise(u, v, baseFreq * 4) * 0.15
  );
}

function samplePatternHeight(
  pattern: MaterialPatternId,
  u: number,
  v: number,
  tiling: number,
  wear: number,
): { height: number; mask: number } {
  const tu = (u * tiling) % 1;
  const tv = (v * tiling) % 1;
  const n = fbm(u, v, 8);
  const micro = fbm(u, v, 24);

  let h = 0.5;
  let mask = 0;

  if (pattern === 'diamond_plate') {
    const gx = ((tu * 4) % 1) - 0.5;
    const gy = ((tv * 4) % 1) - 0.5;
    const cell = (Math.floor(tu * 4) + Math.floor(tv * 4)) % 2;
    const rx = cell === 0 ? gx + gy : gx - gy;
    const ry = cell === 0 ? gx - gy : gx + gy;
    const diamond = Math.max(0, 1 - Math.abs(rx) * 3.8) * Math.max(0, 1 - Math.abs(ry) * 1.9);
    const bump = Math.min(1, diamond * 1.8);
    h = 0.35 + bump * 0.5 + (micro - 0.5) * wear * 0.2;
    mask = bump;
  } else if (pattern === 'hex_panel') {
    const scaleX = tu * 3;
    const scaleY = tv * 3 * 1.1547;
    const row = Math.floor(scaleY);
    const lx = ((scaleX + (row % 2) * 0.5) % 1) - 0.5;
    const ly = (scaleY % 1) - 0.5;
    const dist = Math.max(Math.abs(lx) * 0.866 + Math.abs(ly) * 0.5, Math.abs(ly));
    const bevel = Math.max(0, Math.min(1, (0.46 - dist) * 14));
    h = 0.22 + bevel * 0.65 + (micro - 0.5) * wear * 0.18;
    mask = 1 - bevel;
  } else if (pattern === 'weathered_concrete') {
    const seamX = Math.min(tu, 1 - tu);
    const seamY = Math.min(tv, 1 - tv);
    const groove = Math.min(seamX, seamY) < 0.02 ? 0 : 1;
    const pit = n < 0.28 ? (0.28 - n) * 1.4 : 0;
    h = (0.65 + (n - 0.5) * 0.35 + (micro - 0.5) * 0.22 - pit * wear) * (0.55 + 0.45 * groove);
    mask = 1 - groove + pit * 0.6;
  } else if (pattern === 'cobblestone') {
    const rows = 4;
    const cols = 4;
    const row = Math.floor(tv * rows);
    const offset = (row % 2) * 0.5;
    const fx = ((tu * cols + offset) % 1) - 0.5;
    const fy = ((tv * rows) % 1) - 0.5;
    const edgeDist = Math.max(Math.abs(fx), Math.abs(fy));
    const mortar = Math.max(0, Math.min(1, (0.44 - edgeDist) * 10));
    const stoneVar = hash2d(Math.floor(tu * cols + offset), row, 16);
    h = 0.15 + mortar * (0.62 + stoneVar * 0.18 + (n - 0.5) * 0.2);
    mask = 1 - mortar;
  } else if (pattern === 'rusted_hull') {
    const seamX = Math.abs(tu - 0.5) < 0.015 || tu < 0.015 || tu > 0.985;
    const seamY = Math.abs(tv - 0.5) < 0.015 || tv < 0.015 || tv > 0.985;
    const seam = seamX || seamY ? 0.25 : 0.78;
    const rust = Math.max(0, n - (1 - wear) * 0.7);
    h = seam + (micro - 0.5) * 0.15 - rust * 0.25;
    mask = Math.min(1, rust * 2.2 + (seamX || seamY ? 0.7 : 0));
  } else {
    // timber_planks
    const planks = 4;
    const plankIdx = Math.floor(tv * planks);
    const fy = (tv * planks) % 1;
    const seam = fy < 0.04 || fy > 0.96 ? 0.15 : 1;
    const grain = Math.sin((tv * 38 + n * 4 + plankIdx * 1.7) * Math.PI) * 0.5 + 0.5;
    const offset = hash2d(plankIdx, 1, 16);
    h = seam * (0.52 + grain * 0.18 + offset * 0.12 + (micro - 0.5) * wear * 0.15);
    mask = seam < 0.5 ? 1 : grain * 0.35;
  }

  return {
    height: Math.max(0, Math.min(1, h)),
    mask: Math.max(0, Math.min(1, mask)),
  };
}

function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<{ url: string; bytes: Uint8Array }> {
  return new Promise((resolve) => {
    canvas.toBlob(async (blob) => {
      if (!blob) {
        resolve({ url: canvas.toDataURL('image/png'), bytes: new Uint8Array(0) });
        return;
      }
      const buf = await blob.arrayBuffer();
      const url = URL.createObjectURL(blob);
      resolve({ url, bytes: new Uint8Array(buf) });
    }, 'image/png');
  });
}

export async function bakePbrMaps(
  cfg: MaterialConfig,
  previewSize = 256,
): Promise<BakedPbrMaps> {
  const size = previewSize;
  const baseRgb = hexToRgb(cfg.baseColor);
  const accentRgb = hexToRgb(cfg.accentColor);

  const heights = new Float32Array(size * size);
  const masks = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const sample = samplePatternHeight(cfg.pattern, u, v, cfg.tiling, cfg.wear);
      heights[y * size + x] = sample.height;
      masks[y * size + x] = sample.mask;
    }
  }

  const albedoCanvas = document.createElement('canvas');
  const normalCanvas = document.createElement('canvas');
  const metallicCanvas = document.createElement('canvas');
  const aoCanvas = document.createElement('canvas');

  for (const c of [albedoCanvas, normalCanvas, metallicCanvas, aoCanvas]) {
    c.width = size;
    c.height = size;
  }

  const albedoCtx = albedoCanvas.getContext('2d')!;
  const normalCtx = normalCanvas.getContext('2d')!;
  const metallicCtx = metallicCanvas.getContext('2d')!;
  const aoCtx = aoCanvas.getContext('2d')!;

  const albedoImg = albedoCtx.createImageData(size, size);
  const normalImg = normalCtx.createImageData(size, size);
  const metallicImg = metallicCtx.createImageData(size, size);
  const aoImg = aoCtx.createImageData(size, size);

  const strength = cfg.normalStrength * 3.5;

  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const i = y * size + x;
      const p = i * 4;

      const h = heights[i];
      const m = masks[i];

      // Albedo blend between base and accent + cavity darkening
      const shade = 0.78 + h * 0.34;
      const r = Math.min(255, Math.max(0, (baseRgb[0] * (1 - m * 0.55) + accentRgb[0] * (m * 0.55)) * shade));
      const g = Math.min(255, Math.max(0, (baseRgb[1] * (1 - m * 0.55) + accentRgb[1] * (m * 0.55)) * shade));
      const b = Math.min(255, Math.max(0, (baseRgb[2] * (1 - m * 0.55) + accentRgb[2] * (m * 0.55)) * shade));
      albedoImg.data[p] = r;
      albedoImg.data[p + 1] = g;
      albedoImg.data[p + 2] = b;
      albedoImg.data[p + 3] = 255;

      // Sobel tangent-space normal
      const tl = heights[ym * size + xm];
      const t = heights[ym * size + x];
      const tr = heights[ym * size + xp];
      const l = heights[y * size + xm];
      const rH = heights[y * size + xp];
      const bl = heights[yp * size + xm];
      const bH = heights[yp * size + x];
      const br = heights[yp * size + xp];

      const dx = (tr + 2 * rH + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * bH + br - (tl + 2 * t + tr)) * strength;
      const nz = 1.0;
      const len = Math.hypot(dx, dy, nz);

      normalImg.data[p] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      normalImg.data[p + 1] = Math.round(((dy / len) * 0.5 + 0.5) * 255);
      normalImg.data[p + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
      normalImg.data[p + 3] = 255;

      // Unity MetallicGlossMap: RGB = Metallic, A = Smoothness
      const metVal = Math.round(Math.max(0, Math.min(1, cfg.metallic * (1 - m * cfg.wear * 0.4))) * 255);
      const smoothVal = Math.round(
        Math.max(0, Math.min(1, cfg.smoothness * (0.75 + h * 0.35 - m * cfg.wear * 0.3))) * 255,
      );
      metallicImg.data[p] = metVal;
      metallicImg.data[p + 1] = metVal;
      metallicImg.data[p + 2] = metVal;
      metallicImg.data[p + 3] = smoothVal;

      // Ambient Occlusion
      const aoVal = Math.round(Math.max(0.2, Math.min(1, 0.45 + h * 0.65 - m * 0.15)) * 255);
      aoImg.data[p] = aoVal;
      aoImg.data[p + 1] = aoVal;
      aoImg.data[p + 2] = aoVal;
      aoImg.data[p + 3] = 255;
    }
  }

  albedoCtx.putImageData(albedoImg, 0, 0);
  normalCtx.putImageData(normalImg, 0, 0);
  metallicCtx.putImageData(metallicImg, 0, 0);
  aoCtx.putImageData(aoImg, 0, 0);

  const [albedoRes, normalRes, metallicRes, aoRes] = await Promise.all([
    canvasToPngBytes(albedoCanvas),
    canvasToPngBytes(normalCanvas),
    canvasToPngBytes(metallicCanvas),
    canvasToPngBytes(aoCanvas),
  ]);

  return {
    albedoUrl: albedoRes.url,
    normalUrl: normalRes.url,
    metallicUrl: metallicRes.url,
    aoUrl: aoRes.url,
    albedoBytes: albedoRes.bytes,
    normalBytes: normalRes.bytes,
    metallicBytes: metallicRes.bytes,
    aoBytes: aoRes.bytes,
  };
}

export function generateUnityMaterialYaml(
  cfg: MaterialConfig,
  guids: { albedo: string; normal: string; metallic: string; ao: string },
): string {
  const [r, g, b] = hexToRgb(cfg.baseColor).map((v) => (v / 255).toFixed(4));
  const [er, eg, eb] = hexToRgb(cfg.emissionColor).map((v) =>
    ((v / 255) * cfg.emissionIntensity).toFixed(4),
  );
  const shaderGuid =
    cfg.pipeline === 'URP'
      ? '933532a4fcc9baf4fa0491de14d08ed7'
      : cfg.pipeline === 'HDRP'
        ? '6e4ae4064600d784cab1e41c2e6f1d2c'
        : '0000000000000000f000000000000000';

  const baseTexKey = cfg.pipeline === 'BuiltIn' ? '_MainTex' : '_BaseMap';
  const colorKey = cfg.pipeline === 'BuiltIn' ? '_Color' : '_BaseColor';

  return `%YAML 1.1
%TAG !u! tag:unity3d.com,2011:
--- !u!21 &2100000
Material:
  serializedVersion: 8
  m_ObjectHideFlags: 0
  m_CorrespondingSourceObject: {fileID: 0}
  m_PrefabInstance: {fileID: 0}
  m_PrefabAsset: {fileID: 0}
  m_Name: ${cfg.name}
  m_Shader: {fileID: 4800000, guid: ${shaderGuid}, type: 3}
  m_Parent: {fileID: 0}
  m_ModifiedSerializedProperties: 0
  m_ValidKeywords:
  - _METALLICSPECGLOSSMAP
  - _NORMALMAP
  ${cfg.emissionIntensity > 0 ? '- _EMISSION' : ''}
  m_LightmapFlags: 4
  m_EnableInstancingVariants: 1
  m_DoubleSidedGI: 0
  m_CustomRenderQueue: -1
  m_SavedProperties:
    serializedVersion: 3
    m_TexEnvs:
    - ${baseTexKey}:
        m_Texture: {fileID: 2800000, guid: ${guids.albedo}, type: 3}
        m_Scale: {x: ${cfg.tiling}, y: ${cfg.tiling}}
        m_Offset: {x: 0, y: 0}
    - _BumpMap:
        m_Texture: {fileID: 2800000, guid: ${guids.normal}, type: 3}
        m_Scale: {x: ${cfg.tiling}, y: ${cfg.tiling}}
        m_Offset: {x: 0, y: 0}
    - _MetallicGlossMap:
        m_Texture: {fileID: 2800000, guid: ${guids.metallic}, type: 3}
        m_Scale: {x: ${cfg.tiling}, y: ${cfg.tiling}}
        m_Offset: {x: 0, y: 0}
    - _OcclusionMap:
        m_Texture: {fileID: 2800000, guid: ${guids.ao}, type: 3}
        m_Scale: {x: ${cfg.tiling}, y: ${cfg.tiling}}
        m_Offset: {x: 0, y: 0}
    m_Floats:
    - _BumpScale: ${cfg.normalStrength.toFixed(2)}
    - _Metallic: ${cfg.metallic.toFixed(2)}
    - _Smoothness: ${cfg.smoothness.toFixed(2)}
    - _OcclusionStrength: 1
    m_Colors:
    - ${colorKey}: {r: ${r}, g: ${g}, b: ${b}, a: 1}
    - _EmissionColor: {r: ${er}, g: ${eg}, b: ${eb}, a: 1}
`;
}

export function generateUrpShaderCode(cfg: MaterialConfig): string {
  const [r, g, b] = hexToRgb(cfg.baseColor).map((v) => (v / 255).toFixed(3));
  return `Shader "UnityForge/URP/${cfg.name}_Lit"
{
    Properties
    {
        _BaseColor ("Base Color", Color) = (${r}, ${g}, ${b}, 1)
        _BaseMap ("Albedo (sRGB)", 2D) = "white" {}
        _BumpMap ("Normal Map", 2D) = "bump" {}
        _BumpScale ("Normal Strength", Range(0, 2)) = ${cfg.normalStrength.toFixed(2)}
        _MetallicGlossMap ("Metallic (R) Smoothness (A)", 2D) = "white" {}
        _Metallic ("Metallic", Range(0, 1)) = ${cfg.metallic.toFixed(2)}
        _Smoothness ("Smoothness", Range(0, 1)) = ${cfg.smoothness.toFixed(2)}
        _OcclusionMap ("Ambient Occlusion", 2D) = "white" {}
    }

    SubShader
    {
        Tags { "RenderType"="Opaque" "RenderPipeline"="UniversalPipeline" }
        LOD 300

        Pass
        {
            Name "ForwardLit"
            Tags { "LightMode"="UniversalForward" }

            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE
            #pragma multi_compile_instancing

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"

            struct Attributes
            {
                float4 positionOS : POSITION;
                float3 normalOS   : NORMAL;
                float4 tangentOS  : TANGENT;
                float2 uv         : TEXCOORD0;
                UNITY_VERTEX_INPUT_INSTANCE_ID
            };

            struct Varyings
            {
                float4 positionHCS : SV_POSITION;
                float2 uv          : TEXCOORD0;
                float3 positionWS  : TEXCOORD1;
                half3  normalWS    : TEXCOORD2;
                half4  tangentWS   : TEXCOORD3;
            };

            TEXTURE2D(_BaseMap);          SAMPLER(sampler_BaseMap);
            TEXTURE2D(_BumpMap);          SAMPLER(sampler_BumpMap);
            TEXTURE2D(_MetallicGlossMap); SAMPLER(sampler_MetallicGlossMap);
            TEXTURE2D(_OcclusionMap);     SAMPLER(sampler_OcclusionMap);

            CBUFFER_START(UnityPerMaterial)
                float4 _BaseMap_ST;
                half4  _BaseColor;
                half   _BumpScale;
                half   _Metallic;
                half   _Smoothness;
            CBUFFER_END

            Varyings vert(Attributes IN)
            {
                Varyings OUT;
                UNITY_SETUP_INSTANCE_ID(IN);
                VertexPositionInputs posInputs = GetVertexPositionInputs(IN.positionOS.xyz);
                VertexNormalInputs normInputs = GetVertexNormalInputs(IN.normalOS, IN.tangentOS);
                OUT.positionHCS = posInputs.positionCS;
                OUT.positionWS  = posInputs.positionWS;
                OUT.normalWS    = normInputs.normalWS;
                OUT.tangentWS   = half4(normInputs.tangentWS, IN.tangentOS.w);
                OUT.uv          = TRANSFORM_TEX(IN.uv, _BaseMap);
                return OUT;
            }

            half4 frag(Varyings IN) : SV_Target
            {
                half4 albedo = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, IN.uv) * _BaseColor;
                half4 metSmooth = SAMPLE_TEXTURE2D(_MetallicGlossMap, sampler_MetallicGlossMap, IN.uv);
                half ao = SAMPLE_TEXTURE2D(_OcclusionMap, sampler_OcclusionMap, IN.uv).r;
                half3 normalTS = UnpackNormalScale(SAMPLE_TEXTURE2D(_BumpMap, sampler_BumpMap, IN.uv), _BumpScale);

                half3 bitangent = cross(IN.normalWS, IN.tangentWS.xyz) * IN.tangentWS.w;
                half3 normalWS = normalize(mul(normalTS, half3x3(IN.tangentWS.xyz, bitangent, IN.normalWS)));

                InputData inputData = (InputData)0;
                inputData.positionWS = IN.positionWS;
                inputData.normalWS = normalWS;
                inputData.viewDirectionWS = GetWorldSpaceNormalizeViewDir(IN.positionWS);
                inputData.shadowCoord = TransformWorldToShadowCoord(IN.positionWS);

                SurfaceData surfaceData = (SurfaceData)0;
                surfaceData.albedo = albedo.rgb;
                surfaceData.metallic = metSmooth.r * _Metallic;
                surfaceData.smoothness = metSmooth.a * _Smoothness;
                surfaceData.occlusion = ao;
                surfaceData.alpha = 1.0h;

                return UniversalFragmentPBR(inputData, surfaceData);
            }
            ENDHLSL
        }
    }
}
`;
}
