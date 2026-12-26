import * as THREE from 'three';
import { TIME_OF_DAY_META, WORLD_BOUNDS } from './constants.ts';
import {
  buildArtDecoHotel,
  buildBeachUmbrella,
  buildPalmTree,
  buildShippingContainer,
  buildSkyscraper,
  buildSpeedboat,
  buildStreetLamp,
  buildStuntRamp,
  buildVilla,
} from './models.ts';
import type { TextureLibrary } from './textures.ts';
import type { TimeOfDay } from '../shared/types.ts';

export interface ColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
  kind: 'building' | 'prop';
}

export interface StuntRampDef {
  x: number;
  z: number;
  width: number;
  length: number;
  height: number;
  yaw: number; // direction of ascent (+Z when 0)
}

export interface BuiltWorld {
  group: THREE.Group;
  colliders: ColliderBox[];
  ramps: StuntRampDef[];
  emissiveMaterials: THREE.MeshStandardMaterial[];
  skyMat: THREE.ShaderMaterial;
  oceanMesh: THREE.Mesh;
  oceanMat: THREE.MeshPhysicalMaterial;
  oceanBaseY: Float32Array;
  boats: THREE.Group[];
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  applyTimeOfDay: (tod: TimeOfDay, renderer: THREE.WebGLRenderer, scene: THREE.Scene) => void;
  update: (time: number) => void;
  getGroundHeight: (x: number, z: number) => number;
  isOnRoad: (x: number, z: number) => boolean;
}

