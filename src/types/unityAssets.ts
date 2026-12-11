export type StudioSection = 'props' | 'materials' | 'scripts' | 'package';

export type PropPresetId =
  | 'supply_crate'
  | 'scifi_beacon'
  | 'lantern_post'
  | 'valve_assembly'
  | 'fuel_drum';

export type FinishId =
  | 'brushed_titanium'
  | 'tactical_olive'
  | 'hazard_amber'
  | 'weathered_bronze'
  | 'ceramic_white'
  | 'cobalt_alloy';

export type CameraPreset = 'iso' | 'front' | 'top' | 'reset';

export interface PropConfig {
  preset: PropPresetId;
  name: string;
  finish: FinishId;
  widthScale: number;
  heightScale: number;
  detailSegments: number;
  wearLevel: number;
  emissiveBoost: number;
  explodeFactor: number;
  showWireframe: boolean;
  showCollider: boolean;
  turntable: boolean;
}

export interface PropMetrics {
  triangles: number;
  vertices: number;
  submeshes: number;
  boundsSize: [number, number, number];
  boundsCenter: [number, number, number];
}

export type MaterialPatternId =
  | 'diamond_plate'
  | 'hex_panel'
  | 'weathered_concrete'
  | 'cobblestone'
  | 'rusted_hull'
  | 'timber_planks';

export type RenderPipelineTarget = 'URP' | 'HDRP' | 'BuiltIn';

export interface MaterialConfig {
  name: string;
  pattern: MaterialPatternId;
  pipeline: RenderPipelineTarget;
  baseColor: string;
  accentColor: string;
  tiling: number;
  wear: number;
  normalStrength: number;
  metallic: number;
  smoothness: number;
  emissionColor: string;
  emissionIntensity: number;
  resolution: 512 | 1024;
}

export type ScriptTemplateId =
  | 'character_controller'
  | 'object_pool'
  | 'interactable_prop'
  | 'item_database'
  | 'procedural_animator';

export interface ScriptConfig {
  template: ScriptTemplateId;
  className: string;
  namespaceName: string;
  useNewInputSystem: boolean;
  includeXmlDocs: boolean;
  addRequireComponent: boolean;
  moveSpeed: number;
  interactionRange: number;
  poolDefaultCapacity: number;
}

export type UnityAssetKind =
  | 'model'
  | 'texture'
  | 'material'
  | 'shader'
  | 'prefab'
  | 'script';

export interface StagedUnityAsset {
  id: string;
  name: string;
  unityPath: string;
  guid: string;
  kind: UnityAssetKind;
  content: string | Uint8Array;
  metaContent: string;
  byteSize: number;
  createdAt: number;
}
