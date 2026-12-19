import * as THREE from 'three';

export const SUN_DIRECTION = new THREE.Vector3(52, 78, 34).normalize();

const SHADOW_SIZES = { low: 1024, medium: 1536, high: 2048, ultra: 4096 };
const SHADOW_EXTENTS = { low: 42, medium: 48, high: 54, ultra: 60 };
const ENV_BASE = { low: 0.34, medium: 0.42, high: 0.5, ultra: 0.56 };
const ENV_INTERVAL = { low: 6.0, medium: 4.0, high: 2.4, ultra: 1.4 };

/**
 * Pelican City — cinematic lighting rig (ACES Filmic pipeline).
 *
 *  - key light: sun by day / cool moon by night, PCF soft shadow map that
 *    follows the player and refreshes on a per-quality cadence;
 *  - hemisphere + ambient fill + cool rim light for colourful shadowed faces;
 *  - a live procedural sky IBL: a tiny sky/sun/ground scene is baked into a
 *    PMREM environment map and refreshed as the time of day & weather change,
 *    so car paint, glass, puddles and feathers reflect the actual sky.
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
    this._followX = 1e9;
    this._followZ = 1e9;
    this.sun = new THREE.DirectionalLight(0xfff1d6, 2.7);
    this.sun.position.copy(SUN_DIRECTION).multiplyScalar(95);
    this.sun.target.position.set(0, 0, 0);
    this.sun.castShadow = true;
    this.sun.shadow.bias = -0.00028;
    this.sun.shadow.normalBias = 0.04;
    this.sun.shadow.radius = 2.4;
    this.shadowExtent = 54;
    this._setupShadowCamera(this.shadowExtent);
    scene.add(this.sun);
    scene.add(this.sun.target);

    // Soft cool fill from the opposite side to keep shadowed faces colourful.
    this.fill = new THREE.DirectionalLight(0xbfe3ff, 0.5);
    this.fill.position.set(-45, 34, -38);
    scene.add(this.fill);

    // Subtle warm rim from the horizon.
    this.rim = new THREE.DirectionalLight(0xffd2a6, 0.3);
    this.rim.position.set(-20, 12, 55);
    scene.add(this.rim);

    // Shared player headlight: permanently in the scene at intensity 0 so the
    // shader programs never recompile when the pelican hops into a car.
    this.playerHeadlight = new THREE.SpotLight(0xfff1c9, 0, 50, 0.58, 0.65, 1.1);
    this.playerHeadlight.position.set(0, -20, 0);
    this.playerHeadlight.target.position.set(0, -20, 1);
    this.playerHeadlight.castShadow = false;
    scene.add(this.playerHeadlight);
    scene.add(this.playerHeadlight.target);

    // ---- live sky environment (PMREM) ----
    this.envIntensityBase = ENV_BASE[quality] || 0.5;
    this.envInterval = ENV_INTERVAL[quality] || 2.4;
    this._envClock = 0;
    this._envRT = null;
    this._envKey = '';
    this._initEnvironmentGenerator();
    this.applyQuality(quality);
    // initial neutral daytime environment so the first frames already reflect a sky
    this.refreshEnvironment({
      top: new THREE.Color(0x2f93e6), mid: new THREE.Color(0x7ecbff), horizon: new THREE.Color(0xdff4ff),
      ground: new THREE.Color(0x8fbf74), sunColor: new THREE.Color(0xfff3da), sunDir: SUN_DIRECTION.clone(),
      sunPower: 1.0, daylight: 1, night: 0, force: true,
    });
  }

  _initEnvironmentGenerator() {
    try {
      this._pmrem = new THREE.PMREMGenerator(this.renderer);
      const envScene = new THREE.Scene();
      // Sky gradient dome
      this._envSkyMat = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          topColor: { value: new THREE.Color(0x2f93e6) },
          midColor: { value: new THREE.Color(0x7ecbff) },
          horizonColor: { value: new THREE.Color(0xdff4ff) },
          groundColor: { value: new THREE.Color(0x8fbf74) },
        },
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 topColor;
          uniform vec3 midColor;
          uniform vec3 horizonColor;
          uniform vec3 groundColor;
          varying vec3 vDir;
          void main() {
            vec3 d = normalize(vDir);
            float h = d.y;
            vec3 sky = mix(horizonColor, midColor, smoothstep(0.0, 0.28, h));
            sky = mix(sky, topColor, smoothstep(0.22, 0.85, h));
            vec3 ground = mix(horizonColor * 0.72, groundColor, smoothstep(0.0, -0.35, h));
            vec3 col = mix(ground, sky, smoothstep(-0.02, 0.02, h));
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      });
      const dome = new THREE.Mesh(new THREE.SphereGeometry(24, 24, 16), this._envSkyMat);
      envScene.add(dome);
      // Sun / moon disc for crisp specular hotspots on paint, glass & water
      this._envSunMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 5.6, 4.6), fog: false, toneMapped: false });
      this._envSun = new THREE.Mesh(new THREE.SphereGeometry(1.5, 16, 12), this._envSunMat);
      envScene.add(this._envSun);
      // Soft overhead strip lights: give clear-coated paint those long studio highlights
      this._envStripMatA = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.7, 1.8), fog: false, toneMapped: false, side: THREE.DoubleSide });
      const stripA = new THREE.Mesh(new THREE.PlaneGeometry(12, 2.2), this._envStripMatA);
      stripA.position.set(0, 15, 6);
      stripA.rotation.x = Math.PI / 2;
      stripA.rotation.z = 0.3;
      envScene.add(stripA);
      this._envStripMatB = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 1.25, 1.35), fog: false, toneMapped: false, side: THREE.DoubleSide });
      const stripB = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.8), this._envStripMatB);
      stripB.position.set(-7, 13, -9);
      stripB.rotation.x = -Math.PI / 2;
      stripB.rotation.z = -0.5;
      envScene.add(stripB);
      this._envScene = envScene;
    } catch (err) {
      console.warn('[Lighting] environment generator unavailable', err);
      this._pmrem = null;
    }
  }

  /**
   * Re-bake the procedural sky environment map (throttled by quality tier).
   * Called by SkySystem every frame with the blended sky colours.
   */
  refreshEnvironment(p, force = false) {
    if (!this._pmrem || !this._envScene) return false;
    if (!force && !this._needsEnvRefresh && this._envClock < this.envInterval) return false;
    this._needsEnvRefresh = false;
    this._envClock = 0;
    try {
      const su = this._envSkyMat.uniforms;
      su.topColor.value.copy(p.top);
      su.midColor.value.copy(p.mid);
      su.horizonColor.value.copy(p.horizon);
      su.groundColor.value.copy(p.ground);
      // sun colour × power (bright HDR disc by day, soft cool moon at night)
      const power = Math.max(0.05, p.sunPower);
      this._envSunMat.color.copy(p.sunColor).multiplyScalar(0.4 + power * 5.5);
      this._envSun.position.copy(p.sunDir).multiplyScalar(17).setY(Math.max(1.5, p.sunDir.y * 17));
      this._envSun.scale.setScalar(p.daylight > 0.2 ? 1.0 : 0.7);
      // soft strips only bright while the sun is up
      const strip = 0.12 + 0.88 * Math.max(0, Math.min(1, p.daylight));
      this._envStripMatA.color.setRGB(1.5 * strip, 1.62 * strip, 1.78 * strip);
      this._envStripMatB.color.setRGB(1.25 * strip, 1.3 * strip, 1.42 * strip);
      const rt = this._pmrem.fromScene(this._envScene, 0.04, 0.1, 80);
      this.scene.environment = rt.texture;
      if (this._envRT) this._envRT.dispose();
      this._envRT = rt;
      return true;
    } catch (err) {
      console.warn('[Lighting] environment refresh failed', err);
      this._pmrem = null;
      return false;
    }
  }

  tickEnvironment(dt) {
    this._envClock += dt;
  }

  _setupShadowCamera(extent) {
    this.shadowExtent = extent;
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

  /** Base sky-reflection intensity for the current quality tier. */
  setEnvBase(v) {
    this.envIntensityBase = v;
  }

  applyQuality(quality) {
    this.quality = quality;
    const size = SHADOW_SIZES[quality] || 2048;
    this.sun.shadow.mapSize.set(size, size);
    if (this.sun.shadow.map) {
      this.sun.shadow.map.dispose();
      this.sun.shadow.map = null;
    }
    this._setupShadowCamera(SHADOW_EXTENTS[quality] || 54);
    // Finer shadow tuning per tier
    if (quality === 'low') {
      this.sun.shadow.bias = -0.0004;
      this.sun.shadow.normalBias = 0.055;
      this.sun.shadow.radius = 1.6;
    } else if (quality === 'medium') {
      this.sun.shadow.bias = -0.00032;
      this.sun.shadow.normalBias = 0.045;
      this.sun.shadow.radius = 2.2;
    } else {
      this.sun.shadow.bias = -0.00026;
      this.sun.shadow.normalBias = 0.036;
      this.sun.shadow.radius = 2.6;
    }
    this.envIntensityBase = ENV_BASE[quality] || 0.5;
    this.envInterval = ENV_INTERVAL[quality] || 2.4;
    this._envClock = this.envInterval; // force a refresh shortly after switching
    this._needsEnvRefresh = true;
  }

  dispose() {
    if (this._envRT) this._envRT.dispose();
    this._pmrem?.dispose();
    this._envSkyMat?.dispose();
    this._envSunMat?.dispose();
    this._envStripMatA?.dispose();
    this._envStripMatB?.dispose();
  }
}
