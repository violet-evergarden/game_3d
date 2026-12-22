/**
 * Pelican City Ride 4.9 — pure HUD state builder.
 *
 * Extracted from Game._updatePlaying so the ~70-field snapshot handed to
 * `HUD.update(state)` can be unit-tested with a lightweight fake game object.
 * Reads only from the passed `game` (no side effects); invalid / missing
 * sub-systems degrade to safe nulls / defaults.
 */
import { BOOST_COOLDOWN, BOOST_DURATION, SHIELD_MAX, SHIELD_DURATION } from './constants.js';
import { xpProgress } from './Progression.js';
import { bikeType } from './BikeTypes.js';
import { VEHICLE_STATS, CAR_LABELS } from '../entities/DriveCar.js';
import { DISCOVERY_SPOTS } from './cityLayout.js';
import { clamp } from '../utils/math.js';

const MAGNET_DURATION = 8;
const EXPLORE_TOTAL = DISCOVERY_SPOTS.length;
const RING_TOTAL = DISCOVERY_SPOTS.reduce((n, s) => n + (s.ring ? 1 : 0), 0);

/** Count visited discovery spots (49 grid crossroads + 4 ring gates = 53) & collected fish. */
function readExplore(p, g) {
  let visited = 0;
  let ringVisited = 0;
  if (p.visited && typeof p.visited.has === 'function') {
    for (let i = 0; i < EXPLORE_TOTAL; i++) {
      if (!p.visited.has(i)) continue;
      visited++;
      if (DISCOVERY_SPOTS[i].ring) ringVisited++;
    }
  } else {
    const visits = g.economy?.data?.stats?.visits || {};
    for (const key of Object.keys(visits)) {
      const i = Number(key);
      if (!Number.isInteger(i) || i < 0 || i >= EXPLORE_TOTAL || !visits[key]) continue;
      visited++;
      if (DISCOVERY_SPOTS[i].ring) ringVisited++;
    }
  }
  return {
    visited,
    total: EXPLORE_TOTAL,
    pct: EXPLORE_TOTAL > 0 ? visited / EXPLORE_TOTAL : 0,
    ringVisited,
    ringTotal: RING_TOTAL,
    complete: EXPLORE_TOTAL > 0 && visited >= EXPLORE_TOTAL,
  };
}

function readFish(g) {
  const st = g.economy?.data?.stats || {};
  const int = (v) => Math.max(0, Math.floor(Number(v) || 0));
  const small = int(st.fish);
  const golden = int(st.goldenFish);
  const special = int(st.specialFish);
  return { small, golden, special, total: small + golden + special };
}

