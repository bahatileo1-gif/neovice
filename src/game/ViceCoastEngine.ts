import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  DISTRICTS,
  LANDMARKS,
  VEHICLE_SPECS,
  WEAPON_ORDER,
  WEAPON_SPECS,
  WORLD_BOUNDS,
  getDistrictAt,
} from './constants.ts';
import {
  animateCharacter,
  buildCharacterModel,
  buildVehicleModel,
  type CharacterRig,
  type VehicleRig,
} from './models.ts';
import { MultiplayerClient } from './network.ts';
import { SoundEngine } from './sound.ts';
import { STORY_MISSIONS } from './storyMissions.ts';
import { createTextureLibrary, type TextureLibrary } from './textures.ts';
import { buildViceCoastWorld, type BuiltWorld } from './worldBuilder.ts';
import type {
  CharacterId,
  ChatMessage,
  DialogueLine,
  DistrictId,
  LeaderboardEntry,
  MissionDef,
  PlayerNetState,
  RadioStationId,
  RoomSummary,
  SavedProgress,
  TimeOfDay,
  Vec3,
  VehicleType,
  WeaponId,
  WorldEventState,
  WorldEventType,
} from '../shared/types.ts';

// Pre-allocated math helpers (zero per-frame GC)
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _proj = new THREE.Vector3();

const SAVE_KEY = 'vice_coast_save_v1';

export interface MinimapEntity {
  x: number;
  z: number;
  yaw?: number;
  kind: 'player' | 'remote' | 'cop' | 'enemy' | 'mission' | 'event' | 'garage' | 'armory' | 'vehicle';
  color?: string;
  label?: string;
}

export interface ScreenNameplate {
  id: string;
  name: string;
  x: number;
  y: number;
  color: string;
  health: number;
  distance: number;
}

export interface HudSnapshot {
  phase: 'menu' | 'playing' | 'dialogue' | 'mission_passed' | 'wasted' | 'paused';
  connected: boolean;
  room: string;
  onlineCount: number;
  selfId: string;
  playerName: string;
  character: CharacterId;
  cash: number;
  health: number;
  armor: number;
  wanted: number;
  district: DistrictId;
  districtLabel: string;
  inVehicle: boolean;
  vehicleName: string;
  vehicleType: VehicleType;
  vehicleColor: string;
  speedKmh: number;
  gear: number;
  weapon: WeaponId;
  weaponName: string;
  ammo: number;
  maxAmmo: number;
  radioStation: RadioStationId;
  timeOfDay: TimeOfDay;
  muted: boolean;
  promptText: string | null;
  toastText: string | null;
  activeMission: {
    id: number;
    title: string;
    actTitle: string;
    stageInstruction: string;
    progressLabel: string;
    timeLeftSec: number | null;
    reward: number;
  } | null;
  completedMissionIds: number[];
  pvpKills: number;
  dialogue: DialogueLine[] | null;
  missionBanner: { title: string; reward: number; isFinale: boolean } | null;
  worldEvent: WorldEventState | null;
  remotePlayers: PlayerNetState[];
  chat: ChatMessage[];
  leaderboard: LeaderboardEntry[];
  rooms: RoomSummary[];
  nameplates: ScreenNameplate[];
  playerPos: { x: number; z: number; yaw: number };
  minimapEntities: MinimapEntity[];
  activeTargetPos: Vec3 | null;
  activeTargetLabel: string | null;
}

interface VehicleEntity {
  id: string;
  type: VehicleType;
  color: string;
  rig: VehicleRig;
  x: number;
  y: number;
  z: number;
  vy: number;
  yaw: number;
  speed: number;
  steer: number;
  isAi: boolean;
  isPolice: boolean;
  isMissionTarget: boolean;
  laneAxis: 'x' | 'z';
  laneDir: 1 | -1;
  laneCoord: number;
  health: number;
  airTime: number;
}

interface NpcEntity {
  id: string;
  kind: 'civilian' | 'rival' | 'cop';
  rig: CharacterRig;
  x: number;
  y: number;
  z: number;
  yaw: number;
  health: number;
  maxHealth: number;
  speed: number;
  walkDir: number;
  fireCooldown: number;
  alive: boolean;
}

interface RemotePlayerEntity {
  id: string;
  state: PlayerNetState;
  charRig: CharacterRig;
  vehRig: VehicleRig | null;
  vehType: VehicleType;
  vehColor: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  wheelAngle: number;
}

interface TracerEffect {
  line: THREE.Line;
  life: number;
}

interface PickupNode {
  id: string;
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  collected: boolean;
  kind: 'mission' | 'cash' | 'health';
}

