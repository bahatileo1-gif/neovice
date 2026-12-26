import { useEffect, useRef, useState } from 'react';
import {
  Map as MapIcon,
  MessageSquare,
  Radio,
  Send,
  Star,
  Sun,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Minimap } from './components/Minimap.tsx';
import { PauseMapModal } from './components/PauseMapModal.tsx';
import { ASSETS, RADIO_STATIONS, TIME_OF_DAY_META } from './game/constants.ts';
import { ViceCoastEngine, type HudSnapshot } from './game/ViceCoastEngine.ts';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ViceCoastEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot | null>(null);

  // Menu form state
  const [nameInput, setNameInput] = useState('');
  const [roomInput, setRoomInput] = useState('vice-coast-main');

  // Chat state
  const [chatOpen, setChatOpen] = useState(false);
  const [chatDraft, setChatDraft] = useState('');
  const chatInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!mountRef.current) return;
    const engine = new ViceCoastEngine(mountRef.current, (snap) => {
      setHud(snap);
    });
    engineRef.current = engine;
    const params = new URLSearchParams(window.location.search);
    const urlRoom = params.get('room');
    if (urlRoom) setRoomInput(urlRoom);

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!engineRef.current) return;
      if (e.key.toLowerCase() === 't' && !chatOpen && hud?.phase === 'playing') {
        e.preventDefault();
        setChatOpen(true);
        engineRef.current.setChatTyping(true);
        setTimeout(() => chatInputRef.current?.focus(), 20);
      } else if (e.key === 'Escape' && chatOpen) {
        setChatOpen(false);
        engineRef.current.setChatTyping(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [chatOpen, hud?.phase]);

  const submitChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (chatDraft.trim()) {
      engineRef.current?.sendChat(chatDraft);
      setChatDraft('');
    }
    setChatOpen(false);
    engineRef.current?.setChatTyping(false);
  };

  const activeRadioLabel =
    RADIO_STATIONS.find((s) => s.id === hud?.radioStation)?.name || 'Radio Off';

  const currentLine = hud?.dialogue?.[0] || null;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0b0e14] text-white">
      {/* Isolated Full-Viewport WebGL Mount */}
      <div
        ref={mountRef}
        className="fixed inset-0 z-0"
        onContextMenu={(e) => e.preventDefault()}
      />

      {/* Floating Remote Player Nameplates */}
      {hud?.phase === 'playing' &&
        hud.nameplates.map((np) => (
          <div
            key={np.id}
            className="pointer-events-none fixed z-10 -translate-x-1/2 -translate-y-full text-center"
            style={{ left: np.x, top: np.y }}
          >
            <div
              className="rounded px-2 py-0.5 text-[11px] font-bold text-white shadow whitespace-nowrap"
              style={{
                background: 'rgba(10, 14, 22, 0.85)',
                borderBottom: `2px solid ${np.color}`,
              }}
            >
              {np.name}
            </div>
            <div className="mx-auto mt-0.5 h-1 w-14 overflow-hidden rounded-full bg-black/70">
              <div
                className="h-full bg-emerald-400"
                style={{ width: `${Math.max(0, Math.min(100, np.health))}%` }}
              />
            </div>
          </div>
        ))}

      {/* ── TITLE SCREEN OVERLAY ─────────────────────────────────────────── */}
      {hud?.phase === 'menu' && (
        <div className="fixed inset-0 z-30 flex items-end md:items-center justify-between p-6 md:p-14 bg-gradient-to-r from-[#090d14]/92 via-[#090d14]/65 to-transparent">
          <div className="w-full max-w-lg space-y-6 animate-vc-in">
            {/* Keyart Thumbnail Banner */}
            <div className="relative overflow-hidden rounded-xl border border-white/15 aspect-[16/7] bg-slate-900 shadow-2xl">
              <img
                src={ASSETS.keyart}
                alt="Vice Coast golden hour coastal skyline"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
              <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-2">
                <h1 className="font-display text-5xl md:text-6xl font-extrabold italic leading-none tracking-tight text-white uppercase drop-shadow">
                  Vice Coast
                </h1>
                <span className="text-xs font-medium text-amber-200 whitespace-nowrap">
                  {hud.onlineCount} online
                </span>
              </div>
            </div>

            <p className="text-sm leading-relaxed text-slate-200 max-w-md">
              Cruise sunlit Art Deco boulevards, pull off a 3-act 12-mission story campaign as Lucia Vega or Mateo Reyes, and share the open world in live online multiplayer.
            </p>

            {/* Name & Lobby Inputs */}
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Display Name
                </span>
                <input
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder={hud.playerName}
                  maxLength={18}
                  className="w-full rounded-lg border border-white/20 bg-black/70 px-3 py-2.5 text-sm text-white placeholder:text-slate-400 focus:border-amber-400 focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Online Room
                </span>
                <input
                  value={roomInput}
                  onChange={(e) => setRoomInput(e.target.value)}
                  placeholder="vice-coast-main"
                  maxLength={24}
                  className="w-full rounded-lg border border-white/20 bg-black/70 px-3 py-2.5 text-sm text-white placeholder:text-slate-400 focus:border-amber-400 focus:outline-none"
                />
              </label>
            </div>

            {/* Primary CTAs */}
            <div className="flex flex-wrap gap-3">
              <button
                onClick={() => engineRef.current?.startGame('story', nameInput, roomInput)}
                className="flex-1 rounded-lg bg-amber-500 px-6 py-3.5 text-sm font-extrabold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap"
              >
                Play Story Mode
              </button>
              <button
                onClick={() => engineRef.current?.startGame('freeroam', nameInput, roomInput)}
                className="flex-1 rounded-lg border border-white/25 bg-black/70 px-6 py-3.5 text-sm font-bold text-white transition-colors hover:bg-white/15 whitespace-nowrap"
              >
                Online Free-Roam
              </button>
            </div>

            <div className="text-xs text-slate-400">
              {hud.completedMissionIds.length}/12 Story Missions saved · ${hud.cash.toLocaleString()} cash · WASD Drive · F Car · Click Shoot · M Map
            </div>
          </div>
        </div>
      )}

      {/* ── IN-GAME HUD ──────────────────────────────────────────────────── */}
      {hud && hud.phase !== 'menu' && (
        <>
          {/* Center Reticle on Foot */}
          {hud.phase === 'playing' && !hud.inVehicle && hud.weapon !== 'fists' && (
            <div className="pointer-events-none fixed left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2">
              <div className="h-1.5 w-1.5 rounded-full bg-white shadow" />
              <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-6 w-6 rounded-full border border-white/55" />
            </div>
          )}

          {/* Top-Left: Active Mission or World Event */}
          <div className="pointer-events-none fixed top-4 left-4 z-20 flex flex-col gap-2 max-w-sm">
            {hud.activeMission && (
              <div
                className="rounded-lg border border-amber-400/50 px-4 py-2.5 shadow-lg"
                style={{ background: 'rgba(11, 14, 20, 0.88)' }}
              >
                <div className="flex items-center justify-between gap-4 text-[11px] text-amber-300 font-semibold">
                  <span>{hud.activeMission.title}</span>
                  {hud.activeMission.timeLeftSec !== null && (
                    <span className="font-mono tabular-nums text-white">
                      {Math.floor(hud.activeMission.timeLeftSec / 60)}:
                      {String(hud.activeMission.timeLeftSec % 60).padStart(2, '0')}
                    </span>
                  )}
                </div>
                <div className="mt-0.5 text-sm font-bold text-white leading-snug">
                  {hud.activeMission.stageInstruction}
                </div>
                {hud.activeMission.progressLabel && (
                  <div className="mt-1 font-mono text-xs tabular-nums text-slate-300">
                    Progress: {hud.activeMission.progressLabel}
                  </div>
                )}
              </div>
            )}

            {hud.worldEvent && (
              <div
                className="rounded-lg border border-emerald-400/50 px-4 py-2 shadow-lg"
                style={{ background: 'rgba(9, 20, 17, 0.9)' }}
              >
                <div className="flex items-center justify-between gap-3 text-[11px] font-semibold text-emerald-300">
                  <span>{hud.worldEvent.title}</span>
                  <span className="font-mono tabular-nums">
                    ${hud.worldEvent.reward.toLocaleString()}
                  </span>
                </div>
                <div className="text-xs text-slate-200">
                  Reach the green beacon to claim the reward.
                </div>
              </div>
            )}

            {hud.toastText && (
              <div
                className="rounded-lg border border-white/15 px-3.5 py-2 text-xs font-medium text-white shadow-lg"
                style={{ background: 'rgba(11, 14, 20, 0.88)' }}
              >
                {hud.toastText}
              </div>
            )}
          </div>

          {/* Top-Right: Cash, Wanted Stars, Online & Quick Buttons */}
          <div className="fixed top-4 right-4 z-20 flex flex-col items-end gap-2">
            <div
              className="flex items-center gap-3 rounded-lg border border-white/15 px-4 py-2 shadow-lg"
              style={{ background: 'rgba(11, 14, 20, 0.88)' }}
            >
              <div className="font-display text-2xl font-extrabold tabular-nums tracking-wide text-emerald-400 leading-none">
                ${hud.cash.toLocaleString()}
              </div>
              <div className="h-5 w-px bg-white/15" />
              <div className="flex items-center gap-0.5" aria-label={`Wanted level ${hud.wanted}`}>
                {[1, 2, 3, 4, 5].map((s) => (
                  <Star
                    key={s}
                    className={`h-4 w-4 ${
                      s <= hud.wanted
                        ? 'fill-amber-400 text-amber-400'
                        : 'text-white/20'
                    }`}
                  />
                ))}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => engineRef.current?.cycleTimeOfDay()}
                className="flex items-center gap-1.5 rounded-md border border-white/15 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-white/15 transition-colors whitespace-nowrap"
                style={{ background: 'rgba(11, 14, 20, 0.86)' }}
                title="Cycle Time of Day (V)"
              >
                <Sun className="h-3.5 w-3.5 text-amber-400" />
                {TIME_OF_DAY_META[hud.timeOfDay].label}
              </button>
              <button
                onClick={() => engineRef.current?.toggleMute()}
                className="flex items-center justify-center rounded-md border border-white/15 p-1.5 text-white hover:bg-white/15 transition-colors"
                style={{ background: 'rgba(11, 14, 20, 0.86)' }}
                aria-label="Toggle Mute"
              >
                {hud.muted ? <VolumeX className="h-3.5 w-3.5 text-rose-400" /> : <Volume2 className="h-3.5 w-3.5" />}
              </button>
              <button
                onClick={() => engineRef.current?.togglePause()}
                className="flex items-center gap-1.5 rounded-md border border-white/15 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-white/15 transition-colors whitespace-nowrap"
                style={{ background: 'rgba(11, 14, 20, 0.86)' }}
              >
                <Users className="h-3.5 w-3.5 text-sky-400" />
                {hud.onlineCount} Online
              </button>
              <button
                onClick={() => engineRef.current?.togglePause()}
                className="flex items-center gap-1.5 rounded-md bg-amber-500 px-3 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap"
              >
                <MapIcon className="h-3.5 w-3.5" />
                Menu (M)
              </button>
            </div>
          </div>

          {/* Bottom-Left: Minimap + Health / Armor Bars + Compact Chat Preview */}
          <div className="fixed bottom-4 left-4 z-20 flex flex-col gap-2">
            {/* Compact Chat Feed */}
            {hud.chat.length > 0 && hud.phase === 'playing' && (
              <div className="w-72 space-y-1">
                {!chatOpen && (
                  <div className="space-y-0.5 text-[11px] drop-shadow">
                    {hud.chat.slice(-3).map((m) => (
                      <div
                        key={m.id}
                        className="rounded px-2 py-0.5 truncate"
                        style={{ background: 'rgba(9, 12, 18, 0.65)' }}
                      >
                        <span className="font-bold mr-1" style={{ color: m.senderColor }}>
                          {m.senderName}:
                        </span>
                        <span className="text-slate-100">{m.text}</span>
                      </div>
                    ))}
                  </div>
                )}
                {chatOpen && (
                  <div
                    className="rounded-lg border border-white/20 p-2 shadow-xl"
                    style={{ background: 'rgba(11, 14, 20, 0.94)' }}
                  >
                    <div className="max-h-32 overflow-y-auto space-y-1 mb-2 text-xs vc-scroll">
                      {hud.chat.slice(-12).map((m) => (
                        <div key={m.id}>
                          <span className="font-bold mr-1" style={{ color: m.senderColor }}>
                            {m.senderName}:
                          </span>
                          <span className="text-slate-200">{m.text}</span>
                        </div>
                      ))}
                    </div>
                    <form onSubmit={submitChat} className="flex gap-1.5">
                      <input
                        ref={chatInputRef}
                        value={chatDraft}
                        onChange={(e) => setChatDraft(e.target.value)}
                        placeholder="Message room..."
                        maxLength={180}
                        className="flex-1 rounded bg-slate-950 border border-white/15 px-2.5 py-1.5 text-xs text-white focus:border-amber-400 focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="rounded bg-amber-500 px-2.5 py-1.5 text-slate-950 hover:bg-amber-400"
                        aria-label="Send message"
                      >
                        <Send className="h-3.5 w-3.5" />
                      </button>
                    </form>
                  </div>
                )}
              </div>
            )}

            <Minimap
              playerPos={hud.playerPos}
              entities={hud.minimapEntities}
              inVehicle={hud.inVehicle}
              wanted={hud.wanted}
            />

            {/* Health & Armor Bars */}
            <div className="w-[176px] grid grid-cols-2 gap-1.5">
              <div className="h-2 overflow-hidden rounded-sm bg-black/80 border border-white/10">
                <div
                  className="h-full bg-emerald-400 transition-all duration-150"
                  style={{ width: `${Math.max(0, Math.min(100, hud.health))}%` }}
                />
              </div>
              <div className="h-2 overflow-hidden rounded-sm bg-black/80 border border-white/10">
                <div
                  className="h-full bg-sky-400 transition-all duration-150"
                  style={{ width: `${Math.max(0, Math.min(100, hud.armor))}%` }}
                />
              </div>
            </div>
          </div>

          {/* Bottom-Center: Prompt & Discrete Key Legend */}
          <div className="pointer-events-none fixed bottom-4 left-1/2 z-20 -translate-x-1/2 flex flex-col items-center gap-2">
            {hud.promptText && hud.phase === 'playing' && (
              <div
                className="rounded-lg border border-amber-400/70 px-4 py-1.5 text-xs font-bold text-amber-300 shadow-lg whitespace-nowrap"
                style={{ background: 'rgba(11, 14, 20, 0.92)' }}
              >
                {hud.promptText}
              </div>
            )}
            <div className="hidden md:flex items-center gap-2 rounded px-3 py-1 text-[11px] text-white/75 whitespace-nowrap" style={{ background: 'rgba(11,14,20,0.65)' }}>
              <span>WASD Move/Drive</span>
              <span>·</span>
              <span>F Car</span>
              <span>·</span>
              <span>Space Drift/Jump</span>
              <span>·</span>
              <span>Click Shoot</span>
              <span>·</span>
              <span>1–4 Weapon</span>
              <span>·</span>
              <span>R Radio</span>
              <span>·</span>
              <span>T Chat</span>
              <span>·</span>
              <span>M Map</span>
            </div>
          </div>

          {/* Bottom-Right: Speedometer / Weapon / Radio */}
          <div className="fixed bottom-4 right-4 z-20 flex flex-col items-end gap-2">
            {hud.inVehicle ? (
              <div
                className="rounded-lg border border-white/15 px-4 py-2.5 text-right shadow-lg"
                style={{ background: 'rgba(11, 14, 20, 0.88)' }}
              >
                <div className="text-[11px] font-semibold text-amber-300 whitespace-nowrap">
                  {hud.vehicleName} · Gear {hud.gear}
                </div>
                <div className="flex items-baseline justify-end gap-1.5">
                  <span className="font-display text-4xl font-extrabold tabular-nums leading-none text-white">
                    {hud.speedKmh}
                  </span>
                  <span className="text-xs font-semibold text-slate-400">km/h</span>
                </div>
              </div>
            ) : (
              <div
                className="rounded-lg border border-white/15 px-4 py-2.5 text-right shadow-lg"
                style={{ background: 'rgba(11, 14, 20, 0.88)' }}
              >
                <div className="text-[11px] font-semibold text-slate-300 whitespace-nowrap">
                  {hud.weaponName}
                </div>
                <div className="font-mono text-xl font-bold tabular-nums leading-tight text-white">
                  {hud.weapon === 'fists' ? 'MELEE' : `${hud.ammo} RDS`}
                </div>
              </div>
            )}

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => {
                  setChatOpen((o) => {
                    const next = !o;
                    engineRef.current?.setChatTyping(next);
                    if (next) setTimeout(() => chatInputRef.current?.focus(), 20);
                    return next;
                  });
                }}
                className="flex items-center gap-1.5 rounded-md border border-white/15 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/15 whitespace-nowrap"
                style={{ background: 'rgba(11, 14, 20, 0.86)' }}
              >
                <MessageSquare className="h-3.5 w-3.5 text-slate-300" />
                Chat (T)
              </button>
              <button
                onClick={() => engineRef.current?.cycleRadio()}
                className="flex items-center gap-1.5 rounded-md border border-white/15 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/15 whitespace-nowrap"
                style={{ background: 'rgba(11, 14, 20, 0.86)' }}
              >
                <Radio className="h-3.5 w-3.5 text-amber-400" />
                {activeRadioLabel}
              </button>
            </div>
            <div className="text-[11px] font-semibold text-white/80 drop-shadow">
              {hud.districtLabel}
            </div>
          </div>
        </>
      )}

      {/* ── STORY DIALOGUE CUTSCENE STRIP ────────────────────────────────── */}
      {hud?.phase === 'dialogue' && currentLine && (
        <div className="fixed inset-x-0 bottom-0 z-40 flex justify-center p-5 bg-gradient-to-t from-black/90 via-black/50 to-transparent">
          <div
            className="animate-vc-in flex w-full max-w-3xl items-center gap-4 rounded-xl border border-amber-400/40 p-4 shadow-2xl"
            style={{ background: 'rgba(11, 14, 20, 0.96)' }}
          >
            <img
              src={ASSETS.portraits[currentLine.speaker]}
              alt={currentLine.name}
              referrerPolicy="no-referrer"
              className="h-20 w-20 rounded-lg object-cover border border-white/20 shrink-0 bg-slate-800"
            />
            <div className="flex-1 min-w-0">
              <div className="text-xs font-bold tracking-wide text-amber-400 uppercase">
                {currentLine.name}
              </div>
              <p className="mt-1 text-sm md:text-base leading-relaxed text-slate-100">
                {currentLine.text}
              </p>
            </div>
            <div className="flex flex-col gap-1.5 shrink-0">
              <button
                onClick={() => engineRef.current?.advanceDialogue()}
                className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 whitespace-nowrap"
              >
                {(hud.dialogue?.length || 0) > 1 ? 'Next' : 'Begin'}
              </button>
              <button
                onClick={() => engineRef.current?.skipDialogue()}
                className="rounded-lg border border-white/15 px-4 py-1.5 text-[11px] font-medium text-slate-300 hover:bg-white/10 whitespace-nowrap"
              >
                Skip
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MISSION PASSED BANNER ────────────────────────────────────────── */}
      {hud?.phase === 'mission_passed' && hud.missionBanner && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center p-6"
          style={{ background: 'rgba(6, 9, 14, 0.72)' }}
        >
          <div
            className="animate-vc-in text-center rounded-xl border border-amber-400/50 px-10 py-8 shadow-2xl max-w-md w-full"
            style={{ background: 'rgba(11, 14, 20, 0.96)' }}
          >
            <div className="font-display text-5xl font-extrabold italic tracking-wide text-amber-400 uppercase">
              {hud.missionBanner.isFinale ? 'Vice Coast Conquered' : 'Mission Passed'}
            </div>
            <div className="mt-2 text-lg font-bold text-white">
              {hud.missionBanner.title}
            </div>
            <div className="mt-3 font-display text-3xl font-bold tabular-nums text-emerald-400">
              +${hud.missionBanner.reward.toLocaleString()}
            </div>
            <button
              onClick={() => engineRef.current?.dismissMissionBanner()}
              className="mt-6 w-full rounded-lg bg-amber-500 px-6 py-3 text-sm font-extrabold text-slate-950 hover:bg-amber-400 transition-colors"
            >
              Continue
            </button>
          </div>
        </div>
      )}

      {/* ── WASTED SCREEN ────────────────────────────────────────────────── */}
      {hud?.phase === 'wasted' && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center p-6"
          style={{ background: 'rgba(30, 8, 12, 0.78)' }}
        >
          <div
            className="animate-vc-in text-center rounded-xl border border-rose-500/50 px-10 py-8 shadow-2xl max-w-sm w-full"
            style={{ background: 'rgba(14, 10, 14, 0.96)' }}
          >
            <div className="font-display text-6xl font-extrabold italic tracking-wider text-rose-500 uppercase">
              Wasted
            </div>
            <p className="mt-2 text-xs text-slate-300">
              Respawn on Ocean Beach Boulevard with heat cleared.
            </p>
            <button
              onClick={() => engineRef.current?.respawnPlayer()}
              className="mt-6 w-full rounded-lg bg-white px-6 py-3 text-sm font-bold text-slate-950 hover:bg-slate-200 transition-colors"
            >
              Respawn
            </button>
          </div>
        </div>
      )}

      {/* ── PAUSE / MAP / STORY / GARAGE / ONLINE OVERLAY ────────────────── */}
      {hud?.phase === 'paused' && (
        <PauseMapModal
          hud={hud}
          onClose={() => engineRef.current?.closePause()}
          onStartMission={(id) => engineRef.current?.startMission(id)}
          onFastTravel={(x, z, label) => engineRef.current?.fastTravel(x, z, label)}
          onSpawnVehicle={(type, color) => engineRef.current?.spawnCustomVehicle(type, color)}
          onApplyPaint={(hex) => engineRef.current?.applyGaragePaint(hex)}
          onSetCharacter={(c) => engineRef.current?.setCharacter(c)}
          onSwitchRoom={(r) => engineRef.current?.switchRoom(r)}
          onTriggerEvent={(t) => engineRef.current?.triggerWorldEvent(t)}
          onSetRadio={(id) => engineRef.current?.setRadioStation(id)}
          onSetTimeOfDay={(tod) => engineRef.current?.setTimeOfDay(tod)}
          onToggleMute={() => engineRef.current?.toggleMute()}
        />
      )}
    </div>
  );
}
