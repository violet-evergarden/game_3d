import {
  STREETS,
  ROAD_HALF,
  BLOCK_CENTERS,
  BLOCK_INNER,
  SIDEWALK,
  RING_INNER,
  RING_OUTER,
  RING_MID,
  RING_GATES,
  CITY_LIMIT,
  RING_WALK_OUTER,
} from '../game/cityLayout.js';

const TAU = Math.PI * 2;
const BLOCK_HALF = BLOCK_INNER / 2 + SIDEWALK; // 11.8
const PARK = { x: 17, z: 17 };
const PARKING = { x: -17, z: 17 };

/**
 * GTA-style circular mini-map (radar). Rotates with the player so forward is
 * always up; drawn on a 2D canvas a few dozen times per second.
 */
export class Radar {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    this.S = canvas ? canvas.width : 300;
    this._t = 0;
  }

  /**
   * state: { x, z, yaw, mode, range, bikes: [{x,z,taken}], cars: [{x,z,skidded}], elapsed }
   */
  draw(state) {
    const ctx = this.ctx;
    if (!ctx) return;
    const S = this.S;
    const R = S / 2;
    const range = state.range || (state.mode === 'foot' ? 46 : 58);
    const scale = (R - 8) / range;
    const px = state.x;
    const pz = state.z;
    const yaw = state.yaw || 0;
    const sinY = Math.sin(yaw);
    const cosY = Math.cos(yaw);
    // world → radar: forward (sinY, cosY) maps to screen up, right (−cosY, sinY) maps to screen right
    const rightX = -cosY;
    const rightZ = sinY;
    const rX = rightX * scale;
    const rZ = rightZ * scale;
    const bX = -sinY * scale;
    const bZ = -cosY * scale;

    ctx.save();
    ctx.clearRect(0, 0, S, S);
    ctx.beginPath();
    ctx.arc(R, R, R - 2, 0, TAU);
    ctx.clip();

    // Grass / land
    ctx.fillStyle = '#1d4638';
    ctx.fillRect(0, 0, S, S);

    // Everything below is drawn in world coordinates via the radar transform
    ctx.save();
    ctx.transform(rX, bX, rZ, bZ, R - (px * rX + pz * rZ), R - (px * bX + pz * bZ));

    // City blocks (sidewalk slabs)
    for (const cx of BLOCK_CENTERS) {
      for (const cz of BLOCK_CENTERS) {
        const isCourt = cx === -85 && cz === 17;
        const isSite = cx === 85 && cz === 17;
        ctx.fillStyle = cx === PARK.x && cz === PARK.z ? '#3f8a5a' : cx === PARKING.x && cz === PARKING.z ? '#5c6675' : isCourt ? '#4b7f6a' : isSite ? '#7b6a52' : '#2b5672';
        ctx.fillRect(cx - BLOCK_HALF, cz - BLOCK_HALF, BLOCK_HALF * 2, BLOCK_HALF * 2);
      }
    }
    // Buildings as lighter footprints (just the front rows, good enough for orientation)
    ctx.fillStyle = '#3d7096';
    for (const cx of BLOCK_CENTERS) {
      for (const cz of BLOCK_CENTERS) {
        if (cx === PARK.x && cz === PARK.z) continue;
        if (cx === PARKING.x && cz === PARKING.z) continue;
        if ((cx === -85 && cz === 17) || (cx === 85 && cz === 17)) continue; // street court & construction site
        const dir = cz < 0 ? 1 : -1;
        ctx.fillRect(cx - 10.0, cz + dir * 3.3 - 5.6, 20.0, 11.2);
      }
    }

    // Roads: connectors, grid streets and the ring boulevard
    ctx.strokeStyle = '#e3edf5';
    ctx.lineCap = 'butt';
    // Ring boulevard
    ctx.lineWidth = RING_OUTER - RING_INNER;
    ctx.beginPath();
    ctx.arc(0, 0, RING_MID, 0, TAU);
    ctx.stroke();
    // Connector avenues
    ctx.lineWidth = ROAD_HALF * 2;
    ctx.beginPath();
    ctx.moveTo(0, -RING_INNER);
    ctx.lineTo(0, RING_INNER);
    ctx.moveTo(-RING_INNER, 0);
    ctx.lineTo(RING_INNER, 0);
    ctx.stroke();
    // Grid streets
    ctx.lineWidth = ROAD_HALF * 2 - 2;
    ctx.beginPath();
    for (const s of STREETS) {
      const ext = s === 0 ? CITY_LIMIT : CITY_LIMIT;
      ctx.moveTo(s, -ext);
      ctx.lineTo(s, ext);
      ctx.moveTo(-ext, s);
      ctx.lineTo(ext, s);
    }
    ctx.stroke();
    // Ring outer promenade hint
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, RING_WALK_OUTER - 1.2, 0, TAU);
    ctx.stroke();

    // Ring gates (discovered feel: always shown as small white ticks)
    ctx.fillStyle = '#bfe6ff';
    for (const g of RING_GATES) {
      const gx = Math.cos(g.a) * RING_INNER;
      const gz = -Math.sin(g.a) * RING_INNER;
      ctx.beginPath();
      ctx.arc(gx, gz, 2.2, 0, TAU);
      ctx.fill();
    }

    // Traffic dots (tiny)
    if (state.cars) {
      for (const c of state.cars) {
        if (!c.active || c.skidded) continue;
        const dx = c.x - px;
        const dz = c.z - pz;
        if (dx * dx + dz * dz > (range + 6) * (range + 6)) continue;
        ctx.fillStyle = c.type === 'bus' || c.type === 'delivery' ? '#ff8a5c' : '#ff6b6b';
        ctx.beginPath();
        ctx.arc(c.x, c.z, 1.5, 0, TAU);
        ctx.fill();
      }
    }

    // Thugs (orange dots)
    if (state.thugs) {
      for (const t of state.thugs) {
        if (t.state === 'ko') continue;
        const dx = t.x - px;
        const dz = t.z - pz;
        if (dx * dx + dz * dz > (range + 4) * (range + 4)) continue;
        ctx.fillStyle = '#ffa23c';
        ctx.beginPath();
        ctx.arc(t.x, t.z, 2.0, 0, TAU);
        ctx.fill();
      }
    }
    // Police cruisers (flashing blue dots)
    if (state.police) {
      const pflash = 0.65 + 0.35 * Math.sin((state.elapsed || 0) * 16);
      for (const c of state.police) {
        if (!c.active) continue;
        const dx = c.x - px;
        const dz = c.z - pz;
        if (dx * dx + dz * dz > (range + 8) * (range + 8)) continue;
        ctx.fillStyle = `rgba(86, 160, 255, ${pflash})`;
        ctx.beginPath();
        ctx.arc(c.x, c.z, 2.6, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 0.7;
        ctx.stroke();
      }
    }

    // Parked bikes (pulsing yellow markers)
    if (state.bikes) {
      const pulse = 0.75 + 0.25 * Math.sin((state.elapsed || 0) * 5);
      for (const b of state.bikes) {
        if (b.taken) continue;
        const dx = b.x - px;
        const dz = b.z - pz;
        const d2 = dx * dx + dz * dz;
        if (d2 > (range + 4) * (range + 4)) continue;
        const near = state.mode === 'foot' && d2 < 9;
        const rr = near ? 2.6 + pulse * 1.6 : 2.5;
        ctx.fillStyle = near ? '#fff3a8' : '#ffd447';
        ctx.beginPath();
        ctx.arc(b.x, b.z, rr, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = '#5b4300';
        ctx.lineWidth = 0.7;
        ctx.stroke();
        if (near) {
          ctx.strokeStyle = `rgba(255, 224, 102, ${0.85 * (1.35 - pulse)})`;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(b.x, b.z, 5 + (1 - pulse) * 5, 0, TAU);
          ctx.stroke();
        }
      }
    }
    ctx.restore();

    // Soft vignette ring
    const grad = ctx.createRadialGradient(R, R, R * 0.62, R, R, R);
    grad.addColorStop(0, 'rgba(6,24,40,0)');
    grad.addColorStop(1, 'rgba(6,24,40,0.5)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, S, S);

    // Player arrow (center, always pointing up since the radar rotates with the player)
    ctx.save();
    ctx.translate(R, R);
    ctx.beginPath();
    ctx.moveTo(0, -13);
    ctx.lineTo(9, 9);
    ctx.lineTo(0, 4.5);
    ctx.lineTo(-9, 9);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#123049';
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.fill();
    if (state.mode === 'foot') {
      ctx.beginPath();
      ctx.arc(0, 0, 3.2, 0, TAU);
      ctx.fillStyle = '#ffd447';
      ctx.fill();
    }
    ctx.restore();

    // North marker on the rim
    const nx = rightX * 0 + rightZ * -1; // world north (0,-1) → radar x
    const ny = -(sinY * 0 + cosY * -1); // → radar y
    const nRad = R - 16;
    ctx.fillStyle = 'rgba(12, 36, 58, 0.85)';
    ctx.beginPath();
    ctx.arc(R + nx * nRad, R + ny * nRad, 11, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', R + nx * nRad, R + ny * nRad + 0.5);
    ctx.restore();
  }
}
