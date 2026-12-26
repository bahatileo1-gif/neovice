import { useState } from 'react';
import {
  Car,
  Check,
  Copy,
  Map as MapIcon,
  Radio,
  Sun,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import {
  ASSETS,
  DISTRICTS,
  LANDMARKS,
  PAINT_SWATCHES,
  RADIO_STATIONS,
  TIME_OF_DAY_META,
  VEHICLE_SPECS,
  WORLD_BOUNDS,
} from '../game/constants.ts';
import { STORY_MISSIONS } from '../game/storyMissions.ts';
import type { HudSnapshot } from '../game/ViceCoastEngine.ts';
import type {
  CharacterId,
  RadioStationId,
  TimeOfDay,
  VehicleType,
  WorldEventType,
} from '../shared/types.ts';

type TabId = 'map' | 'story' | 'garage' | 'online' | 'settings';

interface PauseMapModalProps {
  hud: HudSnapshot;
  onClose: () => void;
  onStartMission: (missionId: number) => void;
  onFastTravel: (x: number, z: number, label: string) => void;
  onSpawnVehicle: (type: VehicleType, color: string) => void;
  onApplyPaint: (color: string) => void;
  onSetCharacter: (charId: CharacterId) => void;
  onSwitchRoom: (room: string) => void;
  onTriggerEvent: (type: WorldEventType) => void;
  onSetRadio: (id: RadioStationId) => void;
  onSetTimeOfDay: (tod: TimeOfDay) => void;
  onToggleMute: () => void;
}

export function PauseMapModal({
  hud,
  onClose,
  onStartMission,
  onFastTravel,
  onSpawnVehicle,
  onApplyPaint,
  onSetCharacter,
  onSwitchRoom,
  onTriggerEvent,
  onSetRadio,
  onSetTimeOfDay,
  onToggleMute,
}: PauseMapModalProps) {
  const [tab, setTab] = useState<TabId>('story');
  const [roomInput, setRoomInput] = useState(hud.room);
  const [selectedPaint, setSelectedPaint] = useState(hud.vehicleColor);
  const [copied, setCopied] = useState(false);

  const copyInvite = () => {
    const url = `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(hud.room)}`;
    void navigator.clipboard?.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const tabs: Array<{ id: TabId; label: string; icon: typeof MapIcon }> = [
    { id: 'map', label: 'Map', icon: MapIcon },
    { id: 'story', label: 'Story (12)', icon: Trophy },
    { id: 'garage', label: 'Garage', icon: Car },
    { id: 'online', label: `Online (${hud.onlineCount})`, icon: Users },
    { id: 'settings', label: 'Radio & Sky', icon: Radio },
  ];

  // World coord -> map SVG %
  const toPctX = (x: number) =>
    ((x - WORLD_BOUNDS.minX) / (WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX)) * 100;
  const toPctY = (z: number) =>
    ((z - WORLD_BOUNDS.minZ) / (WORLD_BOUNDS.maxZ - WORLD_BOUNDS.minZ)) * 100;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 md:p-6"
      style={{ background: 'rgba(6, 9, 14, 0.88)' }}
    >
      <div
        className="animate-vc-in flex h-full max-h-[760px] w-full max-w-[1100px] flex-col overflow-hidden rounded-xl border border-white/15 shadow-2xl"
        style={{ background: '#0e131c' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-white/10 px-6 py-4">
          <div className="flex items-baseline gap-4 min-w-0">
            <h2 className="font-display text-3xl font-extrabold italic tracking-wide text-white uppercase whitespace-nowrap">
              Vice Coast
            </h2>
            <span className="hidden sm:inline text-xs text-slate-400 truncate">
              {hud.districtLabel} · ${hud.cash.toLocaleString()} · {hud.completedMissionIds.length}/12 missions
            </span>
          </div>
          <button
            onClick={onClose}
            className="flex items-center gap-1.5 rounded-lg border border-white/15 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/10 whitespace-nowrap shrink-0"
          >
            <X className="h-4 w-4" />
            Resume
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 border-b border-white/10 px-6 py-2 overflow-x-auto vc-scroll">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 vc-scroll">
          {tab === 'map' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 relative aspect-[4/3] w-full overflow-hidden rounded-lg border border-white/15 bg-[#16202d]">
                {/* Ocean & Beach */}
                <div
                  className="absolute inset-y-0 right-0 bg-[#0d4e66]"
                  style={{ left: `${toPctX(WORLD_BOUNDS.shoreX)}%` }}
                />
                <div
                  className="absolute inset-y-0 bg-[#8d7652]"
                  style={{
                    left: `${toPctX(WORLD_BOUNDS.beachStartX)}%`,
                    width: `${toPctX(WORLD_BOUNDS.shoreX) - toPctX(WORLD_BOUNDS.beachStartX)}%`,
                  }}
                />
                {/* Pier */}
                <div
                  className="absolute bg-[#7a5a42]"
                  style={{
                    left: `${toPctX(160)}%`,
                    width: `${toPctX(268) - toPctX(160)}%`,
                    top: `${toPctY(130)}%`,
                    height: `${toPctY(166) - toPctY(130)}%`,
                  }}
                />
                {/* Roads */}
                {WORLD_BOUNDS.roadCentersX.map((rx) => (
                  <div
                    key={`rx-${rx}`}
                    className="absolute inset-y-0 bg-slate-600/80"
                    style={{ left: `${toPctX(rx) - 1.4}%`, width: '2.8%' }}
                  />
                ))}
                {WORLD_BOUNDS.roadCentersZ.map((rz) => (
                  <div
                    key={`rz-${rz}`}
                    className="absolute bg-slate-600/80"
                    style={{
                      top: `${toPctY(rz) - 1.5}%`,
                      height: '3%',
                      left: `${toPctX(-245)}%`,
                      width: `${toPctX(rz === 105 || rz === 210 ? 150 : 128) - toPctX(-245)}%`,
                    }}
                  />
                ))}

                {/* District Labels */}
                {Object.entries(DISTRICTS).map(([id, d]) => (
                  <button
                    key={id}
                    onClick={() => onFastTravel(d.centerX, d.centerZ, d.label)}
                    className="absolute -translate-x-1/2 -translate-y-1/2 rounded bg-black/70 px-2 py-0.5 text-[11px] font-bold tracking-wide text-white hover:bg-amber-500 hover:text-slate-950 transition-colors whitespace-nowrap"
                    style={{ left: `${toPctX(d.centerX)}%`, top: `${toPctY(d.centerZ)}%` }}
                  >
                    {d.label}
                  </button>
                ))}

                {/* Player marker */}
                <div
                  className="absolute -translate-x-1/2 -translate-y-1/2 h-3.5 w-3.5 rounded-full border-2 border-slate-950 bg-white shadow-md"
                  style={{ left: `${toPctX(hud.playerPos.x)}%`, top: `${toPctY(hud.playerPos.z)}%` }}
                  title="You"
                />

                {/* Remote player markers */}
                {hud.remotePlayers.map((rp) => (
                  <div
                    key={rp.id}
                    className="absolute -translate-x-1/2 -translate-y-1/2 h-3 w-3 rounded-full border border-slate-950"
                    style={{
                      left: `${toPctX(rp.x)}%`,
                      top: `${toPctY(rp.z)}%`,
                      backgroundColor: rp.color,
                    }}
                    title={rp.name}
                  />
                ))}

                {/* Mission Target */}
                {hud.activeTargetPos && (
                  <div
                    className="absolute -translate-x-1/2 -translate-y-1/2 h-4 w-4 rounded-full border-2 border-black bg-amber-400"
                    style={{
                      left: `${toPctX(hud.activeTargetPos.x)}%`,
                      top: `${toPctY(hud.activeTargetPos.z)}%`,
                    }}
                  />
                )}
              </div>

              <div className="space-y-4">
                <div>
                  <h3 className="text-sm font-bold text-white mb-2">Fast Travel Landmarks</h3>
                  <div className="space-y-1.5">
                    {[
                      { ...LANDMARKS.oceanDriveSpawn, desc: 'Art Deco Strip' },
                      { ...LANDMARKS.garage, desc: 'Repair & Respray' },
                      { ...LANDMARKS.armory, desc: 'Full Ammo & Armor' },
                      { ...LANDMARKS.pier, desc: 'Harbor Docks' },
                      { ...LANDMARKS.precinct, desc: 'Police Cruisers' },
                    ].map((lm) => (
                      <button
                        key={lm.label}
                        onClick={() => onFastTravel(lm.x, lm.z, lm.label)}
                        className="flex w-full items-center justify-between rounded-lg border border-white/10 bg-white/5 px-3.5 py-2.5 text-left hover:border-amber-400/60 hover:bg-white/10 transition-colors"
                      >
                        <div>
                          <div className="text-xs font-semibold text-white">{lm.label}</div>
                          <div className="text-[11px] text-slate-400">{lm.desc}</div>
                        </div>
                        <span className="text-[11px] font-semibold text-amber-400">Go</span>
                      </button>
                    ))}
                  </div>
                </div>
                <div className="border-t border-white/10 pt-3 text-xs text-slate-400 space-y-1">
                  <div>White dot · You</div>
                  <div>Gold marker · Active Mission / Event</div>
                  <div>Colored dots · Online Crew Players</div>
                </div>
              </div>
            </div>
          )}

          {tab === 'story' && (
            <div className="space-y-6">
              {[1, 2, 3].map((act) => {
                const missions = STORY_MISSIONS.filter((m) => m.act === act);
                return (
                  <div key={act}>
                    <h3 className="font-display text-xl font-bold tracking-wide text-amber-400 uppercase mb-3">
                      {missions[0]?.actTitle}
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {missions.map((m) => {
                        const done = hud.completedMissionIds.includes(m.id);
                        const active = hud.activeMission?.id === m.id;
                        return (
                          <div
                            key={m.id}
                            className={`flex flex-col justify-between gap-3 rounded-lg border p-4 transition-colors ${
                              active
                                ? 'border-amber-400 bg-amber-500/10'
                                : done
                                ? 'border-emerald-500/35 bg-emerald-500/5'
                                : 'border-white/10 bg-white/[0.03]'
                            }`}
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2 text-xs text-slate-400 mb-1">
                                <span>
                                  {String(m.id).padStart(2, '0')} · {m.districtLabel}
                                </span>
                                <span className="font-mono tabular-nums text-emerald-400">
                                  ${m.reward.toLocaleString()}
                                </span>
                              </div>
                              <div className="text-base font-bold text-white">{m.title}</div>
                              <p className="mt-1 text-xs leading-relaxed text-slate-300">
                                {m.summary}
                              </p>
                            </div>
                            <div className="flex items-center justify-between gap-3 pt-1">
                              <span className="text-[11px] font-medium text-slate-400">
                                {active ? 'In Progress' : done ? 'Completed' : 'Available'}
                              </span>
                              <button
                                onClick={() => {
                                  onStartMission(m.id);
                                  onClose();
                                }}
                                className="rounded-md bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap"
                              >
                                {active ? 'Restart' : done ? 'Replay' : 'Play'}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'garage' && (
            <div className="space-y-6">
              <div>
                <h3 className="text-sm font-bold text-white mb-3">Protagonist</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-xl">
                  {(
                    [
                      { id: 'lucia', name: 'Lucia Vega', role: 'Lead Strategist' },
                      { id: 'mateo', name: 'Mateo Reyes', role: 'Wheelman & Heavy' },
                    ] as const
                  ).map((c) => {
                    const active = hud.character === c.id;
                    return (
                      <button
                        key={c.id}
                        onClick={() => onSetCharacter(c.id)}
                        className={`flex items-center gap-3 rounded-lg border p-3 text-left transition-colors ${
                          active
                            ? 'border-amber-400 bg-amber-500/10'
                            : 'border-white/10 bg-white/[0.03] hover:bg-white/10'
                        }`}
                      >
                        <img
                          src={ASSETS.portraits[c.id]}
                          alt={c.name}
                          referrerPolicy="no-referrer"
                          className="h-14 w-14 rounded-md object-cover shrink-0 bg-slate-800"
                        />
                        <div>
                          <div className="text-sm font-bold text-white">{c.name}</div>
                          <div className="text-xs text-slate-400">{c.role}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <h3 className="text-sm font-bold text-white">Paint Finish</h3>
                  <button
                    onClick={() => onApplyPaint(selectedPaint)}
                    className="rounded-md border border-amber-400/50 px-3 py-1 text-xs font-semibold text-amber-300 hover:bg-amber-500/15 transition-colors"
                  >
                    Repair &amp; Clear Wanted
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {PAINT_SWATCHES.map((sw) => (
                    <button
                      key={sw.hex}
                      onClick={() => {
                        setSelectedPaint(sw.hex);
                        onApplyPaint(sw.hex);
                      }}
                      className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                        selectedPaint === sw.hex
                          ? 'border-white text-white bg-white/10'
                          : 'border-white/10 text-slate-300 hover:bg-white/5'
                      }`}
                    >
                      <span
                        className="h-3.5 w-3.5 rounded-full border border-white/30"
                        style={{ backgroundColor: sw.hex }}
                      />
                      {sw.name}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="text-sm font-bold text-white mb-3">Deliver Vehicle</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {(Object.keys(VEHICLE_SPECS) as VehicleType[]).map((vt) => {
                    const spec = VEHICLE_SPECS[vt];
                    return (
                      <div
                        key={vt}
                        className="flex flex-col justify-between gap-3 rounded-lg border border-white/10 bg-white/[0.03] p-4"
                      >
                        <div>
                          <div className="text-base font-bold text-white">{spec.name}</div>
                          <div className="mt-1 text-xs font-mono tabular-nums text-slate-400">
                            Top {Math.round(spec.maxSpeed * 3.6)} km/h · Accel {spec.accel}
                          </div>
                        </div>
                        <button
                          onClick={() => onSpawnVehicle(vt, selectedPaint)}
                          className="rounded-md bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-500 hover:text-slate-950 transition-colors"
                        >
                          Spawn &amp; Drive
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'online' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="space-y-5">
                <div className="rounded-lg border border-white/10 bg-white/[0.03] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-white">Online Lobby Room</h3>
                    <span className="text-xs text-slate-400">
                      {hud.connected ? `${hud.onlineCount} connected` : 'Connecting'}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <input
                      value={roomInput}
                      onChange={(e) => setRoomInput(e.target.value)}
                      placeholder="vice-coast-main"
                      className="flex-1 rounded-lg border border-white/15 bg-slate-950 px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
                    />
                    <button
                      onClick={() => onSwitchRoom(roomInput)}
                      className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap"
                    >
                      Join Room
                    </button>
                    <button
                      onClick={copyInvite}
                      className="flex items-center gap-1 rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-white hover:bg-white/10 transition-colors whitespace-nowrap"
                    >
                      {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                      {copied ? 'Copied' : 'Invite'}
                    </button>
                  </div>
                </div>

                <div className="rounded-lg border border-white/10 bg-white/[0.03] p-4 space-y-3">
                  <h3 className="text-sm font-bold text-white">Shared World Events</h3>
                  <p className="text-xs text-slate-400">
                    Launch a live server-synced event for everyone in this room. First player to reach the beacon claims the cash reward.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => {
                        onTriggerEvent('cash_drop');
                        onClose();
                      }}
                      disabled={Boolean(hud.worldEvent)}
                      className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-40 transition-colors"
                    >
                      Start Cash Drop ($15k)
                    </button>
                    <button
                      onClick={() => {
                        onTriggerEvent('race_blitz');
                        onClose();
                      }}
                      disabled={Boolean(hud.worldEvent)}
                      className="rounded-lg bg-sky-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-40 transition-colors"
                    >
                      Start Coastal Blitz ($20k)
                    </button>
                  </div>
                </div>

                <div className="rounded-lg border border-white/10 bg-white/[0.03] p-4">
                  <h3 className="text-sm font-bold text-white mb-2">Active Crew in “{hud.room}”</h3>
                  <div className="divide-y divide-white/10 text-xs">
                    <div className="flex items-center justify-between py-2">
                      <span className="font-semibold text-white">
                        {hud.playerName} (You)
                      </span>
                      <span className="font-mono tabular-nums text-emerald-400">
                        ${hud.cash.toLocaleString()}
                      </span>
                    </div>
                    {hud.remotePlayers.map((rp) => (
                      <div key={rp.id} className="flex items-center justify-between py-2">
                        <span className="flex items-center gap-2 text-slate-200">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: rp.color }}
                          />
                          {rp.name}
                        </span>
                        <span className="font-mono tabular-nums text-slate-400">
                          ${rp.cash.toLocaleString()} · {rp.missionsCompleted}/12
                        </span>
                      </div>
                    ))}
                    {hud.remotePlayers.length === 0 && (
                      <div className="py-2 text-slate-400">
                        No other players in this room yet. Share the invite link above to play together live.
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-white/10 bg-white/[0.03] p-4">
                <h3 className="text-sm font-bold text-white mb-3">Global Leaderboard</h3>
                <div className="divide-y divide-white/10 text-xs">
                  {hud.leaderboard.map((entry, idx) => (
                    <div key={entry.playerKey} className="flex items-center justify-between py-2.5">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-5 font-mono tabular-nums text-slate-400">
                          {idx + 1}.
                        </span>
                        <div className="min-w-0">
                          <div className="font-semibold text-white truncate">{entry.name}</div>
                          <div className="text-[11px] text-slate-400">
                            {entry.missionsCompleted}/12 missions · {entry.pvpKills} KOs
                          </div>
                        </div>
                      </div>
                      <span className="font-mono tabular-nums font-semibold text-emerald-400">
                        ${entry.cash.toLocaleString()}
                      </span>
                    </div>
                  ))}
                  {hud.leaderboard.length === 0 && (
                    <div className="py-4 text-slate-400">No entries recorded yet.</div>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'settings' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-3xl">
              <div className="rounded-lg border border-white/10 bg-white/[0.03] p-4 space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <Sun className="h-4 w-4 text-amber-400" />
                  Time of Day
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(Object.keys(TIME_OF_DAY_META) as TimeOfDay[]).map((tod) => (
                    <button
                      key={tod}
                      onClick={() => onSetTimeOfDay(tod)}
                      className={`rounded-lg border px-3 py-2.5 text-xs font-semibold transition-colors ${
                        hud.timeOfDay === tod
                          ? 'border-amber-400 bg-amber-500 text-slate-950'
                          : 'border-white/10 bg-white/5 text-slate-200 hover:bg-white/10'
                      }`}
                    >
                      {TIME_OF_DAY_META[tod].label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-lg border border-white/10 bg-white/[0.03] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-bold text-white">
                    <Radio className="h-4 w-4 text-amber-400" />
                    Vice Radio
                  </div>
                  <button
                    onClick={onToggleMute}
                    className="rounded-md border border-white/15 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/10"
                  >
                    {hud.muted ? 'Unmute Audio' : 'Mute Audio'}
                  </button>
                </div>
                <div className="space-y-1.5">
                  {RADIO_STATIONS.map((st) => (
                    <button
                      key={st.id}
                      onClick={() => onSetRadio(st.id)}
                      className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-xs transition-colors ${
                        hud.radioStation === st.id
                          ? 'border-amber-400 bg-amber-500/15 text-white'
                          : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <span className="font-semibold">{st.name}</span>
                      <span className="text-[11px] text-slate-400">{st.genre}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
