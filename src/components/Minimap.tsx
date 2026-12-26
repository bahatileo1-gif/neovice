import { useEffect, useRef } from 'react';
import { WORLD_BOUNDS } from '../game/constants.ts';
import type { MinimapEntity } from '../game/ViceCoastEngine.ts';

interface MinimapProps {
  playerPos: { x: number; z: number; yaw: number };
  entities: MinimapEntity[];
  inVehicle: boolean;
  wanted: number;
}

export function Minimap({ playerPos, entities, inVehicle, wanted }: MinimapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const scale = inVehicle ? 0.56 : 0.78;

    ctx.clearRect(0, 0, w, h);

    // Base land background
    ctx.fillStyle = '#18212c';
    ctx.fillRect(0, 0, w, h);

    const toScreen = (wx: number, wz: number): [number, number] => [
      cx + (wx - playerPos.x) * scale,
      cy + (wz - playerPos.z) * scale,
    ];

    // Beach & Ocean east of shoreX
    const [beachX] = toScreen(WORLD_BOUNDS.beachStartX, 0);
    const [shoreX] = toScreen(WORLD_BOUNDS.shoreX, 0);
    if (beachX < w) {
      ctx.fillStyle = '#6f5f42';
      ctx.fillRect(Math.max(0, beachX), 0, w - Math.max(0, beachX), h);
    }
    if (shoreX < w) {
      ctx.fillStyle = '#0d4e66';
      ctx.fillRect(Math.max(0, shoreX), 0, w - Math.max(0, shoreX), h);
    }

    // Wooden Harbor Pier
    const [px1, pz1] = toScreen(160, 130);
    const [px2, pz2] = toScreen(268, 166);
    ctx.fillStyle = '#7c5c43';
    ctx.fillRect(px1, pz1, px2 - px1, pz2 - pz1);

    // Road grid
    ctx.fillStyle = '#384353';
    const rw = WORLD_BOUNDS.roadWidth * scale;
    for (const rx of WORLD_BOUNDS.roadCentersX) {
      const [sx] = toScreen(rx, 0);
      ctx.fillRect(sx - rw / 2, 0, rw, h);
    }
    for (const rz of WORLD_BOUNDS.roadCentersZ) {
      const [, sz] = toScreen(0, rz);
      const [ex] = toScreen(rz === 105 || rz === 210 ? 150 : 128, rz);
      const [bx] = toScreen(-245, rz);
      ctx.fillRect(bx, sz - rw / 2, ex - bx, rw);
    }

    // Entities & waypoints
    const flash = Math.floor(performance.now() / 220) % 2 === 0;
    for (const ent of entities) {
      const [ex, ey] = toScreen(ent.x, ent.z);
      const clampedX = Math.max(8, Math.min(w - 8, ex));
      const clampedY = Math.max(8, Math.min(h - 8, ey));

      if (ent.kind === 'mission') {
        ctx.fillStyle = '#fbbf24';
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(clampedX, clampedY, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (ent.kind === 'event') {
        ctx.fillStyle = '#10b981';
        ctx.strokeStyle = '#064e3b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(clampedX, clampedY, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (ent.kind === 'garage') {
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(ex - 4, ey - 4, 8, 8);
      } else if (ent.kind === 'armory') {
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(ex - 4, ey - 4, 8, 8);
      } else if (ent.kind === 'remote') {
        ctx.fillStyle = ent.color || '#ffffff';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(clampedX, clampedY, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (ent.kind === 'enemy') {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(ex, ey, 3.6, 0, Math.PI * 2);
        ctx.fill();
      } else if (ent.kind === 'cop') {
        ctx.fillStyle = flash ? '#ef4444' : '#3b82f6';
        ctx.beginPath();
        ctx.arc(ex, ey, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Player heading arrow
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-playerPos.yaw + Math.PI);
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5.5, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-5.5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Subtle wanted border tint
    if (wanted > 0) {
      ctx.strokeStyle = flash ? 'rgba(239,68,68,0.9)' : 'rgba(59,130,246,0.9)';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, w - 4, h - 4);
    }
  }, [playerPos, entities, inVehicle, wanted]);

  return (
    <div
      className="relative overflow-hidden rounded-lg border border-white/20 shadow-lg"
      style={{ width: 176, height: 140, background: 'rgba(11,14,20,0.92)' }}
    >
      <canvas ref={canvasRef} width={176} height={140} className="block w-full h-full" />
      <div className="pointer-events-none absolute top-1.5 left-2 text-[10px] font-semibold tracking-wider text-white/75 uppercase">
        Radar
      </div>
    </div>
  );
}
