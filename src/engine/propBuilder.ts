import * as THREE from 'three';
import type { FinishId, PropConfig, PropMetrics, PropPresetId } from '../types/unityAssets';

export interface FinishPalette {
  id: FinishId;
  label: string;
  primary: string;
  secondary: string;
  accent: string;
  emissive: string;
  metalness: number;
  roughness: number;
}

export const FINISH_PALETTES: FinishPalette[] = [
  {
    id: 'brushed_titanium',
    label: 'Brushed Titanium',
    primary: '#7B8490',
    secondary: '#373D47',
    accent: '#D1D5DB',
    emissive: '#38BDF8',
    metalness: 0.88,
    roughness: 0.28,
  },
  {
    id: 'tactical_olive',
    label: 'Tactical Olive',
    primary: '#4B5741',
    secondary: '#2B302A',
    accent: '#C49A45',
    emissive: '#F59E0B',
    metalness: 0.25,
    roughness: 0.62,
  },
  {
    id: 'hazard_amber',
    label: 'Hazard Amber',
    primary: '#D9821E',
    secondary: '#262930',
    accent: '#E5E7EB',
    emissive: '#FBBF24',
    metalness: 0.35,
    roughness: 0.48,
  },
  {
    id: 'weathered_bronze',
    label: 'Weathered Bronze',
    primary: '#8B6242',
    secondary: '#352B25',
    accent: '#C9A87C',
    emissive: '#FB923C',
    metalness: 0.78,
    roughness: 0.36,
  },
  {
    id: 'ceramic_white',
    label: 'Ceramic White',
    primary: '#DCE1E8',
    secondary: '#39414E',
    accent: '#2563EB',
    emissive: '#60A5FA',
    metalness: 0.12,
    roughness: 0.34,
  },
  {
    id: 'cobalt_alloy',
    label: 'Cobalt Alloy',
    primary: '#2F4D7D',
    secondary: '#1E2430',
    accent: '#93C5FD',
    emissive: '#3B82F6',
    metalness: 0.72,
    roughness: 0.32,
  },
];

export const PROP_PRESETS: Array<{ id: PropPresetId; label: string; defaultName: string }> = [
  { id: 'supply_crate', label: 'Tactical Crate', defaultName: 'SupplyCrate_01' },
  { id: 'scifi_beacon', label: 'Signal Beacon', defaultName: 'SignalBeacon_01' },
  { id: 'lantern_post', label: 'Lantern Post', defaultName: 'LanternPost_01' },
  { id: 'valve_assembly', label: 'Valve Assembly', defaultName: 'ValveAssembly_01' },
  { id: 'fuel_drum', label: 'Industrial Drum', defaultName: 'FuelDrum_01' },
];

export function getFinishPalette(id: FinishId): FinishPalette {
  return FINISH_PALETTES.find((f) => f.id === id) ?? FINISH_PALETTES[0];
}