export class ViceCoastEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: TextureLibrary;
  private world: BuiltWorld;
  private sound = new SoundEngine();
  public network = new MultiplayerClient();
  private isSoftwareGl: boolean;
  private frameId = 0;
  private disposed = false;
  private lastFrameTime = 0;
  private elapsedTime = 0;
  private hudEmitAccum = 0;
  private netEmitAccum = 0;
  private onHud: (snap: HudSnapshot) => void;

  // Game phase & profile
  private phase: HudSnapshot['phase'] = 'menu';
  private timeOfDay: TimeOfDay = 'golden';
  private radioStation: RadioStationId = 'wave104';
  private selfId = '';
  private room = 'vice-coast-main';
  private connected = false;
  private progress: SavedProgress;

  // Player state
  private playerRig: CharacterRig;
  private px = 105;
  private py = 0;
  private pz = 22;
  private pvy = 0;
  private pyaw = Math.PI;
  private camYaw = Math.PI;
  private camPitch = 0.24;
  private health = 100;
  private armor = 50;
  private wanted = 0;
  private wantedCooldown = 0;
  private weapon: WeaponId = 'pistol';
  private ammo: Record<WeaponId, number> = {
    fists: 999,
    pistol: 90,
    smg: 160,
    shotgun: 40,
  };
  private fireCooldown = 0;
  private currentVehicle: VehicleEntity | null = null;
  private playerSpeed = 0;

  // World entities
  private vehicles: VehicleEntity[] = [];
  private npcs: NpcEntity[] = [];
  private remotePlayers = new Map<string, RemotePlayerEntity>();
  private tracers: TracerEffect[] = [];
  private pickups: PickupNode[] = [];
  private beaconGroup: THREE.Group;
  private eventBeacon: THREE.Group;

  // Mission state
  private activeMission: MissionDef | null = null;
  private stageIdx = 0;
  private stageKillCount = 0;
  private stagePointsDone = 0;
  private missionTimeLeft: number | null = null;
  private dialogueQueue: DialogueLine[] | null = null;
  private dialogueCallback: (() => void) | null = null;
  private missionBanner: { title: string; reward: number; isFinale: boolean } | null = null;

  // Online state cache
  private chat: ChatMessage[] = [];
  private worldEvent: WorldEventState | null = null;
  private leaderboard: LeaderboardEntry[] = [];
  private rooms: RoomSummary[] = [];

  // UI feedback
  private toastText: string | null = null;
  private toastTimer = 0;
  private promptText: string | null = null;
  private chatTyping = false;

  // Inputs
  private keys = new Set<string>();
  private mouseDown = false;
  private draggingCamera = false;
  private lastMouseX = 0;
  private lastMouseY = 0;

  // Event handler refs for cleanup
  private boundResize: () => void;
  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private boundMouseDown: (e: MouseEvent) => void;
  private boundMouseUp: () => void;
  private boundMouseMove: (e: MouseEvent) => void;

  constructor(container: HTMLElement, onHud: (snap: HudSnapshot) => void) {
    this.container = container;
    this.onHud = onHud;
    this.progress = this.loadProgress();

    // Software WebGL guard
    this.isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });

    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(
      60,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.25,
      1900,
    );

    this.textures = createTextureLibrary(this.renderer);
    this.world = buildViceCoastWorld(this.scene, this.textures, this.isSoftwareGl);
    this.world.applyTimeOfDay(this.timeOfDay, this.renderer, this.scene);

    // Build player character
    this.playerRig = buildCharacterModel(this.progress.character);
    this.playerRig.group.position.set(this.px, this.py, this.pz);
    this.scene.add(this.playerRig.group);

    // Mission beacon marker
    this.beaconGroup = this.createBeacon(0xfbbf24);
    this.beaconGroup.visible = false;
    this.scene.add(this.beaconGroup);

    // World event beacon marker
    this.eventBeacon = this.createBeacon(0x10b981);
    this.eventBeacon.visible = false;
    this.scene.add(this.eventBeacon);

    // Seed parked showcase cars & living city AI
    this.seedInitialEntities();

    // Check URL room query
    const params = new URLSearchParams(window.location.search);
    const urlRoom = params.get('room');
    if (urlRoom) this.room = urlRoom.toLowerCase().replace(/[^a-z0-9-_]/g, '').slice(0, 24) || 'vice-coast-main';

    // Pre-warm shaders on hardware GL
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Wire WebSocket events
    this.network.onStatus((c) => {
      this.connected = c;
      this.emitHud();
    });
    this.network.onMessage((msg) => this.handleServerMessage(msg));

    // DOM Listeners
    this.boundResize = () => this.onResize();
    this.boundKeyDown = (e) => this.onKeyDown(e);
    this.boundKeyUp = (e) => this.onKeyUp(e);
    this.boundMouseDown = (e) => this.onMouseDown(e);
    this.boundMouseUp = () => {
      this.mouseDown = false;
      this.draggingCamera = false;
    };
    this.boundMouseMove = (e) => this.onMouseMove(e);

    window.addEventListener('resize', this.boundResize);
    window.addEventListener('keydown', this.boundKeyDown);
    window.addEventListener('keyup', this.boundKeyUp);
    this.renderer.domElement.addEventListener('mousedown', this.boundMouseDown);
    window.addEventListener('mouseup', this.boundMouseUp);
    window.addEventListener('mousemove', this.boundMouseMove);

    // Connect right away so live room count/roster is truthful even on menu
    this.connectMultiplayer();

    // Start loop
    this.lastFrameTime = performance.now();
    this.emitHud();
    this.tick();
  }

  private loadProgress(): SavedProgress {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<SavedProgress>;
        return {
          completedMissionIds: Array.isArray(parsed.completedMissionIds)
            ? parsed.completedMissionIds.filter((n) => typeof n === 'number')
            : [],
          cash: typeof parsed.cash === 'number' ? Math.max(0, parsed.cash) : 2500,
          pvpKills: typeof parsed.pvpKills === 'number' ? parsed.pvpKills : 0,
          character: parsed.character === 'mateo' ? 'mateo' : 'lucia',
          playerName:
            typeof parsed.playerName === 'string' && parsed.playerName.trim()
              ? parsed.playerName.trim().slice(0, 18)
              : 'VegaDrifter',
          preferredVehicle: parsed.preferredVehicle || 'infernus',
          preferredPaint: parsed.preferredPaint || '#f97316',
        };
      }
    } catch {
      // ignore storage errors
    }
    return {
      completedMissionIds: [],
      cash: 2500,
      pvpKills: 0,
      character: 'lucia',
      playerName: 'VegaDrifter',
      preferredVehicle: 'infernus',
      preferredPaint: '#f97316',
    };
  }

  private saveProgress(): void {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.progress));
    } catch {
      // ignore
    }
    this.network.syncProfile(
      this.progress.playerName,
      this.progress.cash,
      this.progress.completedMissionIds.length,
      this.progress.pvpKills,
    );
  }

  private createBeacon(colorHex: number): THREE.Group {
    const g = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(4.2, 5.4, 32),
      new THREE.MeshBasicMaterial({
        color: colorHex,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.25;
    g.add(ring);

    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 3.6, 28, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    beam.position.y = 14;
    g.add(beam);
    return g;
  }

  private spawnVehicle(
    type: VehicleType,
    color: string,
    x: number,
    z: number,
    yaw: number,
    isAi = false,
    laneAxis: 'x' | 'z' = 'z',
    laneDir: 1 | -1 = 1,
    laneCoord = x,
    isMissionTarget = false,
  ): VehicleEntity {
    const rig = buildVehicleModel(type, color, this.textures);
    rig.group.position.set(x, 0, z);
    rig.group.rotation.y = yaw;
    this.scene.add(rig.group);
    const v: VehicleEntity = {
      id: `veh_${Math.random().toString(36).slice(2, 9)}`,
      type,
      color,
      rig,
      x,
      y: 0,
      z,
      vy: 0,
      yaw,
      speed: isAi ? 12 + Math.random() * 6 : 0,
      steer: 0,
      isAi,
      isPolice: type === 'police',
      isMissionTarget,
      laneAxis,
      laneDir,
      laneCoord,
      health: 100,
      airTime: 0,
    };
    this.vehicles.push(v);
    return v;
  }

  private spawnNpc(
    kind: NpcEntity['kind'],
    x: number,
    z: number,
  ): NpcEntity {
    const rig = buildCharacterModel(kind);
    const y = this.world.getGroundHeight(x, z);
    rig.group.position.set(x, y, z);
    this.scene.add(rig.group);
    const maxH = kind === 'rival' ? 85 : kind === 'cop' ? 95 : 40;
    const npc: NpcEntity = {
      id: `npc_${Math.random().toString(36).slice(2, 9)}`,
      kind,
      rig,
      x,
      y,
      z,
      yaw: Math.random() * Math.PI * 2,
      health: maxH,
      maxHealth: maxH,
      speed: kind === 'civilian' ? 2.1 + Math.random() * 0.9 : 5.2,
      walkDir: Math.random() > 0.5 ? 1 : -1,
      fireCooldown: 0.6 + Math.random() * 0.9,
      alive: true,
    };
    this.npcs.push(npc);
    return npc;
  }

  private seedInitialEntities(): void {
    // Player-ready showcase parked cars on Ocean Drive & Safe House
    this.spawnVehicle('infernus', '#f97316', 100, 8, Math.PI);
    this.spawnVehicle('banshee', '#06b6d4', 110, 36, Math.PI);
    this.spawnVehicle('saber', '#e11d48', -98, -22, Math.PI / 2);
    this.spawnVehicle('mesa', '#334155', -112, -16, 0);
    this.spawnVehicle('police', '#0f172a', -18, 122, 0);

    // Cruising AI traffic on road grid
    const trafficDefs: Array<[VehicleType, string, number, number, 'x' | 'z', 1 | -1]> = [
      ['banshee', '#fb7185', 109, -120, 'z', 1],
      ['saber', '#eab308', 101, 120, 'z', -1],
      ['mesa', '#475569', 4, -140, 'z', 1],
      ['infernus', '#06b6d4', -4, 80, 'z', -1],
      ['saber', '#f1f5f9', -101, -90, 'z', 1],
      ['banshee', '#10b981', -109, 110, 'z', -1],
      ['mesa', '#cbd5e1', -140, 4, 'x', 1],
      ['infernus', '#e11d48', 60, -4, 'x', -1],
      ['saber', '#38bdf8', -60, -101, 'x', 1],
      ['mesa', '#1e293b', 40, 109, 'x', -1],
    ];
    trafficDefs.forEach(([type, col, x, z, axis, dir]) => {
      const yaw =
        axis === 'z' ? (dir === 1 ? 0 : Math.PI) : dir === 1 ? Math.PI / 2 : -Math.PI / 2;
      this.spawnVehicle(type, col, x, z, yaw, true, axis, dir, axis === 'z' ? x : z);
    });

    // Sidewalk pedestrians
    const pedSpots: Array<[number, number]> = [
      [116, -60], [116, -15], [116, 42], [116, 85],
      [94, -40], [94, 58], [148, -20], [148, 35],
      [12, -65], [-12, -135], [-94, 24], [-116, -70],
    ];
    pedSpots.forEach(([x, z]) => this.spawnNpc('civilian', x, z));
  }

  private connectMultiplayer(): void {
    this.network.connect({
      room: this.room,
      name: this.progress.playerName,
      character: this.progress.character,
      color: this.progress.preferredPaint,
      cash: this.progress.cash,
      missionsCompleted: this.progress.completedMissionIds.length,
      pvpKills: this.progress.pvpKills,
    });
  }

  // ── PUBLIC UI ACTIONS ───────────────────────────────────────────────────
  public startGame(mode: 'story' | 'freeroam', name?: string, room?: string): void {
    this.sound.unlock();
    if (name && name.trim()) {
      this.progress.playerName = name.trim().slice(0, 18);
    }
    if (room && room.trim()) {
      this.room = room.trim().toLowerCase().replace(/[^a-z0-9-_]/g, '').slice(0, 24) || 'vice-coast-main';
    }
    this.saveProgress();
    this.connectMultiplayer();
    this.phase = 'playing';

    if (mode === 'story') {
      const next =
        STORY_MISSIONS.find((m) => !this.progress.completedMissionIds.includes(m.id)) ||
        STORY_MISSIONS[0];
      this.startMission(next.id);
    } else {
      this.showToast('Welcome to Vice Coast Online Free-Roam. Press M for map & missions.');
    }
    this.emitHud();
  }

  public setChatTyping(typing: boolean): void {
    this.chatTyping = typing;
    if (typing) this.keys.clear();
  }

  public sendChat(text: string): void {
    if (text.trim()) this.network.sendChat(text.trim());
  }

  public togglePause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.keys.clear();
      this.mouseDown = false;
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
    }
    this.emitHud();
  }

  public closePause(): void {
    if (this.phase === 'paused') {
      this.phase = 'playing';
      this.emitHud();
    }
  }

  public setTimeOfDay(tod: TimeOfDay): void {
    this.timeOfDay = tod;
    this.world.applyTimeOfDay(tod, this.renderer, this.scene);
    this.emitHud();
  }

  public cycleTimeOfDay(): void {
    const order: TimeOfDay[] = ['morning', 'golden', 'dusk', 'night'];
    const idx = (order.indexOf(this.timeOfDay) + 1) % order.length;
    this.setTimeOfDay(order[idx]);
  }

  public setRadioStation(station: RadioStationId): void {
    this.radioStation = station;
    this.sound.unlock();
    this.sound.setRadioStation(station);
    this.emitHud();
  }

  public cycleRadio(): void {
    const order: RadioStationId[] = ['wave104', 'sollatino', 'vicebass', 'off'];
    const idx = (order.indexOf(this.radioStation) + 1) % order.length;
    this.setRadioStation(order[idx]);
  }

  public toggleMute(): void {
    this.sound.unlock();
    this.sound.setMuted(!this.sound.muted);
    this.emitHud();
  }

  public setCharacter(charId: CharacterId): void {
    if (this.progress.character === charId) return;
    this.progress.character = charId;
    this.scene.remove(this.playerRig.group);
    this.playerRig = buildCharacterModel(charId);
    this.playerRig.group.position.set(this.px, this.py, this.pz);
    this.playerRig.group.visible = !this.currentVehicle;
    this.scene.add(this.playerRig.group);
    this.saveProgress();
    this.showToast(`Switched protagonist to ${charId === 'lucia' ? 'Lucia Vega' : 'Mateo Reyes'}.`);
    this.emitHud();
  }

  public switchRoom(newRoom: string): void {
    const clean = newRoom.toLowerCase().replace(/[^a-z0-9-_]/g, '').slice(0, 24) || 'vice-coast-main';
    this.room = clean;
    this.clearRemotePlayers();
    this.connectMultiplayer();
    this.showToast(`Joined online room "${clean}".`);
    this.emitHud();
  }

  public triggerWorldEvent(type: WorldEventType): void {
    this.network.startWorldEvent(type);
    this.showToast(
      type === 'cash_drop'
        ? 'Launching Syndicate Cash Drop event...'
        : 'Launching Coastal Blitz Sprint event...',
    );
  }

  public fastTravel(x: number, z: number, label: string): void {
    if (this.currentVehicle) {
      this.currentVehicle.x = x;
      this.currentVehicle.z = z;
      this.currentVehicle.y = this.world.getGroundHeight(x, z);
      this.currentVehicle.speed = 0;
      this.currentVehicle.vy = 0;
      this.currentVehicle.rig.group.position.set(x, this.currentVehicle.y, z);
    }
    this.px = x;
    this.pz = z;
    this.py = this.world.getGroundHeight(x, z);
    this.playerRig.group.position.set(x, this.py, z);
    this.phase = 'playing';
    this.showToast(`Arrived at ${label}.`);
    this.emitHud();
  }

  public spawnCustomVehicle(type: VehicleType, paintHex: string): void {
    this.progress.preferredVehicle = type;
    this.progress.preferredPaint = paintHex;
    this.saveProgress();

    // Remove old vehicle if driving one, replace with chosen ride
    if (this.currentVehicle && !this.currentVehicle.isMissionTarget) {
      this.scene.remove(this.currentVehicle.rig.group);
      this.vehicles = this.vehicles.filter((v) => v !== this.currentVehicle);
      this.currentVehicle = null;
    }
    const v = this.spawnVehicle(type, paintHex, this.px, this.pz, this.pyaw, false);
    this.enterVehicle(v);
    this.health = 100;
    this.armor = 100;
    this.wanted = 0;
    this.phase = 'playing';
    this.sound.playPickup();
    this.showToast(`Delivered ${VEHICLE_SPECS[type].name} — resprayed & tuned.`);
    this.emitHud();
  }

  public applyGaragePaint(paintHex: string): void {
    this.progress.preferredPaint = paintHex;
    this.saveProgress();
    if (this.currentVehicle) {
      this.currentVehicle.color = paintHex;
      this.currentVehicle.rig.bodyPaintMaterials.forEach((m, idx) => {
        if (idx === 0 || this.currentVehicle?.type !== 'police') {
          m.color.set(paintHex);
        }
      });
      this.currentVehicle.health = 100;
    }
    this.health = 100;
    this.wanted = 0;
    this.sound.playPickup();
    this.showToast('Vehicle repaired, resprayed, and heat cleared.');
    this.emitHud();
  }

  // ── STORY MISSION RUNNER ────────────────────────────────────────────────
  public startMission(missionId: number): void {
    const def = STORY_MISSIONS.find((m) => m.id === missionId);
    if (!def) return;
    this.cleanupMissionEntities();

    this.activeMission = def;
    this.stageIdx = 0;
    this.stageKillCount = 0;
    this.stagePointsDone = 0;
    this.missionTimeLeft = def.timeLimitSec ?? null;
    this.health = 100;
    this.armor = Math.max(this.armor, 60);

    // Move player cleanly to mission start zone
    this.exitVehicle();
    this.px = def.startLocation.x;
    this.pz = def.startLocation.z;
    this.py = this.world.getGroundHeight(this.px, this.pz);
    this.playerRig.group.position.set(this.px, this.py, this.pz);

    if (def.startVehicle) {
      this.spawnVehicle(
        def.startVehicle.type,
        def.startVehicle.color,
        def.startVehicle.x,
        def.startVehicle.z,
        def.startVehicle.yaw,
        false,
        'z',
        1,
        def.startVehicle.x,
        true,
      );
    }

    this.openDialogue(def.briefing, () => {
      this.phase = 'playing';
      this.setupCurrentStage();
      this.emitHud();
    });
    this.emitHud();
  }

  private openDialogue(lines: DialogueLine[], onDone: () => void): void {
    this.dialogueQueue = lines.slice();
    this.dialogueCallback = onDone;
    this.phase = 'dialogue';
    this.keys.clear();
    this.mouseDown = false;
  }

  public advanceDialogue(): void {
    if (!this.dialogueQueue) return;
    this.dialogueQueue.shift();
    if (this.dialogueQueue.length === 0) {
      const cb = this.dialogueCallback;
      this.dialogueQueue = null;
      this.dialogueCallback = null;
      if (cb) cb();
    }
    this.emitHud();
  }

  public skipDialogue(): void {
    if (!this.dialogueQueue) return;
    const cb = this.dialogueCallback;
    this.dialogueQueue = null;
    this.dialogueCallback = null;
    if (cb) cb();
    this.emitHud();
  }

  public dismissMissionBanner(): void {
    this.missionBanner = null;
    this.phase = 'playing';
    this.emitHud();
  }

  public respawnPlayer(): void {
    this.health = 100;
    this.armor = 50;
    this.wanted = 0;
    this.exitVehicle();
    this.px = LANDMARKS.oceanDriveSpawn.x;
    this.pz = LANDMARKS.oceanDriveSpawn.z;
    this.py = this.world.getGroundHeight(this.px, this.pz);
    this.playerRig.group.position.set(this.px, this.py, this.pz);
    this.phase = 'playing';
    this.showToast('Discharged from Vice General. Ready for action.');
    this.emitHud();
  }

  private cleanupMissionEntities(): void {
    for (const p of this.pickups) {
      if (p.kind === 'mission') this.scene.remove(p.mesh);
    }
    this.pickups = this.pickups.filter((p) => p.kind !== 'mission');

    // Remove rival mission NPCs
    for (const n of this.npcs) {
      if (n.kind === 'rival') this.scene.remove(n.rig.group);
    }
    this.npcs = this.npcs.filter((n) => n.kind !== 'rival');
    this.beaconGroup.visible = false;
  }

  private setupCurrentStage(): void {
    if (!this.activeMission) return;
    const stage = this.activeMission.stages[this.stageIdx];
    if (!stage) {
      this.completeActiveMission();
      return;
    }
    this.stageKillCount = 0;
    this.stagePointsDone = 0;

    if (stage.minWantedToTrigger && this.wanted < stage.minWantedToTrigger) {
      this.wanted = stage.minWantedToTrigger;
      this.wantedCooldown = 14;
      this.spawnPoliceWave();
    }

    if (stage.type === 'eliminate' && stage.enemySpawnCenter) {
      const count = stage.requiredCount || 4;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        const dist = 6 + (i % 3) * 4;
        this.spawnNpc(
          stage.enemyType || 'rival',
          stage.enemySpawnCenter.x + Math.cos(a) * dist,
          stage.enemySpawnCenter.z + Math.sin(a) * dist,
        );
      }
    }

    if (stage.type === 'collect' && stage.points) {
      for (const p of this.pickups) {
        if (p.kind === 'mission') this.scene.remove(p.mesh);
      }
      this.pickups = this.pickups.filter((p) => p.kind !== 'mission');
      stage.points.forEach((pt, i) => {
        const mesh = new THREE.Group();
        const box = new THREE.Mesh(
          new THREE.BoxGeometry(1.1, 0.75, 0.75),
          new THREE.MeshStandardMaterial({
            color: 0xfbbf24,
            emissive: 0xd97706,
            emissiveIntensity: 0.7,
            metalness: 0.5,
            roughness: 0.25,
          }),
        );
        box.position.y = 0.85;
        mesh.add(box);
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(1.3, 1.8, 20),
          new THREE.MeshBasicMaterial({
            color: 0xfbbf24,
            side: THREE.DoubleSide,
          }),
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.14;
        mesh.add(ring);
        mesh.position.set(pt.x, this.world.getGroundHeight(pt.x, pt.z), pt.z);
        this.scene.add(mesh);
        this.pickups.push({
          id: `mp_${i}`,
          mesh,
          x: pt.x,
          y: pt.y,
          z: pt.z,
          collected: false,
          kind: 'mission',
        });
      });
    }
    this.showToast(stage.instruction);
  }

  private advanceStage(): void {
    this.sound.playPickup();
    this.stageIdx += 1;
    if (!this.activeMission || this.stageIdx >= this.activeMission.stages.length) {
      this.completeActiveMission();
    } else {
      this.setupCurrentStage();
    }
  }

  private completeActiveMission(): void {
    if (!this.activeMission) return;
    const finished = this.activeMission;
    this.cleanupMissionEntities();
    this.activeMission = null;
    this.missionTimeLeft = null;
    this.progress.cash += finished.reward;
    if (!this.progress.completedMissionIds.includes(finished.id)) {
      this.progress.completedMissionIds.push(finished.id);
    }
    this.saveProgress();
    this.sound.playMissionComplete();

    this.openDialogue(finished.outro, () => {
      this.missionBanner = {
        title: finished.title,
        reward: finished.reward,
        isFinale: finished.id === 12,
      };
      this.phase = 'mission_passed';
      this.emitHud();
    });
    this.emitHud();
  }

  private spawnPoliceWave(): void {
    const copsAlive = this.npcs.filter((n) => n.kind === 'cop' && n.alive).length;
    const targetCops = Math.min(6, this.wanted + 1);
    for (let i = copsAlive; i < targetCops; i++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = 36 + Math.random() * 20;
      this.spawnNpc(
        'cop',
        THREE.MathUtils.clamp(this.px + Math.cos(angle) * dist, WORLD_BOUNDS.minX + 10, WORLD_BOUNDS.maxX - 30),
        THREE.MathUtils.clamp(this.pz + Math.sin(angle) * dist, WORLD_BOUNDS.minZ + 10, WORLD_BOUNDS.maxZ - 10),
      );
    }
  }

  // ── INPUT HANDLERS ──────────────────────────────────────────────────────
  private onResize(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private onKeyDown(e: KeyboardEvent): void {
    if (this.chatTyping) return;
    const k = e.key.toLowerCase();
    if (k === 'm' || k === 'tab') {
      e.preventDefault();
      if (this.phase === 'playing' || this.phase === 'paused') {
        this.togglePause();
      }
      return;
    }
    if (k === 'escape' && this.phase === 'paused') {
      this.closePause();
      return;
    }
    if (this.phase === 'dialogue' && (k === 'enter' || k === ' ')) {
      e.preventDefault();
      this.advanceDialogue();
      return;
    }
    if (this.phase !== 'playing') return;

    this.keys.add(k);
    if (k === 'f' || k === 'e') {
      this.tryInteract();
    } else if (k === 'r') {
      this.cycleRadio();
    } else if (k === '1' || k === '2' || k === '3' || k === '4') {
      const idx = Number(k) - 1;
      this.weapon = WEAPON_ORDER[idx];
      this.emitHud();
    } else if (k === 'v') {
      this.cycleTimeOfDay();
    }
  }

  private onKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.key.toLowerCase());
  }

  private onMouseDown(e: MouseEvent): void {
    this.sound.unlock();
    if (this.phase !== 'playing' || this.chatTyping) return;
    if (e.button === 0) {
      this.mouseDown = true;
      if (!this.currentVehicle) {
        this.fireWeapon();
      }
    } else if (e.button === 2) {
      this.draggingCamera = true;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    }
  }

  private onMouseMove(e: MouseEvent): void {
    if (this.phase !== 'playing') return;
    if (document.pointerLockElement === this.renderer.domElement) {
      this.camYaw -= e.movementX * 0.0028;
      this.camPitch = THREE.MathUtils.clamp(
        this.camPitch + e.movementY * 0.0022,
        0.04,
        0.65,
      );
    } else if (this.draggingCamera) {
      const dx = e.clientX - this.lastMouseX;
      const dy = e.clientY - this.lastMouseY;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      this.camYaw -= dx * 0.0055;
      this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.004, 0.04, 0.65);
    }
  }

  private tryInteract(): void {
    // Check garage bay
    if (
      Math.hypot(this.px - LANDMARKS.garage.x, this.pz - LANDMARKS.garage.z) < 10
    ) {
      this.applyGaragePaint(this.progress.preferredPaint);
      return;
    }
    // Check armory
    if (
      Math.hypot(this.px - LANDMARKS.armory.x, this.pz - LANDMARKS.armory.z) < 6
    ) {
      this.ammo = { fists: 999, pistol: 120, smg: 240, shotgun: 64 };
      this.armor = 100;
      this.health = 100;
      this.sound.playPickup();
      this.showToast('Armory restocked: full ammo, armor, and health.');
      return;
    }

    if (this.currentVehicle) {
      this.exitVehicle();
      return;
    }

    // Find closest vehicle to hijack/enter
    let best: VehicleEntity | null = null;
    let bestDist = 5.5;
    for (const v of this.vehicles) {
      const d = Math.hypot(v.x - this.px, v.z - this.pz);
      if (d < bestDist) {
        bestDist = d;
        best = v;
      }
    }
    if (best) {
      this.enterVehicle(best);
    }
  }

  private enterVehicle(v: VehicleEntity): void {
    this.currentVehicle = v;
    v.isAi = false;
    this.playerRig.group.visible = false;
    this.sound.playCarDoor();
    if (v.isPolice && this.wanted < 2) {
      this.addHeat(1);
    }
    this.emitHud();
  }

  private exitVehicle(): void {
    if (!this.currentVehicle) return;
    const v = this.currentVehicle;
    const leftX = v.x - Math.cos(v.yaw) * 2.4;
    const leftZ = v.z + Math.sin(v.yaw) * 2.4;
    this.px = leftX;
    this.pz = leftZ;
    this.py = this.world.getGroundHeight(leftX, leftZ);
    this.pyaw = v.yaw;
    this.currentVehicle = null;
    this.playerRig.group.position.set(this.px, this.py, this.pz);
    this.playerRig.group.visible = true;
    this.sound.playCarDoor();
    this.emitHud();
  }

  private addHeat(amount: number): void {
    this.wanted = Math.min(5, Math.max(this.wanted, Math.floor(this.wanted + amount)));
    this.wantedCooldown = 18;
    if (this.wanted >= 1) this.spawnPoliceWave();
  }

  private fireWeapon(): void {
    if (this.fireCooldown > 0 || this.currentVehicle) return;
    const spec = WEAPON_SPECS[this.weapon];
    if (this.weapon !== 'fists' && this.ammo[this.weapon] <= 0) {
      this.showToast('Out of ammo! Visit Downtown Armory.');
      this.fireCooldown = 0.4;
      return;
    }
    if (this.weapon !== 'fists') this.ammo[this.weapon] -= 1;
    this.fireCooldown = spec.fireRateMs / 1000;
    this.sound.playShot(this.weapon);

    // Fire along player facing/camera direction
    const dirX = Math.sin(this.pyaw);
    const dirZ = Math.cos(this.pyaw);
    const ox = this.px + dirX * 0.6;
    const oy = this.py + 1.38;
    const oz = this.pz + dirZ * 0.6;

    this.network.sendShoot({ x: ox, y: oy, z: oz }, { x: dirX, y: 0, z: dirZ }, this.weapon);

    for (let p = 0; p < spec.pellets; p++) {
      const sp = (Math.random() - 0.5) * spec.spread;
      const sx = Math.sin(this.pyaw + sp);
      const sz = Math.cos(this.pyaw + sp);
      let hitDist = spec.range;
      let hitNpc: NpcEntity | null = null;
      let hitRemote: RemotePlayerEntity | null = null;

      // Test NPC hit
      for (const npc of this.npcs) {
        if (!npc.alive) continue;
        const dx = npc.x - ox;
        const dz = npc.z - oz;
        const proj = dx * sx + dz * sz;
        if (proj < 0 || proj > hitDist) continue;
        const perp = Math.abs(dx * -sz + dz * sx);
        if (perp < 1.15) {
          hitDist = proj;
          hitNpc = npc;
          hitRemote = null;
        }
      }

      // Test online remote player hit (PvP!)
      for (const rp of this.remotePlayers.values()) {
        const dx = rp.x - ox;
        const dz = rp.z - oz;
        const proj = dx * sx + dz * sz;
        if (proj < 0 || proj > hitDist) continue;
        const perp = Math.abs(dx * -sz + dz * sx);
        if (perp < (rp.state.inVehicle ? 2.1 : 1.2)) {
          hitDist = proj;
          hitRemote = rp;
          hitNpc = null;
        }
      }

      if (hitNpc) {
        hitNpc.health -= spec.damage;
        if (hitNpc.kind === 'civilian' || hitNpc.kind === 'cop') {
          this.addHeat(1);
        }
        if (hitNpc.health <= 0 && hitNpc.alive) {
          hitNpc.alive = false;
          hitNpc.rig.group.rotation.x = -Math.PI / 2;
          hitNpc.rig.group.position.y = 0.25;
          if (hitNpc.kind === 'rival') {
            this.stageKillCount += 1;
            this.progress.cash += 500;
            this.saveProgress();
          } else {
            this.progress.cash += 150;
          }
          setTimeout(() => {
            this.scene.remove(hitNpc!.rig.group);
          }, 5000);
        }
      } else if (hitRemote) {
        this.network.sendPvpHit(hitRemote.id, spec.damage, this.weapon);
      }

      if (this.weapon !== 'fists') {
        this.spawnTracer(ox, oy, oz, ox + sx * hitDist, oy, oz + sz * hitDist, spec.tracerColor);
      }
    }

    // Scare nearby pedestrians
    for (const npc of this.npcs) {
      if (npc.kind === 'civilian' && npc.alive && Math.hypot(npc.x - this.px, npc.z - this.pz) < 28) {
        npc.speed = 6.2;
      }
    }
  }

  private spawnTracer(
    x1: number,
    y1: number,
    z1: number,
    x2: number,
    y2: number,
    z2: number,
    colorHex: number,
  ): void {
    const geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(x1, y1, z1),
      new THREE.Vector3(x2, y2, z2),
    ]);
    const mat = new THREE.LineBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.9,
    });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ line, life: 0.08 });
  }

  private showToast(msg: string): void {
    this.toastText = msg;
    this.toastTimer = 4.2;
  }

  // ── MULTIPLAYER MESSAGE HANDLER ─────────────────────────────────────────
  private handleServerMessage(msg: import('../shared/types.ts').ServerToClientMessage): void {
    if (msg.type === 'init') {
      this.selfId = msg.selfId;
      this.room = msg.room;
      this.chat = msg.chat;
      this.worldEvent = msg.worldEvent;
      this.leaderboard = msg.leaderboard;
      this.rooms = msg.rooms;
      this.clearRemotePlayers();
      for (const p of msg.players) {
        if (p.id !== this.selfId) this.upsertRemotePlayer(p);
      }
      this.emitHud();
      return;
    }

    if (msg.type === 'player:joined' || msg.type === 'player:updated') {
      if (msg.player.id !== this.selfId) {
        this.upsertRemotePlayer(msg.player);
      }
      return;
    }

    if (msg.type === 'player:left') {
      this.removeRemotePlayer(msg.id);
      return;
    }

    if (msg.type === 'player:shoot') {
      this.spawnTracer(
        msg.origin.x,
        msg.origin.y,
        msg.origin.z,
        msg.origin.x + msg.direction.x * 55,
        msg.origin.y + msg.direction.y * 55,
        msg.origin.z + msg.direction.z * 55,
        WEAPON_SPECS[msg.weapon].tracerColor,
      );
      return;
    }

    if (msg.type === 'pvp:damage') {
      if (msg.targetId === this.selfId) {
        this.health = msg.newHealth;
        if (msg.killed) {
          this.phase = 'wasted';
          this.showToast(`Taken down by ${msg.attackerName}!`);
        }
        this.emitHud();
      } else if (msg.attackerId === this.selfId && msg.killed) {
        this.progress.pvpKills += 1;
        this.progress.cash += 5000;
        this.saveProgress();
        this.sound.playPickup();
        this.showToast('Elimination bonus +$5,000!');
      }
      return;
    }

    if (msg.type === 'chat:message') {
      if (!this.chat.some((m) => m.id === msg.message.id)) {
        this.chat = [...this.chat.slice(-39), msg.message];
        this.emitHud();
      }
      return;
    }

    if (msg.type === 'event:updated') {
      this.worldEvent = msg.worldEvent;
      this.emitHud();
      return;
    }

    if (msg.type === 'event:completed') {
      if (msg.winnerId === this.selfId) {
        this.progress.cash += msg.reward;
        this.saveProgress();
        this.sound.playMissionComplete();
        this.showToast(`You won the event (+$${msg.reward.toLocaleString()})!`);
      } else {
        this.showToast(`${msg.winnerName} won the event!`);
      }
      return;
    }

    if (msg.type === 'leaderboard:updated') {
      this.leaderboard = msg.leaderboard;
      this.emitHud();
      return;
    }

    if (msg.type === 'rooms:updated') {
      this.rooms = msg.rooms;
      this.emitHud();
    }
  }

  private upsertRemotePlayer(p: PlayerNetState): void {
    let rp = this.remotePlayers.get(p.id);
    if (!rp) {
      const charRig = buildCharacterModel('remote', p.color);
      this.scene.add(charRig.group);
      rp = {
        id: p.id,
        state: p,
        charRig,
        vehRig: null,
        vehType: p.vehicleType,
        vehColor: p.vehicleColor,
        x: p.x,
        y: p.y,
        z: p.z,
        yaw: p.yaw,
        wheelAngle: 0,
      };
      this.remotePlayers.set(p.id, rp);
    } else {
      rp.state = p;
    }
  }

  private removeRemotePlayer(id: string): void {
    const rp = this.remotePlayers.get(id);
    if (!rp) return;
    this.scene.remove(rp.charRig.group);
    if (rp.vehRig) this.scene.remove(rp.vehRig.group);
    this.remotePlayers.delete(id);
  }

  private clearRemotePlayers(): void {
    for (const id of Array.from(this.remotePlayers.keys())) {
      this.removeRemotePlayer(id);
    }
  }

  // ── MAIN LOOP ───────────────────────────────────────────────────────────
  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (st === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;
    this.elapsedTime += dt;

    this.stepSimulation(dt);
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private resolveBuildingCollision(x: number, z: number, radius: number): [number, number, boolean] {
    let rx = x;
    let rz = z;
    let hit = false;
    for (const c of this.world.colliders) {
      if (
        rx + radius > c.minX &&
        rx - radius < c.maxX &&
        rz + radius > c.minZ &&
        rz - radius < c.maxZ
      ) {
        const penLeft = rx + radius - c.minX;
        const penRight = c.maxX - (rx - radius);
        const penTop = rz + radius - c.minZ;
        const penBot = c.maxZ - (rz - radius);
        const minPen = Math.min(penLeft, penRight, penTop, penBot);
        if (minPen === penLeft) rx = c.minX - radius;
        else if (minPen === penRight) rx = c.maxX + radius;
        else if (minPen === penTop) rz = c.minZ - radius;
        else rz = c.maxZ + radius;
        hit = true;
      }
    }
    // Soft ocean edge clamp (allow pier!)
    const onPier = rz >= 130 && rz <= 166;
    const maxAllowedX = onPier ? 264 : WORLD_BOUNDS.shoreX - 4;
    rx = THREE.MathUtils.clamp(rx, WORLD_BOUNDS.minX, maxAllowedX);
    rz = THREE.MathUtils.clamp(rz, WORLD_BOUNDS.minZ, WORLD_BOUNDS.maxZ);
    return [rx, rz, hit];
  }

  private stepSimulation(dt: number): void {
    this.world.update(this.elapsedTime);

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastText = null;
    }

    if (this.phase === 'menu') {
      // Sweeping golden-hour helicopter panorama over Ocean Drive & skyline
      const t = this.elapsedTime * 0.14;
      this.camera.position.set(
        138 + Math.sin(t) * 58,
        24 + Math.cos(t * 0.7) * 8,
        -12 + Math.cos(t) * 78,
      );
      this.camera.lookAt(36, 10, -25);
      this.updateTrafficAndNpcs(dt);
      this.sound.updateContinuous(false, 0, 50, 0, this.elapsedTime, false);
      return;
    }

    if (this.phase === 'playing') {
      this.fireCooldown = Math.max(0, this.fireCooldown - dt);
      if (this.mouseDown && !this.currentVehicle && this.weapon !== 'fists') {
        this.fireWeapon();
      }
      if (this.currentVehicle) {
        this.updatePlayerVehicle(dt);
      } else {
        this.updatePlayerOnFoot(dt);
      }
      this.updateMissionLogic(dt);
      this.updateWorldEventLogic();
      this.updateInteractionPrompt();

      if (this.wanted > 0) {
        this.wantedCooldown -= dt;
        if (this.wantedCooldown <= 0) {
          this.wanted = Math.max(0, this.wanted - 1);
          this.wantedCooldown = 14;
        }
      }
    }

    this.updateTrafficAndNpcs(dt);
    this.updateRemotePlayers(dt);
    this.updateTracersAndPickups(dt);
    this.updateCamera(dt);

    // Continuous audio
    this.sound.updateContinuous(
      Boolean(this.currentVehicle),
      this.currentVehicle ? this.currentVehicle.speed : 0,
      this.currentVehicle ? VEHICLE_SPECS[this.currentVehicle.type].maxSpeed : 50,
      this.wanted,
      this.elapsedTime,
      this.phase === 'playing',
    );

    // Network sync (~18Hz)
    this.netEmitAccum += dt;
    if (this.netEmitAccum >= 0.055 && this.connected) {
      this.netEmitAccum = 0;
      this.network.send({
        type: 'player:update',
        state: {
          name: this.progress.playerName,
          character: this.progress.character,
          color: this.progress.preferredPaint,
          x: this.px,
          y: this.py,
          z: this.pz,
          yaw: this.pyaw,
          speed: this.currentVehicle ? this.currentVehicle.speed : this.playerSpeed,
          inVehicle: Boolean(this.currentVehicle),
          vehicleType: this.currentVehicle ? this.currentVehicle.type : this.progress.preferredVehicle,
          vehicleColor: this.currentVehicle ? this.currentVehicle.color : this.progress.preferredPaint,
          weapon: this.weapon,
          health: this.health,
          wanted: this.wanted,
          cash: this.progress.cash,
          missionsCompleted: this.progress.completedMissionIds.length,
          pvpKills: this.progress.pvpKills,
        },
      });
    }

    // Throttled HUD snapshot (~12Hz)
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.08) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private updatePlayerOnFoot(dt: number): void {
    const forward = (this.keys.has('w') || this.keys.has('arrowup') ? 1 : 0) -
      (this.keys.has('s') || this.keys.has('arrowdown') ? 1 : 0);
    const strafe = (this.keys.has('d') || this.keys.has('arrowright') ? 1 : 0) -
      (this.keys.has('a') || this.keys.has('arrowleft') ? 1 : 0);
    const sprinting = this.keys.has('shift');
    const moveMag = Math.hypot(forward, strafe);

    let speed = 0;
    if (moveMag > 0) {
      const fX = -Math.sin(this.camYaw);
      const fZ = -Math.cos(this.camYaw);
      const rX = Math.cos(this.camYaw);
      const rZ = -Math.sin(this.camYaw);
      const dx = (fX * forward + rX * strafe) / moveMag;
      const dz = (fZ * forward + rZ * strafe) / moveMag;
      speed = sprinting ? 12.2 : 7.4;
      const [nx, nz] = this.resolveBuildingCollision(
        this.px + dx * speed * dt,
        this.pz + dz * speed * dt,
        0.75,
      );
      this.px = nx;
      this.pz = nz;
      const targetYaw = Math.atan2(dx, dz);
      const diff = Math.atan2(Math.sin(targetYaw - this.pyaw), Math.cos(targetYaw - this.pyaw));
      this.pyaw += diff * Math.min(1, dt * 11);
    }

    // Vertical gravity & jump
    const ground = this.world.getGroundHeight(this.px, this.pz);
    if (this.keys.has(' ') && Math.abs(this.py - ground) < 0.12) {
      this.pvy = 8.4;
    }
    this.pvy -= 22 * dt;
    this.py += this.pvy * dt;
    if (this.py <= ground) {
      this.py = ground;
      this.pvy = 0;
    }

    this.playerSpeed = speed;
    this.playerRig.group.position.set(this.px, this.py, this.pz);
    this.playerRig.group.rotation.y = this.pyaw;
    animateCharacter(
      this.playerRig,
      speed,
      this.mouseDown || this.weapon !== 'fists',
      this.weapon,
      this.elapsedTime,
    );
  }

  private updatePlayerVehicle(dt: number): void {
    const v = this.currentVehicle!;
    const spec = VEHICLE_SPECS[v.type];
    const throttle = (this.keys.has('w') || this.keys.has('arrowup') ? 1 : 0) -
      (this.keys.has('s') || this.keys.has('arrowdown') ? 1 : 0);
    const steerInput = (this.keys.has('a') || this.keys.has('arrowleft') ? 1 : 0) -
      (this.keys.has('d') || this.keys.has('arrowright') ? 1 : 0);
    const drifting = this.keys.has(' ');

    if (throttle > 0) {
      v.speed = Math.min(spec.maxSpeed, v.speed + spec.accel * dt);
    } else if (throttle < 0) {
      if (v.speed > 1) {
        v.speed = Math.max(0, v.speed - spec.brake * dt);
      } else {
        v.speed = Math.max(-spec.reverseSpeed, v.speed - spec.accel * 0.6 * dt);
      }
    } else {
      v.speed *= Math.pow(0.45, dt);
      if (Math.abs(v.speed) < 0.25) v.speed = 0;
    }

    if (drifting) {
      v.speed *= Math.pow(0.62, dt);
    }

    const turnFactor = Math.min(1, Math.abs(v.speed) / 8) * (v.speed >= 0 ? 1 : -1);
    const driftBoost = drifting ? 1.45 : 1.0;
    v.yaw += steerInput * spec.turnRate * driftBoost * turnFactor * dt;
    v.steer = THREE.MathUtils.damp(v.steer, steerInput * 0.42, 12, dt);

    const prevX = v.x;
    const prevZ = v.z;
    const nextX = v.x + Math.sin(v.yaw) * v.speed * dt;
    const nextZ = v.z + Math.cos(v.yaw) * v.speed * dt;
    const [rx, rz, hit] = this.resolveBuildingCollision(nextX, nextZ, spec.width * 0.72);
    if (hit && Math.abs(v.speed) > 8) {
      this.sound.playCrash(Math.abs(v.speed) / spec.maxSpeed);
      v.speed *= 0.35;
    }
    v.x = rx;
    v.z = rz;

    // Ground & Stunt Ramp jump physics
    const ground = this.world.getGroundHeight(v.x, v.z);
    const prevGround = this.world.getGroundHeight(prevX, prevZ);
    if (v.y <= prevGround + 0.2 && ground > prevGround + 0.05 && Math.abs(v.speed) > 16) {
      // Climbing ramp -> upward launch momentum!
      v.vy = Math.max(v.vy, Math.abs(v.speed) * 0.32);
    }
    v.vy -= 21 * dt;
    v.y += v.vy * dt;
    if (v.y <= ground) {
      if (v.airTime > 0.75) {
        const bonus = Math.round(v.airTime * 1200);
        this.progress.cash += bonus;
        this.saveProgress();
        this.sound.playPickup();
        this.showToast(`Stunt Jump Bonus +$${bonus.toLocaleString()}!`);
      }
      v.y = ground;
      v.vy = 0;
      v.airTime = 0;
    } else {
      v.airTime += dt;
    }

    v.rig.group.position.set(v.x, v.y, v.z);
    v.rig.group.rotation.y = v.yaw;
    v.rig.group.rotation.x = v.vy > 0.5 ? -Math.min(0.28, v.vy * 0.025) : 0;
    v.rig.group.rotation.z = THREE.MathUtils.damp(
      v.rig.group.rotation.z,
      steerInput * (Math.abs(v.speed) / spec.maxSpeed) * (drifting ? -0.14 : -0.06),
      10,
      dt,
    );

    // Brake light glow
    v.rig.brakeLightMat.emissiveIntensity = throttle < 0 || drifting ? 3.2 : 0.9;

    // Spin wheels
    const wheelSpin = v.speed * dt * 2.6;
    v.rig.wheels.forEach((w, i) => {
      w.rotation.x += wheelSpin;
      if (i < 2) w.rotation.y = v.steer;
    });

    // Vehicle-to-NPC knockdowns
    if (Math.abs(v.speed) > 9) {
      for (const npc of this.npcs) {
        if (!npc.alive) continue;
        if (Math.hypot(npc.x - v.x, npc.z - v.z) < 2.2) {
          npc.alive = false;
          npc.rig.group.rotation.x = -Math.PI / 2;
          npc.rig.group.position.y = 0.25;
          if (npc.kind === 'rival') {
            this.stageKillCount += 1;
          } else {
            this.addHeat(1);
          }
          setTimeout(() => this.scene.remove(npc.rig.group), 4500);
        }
      }
    }

    this.px = v.x;
    this.py = v.y;
    this.pz = v.z;
    this.pyaw = v.yaw;
  }

  private updateTrafficAndNpcs(dt: number): void {
    const flash = Math.floor(this.elapsedTime * 7) % 2 === 0;
    for (const v of this.vehicles) {
      if (v.rig.sirenRed && v.rig.sirenBlue) {
        const active = v === this.currentVehicle || this.wanted > 0;
        v.rig.sirenRed.emissiveIntensity = active ? (flash ? 3.6 : 0.3) : 0.5;
        v.rig.sirenBlue.emissiveIntensity = active ? (flash ? 0.3 : 3.6) : 0.5;
      }

      if (!v.isAi || v === this.currentVehicle) continue;

      const distToPlayer = Math.hypot(v.x - this.px, v.z - this.pz);
      const cruise = distToPlayer < 8 ? 0 : 12.5;
      v.speed = THREE.MathUtils.damp(v.speed, cruise, 4, dt);
      v.x += Math.sin(v.yaw) * v.speed * dt;
      v.z += Math.cos(v.yaw) * v.speed * dt;

      // Loop gracefully at island edges
      if (v.laneAxis === 'z') {
        if (v.z > 230) v.z = -230;
        if (v.z < -230) v.z = 230;
      } else {
        if (v.x > 125) v.x = -230;
        if (v.x < -230) v.x = 125;
      }
      v.rig.group.position.set(v.x, 0, v.z);
      v.rig.wheels.forEach((w) => {
        w.rotation.x += v.speed * dt * 2.5;
      });
    }

    // Update pedestrians, rivals & VCPD officers
    for (const npc of this.npcs) {
      if (!npc.alive) continue;
      if (npc.kind === 'civilian') {
        npc.z += npc.walkDir * npc.speed * dt;
        if (npc.z > 195 || npc.z < -195) npc.walkDir *= -1;
        npc.yaw = npc.walkDir > 0 ? 0 : Math.PI;
        npc.rig.group.position.set(npc.x, npc.y, npc.z);
        npc.rig.group.rotation.y = npc.yaw;
        animateCharacter(npc.rig, npc.speed, false, 'fists', this.elapsedTime);
      } else {
        // Rival or cop engages player
        if (this.phase !== 'playing') continue;
        if (npc.kind === 'cop' && this.wanted <= 0) continue;
        const dx = this.px - npc.x;
        const dz = this.pz - npc.z;
        const dist = Math.hypot(dx, dz);
        npc.yaw = Math.atan2(dx, dz);
        if (dist > 14 && dist < 110) {
          const [nx, nz] = this.resolveBuildingCollision(
            npc.x + (dx / dist) * npc.speed * dt,
            npc.z + (dz / dist) * npc.speed * dt,
            0.7,
          );
          npc.x = nx;
          npc.z = nz;
        }
        npc.y = this.world.getGroundHeight(npc.x, npc.z);
        npc.rig.group.position.set(npc.x, npc.y, npc.z);
        npc.rig.group.rotation.y = npc.yaw;
        animateCharacter(
          npc.rig,
          dist > 14 ? npc.speed : 0,
          true,
          npc.kind === 'cop' ? 'pistol' : 'smg',
          this.elapsedTime,
        );

        npc.fireCooldown -= dt;
        if (dist < 42 && npc.fireCooldown <= 0) {
          npc.fireCooldown = npc.kind === 'cop' ? 1.15 : 0.95;
          const dmg = this.currentVehicle ? 4 : 7;
          if (this.armor > 0) {
            this.armor = Math.max(0, this.armor - dmg);
          } else {
            this.health = Math.max(0, this.health - dmg);
          }
          this.spawnTracer(npc.x, npc.y + 1.35, npc.z, this.px, this.py + 1.1, this.pz, 0xff6b6b);
          if (this.health <= 0) {
            this.phase = 'wasted';
            this.emitHud();
          }
        }
      }
    }
  }

  private updateRemotePlayers(dt: number): void {
    for (const rp of this.remotePlayers.values()) {
      rp.x = THREE.MathUtils.damp(rp.x, rp.state.x, 12, dt);
      rp.y = THREE.MathUtils.damp(rp.y, rp.state.y, 12, dt);
      rp.z = THREE.MathUtils.damp(rp.z, rp.state.z, 12, dt);
      const dYaw = Math.atan2(
        Math.sin(rp.state.yaw - rp.yaw),
        Math.cos(rp.state.yaw - rp.yaw),
      );
      rp.yaw += dYaw * Math.min(1, dt * 12);

      if (rp.state.inVehicle) {
        if (!rp.vehRig || rp.vehType !== rp.state.vehicleType) {
          if (rp.vehRig) this.scene.remove(rp.vehRig.group);
          rp.vehRig = buildVehicleModel(
            rp.state.vehicleType,
            rp.state.vehicleColor,
            this.textures,
          );
          rp.vehType = rp.state.vehicleType;
          rp.vehColor = rp.state.vehicleColor;
          this.scene.add(rp.vehRig.group);
        } else if (rp.vehColor !== rp.state.vehicleColor) {
          rp.vehColor = rp.state.vehicleColor;
          rp.vehRig.bodyPaintMaterials[0]?.color.set(rp.state.vehicleColor);
        }
        rp.charRig.group.visible = false;
        rp.vehRig.group.visible = true;
        rp.vehRig.group.position.set(rp.x, rp.y, rp.z);
        rp.vehRig.group.rotation.y = rp.yaw;
        rp.wheelAngle += rp.state.speed * dt * 2.5;
        rp.vehRig.wheels.forEach((w) => {
          w.rotation.x = rp.wheelAngle;
        });
      } else {
        if (rp.vehRig) rp.vehRig.group.visible = false;
        rp.charRig.group.visible = true;
        rp.charRig.group.position.set(rp.x, rp.y, rp.z);
        rp.charRig.group.rotation.y = rp.yaw;
        animateCharacter(
          rp.charRig,
          Math.abs(rp.state.speed),
          rp.state.weapon !== 'fists',
          rp.state.weapon,
          this.elapsedTime,
        );
      }
    }
  }

  private updateTracersAndPickups(dt: number): void {
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.scene.remove(t.line);
        t.line.geometry.dispose();
        this.tracers.splice(i, 1);
      }
    }

    for (const p of this.pickups) {
      if (p.collected) continue;
      p.mesh.rotation.y += dt * 1.9;
      if (Math.hypot(this.px - p.x, this.pz - p.z) < 5.2) {
        p.collected = true;
        p.mesh.visible = false;
        this.stagePointsDone += 1;
        this.sound.playPickup();
      }
    }
  }

  private updateMissionLogic(dt: number): void {
    if (!this.activeMission) {
      this.beaconGroup.visible = false;
      return;
    }

    if (this.missionTimeLeft !== null) {
      this.missionTimeLeft -= dt;
      if (this.missionTimeLeft <= 0) {
        this.cleanupMissionEntities();
        this.activeMission = null;
        this.missionTimeLeft = null;
        this.showToast('Time expired! Mission failed — press M to retry.');
        this.emitHud();
        return;
      }
    }

    const stage = this.activeMission.stages[this.stageIdx];
    if (!stage) return;

    const target = this.getActiveTargetPos();
    if (target) {
      this.beaconGroup.visible = true;
      this.beaconGroup.position.set(target.x, this.world.getGroundHeight(target.x, target.z), target.z);
    } else {
      this.beaconGroup.visible = false;
    }

    if (stage.type === 'reach' && stage.target) {
      if (Math.hypot(this.px - stage.target.x, this.pz - stage.target.z) < (stage.radius || 12)) {
        this.advanceStage();
      }
    } else if (stage.type === 'steal_vehicle') {
      if (this.currentVehicle && (!stage.vehicleType || this.currentVehicle.type === stage.vehicleType)) {
        this.advanceStage();
      }
    } else if (stage.type === 'deliver_vehicle' && stage.target) {
      if (
        this.currentVehicle &&
        Math.hypot(this.px - stage.target.x, this.pz - stage.target.z) < (stage.radius || 13)
      ) {
        this.advanceStage();
      }
    } else if (stage.type === 'eliminate') {
      if (this.stageKillCount >= (stage.requiredCount || 1)) {
        this.advanceStage();
      }
    } else if (stage.type === 'collect') {
      const need = stage.points?.length || 1;
      if (this.stagePointsDone >= need) {
        this.advanceStage();
      }
    } else if (stage.type === 'checkpoints' || stage.type === 'stunt_gates') {
      const pts = stage.points || [];
      const cur = pts[this.stagePointsDone];
      if (cur && Math.hypot(this.px - cur.x, this.pz - cur.z) < (stage.radius || 13)) {
        this.stagePointsDone += 1;
        this.sound.playPickup();
        if (this.stagePointsDone >= pts.length) this.advanceStage();
      }
    } else if (stage.type === 'evade_wanted') {
      if (this.wanted === 0) {
        this.advanceStage();
      }
    }
  }

  private updateWorldEventLogic(): void {
    if (!this.worldEvent) {
      this.eventBeacon.visible = false;
      return;
    }
    this.eventBeacon.visible = true;
    this.eventBeacon.position.set(
      this.worldEvent.target.x,
      this.world.getGroundHeight(this.worldEvent.target.x, this.worldEvent.target.z),
      this.worldEvent.target.z,
    );
    if (
      Math.hypot(this.px - this.worldEvent.target.x, this.pz - this.worldEvent.target.z) < 14
    ) {
      this.network.claimWorldEvent(this.worldEvent.id);
    }
  }

  private updateInteractionPrompt(): void {
    if (Math.hypot(this.px - LANDMARKS.garage.x, this.pz - LANDMARKS.garage.z) < 10) {
      this.promptText = 'Press E — Repair, Respray & Clear Heat';
      return;
    }
    if (Math.hypot(this.px - LANDMARKS.armory.x, this.pz - LANDMARKS.armory.z) < 6) {
      this.promptText = 'Press E — Restock Ammo & Armor';
      return;
    }
    if (!this.currentVehicle) {
      for (const v of this.vehicles) {
        if (Math.hypot(v.x - this.px, v.z - this.pz) < 5.5) {
          this.promptText = `Press F — Drive ${VEHICLE_SPECS[v.type].name}`;
          return;
        }
      }
    }
    this.promptText = null;
  }

  private updateCamera(dt: number): void {
    if (this.currentVehicle) {
      const v = this.currentVehicle;
      const spec = VEHICLE_SPECS[v.type];
      const speedRatio = Math.min(1, Math.abs(v.speed) / spec.maxSpeed);
      const targetFov = 58 + speedRatio * 14;
      if (Math.abs(this.camera.fov - targetFov) > 0.1) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
        this.camera.updateProjectionMatrix();
      }
      const dist = 9.5 + speedRatio * 3.2;
      _vA.set(
        v.x - Math.sin(v.yaw) * dist,
        v.y + 4.3 + speedRatio * 0.9,
        v.z - Math.cos(v.yaw) * dist,
      );
      this.camera.position.lerp(_vA, Math.min(1, dt * 6.5));
      _vB.set(v.x + Math.sin(v.yaw) * 4, v.y + 1.5, v.z + Math.cos(v.yaw) * 4);
      this.camera.lookAt(_vB);
    } else {
      if (Math.abs(this.camera.fov - 60) > 0.1) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 60, 6, dt);
        this.camera.updateProjectionMatrix();
      }
      const dist = 7.2;
      const camX = this.px + Math.sin(this.camYaw) * Math.cos(this.camPitch) * dist;
      const camY = this.py + 2.4 + Math.sin(this.camPitch) * dist;
      const camZ = this.pz + Math.cos(this.camYaw) * Math.cos(this.camPitch) * dist;
      _vA.set(camX, camY, camZ);
      this.camera.position.lerp(_vA, Math.min(1, dt * 9));
      _vB.set(this.px, this.py + 1.55, this.pz);
      this.camera.lookAt(_vB);
    }
  }

  private getActiveTargetPos(): Vec3 | null {
    if (!this.activeMission) return null;
    const stage = this.activeMission.stages[this.stageIdx];
    if (!stage) return null;
    if (stage.target) return stage.target;
    if (stage.enemySpawnCenter) return stage.enemySpawnCenter;
    if (stage.points && stage.points.length > 0) {
      if (stage.type === 'collect') {
        const next = this.pickups.find((p) => p.kind === 'mission' && !p.collected);
        return next ? { x: next.x, y: next.y, z: next.z } : null;
      }
      return stage.points[Math.min(this.stagePointsDone, stage.points.length - 1)];
    }
    return null;
  }

  private emitHud(): void {
    const distId = getDistrictAt(this.px, this.pz);
    const activeStage = this.activeMission?.stages[this.stageIdx];
    let progressLabel = '';
    if (activeStage) {
      if (activeStage.type === 'eliminate') {
        progressLabel = `${this.stageKillCount} / ${activeStage.requiredCount || 1}`;
      } else if (
        activeStage.type === 'collect' ||
        activeStage.type === 'checkpoints' ||
        activeStage.type === 'stunt_gates'
      ) {
        progressLabel = `${this.stagePointsDone} / ${activeStage.points?.length || 1}`;
      }
    }

    const activeTargetPos =
      this.getActiveTargetPos() || (this.worldEvent ? this.worldEvent.target : null);
    const activeTargetLabel = this.activeMission
      ? activeStage?.instruction || this.activeMission.title
      : this.worldEvent?.title || null;

    // Project remote player nameplates into screen space
    const nameplates: ScreenNameplate[] = [];
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    for (const rp of this.remotePlayers.values()) {
      const d = Math.hypot(rp.x - this.px, rp.z - this.pz);
      if (d > 140) continue;
      _proj.set(rp.x, rp.y + (rp.state.inVehicle ? 2.6 : 2.35), rp.z);
      _proj.project(this.camera);
      if (_proj.z > 1) continue;
      nameplates.push({
        id: rp.id,
        name: rp.state.name,
        x: (_proj.x * 0.5 + 0.5) * w,
        y: (-_proj.y * 0.5 + 0.5) * h,
        color: rp.state.color,
        health: rp.state.health,
        distance: Math.round(d),
      });
    }

    const minimapEntities: MinimapEntity[] = [
      { x: LANDMARKS.garage.x, z: LANDMARKS.garage.z, kind: 'garage', label: 'Customs' },
      { x: LANDMARKS.armory.x, z: LANDMARKS.armory.z, kind: 'armory', label: 'Armory' },
    ];
    for (const rp of this.remotePlayers.values()) {
      minimapEntities.push({
        x: rp.x,
        z: rp.z,
        kind: 'remote',
        color: rp.state.color,
        label: rp.state.name,
      });
    }
    for (const npc of this.npcs) {
      if (!npc.alive) continue;
      if (npc.kind === 'rival') {
        minimapEntities.push({ x: npc.x, z: npc.z, kind: 'enemy' });
      } else if (npc.kind === 'cop' && this.wanted > 0) {
        minimapEntities.push({ x: npc.x, z: npc.z, kind: 'cop' });
      }
    }
    if (this.activeMission && this.getActiveTargetPos()) {
      const t = this.getActiveTargetPos()!;
      minimapEntities.push({ x: t.x, z: t.z, kind: 'mission' });
    }
    if (this.worldEvent) {
      minimapEntities.push({
        x: this.worldEvent.target.x,
        z: this.worldEvent.target.z,
        kind: 'event',
      });
    }

    const speedMs = this.currentVehicle ? Math.abs(this.currentVehicle.speed) : this.playerSpeed;
    const speedKmh = Math.round(speedMs * 3.6);
    const gear = !this.currentVehicle
      ? 0
      : speedKmh < 2
      ? 1
      : Math.min(6, Math.floor(speedKmh / 34) + 1);

    this.onHud({
      phase: this.phase,
      connected: this.connected,
      room: this.room,
      onlineCount: this.remotePlayers.size + (this.connected ? 1 : 1),
      selfId: this.selfId,
      playerName: this.progress.playerName,
      character: this.progress.character,
      cash: this.progress.cash,
      health: Math.round(this.health),
      armor: Math.round(this.armor),
      wanted: this.wanted,
      district: distId,
      districtLabel: DISTRICTS[distId].label,
      inVehicle: Boolean(this.currentVehicle),
      vehicleName: this.currentVehicle
        ? VEHICLE_SPECS[this.currentVehicle.type].name
        : VEHICLE_SPECS[this.progress.preferredVehicle].name,
      vehicleType: this.currentVehicle ? this.currentVehicle.type : this.progress.preferredVehicle,
      vehicleColor: this.currentVehicle ? this.currentVehicle.color : this.progress.preferredPaint,
      speedKmh,
      gear,
      weapon: this.weapon,
      weaponName: WEAPON_SPECS[this.weapon].name,
      ammo: this.ammo[this.weapon],
      maxAmmo: WEAPON_SPECS[this.weapon].clipSize,
      radioStation: this.radioStation,
      timeOfDay: this.timeOfDay,
      muted: this.sound.muted,
      promptText: this.promptText,
      toastText: this.toastText,
      activeMission: this.activeMission
        ? {
            id: this.activeMission.id,
            title: this.activeMission.title,
            actTitle: this.activeMission.actTitle,
            stageInstruction: activeStage?.instruction || '',
            progressLabel,
            timeLeftSec:
              this.missionTimeLeft !== null ? Math.max(0, Math.ceil(this.missionTimeLeft)) : null,
            reward: this.activeMission.reward,
          }
        : null,
      completedMissionIds: [...this.progress.completedMissionIds],
      pvpKills: this.progress.pvpKills,
      dialogue: this.dialogueQueue ? [...this.dialogueQueue] : null,
      missionBanner: this.missionBanner,
      worldEvent: this.worldEvent,
      remotePlayers: Array.from(this.remotePlayers.values()).map((r) => r.state),
      chat: this.chat,
      leaderboard: this.leaderboard,
      rooms: this.rooms,
      nameplates,
      playerPos: { x: this.px, z: this.pz, yaw: this.pyaw },
      minimapEntities,
      activeTargetPos,
      activeTargetLabel,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.boundResize);
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    this.renderer.domElement.removeEventListener('mousedown', this.boundMouseDown);
    window.removeEventListener('mouseup', this.boundMouseUp);
    window.removeEventListener('mousemove', this.boundMouseMove);
    this.network.disconnect();
    this.sound.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

export { _vC };
