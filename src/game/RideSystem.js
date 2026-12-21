/**
 * Pelican City Ride 4.10 — carnival ride system (extracted from Game._updateRide).
 *
 * Drives the player while riding the Ferris wheel / carousel: follows the
 * `Carnival` rider pose, poses & animates the pelican, points the chase camera,
 * keeps the city alive (traffic / spawns / events / police patrols) and keeps
 * the audio scene on the beach. Uses the public Game API (no duplicated state).
 */
import { PELICAN_SCALE } from './constants.js';

export class RideSystem {
  constructor(game) {
    this.g = game;
  }

  /** True when the player is currently on a carnival ride. */
  get active() {
    return Boolean(this.g.player?.ride);
  }

  /** Per-frame update while `player.ride` is set. */
  update(dt) {
    const g = this.g;
    const p = g.player;
    const ride = p.ride;
    if (g.ringToss?.active) g._cancelRingToss({ silent: true });
    if (g.stuntChallenge?.active) g._cancelStuntChallenge({ silent: true });
    g.elapsed += dt;
    const pose = g.carnival.riderPose(ride, dt);
    if (!pose) { g.carnival.endRide('done'); return; }
    if (!p.ride) return; // ride ended inside riderPose
    p.x = pose.x;
    p.z = pose.z;
    p.groundY = pose.y;
    p.jumpY = 0;
    p.jumpVel = 0;
    p.speed = 0;
    p.steerVis = 0;
    p.yaw = pose.yaw;
    g.pelican.root.scale.setScalar(PELICAN_SCALE);
    g.pelican.root.position.set(p.x, p.groundY, p.z);
    g.pelican.root.rotation.set(0, p.yaw, 0);
    g.pelican.root.visible = true;
    g.pelican.update(dt, {
      onFoot: true, sitting: ride.id === 'ferris', speed: 0, steer: 0, accel: 0,
      boosting: false, shield: p.shieldT > 0, crashed: false, grounded: true, jumpVel: 0,
      emotion: 'happy', swimming: false, tumble: false,
    });
    g.cameraCtrl.update(dt, g._viewState(0, 0));
    g.hud.setActionOverride?.(ride.id === 'ferris' ? '离开摩天轮' : '离开旋转木马', 'heart');
    g.hud.setPunchVisible?.(false);
    // 4.5: keep the city alive while riding — traffic, ambient spawns, dynamic events and police patrols continue
    g.traffic?.update(dt, g.elapsed, p, { peds: g.pedestrians?.list });
    g.spawn?.update(dt, g.elapsed, p, {
      magnet: false, overhead: g.cameraCtrl.overhead,
      night: Math.max(g.sky.night, g.sky.storm * 0.55), halos: g.sm.preset.halos,
      wet: g.weatherFx.wetLevel, effects: g.effects,
    });
    g.policeDispatch?.update(dt, g.elapsed);
    g.police?.update(dt, g.elapsed, p, g.wantedStars);
    g.events?.update(dt, g.elapsed);
    g.audio.setRiding(false, 0, 0);
    g.audio.setEngine(false, 'car', 0, 0);
    g.audio.setSiren(false, 0);
    g.audio.setMusicContext({ region: 'beach', night: g.sky.night, chase: 0, race: g.races?.isActive() ? 1 : 0 });
    g.audio.setAmbient(dt, g.sky, 0, { region: 'beach' });
    if (pose.done) g.carnival.endRide('done');
  }
}
