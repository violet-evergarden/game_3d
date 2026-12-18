import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export const SUN_DIRECTION = new THREE.Vector3(52, 78, 34).normalize();

/**
 * Sunny, fresh daylight rig: warm key light with soft shadows, cool sky bounce,
 * a gentle warm fill and a subtle procedural IBL for glossy paint & water.
 */
export class Lighting {
  constructor(scene, renderer, { quality = 'high' } = {}) {
    this.scene = scene;
    this.renderer = renderer;
    this.quality = quality;

    this.hemi = new THREE.HemisphereLight(0xd9f1ff, 0x8fbf74, 1.15);
    scene.add(this.hemi);

    this.ambient = new THREE.AmbientLight(0xfff2df, 0.22);
    scene.add(this.ambient);

    this.activeDir = SUN_DIRECTION.clone();
    this._sx = 0;
    this._sz = 0;
    this.sun = new THREE.DirectionalLight(0xfff1d6, 2.55);
    this.sun.position.copy(SUN_DIRECTION).multiplyScalar(95);
    this.sun.target.position.set(0, 0, 0);
    this.sun.castShadow = true;
    this.sun.shadow.bias = -0.00035;
    this.sun.shadow.normalBias = 0.045;
    this.sun.shadow.radius = 2.5;
    this._setupShadowCamera(52);
    scene.add(this.sun);
    scene.add(this.sun.target);

    // Soft cool fill from the opposite side to keep shadowed faces colourful.
    this.fill = new THREE.DirectionalLight(0xbfe3ff, 0.5);
    this.fill.position.set(-45, 34, -38);
    scene.add(this.fill);

    // Subtle warm rim from the horizon.
    this.rim = new THREE.DirectionalLight(0xffd2a6, 0.28);
    this.rim.position.set(-20, 12, 55);
    scene.add(this.rim);

    // Procedural environment map (room lights) for car paint, metal & water.
    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envScene = new RoomEnvironment();
      this.envTexture = pmrem.fromScene(envScene, 0.04).texture;
      scene.environment = this.envTexture;
      scene.environmentIntensity = 0.38;
      envScene.dispose?.();
      pmrem.dispose();
    } catch (err) {
      console.warn('[Lighting] environment map unavailable', err);
    }

    this.applyQuality(quality);
  }

  _setupShadowCamera(extent) {
    const cam = this.sun.shadow.camera;
    cam.left = -extent;
    cam.right = extent;
    cam.top = extent;
    cam.bottom = -extent;
    cam.near = 20;
    cam.far = 210;
    cam.updateProjectionMatrix();
  }

  /** Move the sun's shadow frustum with the rider so shadows work across the whole city. */
  follow(x, z) {
    const sx = Math.round(x / 4) * 4;
    const sz = Math.round(z / 4) * 4;
    if (sx === this._followX && sz === this._followZ) return;
    this._followX = sx;
    this._followZ = sz;
    this._sx = sx;
    this._sz = sz;
    this.sun.target.position.set(sx, 0, sz);
    this._placeSun();
    this.sun.target.updateMatrixWorld();
  }

  _placeSun() {
    const d = this.activeDir;
    this.sun.position.set(this._sx + d.x * 95, Math.max(9, d.y * 95), this._sz + d.z * 95);
  }

  /** Day/night system drives the sun (or moon) direction here. */
  setSunDirection(dir) {
    this.activeDir.copy(dir);
    this._placeSun();
  }

  applyQuality(quality) {
    this.quality = quality;
    const size = quality === 'low' ? 1024 : quality === 'medium' ? 1536 : 2048;
    this.sun.shadow.mapSize.set(size, size);
    if (this.sun.shadow.map) {
      this.sun.shadow.map.dispose();
      this.sun.shadow.map = null;
    }
    this.scene.environmentIntensity = quality === 'low' ? 0.3 : 0.38;
  }

  dispose() {
    if (this.envTexture) this.envTexture.dispose();
  }
}