function createProceduralDetailTexture(
  primaryHex: string,
  accentHex: string,
  wear: number,
  pattern: 'panel' | 'hazard' | 'gauge',
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, size, size);

  if (pattern === 'panel') {
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.lineWidth = 4;
    ctx.strokeRect(24, 24, size - 48, size - 48);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 2;
    ctx.strokeRect(30, 30, size - 60, size - 60);

    // Subtle brushed micro-grain
    for (let y = 0; y < size; y += 3) {
      const alpha = (Math.sin(y * 0.7) * 0.5 + 0.5) * 0.045;
      ctx.fillStyle = `rgba(255,255,255,${alpha.toFixed(3)})`;
      ctx.fillRect(0, y, size, 1);
    }

    // Technical stencil stripe
    ctx.fillStyle = accentHex;
    ctx.globalAlpha = 0.25;
    ctx.fillRect(48, size - 90, size - 96, 18);
    ctx.globalAlpha = 1;
  } else if (pattern === 'hazard') {
    ctx.fillStyle = '#1D2026';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = accentHex;
    const stripeW = 48;
    for (let x = -size; x < size * 2; x += stripeW * 2) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + stripeW, 0);
      ctx.lineTo(x + stripeW - size, size);
      ctx.lineTo(x - size, size);
      ctx.closePath();
      ctx.fill();
    }
  } else if (pattern === 'gauge') {
    ctx.fillStyle = '#E8EBEF';
    ctx.fillRect(0, 0, size, size);
    const cx = size / 2;
    const cy = size / 2;
    ctx.strokeStyle = '#1F2937';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, 210, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * Math.PI * 1.5 + Math.PI * 0.75;
      const r1 = i % 4 === 0 ? 155 : 175;
      const r2 = 198;
      ctx.strokeStyle = i >= 19 ? '#DC2626' : '#111827';
      ctx.lineWidth = i % 4 === 0 ? 6 : 3;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
      ctx.stroke();
    }

    // Needle
    ctx.strokeStyle = '#DC2626';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(Math.PI * 1.78) * 145, cy + Math.sin(Math.PI * 1.78) * 145);
    ctx.stroke();

    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.arc(cx, cy, 20, 0, Math.PI * 2);
    ctx.fill();
  }

  // Deterministic edge wear speckles
  if (wear > 0.02) {
    const count = Math.floor(wear * 650);
    for (let i = 0; i < count; i++) {
      const rx = ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1;
      const ry = ((Math.sin(i * 78.233) * 43758.5453) % 1 + 1) % 1;
      const sz = 1 + (i % 4);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.22)' : 'rgba(255,255,255,0.16)';
      ctx.fillRect(rx * size, ry * size, sz, sz);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function registerPart(
  parent: THREE.Group,
  mesh: THREE.Object3D,
  name: string,
  explodeDir: [number, number, number],
) {
  mesh.name = name;
  mesh.userData.basePosition = mesh.position.clone();
  mesh.userData.explodeOffset = new THREE.Vector3(...explodeDir);
  mesh.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
  parent.add(mesh);
}

function createMaterials(
  config: PropConfig,
  isSoftwareGl: boolean,
  maxAnisotropy: number,
) {
  const palette = getFinishPalette(config.finish);
  const panelTex = createProceduralDetailTexture(
    palette.primary,
    palette.accent,
    config.wearLevel,
    'panel',
    maxAnisotropy,
  );
  const hazardTex = createProceduralDetailTexture(
    palette.secondary,
    palette.accent,
    config.wearLevel * 0.5,
    'hazard',
    maxAnisotropy,
  );
  const gaugeTex = createProceduralDetailTexture(
    '#FFFFFF',
    palette.accent,
    0,
    'gauge',
    maxAnisotropy,
  );

  const primaryMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: panelTex,
    metalness: palette.metalness,
    roughness: Math.min(0.95, Math.max(0.08, palette.roughness + config.wearLevel * 0.18)),
    clearcoat: palette.metalness < 0.4 ? 0.25 : 0.08,
    clearcoatRoughness: 0.35,
    anisotropy: palette.metalness > 0.65 ? 0.6 : 0,
    wireframe: config.showWireframe,
  });

  // Secondary structural dark trim (roughness delta >= 0.25)
  const secondaryMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(palette.secondary),
    metalness: Math.max(0.05, palette.metalness - 0.35),
    roughness: Math.min(0.95, palette.roughness + 0.32),
    wireframe: config.showWireframe,
  });

  // Bare machined metal accent (brackets, bolts, rings)
  const metalTrimMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(palette.accent),
    metalness: 0.92,
    roughness: 0.22,
    anisotropy: 0.75,
    wireframe: config.showWireframe,
  });

  // Hazard or rubberized grip
  const hazardMat = new THREE.MeshStandardMaterial({
    map: hazardTex,
    metalness: 0.15,
    roughness: 0.68,
    wireframe: config.showWireframe,
  });

  // Emissive status core
  const emissiveMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(palette.emissive),
    emissive: new THREE.Color(palette.emissive),
    emissiveIntensity: 0.6 + config.emissiveBoost * 2.4,
    roughness: 0.2,
    metalness: 0.1,
    wireframe: config.showWireframe,
  });

  // Optical glass dome / lens
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xeff6ff,
    metalness: 0,
    roughness: 0.06,
    transmission: isSoftwareGl ? 0 : 0.88,
    transparent: true,
    opacity: isSoftwareGl ? 0.38 : 1,
    ior: 1.52,
    thickness: 0.4,
    clearcoat: 1,
    depthWrite: false,
    wireframe: config.showWireframe,
  });

  const gaugeMat = new THREE.MeshStandardMaterial({
    map: gaugeTex,
    roughness: 0.25,
    metalness: 0.05,
    wireframe: config.showWireframe,
  });

  return {
    primaryMat,
    secondaryMat,
    metalTrimMat,
    hazardMat,
    emissiveMat,
    glassMat,
    gaugeMat,
    textures: [panelTex, hazardTex, gaugeTex],
  };
}

