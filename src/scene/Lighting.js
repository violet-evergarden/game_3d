import * as THREE from 'three';

export const SUN_DIRECTION = new THREE.Vector3(52, 78, 34).normalize();

const SHADOW_SIZES = { low: 1024, medium: 1536, high: 2048, ultra: 4096 };
const SHADOW_EXTENTS = { low: 42, medium: 48, high: 54, ultra: 60 };
const ENV_BASE = { low: 0.34, medium: 0.42, high: 0.5, ultra: 0.56 };
const ENV_INTERVAL = { low: 6.0, medium: 4.0, high: 2.4, ultra: 1.4 };
// PCF always takes 5 Vogel-disk taps regardless of radius, so a slightly larger radius
// buys softer penumbras for free; tuned per tier for a consistent ~0.09–0.15 m blur.
const SHADOW_RADIUS = { low: 1.8, medium: 2.4, high: 2.8, ultra: 3.0 };
const SUN_DISTANCE = 95;

// Rig colours (linear working space via THREE.Color). Fill = cool sky bounce from the
// side opposite the key light; rim = warm horizon light that follows the key azimuth.
const FILL_COLOR = new THREE.Color(0xb7dcff);
const RIM_BASE_COLOR = new THREE.Color(0xffd7ad);

const _right = new THREE.Vector3();
const _up = new THREE.Vector3();
const _snap = new THREE.Vector3();
const _dir = new THREE.Vector3();

