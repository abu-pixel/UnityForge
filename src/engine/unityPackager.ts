import { gzipSync, zipSync } from 'fflate';
import type { PropMetrics, StagedUnityAsset } from '../types/unityAssets';

/**
 * Generates a deterministic or random 32-character lowercase hex GUID matching Unity's .meta format.
 */
export function createUnityGuid(seed?: string): string {
  if (!seed) {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  let h3 = 0x243f6a88;
  let h4 = 0xb7e15162;
  for (let i = 0; i < seed.length; i++) {
    const ch = seed.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193);
    h2 = Math.imul(h2 ^ (ch + 17), 0x85ebca6b);
    h3 = Math.imul(h3 ^ (ch + 53), 0xc2b2ae35);
    h4 = Math.imul(h4 ^ (ch + 97), 0x27d4eb2f);
  }
  const toHex8 = (n: number) => (n >>> 0).toString(16).padStart(8, '0');
  return toHex8(h1) + toHex8(h2) + toHex8(h3) + toHex8(h4);
}

export function generateUnityMeta(
  guid: string,
  kind: StagedUnityAsset['kind'],
  options?: { isNormalMap?: boolean; isLinearData?: boolean },
): string {
  if (kind === 'script') {
    return `fileFormatVersion: 2
guid: ${guid}
MonoImporter:
  externalObjects: {}
  serializedVersion: 2
  defaultReferences: []
  executionOrder: 0
  icon: {instanceID: 0}
  userData: 
  assetBundleName: 
  assetBundleVariant: 
`;
  }

  if (kind === 'texture') {
    const texType = options?.isNormalMap ? 1 : 0;
    const srgb = options?.isNormalMap || options?.isLinearData ? 0 : 1;
    return `fileFormatVersion: 2
guid: ${guid}
TextureImporter:
  internalIDToNameTable: []
  externalObjects: {}
  serializedVersion: 12
  mipmaps:
    mipMapMode: 0
    enableMipMap: 1
    sRGBTexture: ${srgb}
    linearTexture: ${srgb === 0 ? 1 : 0}
    fadeOut: 0
    borderMipMap: 0
    mipMapsPreserveCoverage: 0
    alphaTestReferenceValue: 0.5
    mipMapFadeDistanceStart: 1
    mipMapFadeDistanceEnd: 3
  textureFormat: 1
  maxTextureSize: 2048
  textureCompression: 1
  compressionQuality: 50
  textureType: ${texType}
  userData: 
  assetBundleName: 
  assetBundleVariant: 
`;
  }

  if (kind === 'model') {
    return `fileFormatVersion: 2
guid: ${guid}
ModelImporter:
  serializedVersion: 21300
  internalIDToNameTable: []
  externalObjects: {}
  materials:
    materialImportMode: 2
    materialName: 0
    materialSearch: 1
  animations:
    legacyGenerateAnimations: 4
    importAnimation: 0
  meshes:
    lODScreenPercentages: []
    globalScale: 1
    meshCompression: 0
    addColliders: 0
    useSRGBMaterialColor: 1
    importVisibility: 1
    importCameras: 0
    importLights: 0
    preserveHierarchy: 0
  userData: 
  assetBundleName: 
  assetBundleVariant: 
`;
  }

  if (kind === 'shader') {
    return `fileFormatVersion: 2
guid: ${guid}
ShaderImporter:
  externalObjects: {}
  defaultTextures: []
  nonModifiableTextures: []
  userData: 
  assetBundleName: 
  assetBundleVariant: 
`;
  }

  // material / prefab
  return `fileFormatVersion: 2
guid: ${guid}
NativeFormatImporter:
  externalObjects: {}
  mainObjectFileID: 0
  userData: 
  assetBundleName: 
  assetBundleVariant: 
`;
}

export function generateUnityPrefabYaml(
  propName: string,
  meshGuid: string,
  materialGuid: string | null,
  metrics: PropMetrics,
): string {
  const matRef = materialGuid
    ? `{fileID: 2100000, guid: ${materialGuid}, type: 2}`
    : `{fileID: 10303, guid: 0000000000000000f000000000000000, type: 0}`;

  return `%YAML 1.1
%TAG !u! tag:unity3d.com,2011:
--- !u!1 &100000
GameObject:
  m_ObjectHideFlags: 0
  m_CorrespondingSourceObject: {fileID: 0}
  m_PrefabInstance: {fileID: 0}
  m_PrefabAsset: {fileID: 0}
  serializedVersion: 6
  m_Component:
  - component: {fileID: 400000}
  - component: {fileID: 3300000}
  - component: {fileID: 2300000}
  - component: {fileID: 6500000}
  m_Layer: 0
  m_Name: ${propName}
  m_TagString: Untagged
  m_Icon: {fileID: 0}
  m_NavMeshLayer: 0
  m_StaticEditorFlags: 0
  m_IsActive: 1
--- !u!4 &400000
Transform:
  m_ObjectHideFlags: 0
  m_CorrespondingSourceObject: {fileID: 0}
  m_PrefabInstance: {fileID: 0}
  m_PrefabAsset: {fileID: 0}
  m_GameObject: {fileID: 100000}
  m_LocalRotation: {x: 0, y: 0, z: 0, w: 1}
  m_LocalPosition: {x: 0, y: 0, z: 0}
  m_LocalScale: {x: 1, y: 1, z: 1}
  m_Children: []
  m_Father: {fileID: 0}
--- !u!33 &3300000
MeshFilter:
  m_ObjectHideFlags: 0
  m_CorrespondingSourceObject: {fileID: 0}
  m_PrefabInstance: {fileID: 0}
  m_PrefabAsset: {fileID: 0}
  m_GameObject: {fileID: 100000}
  m_Mesh: {fileID: 4300000, guid: ${meshGuid}, type: 3}
--- !u!23 &2300000
MeshRenderer:
  m_ObjectHideFlags: 0
  m_CorrespondingSourceObject: {fileID: 0}
  m_PrefabInstance: {fileID: 0}
  m_PrefabAsset: {fileID: 0}
  m_GameObject: {fileID: 100000}
  m_Enabled: 1
  m_CastShadows: 1
  m_ReceiveShadows: 1
  m_Materials:
  - ${matRef}
--- !u!65 &6500000
BoxCollider:
  m_ObjectHideFlags: 0
  m_CorrespondingSourceObject: {fileID: 0}
  m_PrefabInstance: {fileID: 0}
  m_PrefabAsset: {fileID: 0}
  m_GameObject: {fileID: 100000}
  m_IsTrigger: 0
  m_Size: {x: ${metrics.boundsSize[0]}, y: ${metrics.boundsSize[1]}, z: ${metrics.boundsSize[2]}}
  m_Center: {x: ${metrics.boundsCenter[0]}, y: ${metrics.boundsCenter[1]}, z: ${metrics.boundsCenter[2]}}
`;
}