function buildSupplyCrate(
  group: THREE.Group,
  cfg: PropConfig,
  mats: ReturnType<typeof createMaterials>,
) {
  const w = 1.35 * cfg.widthScale;
  const h = 0.95 * cfg.heightScale;
  const d = 1.0 * cfg.widthScale;
  const segs = Math.max(1, Math.round(cfg.detailSegments / 8));

  // 1. Primary beveled hull using ExtrudeGeometry
  const shape = new THREE.Shape();
  const hw = w / 2 - 0.06;
  const hh = h / 2 - 0.06;
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();

  const hullGeo = new THREE.ExtrudeGeometry(shape, {
    depth: d - 0.12,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.06,
    bevelSegments: Math.min(4, segs + 1),
  });
  hullGeo.center();
  if (hullGeo.index) {
    hullGeo.computeTangents();
  }
  const hull = new THREE.Mesh(hullGeo, mats.primaryMat);
  hull.position.set(0, h / 2 + 0.04, 0);
  registerPart(group, hull, 'Hull_Body', [0, 0, 0]);

  // 2. Heavy base skid runners
  const skidGeo = new THREE.BoxGeometry(w * 0.96, 0.08, d * 0.22);
  const skidFront = new THREE.Mesh(skidGeo, mats.secondaryMat);
  skidFront.position.set(0, 0.04, d * 0.34);
  registerPart(group, skidFront, 'BaseSkid_Front', [0, -0.35, 0.2]);

  const skidBack = new THREE.Mesh(skidGeo, mats.secondaryMat);
  skidBack.position.set(0, 0.04, -d * 0.34);
  registerPart(group, skidBack, 'BaseSkid_Back', [0, -0.35, -0.2]);

  // 3. Top reinforced lid plate
  const lidGeo = new THREE.BoxGeometry(w * 0.92, 0.1, d * 0.92);
  const lid = new THREE.Mesh(lidGeo, mats.secondaryMat);
  lid.position.set(0, h + 0.04, 0);
  registerPart(group, lid, 'TopLid_Assembly', [0, 0.55, 0]);

  // 4. Hazard bumper trim strip
  const trimGeo = new THREE.BoxGeometry(w + 0.04, 0.11, d + 0.04);
  const trim = new THREE.Mesh(trimGeo, mats.hazardMat);
  trim.position.set(0, h * 0.62, 0);
  registerPart(group, trim, 'Hazard_Belt', [0, 0.12, 0]);

  // 5. Front locking clasps (2 latches)
  const latchGeo = new THREE.BoxGeometry(0.14, 0.26, 0.06);
  const latchL = new THREE.Mesh(latchGeo, mats.metalTrimMat);
  latchL.position.set(-w * 0.24, h * 0.85, d / 2 + 0.03);
  registerPart(group, latchL, 'Latch_Left', [-0.1, 0.25, 0.45]);

  const latchR = new THREE.Mesh(latchGeo, mats.metalTrimMat);
  latchR.position.set(w * 0.24, h * 0.85, d / 2 + 0.03);
  registerPart(group, latchR, 'Latch_Right', [0.1, 0.25, 0.45]);

  // 6. Side carry handles via TubeGeometry
  for (const side of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.02, -0.18),
      new THREE.Vector3(side * 0.11, -0.06, -0.14),
      new THREE.Vector3(side * 0.11, -0.06, 0.14),
      new THREE.Vector3(0, -0.02, 0.18),
    ]);
    const handleGeo = new THREE.TubeGeometry(curve, 16, 0.025, 10, false);
    const handle = new THREE.Mesh(handleGeo, mats.metalTrimMat);
    handle.position.set(side * (w / 2 + 0.01), h * 0.55, 0);
    registerPart(group, handle, side < 0 ? 'Handle_Left' : 'Handle_Right', [side * 0.5, 0, 0]);
  }

  // 7. Emissive status bar on front lid
  const statusGeo = new THREE.BoxGeometry(w * 0.26, 0.045, 0.04);
  const statusBar = new THREE.Mesh(statusGeo, mats.emissiveMat);
  statusBar.position.set(0, h + 0.02, d * 0.46);
  registerPart(group, statusBar, 'Status_Indicator', [0, 0.65, 0.3]);

  // 8. Instanced corner rivets (24 rivets -> InstancedMesh per guidelines)
  const rivetGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.02, 8);
  const rivetCount = 24;
  const rivets = new THREE.InstancedMesh(rivetGeo, mats.metalTrimMat, rivetCount);
  const dummy = new THREE.Object3D();
  let idx = 0;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      for (let ry = 0; ry < 6; ry++) {
        dummy.position.set(
          sx * (w * 0.44),
          0.16 + (ry / 5) * (h * 0.72),
          sz * (d * 0.48),
        );
        dummy.rotation.set(Math.PI / 2, 0, 0);
        dummy.updateMatrix();
        rivets.setMatrixAt(idx++, dummy.matrix);
      }
    }
  }
  rivets.instanceMatrix.needsUpdate = true;
  rivets.computeBoundingSphere();
  registerPart(group, rivets, 'Rivet_Instanced', [0, 0.15, 0]);
}