/** Build the full HUD frame state for the current frame. */
export function buildHudState(game) {
  const g = game || {};
  const p = g.player || {};
  const d = g.difficulty || {};
  const phase = d.phase || {};
  const gm = g.progression?.mods?.() || {};
  const inCar = p.mode === 'car';
  const ev = inCar ? (g.vehicle || null) : null;
  const curSpd = ev ? Math.abs(ev.speed || 0) : Math.abs(p.speed || 0);
  const maxHp = typeof g.maxHp === 'function' ? g.maxHp() : (p.maxHp || 100);

  const boostCdMul = Number.isFinite(gm.boostCdMul) ? gm.boostCdMul : 1;
  const boostDurMul = Number.isFinite(gm.boostDurMul) ? gm.boostDurMul : 1;
  const cdMax = BOOST_COOLDOWN * boostCdMul;
  const boostCd = p.boostCooldown || 0;
  const cdFracReady = boostCd > 0 && cdMax > 0 ? 1 - boostCd / cdMax : 1;

  const powerups = [];
  if ((p.boostT || 0) > 0) powerups.push({ type: 'boost', remaining: p.boostT, duration: BOOST_DURATION * boostDurMul });
  if ((p.shieldT || 0) > 0) powerups.push({ type: 'shield', remaining: p.shieldT, duration: SHIELD_DURATION });
  if ((p.magnetT || 0) > 0) powerups.push({ type: 'magnet', remaining: p.magnetT, duration: MAGNET_DURATION });

  const level = g.progression?.level ?? 1;
  const xp = g.progression?.xp ?? 0;
  const xpInfo = xpProgress(level, xp);

  let maxSpeedKmh = 0;
  if (inCar && g.vehicle) maxSpeedKmh = (VEHICLE_STATS[g.vehicle.type]?.max || 14) * 3.6;
  else if (p.mode === 'bike' && typeof g._bikeStats === 'function') maxSpeedKmh = (g._bikeStats().max || 0) * 3.6;

  const cityInfo = g.cityLife?.info || null;
  const weatherDef = g.sky?.weatherDef || { label: '', icon: '' };
  const interactTarget = g._interactTarget || null;
  const interiorPrompt = g._interiorPrompt || null;
  const cityPrompt = g._cityPrompt || null;

  return {
    time: g.elapsed || 0,
    speed: inCar && g.vehicle ? Math.abs(g.vehicle.speed || 0) : Math.abs(p.speed || 0),
    phaseName: phase.name || '',
    phaseHint: phase.hint || '',
    phaseProgress: d.progress || 0,
    hp: p.hp,
    maxHp,
    armor: (p.shieldHp || 0) / SHIELD_MAX,
    shieldActive: (p.shieldT || 0) > 0,
    boostReady: (p.boostT || 0) <= 0 && boostCd <= 0,
    boostCdFrac: cdFracReady,
    boostCdRemaining: boostCd,
    boostActive: Boolean(p.boosting),
    powerups,
    mode: p.mode || 'foot',
    canSteal: Boolean(interactTarget) || Boolean(interiorPrompt) || Boolean(cityPrompt),
    stealKind: interiorPrompt ? 'door' : (interactTarget ? (interactTarget.kind === 'bike' ? 'bike' : 'car') : 'bike'),
    interactLabel: cityPrompt ? cityPrompt.label : (interiorPrompt && interiorPrompt.closed ? '已打烊' : null),
    interactIcon: cityPrompt ? cityPrompt.icon : (interiorPrompt && interiorPrompt.closed ? 'door' : null),
    event: g.events ? g.events.hudInfo() : null,
    cityPhase: cityInfo ? { phase: g.cityLife.phase, label: cityInfo.label, buses: cityInfo.buses, open: g.cityLife.shopsOpen } : null,
    service: g._servicePrompt ? g._servicePrompt.label : null,
    serviceKind: g._servicePrompt ? g._servicePrompt.kind : null,
    fuel: ev ? (ev.fuel ?? 0) / Math.max(1, ev.maxFuel || 1) : null,
    speedKmh: curSpd * 3.6,
    maxSpeedKmh,
    carName: ev ? (CAR_LABELS[ev.type] || '汽车') : null,
    bikeName: p.mode === 'bike' && p.currentBike ? (bikeType(p.currentBike.type).name || '自行车') : null,
    level,
    xpFrac: xpInfo.frac,
    xpText: xpInfo.text,
    race: g.races ? g.races.hudInfo() : null,
    job: g.jobs ? g.jobs.hudInfo() : null,
    challenge: g.stuntChallenge ? g.stuntChallenge.hudInfo() : null,
    ringToss: g.ringToss ? g.ringToss.hudInfo() : null,
    vehicleHp: ev ? (ev.hp ?? 0) / Math.max(1, ev.maxHp || 1) : null,
    drift: ev ? clamp((ev.driftTime || 0) * 2, 0, 1) : 0,
    coins: g.economy ? g.economy.coins : 0,
    explore: readExplore(p, g),
    fish: readFish(g),
    inside: p.inside || null,
    mission: g.missions ? g.missions.hudInfo() : null,
    clock: g.sky?.hourLabel || '',
    clock01: g.sky?.clock01 || 0,
    phaseLabel: g.sky?.phaseLabel || '',
    weather: weatherDef,
    weatherLabel: weatherDef.label || '',
    weatherIcon: weatherDef.icon || '',
    wanted: g.wantedStars || 0,
  };
}