/**
 * Pelican City — cinematic lighting rig (ACES Filmic pipeline).
 *
 *  - key light: sun by day / cool moon by night, PCF soft shadow map whose frustum
 *    follows the player, snaps to whole shadow-map texels (rock-steady edges) and
 *    refreshes on a per-quality cadence;
 *  - hemisphere + ambient fill + cool fill (opposite the key azimuth) + warm horizon
 *    rim (tracking the key azimuth) for colourful, readable shadowed faces;
 *  - a live procedural sky IBL: a tiny sky/sun/ground scene is baked into a
 *    PMREM environment map and refreshed as the time of day & weather change (with
 *    a signature check so static skies don't re-bake), so car paint, glass, puddles
 *    and feathers reflect the actual sky.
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
    // Effective light direction after folding in the "keep the sun above the horizon
    // plane" clamp; used for both placement and shadow-texel snapping.
    this._lightDir = SUN_DIRECTION.clone();
    this._sx = 0;
    this._sz = 0;
    this._followX = 0;
    this._followZ = 0;
    this.sun = new THREE.DirectionalLight(0xfff1d6, 2.7);
    this.sun.position.copy(SUN_DIRECTION).multiplyScalar(SUN_DISTANCE);
    this.sun.target.position.set(0, 0, 0);
    this.sun.castShadow = true;
    this.sun.shadow.bias = -0.00028;
    this.sun.shadow.normalBias = 0.04;
    this.sun.shadow.radius = 2.4;
    this.shadowExtent = 54;
    this._setupShadowCamera(this.shadowExtent);
    scene.add(this.sun);
    scene.add(this.sun.target);

    // Soft cool fill, placed opposite the key light's azimuth so shadowed faces always
    // pick up sky bounce instead of flattening the lit side.
    this.fill = new THREE.DirectionalLight(0xb7dcff, 0.5);
    this.fill.position.set(-41.8, 30, -27.4);
    scene.add(this.fill);

    // Subtle warm rim from the horizon, tracking the key light's azimuth so sunset
    // and sunrise wrap the scene in warm rim light.
    this.rim = new THREE.DirectionalLight(0xffd7ad, 0.3);
    this.rim.position.set(46, 11, 30);
    scene.add(this.rim);
    this._updateLightRig();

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

  /** Quantised signature of the sky parameters — unchanged skies skip the PMREM re-bake. */
  _envSignature(p) {
    const q = (c, k) => `${Math.round(c.r * k)},${Math.round(c.g * k)},${Math.round(c.b * k)}`;
    const d = p.sunDir || SUN_DIRECTION;
    return [
      q(p.top, 64), q(p.mid, 64), q(p.horizon, 64), q(p.ground, 64), q(p.sunColor, 64),
      `${Math.round(d.x * 64)},${Math.round(d.y * 64)},${Math.round(d.z * 64)}`,
      Math.round((p.sunPower || 0) * 64), Math.round((p.daylight || 0) * 32), Math.round((p.night || 0) * 32),
    ].join('|');
  }

  /**
   * Re-bake the procedural sky environment map (throttled by quality tier).
   * Called by SkySystem every frame with the blended sky colours.
   */
  refreshEnvironment(p, force = false) {
    if (!this._pmrem || !this._envScene) return false;
    if (!force && !this._needsEnvRefresh && this._envClock < this.envInterval) return false;
    const sig = this._envSignature(p);
    if (!force && !this._needsEnvRefresh && sig === this._envKey) {
      // Sky/mood hasn't visibly changed since the last bake — skip the GPU bake.
      this._envClock = 0;
      return false;
    }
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
      this._envKey = sig;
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
    this._updateShadowTarget();
  }

  /**
   * Centre the shadow frustum on the desired follow point, snapping its light-space
   * X/Y to whole shadow-map texels. The texel grid then stays locked to the world as
   * the frustum moves, which removes the edge swim / shimmer that used to accompany
   * every 4 m follow step (and lets high tier refresh shadows every 2nd frame cleanly).
   */
  _updateShadowTarget() {
    const d = this._lightDir;
    // Shadow-camera basis (matches THREE.DirectionalLightShadow.lookAt with up = +Y)
    _right.set(d.z, 0, -d.x);
    if (_right.lengthSq() < 1e-10) _right.set(1, 0, 0);
    _right.normalize();
    _up.crossVectors(d, _right).normalize();
    const mapSize = this.sun.shadow.mapSize.x || 2048;
    const texel = (2 * this.shadowExtent) / mapSize;
    const cx = this._followX;
    const cz = this._followZ;
    // desired centre = (cx, 0, cz): snap its right/up projections, keep the depth term
    const a = cx * _right.x + cz * _right.z;
    const b = cx * _up.x + cz * _up.z;
    const e = cx * d.x + cz * d.z;
    const aS = Math.round(a / texel) * texel;
    const bS = Math.round(b / texel) * texel;
    _snap.set(
      aS * _right.x + bS * _up.x + e * d.x,
      aS * _right.y + bS * _up.y + e * d.y,
      aS * _right.z + bS * _up.z + e * d.z,
    );
    this.sun.target.position.copy(_snap);
    this.sun.target.updateMatrixWorld();
    this._placeSun();
  }

  _placeSun() {
    const t = this.sun.target.position;
    const d = this._lightDir;
    this.sun.position.set(t.x + d.x * SUN_DISTANCE, t.y + d.y * SUN_DISTANCE, t.z + d.z * SUN_DISTANCE);
  }

  /**
   * Place the fill opposite the key azimuth and the rim on the key azimuth. Uses the
   * previous frame's key colour/intensity (SkySystem writes those right after calling
   * setSunDirection) so transitions stay smooth.
   */
  _updateLightRig() {
    const d = this._lightDir;
    const hl = Math.hypot(d.x, d.z);
    if (hl > 0.05) {
      const hx = d.x / hl;
      const hz = d.z / hl;
      this.fill.position.set(-hx * 50, 30, -hz * 50);
      this.rim.position.set(hx * 55, 11, hz * 55);
    }
    // Rim picks up the key colour: pale warm at noon, amber at sunset, cool at night.
    if (this.sun && this.rim) {
      this.rim.color.copy(RIM_BASE_COLOR).lerp(this.sun.color, 0.35);
      // When the key light is weak (night / heavy overcast) lift the cool fill a little
      // so shadowed faces keep readable blue shape instead of going flat black.
      const keyI = this.sun.intensity;
      const nightT = 1 - Math.min(1, Math.max(0, (keyI - 0.55) / 0.25));
      if (this.fill) this.fill.color.copy(FILL_COLOR).multiplyScalar(1 + 0.35 * nightT);
    }
  }

  /** Day/night system drives the sun (or moon) direction here. */
  setSunDirection(dir) {
    if (!dir) return;
    // Ignore sub-threshold drift (slow day cycle): keeps the snapped shadow frustum
    // steady between meaningful sun moves and skips the basis/snap math.
    if (dir.distanceToSquared(this.activeDir) < 1e-8) return;
    this.activeDir.copy(dir);
    _dir.copy(dir);
    if (_dir.lengthSq() < 1e-10) return;
    _dir.normalize();
    // Keep the light above the horizon plane (same clamp the old _placeSun applied).
    const y = Math.max(9, _dir.y * SUN_DISTANCE);
    _dir.multiplyScalar(SUN_DISTANCE);
    _dir.y = y;
    _dir.normalize();
    this._lightDir.copy(_dir);
    this._updateLightRig();
    this._updateShadowTarget();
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
    } else if (quality === 'medium') {
      this.sun.shadow.bias = -0.00032;
      this.sun.shadow.normalBias = 0.045;
    } else {
      this.sun.shadow.bias = -0.00026;
      this.sun.shadow.normalBias = 0.036;
    }
    this.sun.shadow.radius = SHADOW_RADIUS[quality] || 2.8;
    // Re-snap the follow target for the new extent / map size.
    this._updateShadowTarget();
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
    this.sun.shadow?.map?.dispose?.();
    this.sun.dispose?.();
  }
}
