import type {
  DistrictId,
  RadioStationId,
  SpeakerId,
  TimeOfDay,
  VehicleType,
  WeaponId,
} from '../shared/types.ts';

export const ASSETS = {
  keyart: '/src/assets/images/vice_coast_keyart_1798289639635.jpg',
  portraits: {
    lucia: '/src/assets/images/portrait_lucia_1798289641315.jpg',
    mateo: '/src/assets/images/portrait_mateo_1798289640179.jpg',
    rico: '/src/assets/images/portrait_rico_1798289642107.jpg',
  } as Record<SpeakerId, string>,
};

export const WORLD_BOUNDS = {
  minX: -265,
  maxX: 280,
  minZ: -255,
  maxZ: 255,
  shoreX: 170,
  beachStartX: 132,
  roadWidth: 16,
  sidewalkWidth: 4.5,
  roadCentersX: [-210, -105, 0, 105] as readonly number[],
  roadCentersZ: [-210, -105, 0, 105, 210] as readonly number[],
};

export const LANDMARKS = {
  garage: { x: -105, z: -26, label: 'Midtown Customs & Safe House' },
  armory: { x: 18, z: -84, label: 'Downtown Armory' },
  pier: { x: 228, z: 145, label: 'Harbor Extraction Pier' },
  oceanDriveSpawn: { x: 105, z: 22, label: 'Ocean Beach Boulevard' },
  precinct: { x: -24, z: 122, label: 'VCPD Central Strip' },
};

export const DISTRICTS: Record<
  DistrictId,
  { label: string; centerX: number; centerZ: number; accent: string }
> = {
  ocean_beach: {
    label: 'Ocean Beach',
    centerX: 105,
    centerZ: -20,
    accent: '#fb7185',
  },
  downtown: {
    label: 'Downtown',
    centerX: 0,
    centerZ: -105,
    accent: '#38bdf8',
  },
  harbor: {
    label: 'Harbor Docks',
    centerX: 150,
    centerZ: 155,
    accent: '#f59e0b',
  },
  midtown: {
    label: 'Midtown',
    centerX: -105,
    centerZ: 0,
    accent: '#34d399',
  },
  palms: {
    label: 'Palms Estates',
    centerX: -205,
    centerZ: -105,
    accent: '#c084fc',
  },
};

export function getDistrictAt(x: number, z: number): DistrictId {
  if (x > 65 && z > 85) return 'harbor';
  if (x > 55) return 'ocean_beach';
  if (z < -45 && x >= -65 && x <= 55) return 'downtown';
  if (x < -155) return 'palms';
  return 'midtown';
}

export interface VehicleSpec {
  id: VehicleType;
  name: string;
  maxSpeed: number;
  reverseSpeed: number;
  accel: number;
  brake: number;
  turnRate: number;
  driftGrip: number;
  length: number;
  width: number;
  height: number;
  defaultColor: string;
  siren?: boolean;
}

export const VEHICLE_SPECS: Record<VehicleType, VehicleSpec> = {
  infernus: {
    id: 'infernus',
    name: 'Infernus GT',
    maxSpeed: 54,
    reverseSpeed: 18,
    accel: 30,
    brake: 42,
    turnRate: 2.45,
    driftGrip: 0.91,
    length: 4.5,
    width: 2.05,
    height: 1.18,
    defaultColor: '#f97316',
  },
  saber: {
    id: 'saber',
    name: 'Saber V8',
    maxSpeed: 46,
    reverseSpeed: 16,
    accel: 25,
    brake: 36,
    turnRate: 2.2,
    driftGrip: 0.87,
    length: 4.7,
    width: 2.0,
    height: 1.32,
    defaultColor: '#e11d48',
  },
  mesa: {
    id: 'mesa',
    name: 'Mesa LX',
    maxSpeed: 39,
    reverseSpeed: 14,
    accel: 20,
    brake: 34,
    turnRate: 1.95,
    driftGrip: 0.93,
    length: 4.9,
    width: 2.15,
    height: 1.85,
    defaultColor: '#334155',
  },
  police: {
    id: 'police',
    name: 'VCPD Interceptor',
    maxSpeed: 49,
    reverseSpeed: 18,
    accel: 27,
    brake: 40,
    turnRate: 2.35,
    driftGrip: 0.9,
    length: 4.65,
    width: 2.02,
    height: 1.42,
    defaultColor: '#0f172a',
    siren: true,
  },
  banshee: {
    id: 'banshee',
    name: 'Banshee Roadster',
    maxSpeed: 50,
    reverseSpeed: 17,
    accel: 28,
    brake: 38,
    turnRate: 2.55,
    driftGrip: 0.89,
    length: 4.3,
    width: 1.98,
    height: 1.12,
    defaultColor: '#06b6d4',
  },
};