export function buildViceCoastWorld(
  scene: THREE.Scene,
  textures: TextureLibrary,
  isSoftwareGl: boolean,
): BuiltWorld {
  const group = new THREE.Group();
  const colliders: ColliderBox[] = [];
  const emissiveMaterials: THREE.MeshStandardMaterial[] = [];
  const boats: THREE.Group[] = [];

  // ── 1. SKY DOME GRADIENT ────────────────────────────────────────────────
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color('#35508e') },
      horizonColor: { value: new THREE.Color('#f8a677') },
      sunDir: { value: new THREE.Vector3(200, 58, -50).normalize() },
      sunColor: { value: new THREE.Color('#ffd39b') },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform vec3 sunDir;
      uniform vec3 sunColor;
      varying vec3 vWorldPos;
      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y * 1.45, 0.0, 1.0);
        vec3 col = mix(horizonColor, topColor, pow(h, 0.58));
        float sunAmt = max(dot(dir, sunDir), 0.0);
        col += sunColor * pow(sunAmt, 24.0) * 0.55;
        col += vec3(1.0, 0.96, 0.88) * smoothstep(0.9965, 0.9992, sunAmt) * 1.1;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(1400, 24, 16), skyMat);
  group.add(skyDome);

  // ── 2. LIGHTING RIG ─────────────────────────────────────────────────────
  const hemiLight = new THREE.HemisphereLight(0x8ba2d8, 0x6b4b3e, 0.95);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xffb778, 2.6);
  sunLight.position.set(200, 58, -50);
  sunLight.castShadow = !isSoftwareGl;
  if (!isSoftwareGl) {
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 10;
    sunLight.shadow.camera.far = 550;
    sunLight.shadow.camera.left = -190;
    sunLight.shadow.camera.right = 190;
    sunLight.shadow.camera.top = 190;
    sunLight.shadow.camera.bottom = -190;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.04;
  }
  scene.add(sunLight);

  const rimFill = new THREE.DirectionalLight(0x7cc4ff, 0.55);
  rimFill.position.set(-140, 80, 140);
  scene.add(rimFill);

  // ── 3. GROUND, BEACH & NATURAL WEST PERIMETER ───────────────────────────
  const groundMat = new THREE.MeshStandardMaterial({
    map: textures.grass,
    roughness: 0.94,
    metalness: 0.02,
  });
  const land = new THREE.Mesh(new THREE.PlaneGeometry(540, 900), groundMat);
  land.rotation.x = -Math.PI / 2;
  land.position.set(-130, -0.08, 0);
  land.receiveShadow = true;
  group.add(land);

  // Golden coastal beach strip
  const sandMat = new THREE.MeshStandardMaterial({
    map: textures.sand,
    roughness: 0.92,
    metalness: 0.02,
  });
  const beach = new THREE.Mesh(new THREE.PlaneGeometry(66, 900), sandMat);
  beach.rotation.x = -Math.PI / 2;
  beach.position.set(154, -0.04, 0);
  beach.receiveShadow = true;
  group.add(beach);

  // Subtle shoreline foam ribbon
  const foamMat = new THREE.MeshBasicMaterial({
    color: 0xe6f8ff,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  const foam = new THREE.Mesh(new THREE.PlaneGeometry(9, 900), foamMat);
  foam.rotation.x = -Math.PI / 2;
  foam.position.set(172, -0.18, 0);
  group.add(foam);

  // Animated turquoise Atlantic Ocean extending out to horizon
  const oceanGeo = new THREE.PlaneGeometry(1600, 1800, 28, 32);
  oceanGeo.rotateX(-Math.PI / 2);
  const posAttr = oceanGeo.attributes.position as THREE.BufferAttribute;
  const oceanBaseY = new Float32Array(posAttr.count);
  for (let i = 0; i < posAttr.count; i++) {
    oceanBaseY[i] = posAttr.getY(i);
  }
  const oceanMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b7b94,
    roughness: 0.14,
    metalness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    transparent: true,
    opacity: 0.92,
  });
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.position.set(965, -0.62, 0);
  oceanMesh.receiveShadow = true;
  group.add(oceanMesh);

  // Distant coastal headland hills (natural outer perimeter — never boxed walls)
  const hillMat = new THREE.MeshStandardMaterial({ color: 0x3b5842, roughness: 0.95 });
  for (let i = 0; i < 14; i++) {
    const r = 42 + (i % 4) * 18;
    const h = 16 + (i % 5) * 11;
    const hill = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), hillMat);
    hill.position.set(-340 - (i % 3) * 32, h * 0.42 - 3, -340 + i * 54);
    hill.rotation.y = i * 0.7;
    group.add(hill);
  }

  // ── 4. ROAD NETWORK, SIDEWALKS & MARKINGS ───────────────────────────────
  const { roadCentersX, roadCentersZ, roadWidth, sidewalkWidth } = WORLD_BOUNDS;
  const roadMat = new THREE.MeshStandardMaterial({
    map: textures.asphalt,
    roughness: 0.86,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const sidewalkMat = new THREE.MeshStandardMaterial({
    map: textures.sidewalk,
    roughness: 0.9,
  });
  const yellowLineMat = new THREE.MeshBasicMaterial({ color: 0xf5b942 });
  const whiteLineMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
  const crosswalkMat = new THREE.MeshBasicMaterial({
    map: textures.crosswalk,
    transparent: true,
    depthWrite: false,
  });

  // North-South Avenues
  for (const rx of roadCentersX) {
    const len = 510;
    const road = new THREE.Mesh(new THREE.PlaneGeometry(roadWidth, len), roadMat);
    road.rotation.x = -Math.PI / 2;
    road.position.set(rx, 0.02, 0);
    road.receiveShadow = true;
    group.add(road);

    // Sidewalks flanking each avenue
    for (const dir of [-1, 1]) {
      const sw = new THREE.Mesh(
        new THREE.BoxGeometry(sidewalkWidth, 0.22, len),
        sidewalkMat,
      );
      sw.position.set(rx + dir * (roadWidth / 2 + sidewalkWidth / 2), 0.05, 0);
      sw.receiveShadow = true;
      group.add(sw);
    }

    // Center dashed yellow divider
    for (let z = -238; z <= 238; z += 14) {
      if (roadCentersZ.some((rz) => Math.abs(z - rz) < roadWidth * 0.72)) continue;
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 6.2), yellowLineMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(rx, 0.05, z);
      group.add(dash);
    }
  }

  // East-West Cross Streets
  for (const rz of roadCentersZ) {
    const startX = -245;
    const endX = rz === 105 || rz === 210 ? 150 : 128;
    const len = endX - startX;
    const cx = (startX + endX) / 2;
    const road = new THREE.Mesh(new THREE.PlaneGeometry(len, roadWidth), roadMat);
    road.rotation.x = -Math.PI / 2;
    road.position.set(cx, 0.025, rz);
    road.receiveShadow = true;
    group.add(road);

    for (let x = startX + 10; x <= endX - 10; x += 14) {
      if (roadCentersX.some((rx) => Math.abs(x - rx) < roadWidth * 0.72)) continue;
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 0.35), whiteLineMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(x, 0.055, rz);
      group.add(dash);
    }
  }

  // Crosswalks at major intersections
  for (const rx of roadCentersX) {
    for (const rz of roadCentersZ) {
      for (const side of [-1, 1]) {
        const cw1 = new THREE.Mesh(new THREE.PlaneGeometry(roadWidth - 2, 3.6), crosswalkMat);
        cw1.rotation.x = -Math.PI / 2;
        cw1.position.set(rx, 0.06, rz + side * (roadWidth / 2 + 1.8));
        group.add(cw1);
      }
    }
  }

  // ── 5. OCEAN DRIVE ART DECO STRIP (East side along x = 105) ─────────────
  const addBuilding = (
    mesh: THREE.Group,
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    rotY = 0,
  ): void => {
    mesh.position.set(x, 0, z);
    mesh.rotation.y = rotY;
    group.add(mesh);
    colliders.push({
      minX: x - w / 2,
      maxX: x + w / 2,
      minZ: z - d / 2,
      maxZ: z + d / 2,
      height: h,
      kind: 'building',
    });
  };

  // Pastel Art Deco beachfront hotels lining Ocean Drive
  const hotelBlocksZ = [-182, -155, -130, -78, -50, -24, 24, 52, 78];
  hotelBlocksZ.forEach((hz, idx) => {
    const w = 16;
    const d = 20;
    const h = 14 + (idx % 3) * 5;
    addBuilding(
      buildArtDecoHotel(w, d, h, idx, textures, emissiveMaterials),
      125,
      hz,
      w,
      d,
      h,
      Math.PI / 2,
    );
  });

  // Downtown Skyscraper Skyline (central corridor)
  const downtownTowers: Array<[number, number, number, number, number, number]> = [
    [-52, -158, 28, 28, 68, 0],
    [-52, -55, 26, 26, 54, 1],
    [52, -158, 28, 28, 76, 2],
    [52, -55, 26, 26, 48, 3],
    [-52, -238, 24, 24, 44, 1],
    [52, -238, 24, 24, 52, 0],
    [48, 52, 26, 26, 42, 2],
    [-52, 52, 26, 26, 38, 3],
    [52, 155, 24, 24, 34, 1],
    [-52, 155, 28, 24, 30, 0],
  ];
  downtownTowers.forEach(([x, z, w, d, h, s]) => {
    addBuilding(
      buildSkyscraper(w, d, h, s, textures, emissiveMaterials),
      x,
      z,
      w + 3,
      d + 3,
      h,
    );
  });

  // Midtown Hotels & Villas
  const midtownBlocks: Array<[number, number, number, number, number, number]> = [
    [-156, -156, 22, 20, 14, 0xf2e1cc],
    [-156, -54, 20, 18, 12, 0xf2d1c9],
    [-156, 52, 22, 20, 13, 0xd8eadf],
    [-156, 158, 22, 20, 12, 0xead8c8],
    [-242, -156, 18, 18, 11, 0xf4dfd2],
    [-242, -54, 18, 18, 10, 0xe8d9ea],
    [-242, 52, 18, 18, 11, 0xd9e8e3],
    [-242, 158, 18, 18, 10, 0xf2dec4],
  ];
  midtownBlocks.forEach(([x, z, w, d, h, tint]) => {
    addBuilding(buildVilla(w, d, h, tint, textures), x, z, w, d, h);
  });

  // ── 6. MIDTOWN CUSTOMS & SAFE HOUSE GARAGE ──────────────────────────────
  const garageGroup = new THREE.Group();
  const gWall = new THREE.Mesh(
    new THREE.BoxGeometry(18, 7.5, 14),
    new THREE.MeshStandardMaterial({ color: 0x263142, roughness: 0.72 }),
  );
  gWall.position.y = 3.75;
  gWall.castShadow = true;
  gWall.receiveShadow = true;
  garageGroup.add(gWall);
  const gDoor = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 4.8),
    new THREE.MeshStandardMaterial({ map: textures.garageBay, roughness: 0.65 }),
  );
  gDoor.position.set(0, 2.4, 7.05);
  garageGroup.add(gDoor);
  const gSignMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.5,
  });
  emissiveMaterials.push(gSignMat);
  const gSign = new THREE.Mesh(new THREE.BoxGeometry(12, 1.1, 0.5), gSignMat);
  gSign.position.set(0, 6.2, 7.15);
  garageGroup.add(gSign);
  addBuilding(garageGroup, -105, -42, 18, 14, 7.5);

  // Glowing floor pad marking Garage Bay (x: -105, z: -26)
  const garagePad = new THREE.Mesh(
    new THREE.RingGeometry(4.2, 5.2, 28),
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    }),
  );
  garagePad.rotation.x = -Math.PI / 2;
  garagePad.position.set(-105, 0.08, -26);
  group.add(garagePad);

  // Armory glow ring (x: 18, z: -84)
  const armoryPad = new THREE.Mesh(
    new THREE.RingGeometry(2.6, 3.3, 24),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    }),
  );
  armoryPad.rotation.x = -Math.PI / 2;
  armoryPad.position.set(18, 0.08, -84);
  group.add(armoryPad);

  // ── 7. HARBOR WOODEN PIER, MARINA & CONTAINERS ──────────────────────────
  const deckMat = new THREE.MeshStandardMaterial({
    map: textures.woodDeck,
    roughness: 0.88,
  });
  const pier = new THREE.Mesh(new THREE.BoxGeometry(108, 0.9, 36), deckMat);
  pier.position.set(214, -0.05, 148);
  pier.receiveShadow = true;
  pier.castShadow = true;
  group.add(pier);

  // Pier pilings down into water
  const pilingMat = new THREE.MeshStandardMaterial({ color: 0x4b382a, roughness: 0.95 });
  for (let px = 168; px <= 262; px += 18) {
    for (const pz of [131, 165]) {
      const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 5, 8), pilingMat);
      piling.position.set(px, -2.1, pz);
      group.add(piling);
    }
  }

  // Shipping containers along Harbor Dock
  const containerColors = [0xdc2626, 0x0284c7, 0xd97706, 0x059669];
  const containerCoords: Array<[number, number, number, number]> = [
    [138, 178, 0, 0],
    [138, 184, 1, 0],
    [158, 128, 2, Math.PI / 2],
    [146, 128, 3, Math.PI / 2],
  ];
  containerCoords.forEach(([cx, cz, cIdx, rot]) => {
    const c = buildShippingContainer(containerColors[cIdx]);
    c.position.set(cx, 0, cz);
    c.rotation.y = rot;
    group.add(c);
    colliders.push({
      minX: cx - (rot === 0 ? 6 : 1.5),
      maxX: cx + (rot === 0 ? 6 : 1.5),
      minZ: cz - (rot === 0 ? 1.5 : 6),
      maxZ: cz + (rot === 0 ? 1.5 : 6),
      height: 3,
      kind: 'prop',
    });
  });

  // Moored speedboats bobbing off the pier & beach
  const boatDefs: Array<[number, number, number, number]> = [
    [224, 118, 0xef4444, Math.PI / 2],
    [256, 178, 0x06b6d4, -Math.PI / 2],
    [212, -32, 0xf59e0b, 0.25],
    [228, -95, 0xf472b6, -0.15],
  ];
  boatDefs.forEach(([bx, bz, col, rot]) => {
    const b = buildSpeedboat(col);
    b.position.set(bx, -0.45, bz);
    b.rotation.y = rot;
    group.add(b);
    boats.push(b);
  });

  // ── 8. PALM TREES, BEACH UMBRELLAS & STREETLAMPS ────────────────────────
  let pSeed = 1;
  // Ocean Drive palm boulevard
  for (let z = -220; z <= 220; z += 28) {
    if (roadCentersZ.some((rz) => Math.abs(z - rz) < 12)) continue;
    const p1 = buildPalmTree(0.95 + (pSeed % 3) * 0.14, pSeed++);
    p1.position.set(116, 0, z);
    group.add(p1);
    const p2 = buildPalmTree(0.92 + (pSeed % 4) * 0.12, pSeed++);
    p2.position.set(140, 0, z + 10);
    group.add(p2);
  }
  // West Palms Estates & Downtown plazas
  for (const rx of [-210, -105, 0]) {
    for (let z = -190; z <= 190; z += 48) {
      if (roadCentersZ.some((rz) => Math.abs(z - rz) < 14)) continue;
      const p = buildPalmTree(0.9 + (pSeed % 3) * 0.15, pSeed++);
      p.position.set(rx + 12.5, 0, z);
      group.add(p);
    }
  }

  // Beach umbrellas along sand
  const umbColors = [0xfb7185, 0x38bdf8, 0xfbbf24, 0xffffff, 0x34d399];
  for (let i = 0; i < 16; i++) {
    const uz = -180 + i * 21;
    if (uz > 110 && uz < 180) continue;
    const u = buildBeachUmbrella(umbColors[i % umbColors.length]);
    u.position.set(154 + (i % 3) * 4, 0, uz);
    group.add(u);
  }

  // Streetlamps along main avenues
  for (const rx of [105, 0, -105]) {
    for (let z = -195; z <= 195; z += 52) {
      if (roadCentersZ.some((rz) => Math.abs(z - rz) < 12)) continue;
      const lamp = buildStreetLamp(emissiveMaterials);
      lamp.position.set(rx - 10.5, 0, z);
      group.add(lamp);
    }
  }

  // ── 9. STUNT JUMP RAMPS ─────────────────────────────────────────────────
  const ramps: StuntRampDef[] = [
    { x: 105, z: -60, width: 6.5, length: 12, height: 2.7, yaw: 0 },
    { x: 0, z: 45, width: 6.5, length: 12, height: 2.6, yaw: Math.PI },
    { x: -105, z: 145, width: 6.5, length: 12, height: 2.8, yaw: 0 },
    { x: 52, z: 210, width: 6.5, length: 11, height: 2.5, yaw: Math.PI / 2 },
  ];
  for (const r of ramps) {
    const rm = buildStuntRamp(r.width, r.length, r.height);
    rm.position.set(r.x, 0, r.z);
    rm.rotation.y = r.yaw;
    group.add(rm);
  }

  scene.add(group);

  // ── HELPERS ─────────────────────────────────────────────────────────────
  const getGroundHeight = (x: number, z: number): number => {
    // Pier deck elevation
    if (x >= 160 && x <= 268 && z >= 130 && z <= 166) {
      return 0.4;
    }
    // Stunt ramp slope elevation
    for (const r of ramps) {
      const dx = x - r.x;
      const dz = z - r.z;
      const cos = Math.cos(-r.yaw);
      const sin = Math.sin(-r.yaw);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      if (Math.abs(lx) <= r.width / 2 && Math.abs(lz) <= r.length / 2) {
        const t = (lz + r.length / 2) / r.length;
        return Math.max(0, t * r.height);
      }
    }
    return 0;
  };

  const isOnRoad = (x: number, z: number): boolean => {
    const half = roadWidth / 2 + 1;
    if (roadCentersX.some((rx) => Math.abs(x - rx) <= half)) return true;
    if (roadCentersZ.some((rz) => Math.abs(z - rz) <= half) && x <= 145) return true;
    return false;
  };

  const applyTimeOfDay = (
    tod: TimeOfDay,
    renderer: THREE.WebGLRenderer,
    sc: THREE.Scene,
  ): void => {
    const cfg = TIME_OF_DAY_META[tod];
    skyMat.uniforms.topColor.value.set(cfg.skyTop);
    skyMat.uniforms.horizonColor.value.set(cfg.skyHorizon);
    skyMat.uniforms.sunDir.value.set(...cfg.sunPos).normalize();
    skyMat.uniforms.sunColor.value.setHex(cfg.sunColor);

    sc.fog = new THREE.FogExp2(cfg.fogColor, cfg.fogDensity);
    sunLight.color.setHex(cfg.sunColor);
    sunLight.intensity = cfg.sunIntensity;
    sunLight.position.set(...cfg.sunPos);

    hemiLight.color.setHex(cfg.hemiSky);
    hemiLight.groundColor.setHex(cfg.hemiGround);
    hemiLight.intensity = cfg.hemiIntensity;

    renderer.toneMappingExposure = cfg.exposure;

    for (const mat of emissiveMaterials) {
      mat.emissiveIntensity = 0.15 + cfg.nightFactor * 1.45;
    }
    oceanMat.color.setHex(
      tod === 'night' ? 0x05283d : tod === 'dusk' ? 0x16425b : 0x0b7b94,
    );
  };

  const update = (time: number): void => {
    // Gentle animated ocean swells
    const pos = oceanMesh.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const pz = pos.getZ(i);
      const wave =
        Math.sin(px * 0.035 + time * 1.3) * 0.24 +
        Math.cos(pz * 0.042 + time * 0.95) * 0.18;
      pos.setY(i, oceanBaseY[i] + wave);
    }
    pos.needsUpdate = true;

    // Gentle boat bobbing
    boats.forEach((b, i) => {
      b.position.y = -0.45 + Math.sin(time * 1.4 + i * 1.9) * 0.14;
      b.rotation.z = Math.sin(time * 1.1 + i * 2.1) * 0.035;
    });
  };

  return {
    group,
    colliders,
    ramps,
    emissiveMaterials,
    skyMat,
    oceanMesh,
    oceanMat,
    oceanBaseY,
    boats,
    sunLight,
    hemiLight,
    applyTimeOfDay,
    update,
    getGroundHeight,
    isOnRoad,
  };
}
