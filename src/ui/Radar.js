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
 * 4.12: screen position (relative to the radar canvas, origin top-left) for a
 * rim marker clamped inside the circular map. `dx, dz` is the world offset from
 * the player to the marker; forward = (sin yaw, cos yaw) maps to screen up.
 * Pure helper (unit-testable): returns `{ x, y, clamped }`; invalid inputs are
 * sanitised to finite values.
 */
export function radarRimMarker(dx = 0, dz = 0, { yaw = 0, range = 46, size = 300, margin = 18 } = {}) {
  const S = Number.isFinite(size) && size > 0 ? size : 300;
  const R = S / 2;
  const rng = Number.isFinite(range) && range > 0 ? range : 46;
  const scale = (R - 8) / rng;
  const y = Number.isFinite(yaw) ? yaw : 0;
  const ax = Number.isFinite(dx) ? dx : 0;
  const az = Number.isFinite(dz) ? dz : 0;
  const sinY = Math.sin(y);
  const cosY = Math.cos(y);
  const rX = -cosY * scale, rZ = sinY * scale;
  const bX = -sinY * scale, bZ = -cosY * scale;
  let sdx = ax * rX + az * rZ;
  let sdy = ax * bX + az * bZ;
  const lim = Math.max(1, R - (Number.isFinite(margin) ? margin : 18));
  const len = Math.hypot(sdx, sdy);
  const clamped = len > lim;
  if (clamped && len > 0) {
    sdx = (sdx / len) * lim;
    sdy = (sdy / len) * lim;
  }
  return { x: R + sdx, y: R + sdy, clamped };
}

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
   * state: { x, z, yaw, mode, range, bikes: [{x,z,taken}], cars: [{x,z,skidded}], elapsed,
   *          daily?: { x, z, color, done, siteId } (4.11 daily stunt challenge site marker),
   *          wantedSearch?: { x, z, radius } (4.9 last-seen search circle) }
   */
  draw(state) {
    const ctx = this.ctx;
    if (!ctx) return;
    const S = this.S;
    const R = S / 2;
    const range = state.range || (state.mode === 'foot' ? 46 : state.mode === 'car' ? 80 : 58);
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
    ctx.fillStyle = '#11283a';
    ctx.fillRect(0, 0, S, S);

    // Everything below is drawn in world coordinates via the radar transform
    ctx.save();
    ctx.transform(rX, bX, rZ, bZ, R - (px * rX + pz * rZ), R - (px * bX + pz * bZ));

    // City blocks (sidewalk slabs)
    for (const cx of BLOCK_CENTERS) {
      for (const cz of BLOCK_CENTERS) {
        const isCourt = cx === -85 && cz === 17;
        const isSite = cx === 85 && cz === 17;
        ctx.fillStyle = cx === PARK.x && cz === PARK.z ? '#1b5a49' : cx === PARKING.x && cz === PARKING.z ? '#39465c' : isCourt ? '#2a5c55' : isSite ? '#5a4732' : '#1f3d56';
        ctx.fillRect(cx - BLOCK_HALF, cz - BLOCK_HALF, BLOCK_HALF * 2, BLOCK_HALF * 2);
      }
    }
    // Buildings as lighter footprints (just the front rows, good enough for orientation)
    ctx.fillStyle = '#2b5578';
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
    ctx.strokeStyle = '#93aec9';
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
    ctx.strokeStyle = 'rgba(190, 220, 255, 0.24)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, RING_WALK_OUTER - 1.2, 0, TAU);
    ctx.stroke();

    // Ring gates (discovered feel: always shown as small white ticks)
    ctx.fillStyle = '#9fe3ff';
    for (const g of RING_GATES) {
      const gx = Math.cos(g.a) * RING_INNER;
      const gz = -Math.sin(g.a) * RING_INNER;
      ctx.beginPath();
      ctx.arc(gx, gz, 2.2, 0, TAU);
      ctx.fill();
    }

    // Outer districts: sea, beach, harbor & industrial roads (drawn in world coords)
    ctx.fillStyle = '#0d3454';
    ctx.fillRect(300, -340, 520, 760);
    ctx.fillStyle = '#525c6a';
    ctx.fillRect(176, -110, 122, 350);
    ctx.fillStyle = '#9b8357';
    ctx.fillRect(281, 62, 17, 178);
    ctx.fillStyle = '#7b5c3b';
    ctx.fillRect(288, 12, 46, 14);
    ctx.strokeStyle = '#243248';
    ctx.lineWidth = 10.4;
    ctx.lineCap = 'butt';
    for (const zr of [-60, 0, 60, 120, 180]) {
      ctx.beginPath();
      ctx.moveTo(zr === 0 ? 172 : 189, zr);
      ctx.lineTo(288, zr);
      ctx.stroke();
    }
    for (const xr of [196, 236, 276]) {
      ctx.beginPath();
      ctx.moveTo(xr, -62);
      ctx.lineTo(xr, xr === 276 ? 230 : 184);
      ctx.stroke();
    }

    // 4.9 wanted search circle (police last-seen area): pulsing dashed red / blue ring
    if (state.wantedSearch && Number.isFinite(state.wantedSearch.x) && Number.isFinite(state.wantedSearch.z) && state.wantedSearch.radius > 0) {
      const ws = state.wantedSearch;
      const t = state.elapsed || 0;
      const pulse = 0.65 + 0.35 * Math.sin(t * 6);
      const rad = ws.radius * (1 + 0.015 * Math.sin(t * 3.2));
      ctx.save();
      ctx.beginPath();
      ctx.arc(ws.x, ws.z, rad, 0, TAU);
      ctx.fillStyle = `rgba(255, 70, 70, ${0.07 + 0.03 * pulse})`;
      ctx.fill();
      ctx.setLineDash([4.5, 3.2]);
      ctx.lineDashOffset = -t * 6;
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = `rgba(255, 90, 90, ${0.55 + 0.3 * pulse})`;
      ctx.stroke();
      ctx.setLineDash([2.2, 6.5]);
      ctx.lineDashOffset = t * 5;
      ctx.lineWidth = 0.9;
      ctx.strokeStyle = `rgba(96, 165, 255, ${0.45 + 0.3 * pulse})`;
      ctx.stroke();
      ctx.restore();
      ctx.setLineDash([]);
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
    // 4.4 spike strips (flashing amber hazard bars on the road ahead)
    if (state.spikes && state.spikes.length) {
      const pulse = 0.7 + 0.3 * Math.sin((state.elapsed || 0) * 9);
      for (const s of state.spikes) {
        const dx = s.x - px, dz = s.z - pz;
        if (dx * dx + dz * dz > (range + 8) * (range + 8)) continue;
        ctx.fillStyle = `rgba(255, 176, 32, ${pulse})`;
        ctx.strokeStyle = '#3a2600';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.rect(s.x - 2.4, s.z - 2.4, 4.8, 4.8);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#3a2600';
        ctx.fillRect(s.x - 1.8, s.z - 0.7, 3.6, 1.4);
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
    // Mission target & collectibles
    if (state.mission) {
      const t = state.elapsed || 0;
      if (state.mission.coins) {
        for (const c of state.mission.coins) {
          const dx = c.x - px, dz = c.z - pz;
          if (dx * dx + dz * dz > (range + 10) * (range + 10)) continue;
          ctx.fillStyle = '#ffe066';
          ctx.beginPath();
          ctx.arc(c.x, c.z, 2.3, 0, TAU);
          ctx.fill();
        }
      }
      const mt = state.mission.target;
      if (mt) {
        const pulse = 0.7 + 0.3 * Math.sin(t * 6);
        ctx.save();
        ctx.translate(mt.x, mt.z);
        ctx.fillStyle = mt.color || '#ffd447';
        ctx.strokeStyle = '#0c1622';
        ctx.lineWidth = 1;
        ctx.beginPath();
        const rr = 5.2 + pulse * 2.2;
        ctx.moveTo(0, -rr); ctx.lineTo(rr, 0); ctx.lineTo(0, rr); ctx.lineTo(-rr, 0); ctx.closePath();
        ctx.stroke();
        ctx.fill();
        ctx.restore();
        ctx.strokeStyle = `rgba(255,255,255,${0.55 * pulse})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(mt.x, mt.z, 10 + (1 - pulse) * 9, 0, TAU);
        ctx.stroke();
      }
    }
    // Dynamic city events (diamonds: gold = festival, red = incident, cyan = other)
    if (state.events && state.events.length) {
      const t = state.elapsed || 0;
      for (const ev of state.events) {
        const dx = ev.x - px, dz = ev.z - pz;
        if (dx * dx + dz * dz > (range + 12) * (range + 12)) continue;
        const col = ev.type === 'festival' ? '#ffd447' : (ev.type === 'robbery' || ev.type === 'fight' || ev.type === 'accident' || ev.type === 'fire') ? '#ff6b6b' : '#5ce1ff';
        const pulse = 0.65 + 0.35 * Math.sin(t * 5 + ev.x);
        ctx.save();
        ctx.translate(ev.x, ev.z);
        ctx.rotate(Math.PI / 4);
        const rr = 4 + pulse * 1.6;
        ctx.fillStyle = col;
        ctx.strokeStyle = '#0c1622';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.rect(-rr, -rr, rr * 2, rr * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        ctx.strokeStyle = col;
        ctx.globalAlpha = 0.5 * pulse;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(ev.x, ev.z, 8 + (1 - pulse) * 6, 0, TAU);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
    // 4.0 race markers: checkpoint diamond + rival dots
    if (state.race) {
      const t = state.elapsed || 0;
      const pulse = 0.7 + 0.3 * Math.sin(t * 7);
      const col = state.race.color || '#ffd447';
      if (state.race.rivals) {
        for (const r of state.race.rivals) {
          const dx = r.x - px, dz = r.z - pz;
          if (dx * dx + dz * dz > (range + 10) * (range + 10)) continue;
          ctx.fillStyle = '#ff8a5c';
          ctx.strokeStyle = '#1b1206';
          ctx.lineWidth = 0.8;
          ctx.beginPath(); ctx.arc(r.x, r.z, 3.2, 0, TAU); ctx.fill(); ctx.stroke();
        }
      }
      const rt = state.race.target;
      if (rt) {
        ctx.save(); ctx.translate(rt.x, rt.z);
        ctx.fillStyle = col; ctx.strokeStyle = '#0c1622'; ctx.lineWidth = 1;
        ctx.beginPath();
        const rr = 5.4 + pulse * 2.4;
        ctx.moveTo(0, -rr); ctx.lineTo(rr, 0); ctx.lineTo(0, rr); ctx.lineTo(-rr, 0); ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.restore();
        ctx.strokeStyle = col; ctx.globalAlpha = 0.55 * pulse; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(rt.x, rt.z, 10 + (1 - pulse) * 8, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
      }
    }
    // 4.1 city job markers: target diamond + extra markers (hailing passengers etc.)
    if (state.job) {
      const t = state.elapsed || 0;
      const pulse = 0.7 + 0.3 * Math.sin(t * 7);
      const col = state.job.color || '#ffd447';
      if (state.job.extras) {
        for (const ex of state.job.extras) {
          ctx.fillStyle = ex.color || '#ffd447';
          ctx.strokeStyle = '#1b1206';
          ctx.lineWidth = 0.8;
          ctx.beginPath(); ctx.arc(ex.x, ex.z, 3.6 + pulse * 1.2, 0, TAU); ctx.fill(); ctx.stroke();
        }
      }
      const jt = state.job.target;
      if (jt) {
        ctx.save(); ctx.translate(jt.x, jt.z);
        ctx.fillStyle = col; ctx.strokeStyle = '#0c1622'; ctx.lineWidth = 1;
        ctx.beginPath();
        const rr = 5.4 + pulse * 2.4;
        ctx.moveTo(0, -rr); ctx.lineTo(rr, 0); ctx.lineTo(0, rr); ctx.lineTo(-rr, 0); ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.restore();
        ctx.strokeStyle = col; ctx.globalAlpha = 0.55 * pulse; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(jt.x, jt.z, 10 + (1 - pulse) * 8, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
      }
    }
    // 4.7 stunt challenge board marker (pulsing orange diamond)
    if (state.challenge) {
      const t = state.elapsed || 0;
      const pulse = 0.7 + 0.3 * Math.sin(t * 7);
      const col = state.challenge.color || '#fb923c';
      ctx.save(); ctx.translate(state.challenge.x, state.challenge.z);
      ctx.fillStyle = col; ctx.strokeStyle = '#0c1622'; ctx.lineWidth = 1;
      ctx.beginPath();
      const rr = 5.4 + pulse * 2.4;
      ctx.moveTo(0, -rr); ctx.lineTo(rr, 0); ctx.lineTo(0, rr); ctx.lineTo(-rr, 0); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = col; ctx.globalAlpha = 0.55 * pulse; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(state.challenge.x, state.challenge.z, 10 + (1 - pulse) * 8, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
    }
    // 4.11 daily stunt challenge site marker (pulsing ring + diamond; dimmed once claimed today)
    if (state.daily && Number.isFinite(state.daily.x) && Number.isFinite(state.daily.z)) {
      const dl = state.daily;
      const sameAsChallenge = state.challenge
        && Number.isFinite(state.challenge.x) && Number.isFinite(state.challenge.z)
        && Math.hypot(state.challenge.x - dl.x, state.challenge.z - dl.z) < 2;
      const ddist = Math.hypot(dl.x - px, dl.z - pz);
      if (!sameAsChallenge && ddist <= range * 0.92) {
        const t = state.elapsed || 0;
        const pulse = 0.7 + 0.3 * Math.sin(t * 5.5);
        const col = dl.color || '#ffd447';
        const alpha = dl.done ? 0.5 : 0.95;
        ctx.save();
        ctx.translate(dl.x, dl.z);
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.4;
        ctx.globalAlpha = alpha * (0.45 + 0.35 * pulse);
        ctx.beginPath(); ctx.arc(0, 0, 9 + (1 - pulse) * 6, 0, TAU); ctx.stroke();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = col;
        ctx.strokeStyle = '#0c1622';
        ctx.lineWidth = 1;
        ctx.beginPath();
        const rr = 3.4 + pulse * 1.4;
        ctx.moveTo(0, -rr); ctx.lineTo(rr, 0); ctx.lineTo(0, rr); ctx.lineTo(-rr, 0); ctx.closePath();
        ctx.fill(); ctx.stroke();
        if (dl.done) {
          ctx.fillStyle = '#0c1622';
          ctx.beginPath(); ctx.arc(0, 0, 1.5, 0, TAU); ctx.fill();
        }
        ctx.restore();
      }
    }
    // 4.0 collectibles: chests (amber), special vehicles (gold), souvenirs (cyan)
    if (state.collectibles && state.collectibles.length) {
      for (const c of state.collectibles) {
        const dx = c.x - px, dz = c.z - pz;
        if (dx * dx + dz * dz > (range + 6) * (range + 6)) continue;
        ctx.fillStyle = c.type === 'chest' ? '#ffb020' : c.type === 'special' ? '#ffe066' : '#5ce1ff';
        ctx.strokeStyle = '#0c1622'; ctx.lineWidth = 0.6;
        ctx.beginPath(); ctx.rect(c.x - 2.1, c.z - 2.1, 4.2, 4.2); ctx.fill(); ctx.stroke();
      }
    }
    ctx.restore();

    // 4.1 custom waypoint (clamped to the radar rim when out of range)
    if (state.waypoint) {
      const wx = state.waypoint.x, wz = state.waypoint.z;
      const ddx = wx - px, ddz = wz - pz;
      let sdx = ddx * rX + ddz * rZ;
      let sdy = ddx * bX + ddz * bZ;
      const lim = R - 18;
      const len = Math.hypot(sdx, sdy);
      if (len > lim) { sdx = (sdx / len) * lim; sdy = (sdy / len) * lim; }
      const mx = R + sdx, my = R + sdy;
      const t = state.elapsed || 0;
      const pulse = 0.7 + 0.3 * Math.sin(t * 6);
      ctx.save();
      ctx.translate(mx, my);
      ctx.fillStyle = '#5ce1ff';
      ctx.strokeStyle = '#0c2a3a';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, 5.5 + pulse * 1.2, 0, TAU);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(0, -4.2); ctx.lineTo(0, 3.2); ctx.lineTo(3.4, 1.2); ctx.lineTo(0, -0.8); ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = `rgba(92, 225, 255, ${0.5 * pulse})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(mx, my, 10 + (1 - pulse) * 7, 0, TAU); ctx.stroke();
    }
    // 4.9 wanted search rim marker when the last-seen centre is off the radar
    if (state.wantedSearch && Number.isFinite(state.wantedSearch.x) && Number.isFinite(state.wantedSearch.z) && state.wantedSearch.radius > 0) {
      const ws = state.wantedSearch;
      const ddx = ws.x - px, ddz = ws.z - pz;
      const dist = Math.hypot(ddx, ddz);
      if (dist > range * 0.92) {
        let sdx = ddx * rX + ddz * rZ;
        let sdy = ddx * bX + ddz * bZ;
        const lim = R - 18;
        const len = Math.hypot(sdx, sdy) || 1;
        sdx = (sdx / len) * lim;
        sdy = (sdy / len) * lim;
        const mx = R + sdx, my = R + sdy;
        const t = state.elapsed || 0;
        const pulse = 0.65 + 0.35 * Math.sin(t * 7);
        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(Math.PI / 4);
        const rr = 4.6 + pulse * 1.4;
        ctx.fillStyle = `rgba(255, 80, 80, ${0.78 + 0.2 * pulse})`;
        ctx.strokeStyle = 'rgba(120, 180, 255, 0.9)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.rect(-rr, -rr, rr * 2, rr * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
    // 4.12 daily stunt challenge rim marker when the featured site is off the radar
    if (state.daily && Number.isFinite(state.daily.x) && Number.isFinite(state.daily.z)) {
      const dl = state.daily;
      const ddx = dl.x - px, ddz = dl.z - pz;
      const dist = Math.hypot(ddx, ddz);
      if (dist > range * 0.92) {
        const pos = radarRimMarker(ddx, ddz, { yaw, range, size: S, margin: 18 });
        const col = dl.color || '#ffd447';
        const t = state.elapsed || 0;
        const pulse = 0.7 + 0.3 * Math.sin(t * 5.5);
        const alpha = dl.done ? 0.55 : 0.95;
        ctx.save();
        ctx.translate(pos.x, pos.y);
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.3;
        ctx.globalAlpha = alpha * (0.45 + 0.35 * pulse);
        ctx.beginPath(); ctx.arc(0, 0, 8 + (1 - pulse) * 5, 0, TAU); ctx.stroke();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = col;
        ctx.strokeStyle = '#0c1622';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        const rr = 4.2 + pulse * 1.2;
        ctx.moveTo(0, -rr); ctx.lineTo(rr, 0); ctx.lineTo(0, rr); ctx.lineTo(-rr, 0); ctx.closePath();
        ctx.fill(); ctx.stroke();
        if (dl.done) {
          ctx.fillStyle = '#0c1622';
          ctx.beginPath(); ctx.arc(0, 0, 1.5, 0, TAU); ctx.fill();
        }
        ctx.restore();
      }
    }
    // Soft vignette ring
    const grad = ctx.createRadialGradient(R, R, R * 0.62, R, R, R);
    grad.addColorStop(0, 'rgba(6,24,40,0)');
    grad.addColorStop(1, 'rgba(4,12,24,0.62)');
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

    // Indoor view: dim the map and show a label
    if (state.inside) {
      ctx.save();
      ctx.fillStyle = 'rgba(8, 16, 28, 0.8)';
      ctx.beginPath();
      ctx.arc(R, R, R - 4, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.font = '900 30px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('室内', R, R - 6);
      ctx.font = '700 16px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(160, 220, 255, 0.85)';
      ctx.fillText('按 F 在门口离开', R, R + 26);
      ctx.restore();
    }

    // North marker on the rim
    const nx = rightX * 0 + rightZ * -1; // world north (0,-1) → radar x
    const ny = -(sinY * 0 + cosY * -1); // → radar y
    const nRad = R - 16;
    ctx.fillStyle = 'rgba(8, 18, 34, 0.9)';
    ctx.beginPath();
    ctx.arc(R + nx * nRad, R + ny * nRad, 11, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(246, 199, 106, 0.7)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#ffe5ab';
    ctx.font = '900 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', R + nx * nRad, R + ny * nRad + 0.5);
    ctx.restore();
  }
}