function buildSciFiBeacon(
  group: THREE.Group,
  cfg: PropConfig,
  mats: ReturnType<typeof createMaterials>,
) {
  const rScale = cfg.widthScale;
  const hScale = cfg.heightScale;
  const radial = Math.max(12, cfg.detailSegments);

  // 1. Stepped octagonal base plinth via LatheGeometry
  const basePts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.62 * rScale, 0),
    new THREE.Vector2(0.62 * rScale, 0.1 * hScale),
    new THREE.Vector2(0.5 * rScale, 0.22 * hScale),
    new THREE.Vector2(0.42 * rScale, 0.35 * hScale),
    new THREE.Vector2(0, 0.35 * hScale),
  ];
  const baseGeo = new THREE.LatheGeometry(basePts, 8);
  const baseMesh = new THREE.Mesh(baseGeo, mats.secondaryMat);
  registerPart(group, baseMesh, 'Pedestal_Base', [0, -0.3, 0]);

  // 2. Central fluted tower column
  const colGeo = new THREE.CylinderGeometry(0.28 * rScale, 0.36 * rScale, 0.85 * hScale, radial);
  const colMesh = new THREE.Mesh(colGeo, mats.primaryMat);
  colMesh.position.set(0, 0.75 * hScale, 0);
  registerPart(group, colMesh, 'Tower_Column', [0, 0, 0]);

  // 3. 4 radial cooling fins
  const finGeo = new THREE.BoxGeometry(0.06 * rScale, 0.68 * hScale, 0.24 * rScale);
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2 + Math.PI / 4;
    const fin = new THREE.Mesh(finGeo, mats.metalTrimMat);
    fin.position.set(
      Math.cos(angle) * 0.35 * rScale,
      0.72 * hScale,
      Math.sin(angle) * 0.35 * rScale,
    );
    fin.rotation.y = -angle + Math.PI / 2;
    registerPart(
      group,
      fin,
      `CoolingFin_0${i + 1}`,
      [Math.cos(angle) * 0.45, 0.05, Math.sin(angle) * 0.45],
    );
  }

  // 4. Emissive energy core inside glass dome
  const coreGeo = new THREE.OctahedronGeometry(0.18 * rScale, 1);
  const coreMesh = new THREE.Mesh(coreGeo, mats.emissiveMat);
  coreMesh.position.set(0, 1.38 * hScale, 0);
  registerPart(group, coreMesh, 'Energy_Core', [0, 0.4, 0]);

  // 5. Optical Fresnel glass dome
  const domeGeo = new THREE.SphereGeometry(0.3 * rScale, radial, Math.max(10, radial / 2));
  const domeMesh = new THREE.Mesh(domeGeo, mats.glassMat);
  domeMesh.position.set(0, 1.38 * hScale, 0);
  domeMesh.renderOrder = 2;
  registerPart(group, domeMesh, 'Fresnel_Dome', [0, 0.65, 0]);

  // 6. Upper collar ring
  const ringGeo = new THREE.TorusGeometry(0.32 * rScale, 0.04 * rScale, 12, radial);
  const ringMesh = new THREE.Mesh(ringGeo, mats.hazardMat);
  ringMesh.rotation.x = Math.PI / 2;
  ringMesh.position.set(0, 1.18 * hScale, 0);
  registerPart(group, ringMesh, 'Collar_Ring', [0, 0.25, 0]);

  // 7. Top telemetry spire
  const spireGeo = new THREE.CylinderGeometry(0.02 * rScale, 0.06 * rScale, 0.48 * hScale, 12);
  const spireMesh = new THREE.Mesh(spireGeo, mats.metalTrimMat);
  spireMesh.position.set(0, 1.88 * hScale, 0);
  registerPart(group, spireMesh, 'Antenna_Spire', [0, 0.95, 0]);
}