// POSIX ustar TAR encoder for genuine .unitypackage (.tar.gz) archives
function writeTarString(buf: Uint8Array, offset: number, str: string, length: number) {
  const encoded = new TextEncoder().encode(str);
  for (let i = 0; i < length && i < encoded.length; i++) {
    buf[offset + i] = encoded[i];
  }
}

function writeTarOctal(buf: Uint8Array, offset: number, value: number, length: number) {
  const oct = Math.floor(value).toString(8).padStart(length - 1, '0');
  writeTarString(buf, offset, oct, length - 1);
  buf[offset + length - 1] = 0;
}

function createTarEntry(name: string, data: Uint8Array, isDir = false): Uint8Array {
  const header = new Uint8Array(512);
  writeTarString(header, 0, name, 100);
  writeTarString(header, 100, isDir ? '0000755\0' : '0000644\0', 8);
  writeTarString(header, 108, '0000000\0', 8);
  writeTarString(header, 116, '0000000\0', 8);
  writeTarOctal(header, 124, isDir ? 0 : data.length, 12);
  writeTarOctal(header, 136, Math.floor(Date.now() / 1000), 12);
  // Checksum placeholder = 8 spaces
  for (let i = 148; i < 156; i++) header[i] = 32;
  header[156] = isDir ? 53 : 48; // '5' dir, '0' file
  writeTarString(header, 257, 'ustar', 6);
  writeTarString(header, 263, '00', 2);

  let checksum = 0;
  for (let i = 0; i < 512; i++) checksum += header[i];
  const chkStr = checksum.toString(8).padStart(6, '0') + '\0 ';
  writeTarString(header, 148, chkStr, 8);

  if (isDir || data.length === 0) {
    return header;
  }

  const paddedSize = Math.ceil(data.length / 512) * 512;
  const result = new Uint8Array(512 + paddedSize);
  result.set(header, 0);
  result.set(data, 512);
  return result;
}

export function buildUnityPackageArchive(assets: StagedUnityAsset[]): Uint8Array {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];

  for (const asset of assets) {
    const dirName = `${asset.guid}/`;
    chunks.push(createTarEntry(dirName, new Uint8Array(0), true));

    const pathnameBytes = encoder.encode(asset.unityPath);
    chunks.push(createTarEntry(`${asset.guid}/pathname`, pathnameBytes));

    const assetBytes =
      typeof asset.content === 'string' ? encoder.encode(asset.content) : asset.content;
    chunks.push(createTarEntry(`${asset.guid}/asset`, assetBytes));

    const metaBytes = encoder.encode(asset.metaContent);
    chunks.push(createTarEntry(`${asset.guid}/asset.meta`, metaBytes));
  }

  // Two 512-byte zero blocks terminate a POSIX tar archive
  chunks.push(new Uint8Array(1024));

  const totalLen = chunks.reduce((sum, c) => sum + c.length, 0);
  const tarBuffer = new Uint8Array(totalLen);
  let offset = 0;
  for (const chunk of chunks) {
    tarBuffer.set(chunk, offset);
    offset += chunk.length;
  }

  return gzipSync(tarBuffer, { level: 6 });
}

export function buildRawZipArchive(assets: StagedUnityAsset[]): Uint8Array {
  const encoder = new TextEncoder();
  const files: Record<string, Uint8Array> = {};
  for (const asset of assets) {
    const assetBytes =
      typeof asset.content === 'string' ? encoder.encode(asset.content) : asset.content;
    files[asset.unityPath] = assetBytes;
    files[`${asset.unityPath}.meta`] = encoder.encode(asset.metaContent);
  }
  return zipSync(files, { level: 6 });
}

export function triggerDownload(bytes: Uint8Array | string, filename: string, mime = 'application/octet-stream') {
  const data = typeof bytes === 'string' ? new TextEncoder().encode(bytes) : bytes;
  const copy = new Uint8Array(data.byteLength);
  copy.set(data);
  const blob = new Blob([copy.buffer], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
