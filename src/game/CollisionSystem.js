import * as THREE from 'three';
import { polarXZ } from './constants.js';

/** Radius of the pelican + bicycle collision circle (metres, world scale). */
export const PLAYER_COLLISION_RADIUS = 0.56;

/**
 * Thin collision facade over SpawnSystem. The player circle is nudged slightly
 * forward of the bike's ground contact so that the front wheel and beak hit
 * first, matching what the player sees.
 */
export class CollisionSystem {
  constructor(spawnSystem) {
    this.spawn = spawnSystem;
    this.cx = 0;
    this.cz = 0;
    this.angle = 0;
    this.radius = 0;
    this._p = new THREE.Vector3();
  }

  updatePlayer(angle, radius) {
    this.angle = angle;
    this.radius = radius;
    polarXZ(angle, radius, 0, this._p);
    const fx = -Math.sin(angle);
    const fz = -Math.cos(angle);
    this.cx = this._p.x + fx * 0.28;
    this.cz = this._p.z + fz * 0.28;
  }

  /** @returns {import('../entities/TrafficCar.js').TrafficCar|null} */
  checkCars(skip = null) {
    return this.spawn.findCarCollision(this.cx, this.cz, PLAYER_COLLISION_RADIUS, skip);
  }

  checkHazards(skip = null) {
    return this.spawn.findHazardCollision(this.cx, this.cz, PLAYER_COLLISION_RADIUS, skip);
  }

  /** Fish are collected by the beak (slightly ahead of the collision circle). */
  collectFish() {
    const fx = -Math.sin(this.angle);
    const fz = -Math.cos(this.angle);
    return this.spawn.collectFish(this.cx + fx * 0.35, this.cz + fz * 0.35, 1.42);
  }

  checkPowerUps() {
    return this.spawn.findPowerUpCollision(this.cx, this.cz, 1.8);
  }
}