function buildLanternPost(
  group: THREE.Group,
  cfg: PropConfig,
  mats: ReturnType<typeof createMaterials>,
) {
  const rScale = cfg.widthScale;
  const hScale = cfg.heightScale;
  const radial = Math.max(10, cfg.detailSegments);

  // 1. Fluted base plinth
  const basePts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.34 * rScale, 0),
    new THREE.Vector2(0.32 * rScale, 0.14 * hScale),
    new THREE.Vector2(0.22 * rScale, 0.28 * hScale),
    new THREE.Vector2(0.14 * rScale, 0.45 * hScale),
    new THREE.Vector2(0.1 * rScale, 0.52 * hScale),
    new THREE.Vector2(0, 0.52 * hScale),
  ];
  const baseGeo = new THREE.LatheGeometry(basePts, radial);
  const baseMesh = new THREE.Mesh(baseGeo, mats.secondaryMat);
  registerPart(group, baseMesh, 'Plinth_Base', [0, -0.35, 0]);

  // 2. Tapered main column
  const postGeo = new THREE.CylinderGeometry(0.065 * rScale, 0.1 * rScale, 1.35 * hScale, radial);
  const postMesh = new THREE.Mesh(postGeo, mats.primaryMat);
  postMesh.position.set(0, 1.18 * hScale, 0);
  registerPart(group, postMesh, 'Post_Shaft', [0, 0, 0]);

  // 3. Curved gooseneck bracket arm via TubeGeometry
  const armCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 1.78 * hScale, 0),
    new THREE.Vector3(0.12 * rScale, 2.08 * hScale, 0),
    new THREE.Vector3(0.42 * rScale, 2.15 * hScale, 0),
    new THREE.Vector3(0.56 * rScale, 1.98 * hScale, 0),
  ]);
  const armGeo = new THREE.TubeGeometry(armCurve, 24, 0.036 * rScale, 10, false);
  const armMesh = new THREE.Mesh(armGeo, mats.metalTrimMat);
  registerPart(group, armMesh, 'Bracket_Arm', [0.3, 0.25, 0]);

  // 4. Lantern hood cap
  const hoodGeo = new THREE.ConeGeometry(0.24 * rScale, 0.18 * hScale, 6);
  const hoodMesh = new THREE.Mesh(hoodGeo, mats.secondaryMat);
  hoodMesh.position.set(0.56 * rScale, 1.92 * hScale, 0);
  registerPart(group, hoodMesh, 'Lantern_Hood', [0.45, 0.55, 0]);

  // 5. Glass lantern housing
  const glassGeo = new THREE.CylinderGeometry(0.16 * rScale, 0.12 * rScale, 0.28 * hScale, 6);
  const glassMesh = new THREE.Mesh(glassGeo, mats.glassMat);
  glassMesh.position.set(0.56 * rScale, 1.7 * hScale, 0);
  glassMesh.renderOrder = 2;
  registerPart(group, glassMesh, 'Lantern_Glass', [0.45, 0.25, 0]);

  // 6. Glowing filament bulb inside
  const bulbGeo = new THREE.SphereGeometry(0.065 * rScale, 12, 12);
  const bulbMesh = new THREE.Mesh(bulbGeo, mats.emissiveMat);
  bulbMesh.position.set(0.56 * rScale, 1.72 * hScale, 0);
  registerPart(group, bulbMesh, 'Lantern_Filament', [0.45, 0.35, 0]);

  // 7. Lower finial cup
  const cupGeo = new THREE.ConeGeometry(0.12 * rScale, 0.14 * hScale, 6);
  const cupMesh = new THREE.Mesh(cupGeo, mats.metalTrimMat);
  cupMesh.rotation.x = Math.PI;
  cupMesh.position.set(0.56 * rScale, 1.5 * hScale, 0);
  registerPart(group, cupMesh, 'Lantern_Finial', [0.45, 0.05, 0]);
}