export const PAINT_SWATCHES = [
  { name: 'Sunset Orange', hex: '#f97316' },
  { name: 'Flamingo Coral', hex: '#fb7185' },
  { name: 'Atlantic Teal', hex: '#06b6d4' },
  { name: 'Ruby Metallic', hex: '#e11d48' },
  { name: 'Champagne Gold', hex: '#eab308' },
  { name: 'Key Lime', hex: '#10b981' },
  { name: 'Pearl White', hex: '#f1f5f9' },
  { name: 'Midnight Slate', hex: '#1e293b' },
];

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  key: string;
  damage: number;
  fireRateMs: number;
  range: number;
  spread: number;
  pellets: number;
  clipSize: number;
  tracerColor: number;
}

export const WEAPON_SPECS: Record<WeaponId, WeaponSpec> = {
  fists: {
    id: 'fists',
    name: 'Fists',
    key: '1',
    damage: 24,
    fireRateMs: 420,
    range: 3.2,
    spread: 0,
    pellets: 1,
    clipSize: 999,
    tracerColor: 0xffffff,
  },
  pistol: {
    id: 'pistol',
    name: '9mm Tactical',
    key: '2',
    damage: 26,
    fireRateMs: 260,
    range: 85,
    spread: 0.015,
    pellets: 1,
    clipSize: 15,
    tracerColor: 0xfde68a,
  },
  smg: {
    id: 'smg',
    name: 'Coastal SMG',
    key: '3',
    damage: 16,
    fireRateMs: 95,
    range: 70,
    spread: 0.04,
    pellets: 1,
    clipSize: 32,
    tracerColor: 0xfbbf24,
  },
  shotgun: {
    id: 'shotgun',
    name: 'Breaker 12G',
    key: '4',
    damage: 14,
    fireRateMs: 680,
    range: 38,
    spread: 0.085,
    pellets: 6,
    clipSize: 8,
    tracerColor: 0xfb923c,
  },
};

export const WEAPON_ORDER: WeaponId[] = ['fists', 'pistol', 'smg', 'shotgun'];

export const RADIO_STATIONS: Array<{
  id: RadioStationId;
  name: string;
  genre: string;
}> = [
  { id: 'wave104', name: 'Wave 104 FM', genre: 'Sunset Synth' },
  { id: 'sollatino', name: 'Sol Latino', genre: 'Coastal Groove' },
  { id: 'vicebass', name: 'Vice Bass', genre: 'Night 808' },
  { id: 'off', name: 'Radio Off', genre: 'Ambient' },
];

export const TIME_OF_DAY_META: Record<
  TimeOfDay,
  {
    label: string;
    skyTop: string;
    skyHorizon: string;
    fogColor: number;
    fogDensity: number;
    sunColor: number;
    sunIntensity: number;
    sunPos: [number, number, number];
    hemiSky: number;
    hemiGround: number;
    hemiIntensity: number;
    exposure: number;
    nightFactor: number;
  }
> = {
  morning: {
    label: 'Morning',
    skyTop: '#2a78c9',
    skyHorizon: '#e9f2f7',
    fogColor: 0xcce2f0,
    fogDensity: 0.0018,
    sunColor: 0xfff5e0,
    sunIntensity: 2.35,
    sunPos: [140, 150, 80],
    hemiSky: 0x93d4ff,
    hemiGround: 0x8e7d69,
    hemiIntensity: 1.05,
    exposure: 1.05,
    nightFactor: 0.05,
  },
  golden: {
    label: 'Golden Hour',
    skyTop: '#35508e',
    skyHorizon: '#f8a677',
    fogColor: 0xe69f7f,
    fogDensity: 0.0021,
    sunColor: 0xffb778,
    sunIntensity: 2.6,
    sunPos: [200, 58, -50],
    hemiSky: 0x8ba2d8,
    hemiGround: 0x6b4b3e,
    hemiIntensity: 0.95,
    exposure: 1.12,
    nightFactor: 0.38,
  },
  dusk: {
    label: 'Dusk',
    skyTop: '#1c244f',
    skyHorizon: '#c95c7c',
    fogColor: 0x6f4364,
    fogDensity: 0.0025,
    sunColor: 0xff7b88,
    sunIntensity: 1.35,
    sunPos: [-160, 38, -80],
    hemiSky: 0x5c6bb5,
    hemiGround: 0x2c2032,
    hemiIntensity: 0.72,
    exposure: 1.08,
    nightFactor: 0.78,
  },
  night: {
    label: 'Night',
    skyTop: '#080e1f',
    skyHorizon: '#1c2848',
    fogColor: 0x10182e,
    fogDensity: 0.0029,
    sunColor: 0x9db8ff,
    sunIntensity: 0.82,
    sunPos: [-120, 130, -100],
    hemiSky: 0x2d4172,
    hemiGround: 0x151520,
    hemiIntensity: 0.62,
    exposure: 1.18,
    nightFactor: 1.0,
  },
};
