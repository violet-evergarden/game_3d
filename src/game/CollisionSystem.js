/** Radius of the pelican + bicycle collision circle (metres, world scale). */
export const PLAYER_COLLISION_RADIUS = 0.56;

/**
 * Thin collision facade over SpawnSystem for free-roam Cartesian movement.
 * The collision circle is nudged slightly ahead of the bike so the front wheel
 * and beak hit first, matching what the player sees.
 */
export class CollisionSystem {
  constructor(spawnSystem) {
    this.spawn = spawnSystem;
    this.cx = 0;
    this.cz = 0;
    this.x = 0;
    this.z = 0;
    this.yaw = 0;
    this.fx = 0;
    this.fz = 1;
  }

  updatePlayer(x, z, yaw, ahead = 0.34) {
    this.x = x;
    this.z = z;
    this.yaw = yaw;
    this.fx = Math.sin(yaw);
    this.fz = Math.cos(yaw);
    this.cx = x + this.fx * ahead;
    this.cz = z + this.fz * ahead;
  }

  checkCars(skip = null) {
    return this.spawn.findCarCollision(this.cx, this.cz, PLAYER_COLLISION_RADIUS, skip);
  }

  checkHazards(skip = null) {
    return this.spawn.findHazardCollision(this.cx, this.cz, PLAYER_COLLISION_RADIUS, skip);
  }

  /** Fish are collected by the beak (slightly ahead of the collision circle). */
  collectFish() {
    return this.spawn.collectFish(this.cx + this.fx * 0.36, this.cz + this.fz * 0.36, 1.42);
  }

  checkPowerUps() {
    return this.spawn.findPowerUpCollision(this.cx, this.cz, 1.8);
  }
}