function buildValveAssembly(
  group: THREE.Group,
  cfg: PropConfig,
  mats: ReturnType<typeof createMaterials>,
) {
  const rScale = cfg.widthScale;
  const hScale = cfg.heightScale;
  const radial = Math.max(12, cfg.detailSegments);

  // 1. Bolted floor flange
  const flangeGeo = new THREE.CylinderGeometry(0.45 * rScale, 0.48 * rScale, 0.08 * hScale, radial);
  const flangeMesh = new THREE.Mesh(flangeGeo, mats.secondaryMat);
  flangeMesh.position.set(-0.35 * rScale, 0.04 * hScale, 0);
  registerPart(group, flangeMesh, 'Inlet_Flange', [-0.35, -0.2, 0]);

  // 2. Curved industrial pipe elbow via TubeGeometry
  const pipeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.35 * rScale, 0.08 * hScale, 0),
    new THREE.Vector3(-0.35 * rScale, 0.65 * hScale, 0),
    new THREE.Vector3(0.0 * rScale, 0.92 * hScale, 0),
    new THREE.Vector3(0.52 * rScale, 0.92 * hScale, 0),
  ]);
  const pipeGeo = new THREE.TubeGeometry(pipeCurve, 28, 0.17 * rScale, radial, false);
  const pipeMesh = new THREE.Mesh(pipeGeo, mats.primaryMat);
  registerPart(group, pipeMesh, 'Pipe_Manifold', [0, 0, 0]);

  // 3. Outlet flange
  const outFlangeGeo = new THREE.CylinderGeometry(0.28 * rScale, 0.28 * rScale, 0.08 * rScale, radial);
  const outFlangeMesh = new THREE.Mesh(outFlangeGeo, mats.secondaryMat);
  outFlangeMesh.rotation.z = Math.PI / 2;
  outFlangeMesh.position.set(0.52 * rScale, 0.92 * hScale, 0);
  registerPart(group, outFlangeMesh, 'Outlet_Flange', [0.45, 0, 0]);

  // 4. Valve bonnet housing
  const bonnetGeo = new THREE.CylinderGeometry(0.14 * rScale, 0.18 * rScale, 0.34 * hScale, radial);
  const bonnetMesh = new THREE.Mesh(bonnetGeo, mats.metalTrimMat);
  bonnetMesh.position.set(0.02 * rScale, 1.15 * hScale, 0);
  registerPart(group, bonnetMesh, 'Valve_Bonnet', [0, 0.35, 0]);

  // 5. Handwheel assembly (Torus + spokes)
  const wheelGroup = new THREE.Group();
  const rimGeo = new THREE.TorusGeometry(0.28 * rScale, 0.032 * rScale, 12, radial);
  const rimMesh = new THREE.Mesh(rimGeo, mats.hazardMat);
  rimMesh.rotation.x = Math.PI / 2;
  wheelGroup.add(rimMesh);

  const spokeGeo = new THREE.CylinderGeometry(0.018 * rScale, 0.018 * rScale, 0.54 * rScale, 8);
  const spoke1 = new THREE.Mesh(spokeGeo, mats.metalTrimMat);
  spoke1.rotation.z = Math.PI / 2;
  wheelGroup.add(spoke1);

  const spoke2 = new THREE.Mesh(spokeGeo, mats.metalTrimMat);
  spoke2.rotation.x = Math.PI / 2;
  wheelGroup.add(spoke2);

  wheelGroup.position.set(0.02 * rScale, 1.38 * hScale, 0);
  registerPart(group, wheelGroup, 'Handwheel_Assembly', [0, 0.72, 0]);

  // 6. Pressure gauge dial
  const gaugeGroup = new THREE.Group();
  const casingGeo = new THREE.CylinderGeometry(0.13 * rScale, 0.13 * rScale, 0.07 * rScale, 20);
  const casing = new THREE.Mesh(casingGeo, mats.metalTrimMat);
  casing.rotation.x = Math.PI / 2;
  gaugeGroup.add(casing);

  const faceGeo = new THREE.CircleGeometry(0.115 * rScale, 24);
  const face = new THREE.Mesh(faceGeo, mats.gaugeMat);
  face.position.z = 0.038 * rScale;
  gaugeGroup.add(face);

  gaugeGroup.position.set(0.28 * rScale, 1.16 * hScale, 0.14 * rScale);
  registerPart(group, gaugeGroup, 'Pressure_Gauge', [0.25, 0.25, 0.45]);
}

