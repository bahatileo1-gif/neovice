export type CharacterId = 'lucia' | 'mateo';

export type VehicleType = 'infernus' | 'saber' | 'mesa' | 'police' | 'banshee';

export type WeaponId = 'fists' | 'pistol' | 'smg' | 'shotgun';

export type TimeOfDay = 'morning' | 'golden' | 'dusk' | 'night';

export type RadioStationId = 'wave104' | 'sollatino' | 'vicebass' | 'off';

export type DistrictId =
  | 'ocean_beach'
  | 'downtown'
  | 'harbor'
  | 'midtown'
  | 'palms';

export type SpeakerId = 'lucia' | 'mateo' | 'rico';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface PlayerNetState {
  id: string;
  name: string;
  room: string;
  character: CharacterId;
  color: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  inVehicle: boolean;
  vehicleType: VehicleType;
  vehicleColor: string;
  weapon: WeaponId;
  health: number;
  wanted: number;
  cash: number;
  missionsCompleted: number;
  pvpKills: number;
  updatedAt: number;
}

export interface ChatMessage {
  id: string;
  room: string;
  senderId: string;
  senderName: string;
  senderColor: string;
  text: string;
  kind: 'chat' | 'system' | 'event';
  timestamp: number;
}

export type WorldEventType = 'cash_drop' | 'race_blitz';

export interface WorldEventState {
  id: string;
  room: string;
  type: WorldEventType;
  title: string;
  reward: number;
  startedAt: number;
  expiresAt: number;
  /** Target position for cash_drop or current checkpoint array for race_blitz */
  target: Vec3;
  checkpoints?: Vec3[];
  /** Winner info if just finished */
  winnerName?: string;
}

export interface LeaderboardEntry {
  playerKey: string;
  name: string;
  cash: number;
  missionsCompleted: number;
  pvpKills: number;
  updatedAt: number;
}

export interface RoomSummary {
  room: string;
  playerCount: number;
}

export type ClientToServerMessage =
  | {
      type: 'join';
      room: string;
      name: string;
      character: CharacterId;
      color: string;
      cash: number;
      missionsCompleted: number;
      pvpKills: number;
    }
  | {
      type: 'player:update';
      state: Omit<PlayerNetState, 'id' | 'room' | 'updatedAt'>;
    }
  | {
      type: 'player:shoot';
      origin: Vec3;
      direction: Vec3;
      weapon: WeaponId;
    }
  | {
      type: 'pvp:hit';
      targetId: string;
      damage: number;
      weapon: WeaponId;
    }
  | {
      type: 'chat:send';
      text: string;
    }
  | {
      type: 'event:start';
      eventType: WorldEventType;
    }
  | {
      type: 'event:claim';
      eventId: string;
    }
  | {
      type: 'profile:sync';
      cash: number;
      missionsCompleted: number;
      pvpKills: number;
      name: string;
    }
  | {
      type: 'ping';
    };

export type ServerToClientMessage =
  | {
      type: 'init';
      selfId: string;
      room: string;
      players: PlayerNetState[];
      chat: ChatMessage[];
      worldEvent: WorldEventState | null;
      leaderboard: LeaderboardEntry[];
      rooms: RoomSummary[];
    }
  | {
      type: 'player:joined';
      player: PlayerNetState;
    }
  | {
      type: 'player:updated';
      player: PlayerNetState;
    }
  | {
      type: 'player:left';
      id: string;
      name: string;
    }
  | {
      type: 'player:shoot';
      id: string;
      origin: Vec3;
      direction: Vec3;
      weapon: WeaponId;
    }
  | {
      type: 'pvp:damage';
      attackerId: string;
      attackerName: string;
      targetId: string;
      damage: number;
      weapon: WeaponId;
      newHealth: number;
      killed: boolean;
    }
  | {
      type: 'chat:message';
      message: ChatMessage;
    }
  | {
      type: 'event:updated';
      worldEvent: WorldEventState | null;
    }
  | {
      type: 'event:completed';
      eventId: string;
      eventType: WorldEventType;
      winnerId: string;
      winnerName: string;
      reward: number;
    }
  | {
      type: 'leaderboard:updated';
      leaderboard: LeaderboardEntry[];
    }
  | {
      type: 'rooms:updated';
      rooms: RoomSummary[];
    }
  | {
      type: 'pong';
    };

export interface DialogueLine {
  speaker: SpeakerId;
  name: string;
  text: string;
}

export type MissionStageType =
  | 'reach'
  | 'steal_vehicle'
  | 'deliver_vehicle'
  | 'eliminate'
  | 'collect'
  | 'evade_wanted'
  | 'checkpoints'
  | 'stunt_gates';

export interface MissionStage {
  id: string;
  type: MissionStageType;
  instruction: string;
  target?: Vec3;
  radius?: number;
  vehicleType?: VehicleType;
  vehicleColor?: string;
  requiredCount?: number;
  minWantedToTrigger?: number;
  points?: Vec3[];
  enemySpawnCenter?: Vec3;
  enemyType?: 'rival' | 'cop';
}

export interface MissionDef {
  id: number;
  act: 1 | 2 | 3;
  actTitle: string;
  title: string;
  district: DistrictId;
  districtLabel: string;
  summary: string;
  reward: number;
  timeLimitSec?: number;
  startLocation: Vec3;
  startVehicle?: {
    type: VehicleType;
    color: string;
    x: number;
    z: number;
    yaw: number;
  };
  briefing: DialogueLine[];
  outro: DialogueLine[];
  stages: MissionStage[];
}

export interface SavedProgress {
  completedMissionIds: number[];
  cash: number;
  pvpKills: number;
  character: CharacterId;
  playerName: string;
  preferredVehicle: VehicleType;
  preferredPaint: string;
}