function buildFuelDrum(
  group: THREE.Group,
  cfg: PropConfig,
  mats: ReturnType<typeof createMaterials>,
) {
  const rScale = cfg.widthScale;
  const hScale = cfg.heightScale;
  const radial = Math.max(16, cfg.detailSegments);

  // 1. Main steel drum body via LatheGeometry with rolled beads
  const drumPts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.42 * rScale, 0),
    new THREE.Vector2(0.45 * rScale, 0.04 * hScale),
    new THREE.Vector2(0.43 * rScale, 0.08 * hScale),
    new THREE.Vector2(0.43 * rScale, 0.42 * hScale),
    new THREE.Vector2(0.46 * rScale, 0.45 * hScale),
    new THREE.Vector2(0.43 * rScale, 0.48 * hScale),
    new THREE.Vector2(0.43 * rScale, 0.88 * hScale),
    new THREE.Vector2(0.46 * rScale, 0.91 * hScale),
    new THREE.Vector2(0.43 * rScale, 0.94 * hScale),
    new THREE.Vector2(0.43 * rScale, 1.3 * hScale),
    new THREE.Vector2(0.45 * rScale, 1.34 * hScale),
    new THREE.Vector2(0.42 * rScale, 1.38 * hScale),
    new THREE.Vector2(0, 1.38 * hScale),
  ];
  const drumGeo = new THREE.LatheGeometry(drumPts, radial);
  const drumMesh = new THREE.Mesh(drumGeo, mats.primaryMat);
  registerPart(group, drumMesh, 'Drum_Shell', [0, 0, 0]);

  // 2. Center hazard band
  const bandGeo = new THREE.CylinderGeometry(0.436 * rScale, 0.436 * rScale, 0.28 * hScale, radial, 1, true);
  const bandMesh = new THREE.Mesh(bandGeo, mats.hazardMat);
  bandMesh.position.set(0, 0.68 * hScale, 0);
  registerPart(group, bandMesh, 'Hazard_Band', [0, 0, 0.35]);

  // 3. Top chime ring
  const chimeGeo = new THREE.TorusGeometry(0.43 * rScale, 0.025 * rScale, 10, radial);
  const chimeMesh = new THREE.Mesh(chimeGeo, mats.secondaryMat);
  chimeMesh.rotation.x = Math.PI / 2;
  chimeMesh.position.set(0, 1.38 * hScale, 0);
  registerPart(group, chimeMesh, 'Top_Chime', [0, 0.45, 0]);

  // 4. Primary bung cap
  const bungGeo = new THREE.CylinderGeometry(0.065 * rScale, 0.065 * rScale, 0.05 * hScale, 12);
  const bungMesh = new THREE.Mesh(bungGeo, mats.metalTrimMat);
  bungMesh.position.set(0.22 * rScale, 1.4 * hScale, 0.12 * rScale);
  registerPart(group, bungMesh, 'Bung_Cap_Large', [0.15, 0.65, 0.1]);

  // 5. Pressure relief vent
  const ventGeo = new THREE.CylinderGeometry(0.035 * rScale, 0.035 * rScale, 0.07 * hScale, 10);
  const ventMesh = new THREE.Mesh(ventGeo, mats.emissiveMat);
  ventMesh.position.set(-0.22 * rScale, 1.41 * hScale, -0.1 * rScale);
  registerPart(group, ventMesh, 'Relief_Valve', [-0.15, 0.72, -0.1]);
}

export interface BuiltPropResult {
  group: THREE.Group;
  metrics: PropMetrics;
  dispose: () => void;
}

export function buildProceduralProp(
  config: PropConfig,
  isSoftwareGl: boolean,
  maxAnisotropy: number,
): BuiltPropResult {
  const group = new THREE.Group();
  group.name = config.name || 'UnityProp';
  const mats = createMaterials(config, isSoftwareGl, maxAnisotropy);

  switch (config.preset) {
    case 'supply_crate':
      buildSupplyCrate(group, config, mats);
      break;
    case 'scifi_beacon':
      buildSciFiBeacon(group, config, mats);
      break;
    case 'lantern_post':
      buildLanternPost(group, config, mats);
      break;
    case 'valve_assembly':
      buildValveAssembly(group, config, mats);
      break;
    case 'fuel_drum':
      buildFuelDrum(group, config, mats);
      break;
  }

  // Apply initial explode factor
  applyExplodeToProp(group, config.explodeFactor);

  // Measure metrics
  let triangles = 0;
  let vertices = 0;
  let submeshes = 0;
  group.traverse((child) => {
    if ((child as THREE.InstancedMesh).isInstancedMesh) {
      const im = child as THREE.InstancedMesh;
      const g = im.geometry;
      const triPerInst = g.index ? g.index.count / 3 : g.attributes.position.count / 3;
      triangles += triPerInst * im.count;
      vertices += g.attributes.position.count * im.count;
      submeshes += 1;
    } else if ((child as THREE.Mesh).isMesh) {
      const m = child as THREE.Mesh;
      const g = m.geometry;
      triangles += g.index ? g.index.count / 3 : g.attributes.position.count / 3;
      vertices += g.attributes.position.count;
      submeshes += 1;
    }
  });

  // Reset explode temporarily for accurate base collider bounds
  applyExplodeToProp(group, 0);
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  // Re-apply requested explode factor
  applyExplodeToProp(group, config.explodeFactor);

  const dispose = () => {
    group.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const m = child as THREE.Mesh;
        m.geometry.dispose();
        if (Array.isArray(m.material)) {
          m.material.forEach((mat) => mat.dispose());
        } else {
          m.material.dispose();
        }
      }
    });
    mats.textures.forEach((t) => t.dispose());
  };

  return {
    group,
    metrics: {
      triangles: Math.round(triangles),
      vertices: Math.round(vertices),
      submeshes,
      boundsSize: [
        Number(size.x.toFixed(3)),
        Number(size.y.toFixed(3)),
        Number(size.z.toFixed(3)),
      ],
      boundsCenter: [
        Number(center.x.toFixed(3)),
        Number(center.y.toFixed(3)),
        Number(center.z.toFixed(3)),
      ],
    },
    dispose,
  };
}

export function applyExplodeToProp(group: THREE.Group, factor: number) {
  for (const child of group.children) {
    const base = child.userData.basePosition as THREE.Vector3 | undefined;
    const offset = child.userData.explodeOffset as THREE.Vector3 | undefined;
    if (base && offset) {
      child.position.copy(base).addScaledVector(offset, factor);
    }
  }
}
