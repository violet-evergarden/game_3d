import * as THREE from 'three';
import { GeometryBatch, roundedBox, mergeStaticMeshes } from '../utils/three.js';
import { TAU, mulberry32 } from '../utils/math.js';
import { makeRoundedSignTexture, makeSandTexture, makeContainerTexture } from './textures.js';
import {
  OUTER, OUTER_STRUCTURES, OUTER_CONTAINERS, OUTER_PALMS, OUTER_UMBRELLAS, HARBOR_POIS,
} from '../game/outerZones.js';

// 4.0: cached material factory — identical colour/finish request share one material,
// which lets mergeStaticMeshes() bake most of the outer world into a few dozen draw calls.
const _stdCache = new Map();
// Stable key for option bags that may carry textures (uses texture uuid instead of JSON.stringify).
function _optsKey(opts) {
  let s = '';
  for (const k of Object.keys(opts).sort()) {
    const v = opts[k];
    s += `${k}:${v && typeof v === 'object' ? (v.uuid || 'obj') : v};`;
  }
  return s;
}
function cachedStd(color, opts = {}, base = { roughness: 0.88, metalness: 0.02 }) {
  const key = `${color}|${_optsKey(opts)}|${base.roughness}|${base.metalness}`;
  let m = _stdCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ ...base, color, ...opts });
    _stdCache.set(key, m);
  }
  return m;
}

const CONTAINER_COLORS = [0xe4572e, 0x2f7fb8, 0xf2b134, 0x2e9d6b, 0xb44fd1, 0xd7dde6, 0xc0392b, 0x3b6ea5];
const UMBRELLA_COLORS = [0xff6b6b, 0xffd23f, 0x38bdf8, 0x53c26b, 0xff8fb3];

/** Build the whole outer world east of the ring: harbor, beach, industrial zone, ocean, viaduct, tunnel. */
export class OuterWorld {
  constructor(scene, palette, { quality = 'high' } = {}) {
    this.scene = scene;
    this.palette = palette;
    this.group = new THREE.Group();
    this.group.name = 'OuterWorld';
    scene.add(this.group);
    this.quality = quality;
    this.time = 0;
    this.boats = [];
    this.beam = null;
    this.nightLights = [];
    this._rng = mulberry32(5150);

    this._buildSea();
    this._buildGroundPlanes();
    this._buildRoads();
    this._buildStructures();
    this._buildContainers();
    this._buildCranes();
    this._buildShipAndBoats();
    this._buildPier();
    this._buildPalmsAndUmbrellas();
    this._buildProps();
    this._buildViaduct();
    this._buildTunnel();
    this._buildLighthouseBeam();
    // ---- performance: bake every static outer-world mesh into merged draw calls ----
    const exclude = new Set();
    for (const b of this.boats) exclude.add(b);
    if (this.beam) exclude.add(this.beam.pivot);
    this.mergeStats = mergeStaticMeshes(this.group, { exclude, name: 'OuterMerged' });
  }

  /* ------------------------------ ocean ------------------------------ */
  _buildSea() {
    const uniforms = {
      uTime: { value: 0 },
      uDeep: { value: new THREE.Color(0x1f7fb8) },
      uShallow: { value: new THREE.Color(0x39c6d8) },
      uSkyTop: { value: new THREE.Color(0x2f93e6) },
      uSkyHorizon: { value: new THREE.Color(0xdff4ff) },
      uSunColor: { value: new THREE.Color(0xfff2c8) },
      uSunDir: { value: new THREE.Vector3(52, 78, 34).normalize() },
      uSunI: { value: 1.0 },
      uStorm: { value: 0 },
      uNight: { value: 0 },
      uRain: { value: 0 },
      uFogColor: { value: new THREE.Color(0xcdeaf8) },
      uFogNear: { value: 118 },
      uFogFar: { value: 330 },
    };
    this.waterUniforms = uniforms;
    const mat = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uStorm;
        varying vec3 vWorld;
        varying float vWave;
        float waveField(vec2 p, float t) {
          return sin(p.x * 0.06 + t * 0.9) * 0.16 + sin(p.y * 0.045 - t * 0.7) * 0.14 + sin((p.x + p.y) * 0.11 + t * 1.6) * 0.06;
        }
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          float w = waveField(wp.xz, uTime);
          // 4.14: lift the swell slightly so wave troughs never dip below the grass base disc
          wp.y += 0.16 + w * (0.42 + uStorm * 0.28);
          vWorld = wp.xyz;
          vWave = w;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uDeep;
        uniform vec3 uShallow;
        uniform vec3 uSkyTop;
        uniform vec3 uSkyHorizon;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        uniform vec3 uFogColor;
        uniform float uSunI;
        uniform float uStorm;
        uniform float uNight;
        uniform float uRain;
        uniform float uFogNear;
        uniform float uFogFar;
        varying vec3 vWorld;
        varying float vWave;
        void main() {
          vec3 toCam = cameraPosition - vWorld;
          float dist = length(toCam);
          vec3 V = toCam / max(dist, 1e-4);
          vec2 p = vWorld.xz;
          float t = uTime;

          // analytic slope of the swell (matches the vertex displacement — no finite differences)
          vec2 g = vec2(0.0);
          g.x += 0.0096 * cos(p.x * 0.06 + t * 0.9);
          g.y += 0.0063 * cos(p.y * 0.045 - t * 0.7);
          float c3 = cos((p.x + p.y) * 0.11 + t * 1.6) * 0.0066;
          g += vec2(c3, c3);

          // fine wind ripples — fade with distance to avoid shimmer/aliasing
          float detail = 1.0 - smoothstep(110.0, 480.0, dist);
          float a = p.x * 0.55 + p.y * 0.38 + t * 2.1;
          float b = p.x * -0.31 + p.y * 0.72 - t * 1.7;
          float c = p.x * 1.35 - p.y * 0.90 + t * 3.1;
          float sa = sin(a), ca = cos(a);
          float sb = sin(b), cb = cos(b);
          float sc = sin(c), cc = cos(c);
          float rip = detail * (1.0 + uStorm * 0.6);
          g += vec2(0.55, 0.38) * ca * 0.032 * rip;
          g += vec2(-0.31, 0.72) * cb * 0.026 * rip;
          g += vec2(1.35, -0.90) * cc * 0.010 * rip;
          vec3 N = normalize(vec3(-g.x, 1.0, -g.y));

          float distShore = abs(vWorld.x - 298.0);
          float shoreK = 1.0 - smoothstep(0.0, 34.0, distShore);
          float lagoonK = 1.0 - smoothstep(0.0, 13.0, distShore);

          // body colour: turquoise lagoon near the beach → clear blue → deeper navy far out
          vec3 deepC = mix(uDeep, uDeep * vec3(0.78, 0.90, 1.08), uStorm);
          // note: shader uniforms are linear-space, so keep the tint constants linear too
          vec3 shallowC = mix(uShallow, vec3(0.03, 0.50, 0.62), 0.45 + 0.25 * uStorm);
          vec3 water = mix(deepC, shallowC, clamp(shoreK * 0.85 + 0.15 * smoothstep(-0.1, 0.25, vWave), 0.0, 1.0));
          water = mix(water, shallowC * 1.10 + vec3(0.004, 0.035, 0.04), lagoonK * 0.38);
          water *= mix(vec3(1.0), vec3(0.09, 0.15, 0.30), uNight);

          // Fresnel sky reflection sampled along the reflected ray (plus sun/moon glow path)
          vec3 R = reflect(-V, N);
          vec3 sky = mix(uSkyHorizon, uSkyTop, smoothstep(0.0, 0.55, clamp(R.y, 0.0, 1.0)));
          vec3 L = normalize(uSunDir);
          float sunPath = max(dot(R, L), 0.0);
          sky += uSunColor * pow(sunPath, 140.0) * (0.05 + 0.16 * uSunI + 0.12 * uNight);
          float ndv = max(dot(N, V), 0.0);
          float fres = 0.035 + 0.965 * pow(1.0 - ndv, 4.0);
          vec3 col = mix(water, sky, clamp(fres * 0.72 + 0.03, 0.0, 0.86));

          // sun / moon glitter: tight sparkle highlights modulated by the ripple interference
          vec3 H = normalize(V + L);
          float nh = max(dot(N, H), 0.0);
          float lightI = max(uSunI, uNight * 0.85) * (1.0 - uStorm * 0.55);
          float sparkle = mix(1.0, 0.55 + 0.65 * sa * sb, detail);
          float spec = pow(nh, 260.0) * 2.6 * sparkle + pow(nh, 40.0) * 0.24 + pow(nh, 6.0) * 0.05;
          col += uSunColor * spec * lightI;

          // shore foam: lapping band + crisp waterline + occasional crest whitecaps
          float lap = sin(distShore * 0.95 - t * 1.6 + sa * 0.9) * 0.5 + 0.5;
          float foamBand = smoothstep(0.58, 0.97, lap) * (1.0 - smoothstep(0.0, 10.0, distShore));
          float edge = 1.0 - smoothstep(0.0, 1.9, distShore);
          float crest = smoothstep(0.22, 0.36, vWave) * (0.03 + uStorm * 0.45 + uRain * 0.20);
          float foam = clamp(foamBand * 0.72 + edge * 0.9 + crest * (0.6 + 0.4 * detail), 0.0, 1.0);
          vec3 foamCol = mix(vec3(0.96, 0.99, 1.0), uFogColor, 0.08) * mix(1.0, 0.34, uNight);
          col = mix(col, foamCol, foam);

          // rain: tiny cool sparkle speckles on the water surface near the camera
          float rainK = uRain * (1.0 - smoothstep(25.0, 140.0, dist));
          float drops = smoothstep(0.86, 1.0, sin(p.x * 3.1 + t * 9.0) * sin(p.y * 2.7 - t * 8.0));
          col += vec3(0.45, 0.56, 0.66) * drops * rainK * 0.22;

          col = mix(col, col * vec3(0.52, 0.6, 0.7), uStorm);
          col = mix(col, uFogColor, smoothstep(uFogNear, uFogFar, dist));
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    this.waterMat = mat;
    // East sea next to the beach
    const east = new THREE.Mesh(new THREE.PlaneGeometry(1400, 2200, 64, 64), mat);
    east.rotation.x = -Math.PI / 2;
    east.position.set(298 + 700, -0.04, 0);
    east.name = 'EastSea';
    this.group.add(east);
    // Far outer sea ring beyond the land disc
    const ring = new THREE.Mesh(new THREE.RingGeometry(545, 1900, 96, 4), mat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -0.045;
    ring.name = 'OuterSea';
    this.group.add(ring);
  }

  /* --------------------------- ground & roads --------------------------- */
  _buildGroundPlanes() {
    const p = this.palette;
    const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, ...o });
    // district base (concrete / packed earth)
    const pavTex = p.textures.sidewalkTex;
    const base = new THREE.Mesh(new THREE.BoxGeometry(122.4, 0.05, 352),
      new THREE.MeshStandardMaterial({ map: cloneTex(pavTex, 34, 96), color: 0xb9bab2, roughness: 0.96 }));
    base.position.set(176 + 61.2, 0.005, 65);
    base.receiveShadow = true;
    this.group.add(base);
    // industrial earth patches
    const soilTex = cloneTex(p.textures.grassTex, 26, 36);
    // Sits just above the district base but below the road slabs (top ≈ 0.042),
    // so the industrial earth never covers the asphalt or the lane markings.
    const soil = new THREE.Mesh(new THREE.BoxGeometry(84, 0.03, 122),
      new THREE.MeshStandardMaterial({ map: soilTex, color: 0xc7a982, roughness: 1 }));
    soil.position.set(176 + 42, 0.018, 65 + 62);
    soil.receiveShadow = true;
    this.group.add(soil);
    // quay apron (concrete) with texture
    const quayMat = new THREE.MeshStandardMaterial({ map: cloneTex(pavTex, 12, 58), color: 0xaeb4ba, roughness: 0.95 });
    const quay = new THREE.Mesh(new THREE.BoxGeometry(OUTER.quay.x1 - OUTER.quay.x0, 0.14, OUTER.quay.z1 - OUTER.quay.z0), quayMat);
    quay.position.set((OUTER.quay.x0 + OUTER.quay.x1) / 2, 0.09, (OUTER.quay.z0 + OUTER.quay.z1) / 2);
    quay.receiveShadow = true;
    this.group.add(quay);
    // sea wall along the quay
    const wall = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.0, OUTER.quay.z1 - OUTER.quay.z0), std({ color: 0x8f98a3 }));
    wall.position.set(OUTER.quay.x1 + 0.2, 0.35, (OUTER.quay.z0 + OUTER.quay.z1) / 2);
    this.group.add(wall);
    // yellow safety stripes on quay edge
    const stripe = new GeometryBatch();
    for (let i = 0; i < 18; i++) {
      stripe.addBox(0.35, 0.02, 6.2, p.paintWarm, { pos: [OUTER.quay.x1 - 2.4, 0.17, OUTER.quay.z0 + 8 + i * 9.2] });
    }
    this.group.add(stripe.build({ castShadow: false, receiveShadow: false, name: 'QuayStripes' }));

    // beach sand (gently shaded strips) + wet band
    const sandTex = makeSandTexture();
    const sandMat = std({ color: 0xffffff, map: cloneTex(sandTex, 4, 36), roughness: 1 });
    const sand = new THREE.Mesh(new THREE.BoxGeometry(OUTER.beach.x1 - OUTER.beach.x0 + 2, 0.08, OUTER.beach.z1 - OUTER.beach.z0), sandMat);
    sand.position.set((OUTER.beach.x0 + OUTER.beach.x1) / 2, 0.08, (OUTER.beach.z0 + OUTER.beach.z1) / 2);
    sand.receiveShadow = true;
    sand.name = 'BeachSand';
    this.group.add(sand);
    const wet = new THREE.Mesh(
      new THREE.BoxGeometry(4.5, 0.02, OUTER.beach.z1 - OUTER.beach.z0),
      std({ color: 0xc4a878, map: cloneTex(sandTex, 1.5, 36), roughness: 0.5 }),
    );
    wet.position.set(OUTER.shoreX - 2.0, 0.135, (OUTER.beach.z0 + OUTER.beach.z1) / 2);
    this.group.add(wet);

    // wooden boardwalk between coast road and the sand
    const plankTex = makePlankTexture();
    const boardwalk = new THREE.Mesh(
      new THREE.BoxGeometry(5.2, 0.12, OUTER.beach.z1 - OUTER.beach.z0 + 4),
      new THREE.MeshStandardMaterial({ map: plankTex, roughness: 0.86 }),
    );
    boardwalk.position.set(281.6, 0.14, (OUTER.beach.z0 + OUTER.beach.z1) / 2);
    boardwalk.receiveShadow = true;
    this.group.add(boardwalk);

    // grass strips beside several outer blocks
    const grass = new GeometryBatch();
    // Kept clear of every road slab (roadsV 196/236/276, roadsH -60/0/60/120/180) and building footprints.
    const gs = [[185.5, -88, 7, 36], [216, -32, 26, 12], [256, 50, 28, 9], [256, 73.5, 28, 11], [216, 100, 26, 12]];
    for (const [gx, gz, gw, gd] of gs) grass.addBox(gw, 0.05, gd, p.grassPlain, { pos: [gx, 0.055, gz] });
    this.group.add(grass.build({ castShadow: false, receiveShadow: true, name: 'OuterGrass' }));
  }

  _buildRoads() {
    const p = this.palette;
    const roadMat = new THREE.MeshStandardMaterial({
      map: cloneTex(p.textures.asphaltTex, 4, 4),
      roughness: 0.96,
    });
    const H = OUTER.roadHalf;
    const slabs = new GeometryBatch();
    const white = new GeometryBatch();
    const warm = new GeometryBatch();
    // Roads crossing the raised quay apron (top y≈0.16) are lifted by 0.14 on that
    // stretch so the asphalt, edge lines and crosswalks stay visible above the quay.
    const Q = OUTER.quay;
    const RQ = 0.14;
    const onQuayX = (x) => x >= Q.x0 && x <= Q.x1 && Q.z0 < Q.z1;
    for (const zr of OUTER.roadsH) {
      const x0 = zr === 0 ? 172 : OUTER.roadX0 - 4;
      const x1 = OUTER.roadX1 + 2;
      const len = x1 - x0;
      const liftSeg = zr >= Q.z0 && zr <= Q.z1 && x1 > Q.x0;
      if (liftSeg) {
        const aLen = Q.x0 - x0, bLen = x1 - Q.x0;
        slabs.addBox(aLen, 0.04, H * 2, roadMat, { pos: [x0 + aLen / 2, 0.02, zr] });
        slabs.addBox(bLen, 0.04, H * 2, roadMat, { pos: [Q.x0 + bLen / 2, 0.02 + RQ, zr] });
        for (let x = x0 + 4; x < x1 - 3; x += 6.0) white.addBox(2.2, 0.02, 0.16, p.paint, { pos: [x, 0.052 + (x >= Q.x0 ? RQ : 0), zr] });
        for (const s of [-1, 1]) {
          warm.addBox(aLen - 1, 0.02, 0.12, p.paintWarm, { pos: [x0 + (aLen - 1) / 2, 0.052, zr + s * (H - 0.45)] });
          warm.addBox(bLen - 1, 0.02, 0.12, p.paintWarm, { pos: [Q.x0 + (bLen - 1) / 2, 0.052 + RQ, zr + s * (H - 0.45)] });
        }
      } else {
        slabs.addBox(Math.max(0.02, len), 0.04, H * 2, roadMat, { pos: [(x0 + x1) / 2, 0.02, zr] });
        // dashed centre line
        for (let x = x0 + 4; x < x1 - 3; x += 6.0) white.addBox(2.2, 0.02, 0.16, p.paint, { pos: [x, 0.052, zr] });
        // warm edge lines
        for (const s of [-1, 1]) warm.addBox(len - 2, 0.02, 0.12, p.paintWarm, { pos: [(x0 + x1) / 2, 0.052, zr + s * (H - 0.45)] });
      }
    }
    for (const xr of OUTER.roadsV) {
      const z0 = OUTER.roadsH[0] - 5;
      const z1 = xr === 276 ? 232 : OUTER.roadsH[OUTER.roadsH.length - 1] + 5;
      const len = z1 - z0;
      const liftSeg = xr >= Q.x0 && xr <= Q.x1 && z0 < Q.z1;
      if (liftSeg) {
        const qz = Math.min(Q.z1, z1);
        const aLen = qz - z0, bLen = z1 - qz;
        slabs.addBox(H * 2, 0.04, aLen, roadMat, { pos: [xr, 0.022 + RQ, (z0 + qz) / 2] });
        if (bLen > 0.5) slabs.addBox(H * 2, 0.04, bLen, roadMat, { pos: [xr, 0.022, (qz + z1) / 2] });
        for (let z = z0 + 4; z < z1 - 3; z += 6.0) white.addBox(0.16, 0.02, 2.2, p.paint, { pos: [xr, 0.054 + (z < qz ? RQ : 0), z] });
        for (const s of [-1, 1]) {
          warm.addBox(0.12, 0.02, aLen - 1, p.paintWarm, { pos: [xr + s * (H - 0.45), 0.054 + RQ, z0 + (aLen - 1) / 2] });
          if (bLen > 0.5) warm.addBox(0.12, 0.02, bLen - 1, p.paintWarm, { pos: [xr + s * (H - 0.45), 0.054, qz + (bLen - 1) / 2] });
        }
      } else {
        slabs.addBox(H * 2, 0.04, len, roadMat, { pos: [xr, 0.022, (z0 + z1) / 2] });
        for (let z = z0 + 4; z < z1 - 3; z += 6.0) white.addBox(0.16, 0.02, 2.2, p.paint, { pos: [xr, 0.054, z] });
        for (const s of [-1, 1]) warm.addBox(0.12, 0.02, len - 2, p.paintWarm, { pos: [xr + s * (H - 0.45), 0.054, (z0 + z1) / 2] });
      }
    }
    // crosswalks on the outer crossroads
    const hasV = (xr) => [196, 236, 276].includes(xr);
    for (const zr of OUTER.roadsH) {
      for (const xr of OUTER.roadsV) {
        if (zr > 180 && xr !== 276) continue;
        for (const s of [-1, 1]) {
          // row across the vertical road (bars step along x at fixed z row)
          const rowZ = zr + s * (H + 1.9);
          const liftRow = onQuayX(xr) && rowZ >= Q.z0 && rowZ <= Q.z1;
          for (let k = -3; k <= 3; k++) {
            white.addBox(0.5, 0.02, 2.6, p.paint, { pos: [xr + k * 1.25, 0.056 + (liftRow ? RQ : 0), rowZ] });
          }
          // column across the horizontal road (bars step along z at fixed x column)
          const colX = xr + s * (H + 1.9);
          for (let k = -3; k <= 3; k++) {
            const bz = zr + k * 1.25;
            const liftCol = onQuayX(xr) && colX >= Q.x0 && colX <= Q.x1 && zr >= Q.z0 && zr <= Q.z1 && bz <= Q.z1 + 0.5;
            white.addBox(2.6, 0.02, 0.5, p.paint, { pos: [colX, 0.056 + (liftCol ? RQ : 0), bz] });
          }
        }
      }
    }
    this.group.add(slabs.build({ castShadow: false, receiveShadow: true, name: 'OuterRoads' }));
    this.group.add(white.build({ castShadow: false, receiveShadow: false, name: 'OuterRoadPaint' }));
    this.group.add(warm.build({ castShadow: false, receiveShadow: false, name: 'OuterRoadEdge' }));

    // kerbs + street lamps along the outer grid
    const curb = new GeometryBatch();
    const lampBatch = new GeometryBatch();
    const glow = new GeometryBatch();
    for (const zr of OUTER.roadsH) {
      const x0 = zr === 0 ? 176 : OUTER.roadX0 - 3;
      const x1 = OUTER.roadX1 + 2;
      for (let x = x0 + 6; x < x1; x += 22) {
        for (const s of [-1, 1]) {
          curb.addBox(3.2, 0.14, 0.5, p.curbCream, { pos: [x, 0.07, zr + s * (H + 0.25)] });
          if (((x / 22) | 0) % 2 === 0) {
            lampBatch.addCylinder(0.07, 0.1, 4.8, p.metalDark, { pos: [x + 1.2, 2.4, zr + s * (H + 1.0)], segments: 6 });
            lampBatch.addBox(0.5, 0.08, 1.1, p.metalDark, { pos: [x + 1.2, 4.8, zr + s * (H + 0.6)] });
            glow.addSphere(0.22, p.emissiveWarm, { pos: [x + 1.2, 4.68, zr + s * (H + 0.3)], segments: 8, scale: [1, 0.55, 1] });
          }
        }
      }
    }
    for (const xr of OUTER.roadsV) {
      const z0 = OUTER.roadsH[0] - 3;
      const z1 = xr === 276 ? 228 : OUTER.roadsH[OUTER.roadsH.length - 1] + 3;
      for (let z = z0 + 8; z < z1; z += 24) {
        for (const s of [-1, 1]) {
          curb.addBox(0.5, 0.14, 3.2, p.curbCream, { pos: [xr + s * (H + 0.25), 0.07, z] });
        }
      }
    }
    this.group.add(curb.build({ castShadow: false, receiveShadow: true, name: 'OuterCurbs' }));
    this.group.add(lampBatch.build({ castShadow: false, receiveShadow: false, name: 'OuterLamps' }));
    const glows = glow.build({ castShadow: false, receiveShadow: false, name: 'OuterLampGlows' });
    this.group.add(glows);
    this.lampGlowBatch = glow;
  }

  /* ------------------------------ structures ------------------------------ */
  _buildStructures() {
    const p = this.palette;
    const std = (color, o = {}) => cachedStd(color, o, { roughness: 0.88, metalness: 0.02 });
    const mkSign = (text, sub, bg, fg, w, h, x, y, z, ry = 0) => {
      const tex = makeRoundedSignTexture({ text, sub, bg, fg, border: '#ffffff', w: 512, h: 128 });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, transparent: true, alphaTest: 0.05, side: THREE.DoubleSide }));
      mesh.position.set(x, y, z);
      mesh.rotation.y = ry;
      this.group.add(mesh);
      if (!this.signMeshes) this.signMeshes = [];
      this.signMeshes.push(mesh);
      return mesh;
    };
    for (const s of OUTER_STRUCTURES) {
      if (s.kind === 'warehouse') this._buildWarehouse(s, std, mkSign);
      else if (s.kind === 'garage') this._buildGarage(s, std, mkSign);
      else if (s.kind === 'parking') this._buildParking(s, std, mkSign, p);
      else if (s.kind === 'factory') this._buildFactory(s, std, mkSign);
      else if (s.kind === 'tanks') this._buildTanks(s, std, p);
      else if (s.kind === 'gas') this._buildGasStation(s, std, mkSign, p);
      else if (s.kind === 'lighthouse') this._buildLighthouse(s, std);
      else if (s.kind === 'lifeguard') this._buildLifeguard(s, std);
      else if (s.kind === 'hut') this._buildBeachHut(s, std, p);
    }
  }

  _buildWarehouse(s, std, mkSign) {
    const wall = std(s.color || '#88a8c8');
    const roofM = std(s.roof || '#476b9e');
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(s.w, s.h, s.d), wall);
    body.position.y = s.h / 2 + 0.1;
    body.castShadow = true; body.receiveShadow = true;
    g.add(body);
    // barrel roof (half cylinder)
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(s.w / 2 + 0.3, s.w / 2 + 0.3, s.d + 0.5, 18, 1, false, 0, Math.PI), roofM);
    roof.rotation.z = Math.PI / 2;
    roof.rotation.y = Math.PI / 2;
    roof.scale.set(1, 1, 0.36);
    roof.position.y = s.h + 0.1;
    roof.castShadow = true;
    g.add(roof);
    // roll-up doors on the south face (+Z)
    const doorM = std('#3d4a5c', { roughness: 0.6 });
    for (const ox of [-s.w * 0.26, s.w * 0.26]) {
      const door = new THREE.Mesh(new THREE.BoxGeometry(5.2, 5.2, 0.25), doorM);
      door.position.set(ox, 2.7, s.d / 2 + 0.05);
      g.add(door);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.35, 0.4), std('#f2e5c8'));
      frame.position.set(ox, 5.45, s.d / 2 + 0.1);
      g.add(frame);
    }
    // windows strip + trim
    const trim = new THREE.Mesh(new THREE.BoxGeometry(s.w + 0.1, 0.4, s.d + 0.1), std('#f5efe2'));
    trim.position.y = s.h - 0.4;
    g.add(trim);
    g.position.set(s.x, 0, s.z);
    this.group.add(g);
    if (s.label) mkSign(s.label, 'HARBOR STORAGE', '#1f4f7a', '#ffffff', 7.2, 1.8, s.x, s.h + 2.4, s.z + s.d / 2 - 0.2, 0);
    // rooftop vents
    const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1.6, 8), std('#cbd5e1', { metalness: 0.4, roughness: 0.4 }));
    vent.position.set(s.x - s.w * 0.3, s.h + 2.9, s.z - 2);
    this.group.add(vent);
  }

  _buildGarage(s, std, mkSign) {
    const body = new THREE.Mesh(new THREE.BoxGeometry(s.w, s.h, s.d), std(s.color || '#f2f4f7'));
    body.position.set(s.x, s.h / 2 + 0.1, s.z);
    body.castShadow = true; body.receiveShadow = true;
    this.group.add(body);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(s.w + 0.5, 0.4, s.d + 0.5), std(s.roof || '#2f6fb5'));
    roof.position.set(s.x, s.h + 0.25, s.z);
    this.group.add(roof);
    // orange accent stripe + 2 blue service bays facing +Z
    const accent = new THREE.Mesh(new THREE.BoxGeometry(s.w + 0.06, 0.5, 0.12), std(s.accent || '#ff8a2a'));
    accent.position.set(s.x, 3.6, s.z + s.d / 2 + 0.05);
    this.group.add(accent);
    const bayM = std('#2b4a6f', { roughness: 0.45, metalness: 0.2 });
    for (const ox of [-5.2, 5.2]) {
      const bay = new THREE.Mesh(new THREE.BoxGeometry(6.4, 4.3, 0.3), bayM);
      bay.position.set(s.x + ox, 2.3, s.z + s.d / 2 + 0.08);
      this.group.add(bay);
      for (let k = 0; k < 5; k++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.08, 0.34), std('#6b8bb5'));
        slat.position.set(s.x + ox, 0.8 + k * 0.85, s.z + s.d / 2 + 0.1);
        this.group.add(slat);
      }
    }
    mkSign(s.label || '修车厂', 'AUTO REPAIR · 加油 · 改装', '#1e4f8f', '#ffffff', 7.6, 1.9, s.x, s.h + 1.5, s.z + s.d / 2 - 0.1, 0);
    // service apron out front
    const apron = new THREE.Mesh(new THREE.BoxGeometry(20, 0.06, 14), new THREE.MeshStandardMaterial({ map: cloneTex(this.palette.textures.sidewalkTex, 6, 4), color: 0xa9b1b8, roughness: 0.92 }));
    apron.position.set(s.x, 0.075, s.z + s.d / 2 + 8);
    apron.receiveShadow = true;
    this.group.add(apron);
    const paint = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.02, 0.18), std('#ffd166'));
    paint.position.set(s.x, 0.11, s.z + s.d / 2 + 9);
    this.group.add(paint);
    s._frontZ = s.z + s.d / 2;
  }

  _buildParking(s, std, mkSign, p) {
    const concrete = std('#e3e1da');
    const g = new THREE.Group();
    const W = s.w, D = s.d;
    // deck slabs at 3 levels + roof
    const levels = [3.4, 6.6, 9.8];
    for (const y of levels) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(W + 1.2, 0.36, D + 1.2), concrete);
      slab.position.set(s.x, y, s.z);
      slab.castShadow = true; slab.receiveShadow = true;
      g.add(slab);
      // low parapet
      for (const [ox, oz, w, d] of [[0, D / 2 + 0.5, W + 1.2, 0.25], [0, -D / 2 - 0.5, W + 1.2, 0.25], [W / 2 + 0.5, 0, 0.25, D + 1.2], [-W / 2 - 0.5, 0, 0.25, D + 1.2]]) {
        const par = new THREE.Mesh(new THREE.BoxGeometry(w, 0.85, d), std('#cfd3d8'));
        par.position.set(s.x + ox, y + 0.58, s.z + oz);
        g.add(par);
      }
    }
    // columns
    for (const cx of [-W / 2 + 0.6, -2.6, 2.6, W / 2 - 0.6]) {
      for (const cz of [-D / 2 + 0.6, -D / 6, D / 6, D / 2 - 0.6]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.55, 9.8, 0.55), std('#d8d6cf'));
        col.position.set(s.x + cx, 4.9, s.z + cz);
        col.castShadow = true;
        g.add(col);
      }
    }
    // stair / ramp core tower on the east side
    const core = new THREE.Mesh(new THREE.BoxGeometry(3.4, 11.2, 7), std('#9fb3c8'));
    core.position.set(s.x + W / 2 - 1.7, 5.6, s.z - D / 2 + 3.5);
    core.castShadow = true;
    g.add(core);
    // ramp between decks (visual)
    for (const [lx, lz, ly, rot] of [[-W / 2 + 4.2, 4.5, 1.8, 0.32], [W / 2 - 6.5, 4.5, 5.1, 0.32]]) {
      const ramp = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.3, 10.5), std('#c9ccd2'));
      ramp.position.set(s.x + lx, ly, s.z + lz);
      ramp.rotation.x = rot;
      g.add(ramp);
    }
    // simple parked cars on the decks (box + cabin), instanced colours
    const carCols = ['#ef5350', '#4f8ff7', '#f5c531', '#4fd1b5', '#a78bfa', '#ff9f43', '#f5f2ea'];
    let n = 0;
    for (const [deck, y] of [[1, 3.75], [2, 6.95], [3, 10.15]]) {
      const count = deck === 3 ? 5 : 7;
      for (let i = 0; i < count; i++) {
        const cx = -W / 2 + 2.4 + (i % 4) * 5.6 + (i % 2) * 0.2;
        const cz = (i < 4 ? -D / 4 : D / 4) + (i % 3 - 1) * 0.3;
        const col = std(carCols[(i + deck * 2 + n) % carCols.length], { roughness: 0.4, metalness: 0.2 });
        const body = new THREE.Mesh(roundedBox(1.8, 0.62, 4.0, 0.22, 1), col);
        body.position.set(s.x + cx, y + 0.32, s.z + cz);
        const cab = new THREE.Mesh(roundedBox(1.5, 0.5, 1.9, 0.2, 1), std('#2c4a6e', { roughness: 0.25, metalness: 0.4 }));
        cab.position.set(s.x + cx, y + 0.86, s.z + cz - 0.15);
        g.add(body, cab);
        n++;
      }
    }
    // ground-floor painted bays
    for (let i = 0; i < 6; i++) {
      const bay = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.02, 4.6), std('#ffd166'));
      bay.position.set(s.x - W / 2 + 3 + i * 4.0, 0.115, s.z + 6.5);
      g.add(bay);
    }
    this.group.add(g);
    mkSign(s.label || '立体停车楼', 'PARKING · 24H', '#2e6b4a', '#ffffff', 7.4, 1.8, s.x - 3, s.h + 2.6, s.z + D / 2 + 0.1, 0);
    // sign support frame
    for (const ox of [-6.6, 0.6]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.2, 0.16), std('#4b5563'));
      post.position.set(s.x - 3 + ox, s.h + 1.3, s.z + D / 2 - 0.2);
      this.group.add(post);
    }
  }

  _buildFactory(s, std, mkSign) {
    const wall = std(s.color || '#d9d2c6');
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(s.w, s.h * 0.62, s.d), wall);
    body.position.set(s.x, s.h * 0.31 + 0.1, s.z);
    body.castShadow = true; body.receiveShadow = true;
    g.add(body);
    // sawtooth roof: 4 teeth
    const roofM = std(s.roof || '#8a6f5a');
    const teeth = 4;
    const tw = s.w / teeth;
    for (let i = 0; i < teeth; i++) {
      const tx = s.x - s.w / 2 + tw * (i + 0.5);
      const tooth = new THREE.Mesh(new THREE.CylinderGeometry(0.01, tw * 0.62, 3.2, 4, 1), roofM);
      tooth.scale.set(1.0, 1, (s.d * 0.5) / (tw * 0.62));
      tooth.rotation.y = Math.PI / 4;
      tooth.position.set(tx, s.h * 0.62 + 1.5, s.z);
      tooth.castShadow = true;
      g.add(tooth);
    }
    // tall striped smokestack
    const stack = new THREE.Group();
    for (let k = 0; k < 5; k++) {
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(1.25 - k * 0.08, 1.35 - k * 0.08, 3.4, 12), std(k % 2 === 0 ? '#e9e4da' : '#e4572e'));
      seg.position.y = 1.7 + k * 3.4;
      seg.castShadow = true;
      stack.add(seg);
    }
    stack.position.set(s.x + s.w / 2 - 3.5, 0, s.z - s.d / 2 + 4);
    g.add(stack);
    // windows band
    const winM = std('#35587c', { roughness: 0.25, metalness: 0.35 });
    for (let i = 0; i < 6; i++) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.5, 0.16), winM);
      win.position.set(s.x - s.w / 2 + 2.8 + i * 3.6, s.h * 0.4, s.z + s.d / 2 + 0.06);
      g.add(win);
    }
    // loading dock + door
    const door = new THREE.Mesh(new THREE.BoxGeometry(4.4, 3.8, 0.25), std('#445063', { roughness: 0.6 }));
    door.position.set(s.x - s.w / 4, 2.0, s.z + s.d / 2 + 0.08);
    g.add(door);
    this.group.add(g);
    if (s.label) mkSign(s.label, 'INDUSTRIAL ZONE', '#7a3b1e', '#fff3d6', 7.2, 1.8, s.x + 2, s.h * 0.62 + 3.4, s.z + s.d / 2 - 0.3, 0);
  }

  _buildTanks(s, std, p) {
    const tankM = std('#ece9e2', { roughness: 0.55, metalness: 0.25 });
    const bandM = std('#e4572e', { roughness: 0.6 });
    for (const [ox, oz, r, h] of [[-6.5, -9, 4.4, 8.5], [6.5, -9, 4.4, 8.5], [0, 6, 5.0, 9.5]]) {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 22), tankM);
      tank.position.set(s.x + ox, h / 2 + 0.1, s.z + oz);
      tank.castShadow = true; tank.receiveShadow = true;
      this.group.add(tank);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 8, 0, TAU, 0, Math.PI / 2), tankM);
      dome.scale.y = 0.35;
      dome.position.set(s.x + ox, h + 0.1, s.z + oz);
      this.group.add(dome);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.04, r + 0.04, 0.7, 22), bandM);
      band.position.set(s.x + ox, h * 0.62, s.z + oz);
      this.group.add(band);
      const ladder = new THREE.Mesh(new THREE.BoxGeometry(0.14, h, 0.14), std('#4b5563'));
      ladder.position.set(s.x + ox + r * 0.96, h / 2, s.z + oz + r * 0.4);
      this.group.add(ladder);
    }
    // pipes joining the tanks
    const pipeM = std('#b9c2cc', { metalness: 0.5, roughness: 0.35 });
    for (const [x, y, z, w, h, d] of [[0, 1.1, -1.5, 12, 0.35, 0.35], [0, 1.1, 6, 0.35, 0.35, 14], [-6.5, 1.1, 6, 0.35, 0.35, 14]]) {
      const pipe = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), pipeM);
      pipe.position.set(s.x + x, y, s.z + z);
      this.group.add(pipe);
    }
  }

  _buildGasStation(s, std, mkSign, p) {
    const cx = s.x, cz = s.z;
    const forecourt = new THREE.Mesh(new THREE.BoxGeometry(s.w, 0.06, s.d), std('#c9ced4'));
    forecourt.position.set(cx, 0.08, cz);
    forecourt.receiveShadow = true;
    this.group.add(forecourt);
    // canopy on 4 posts over the front half
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(s.w - 1, 0.5, 13), std('#f6f7f9'));
    canopy.position.set(cx, 5.2, cz - 4.2);
    canopy.castShadow = true;
    this.group.add(canopy);
    const canopyStripe = new THREE.Mesh(new THREE.BoxGeometry(s.w - 0.8, 0.22, 13.2), std('#ff8a2a'));
    canopyStripe.position.set(cx, 4.95, cz - 4.2);
    this.group.add(canopyStripe);
    const postM = std('#e5e7eb');
    for (const [ox, oz] of [[-5, -8.5], [5, -8.5], [-5, 0.2], [5, 0.2]]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.0, 0.45), postM);
      post.position.set(cx + ox, 2.55, cz + oz);
      post.castShadow = true;
      this.group.add(post);
    }
    // pump islands
    const islandM = std('#ffd166');
    const pumpM = std('#e5e7eb');
    const pumpDark = std('#2b3445', { roughness: 0.5, metalness: 0.2 });
    const screenM = new THREE.MeshStandardMaterial({ color: 0x9be7ff, emissive: 0x2a8db0, emissiveIntensity: 0.6, roughness: 0.4 });
    for (const ox of [-4.2, 4.2]) {
      const island = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.22, 6.2), islandM);
      island.position.set(cx + ox, 0.2, cz - 2);
      this.group.add(island);
      for (const oz of [-3.6, -0.4]) {
        const pump = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.5, 0.95), pumpM);
        pump.position.set(cx + ox, 1.05, cz + oz);
        pump.castShadow = true;
        this.group.add(pump);
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.42, 0.98), pumpDark);
        head.position.set(cx + ox, 1.85, cz + oz);
        this.group.add(head);
        const scr = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.24, 0.04), screenM);
        scr.position.set(cx + ox, 1.85, cz + oz + 0.5);
        this.group.add(scr);
        const hose = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.1, 0.08), pumpDark);
        hose.position.set(cx + ox + (ox > 0 ? 0.44 : -0.44), 1.05, cz + oz);
        this.group.add(hose);
      }
    }
    // kiosk at the back
    const kiosk = new THREE.Mesh(new THREE.BoxGeometry(9, 3.6, 6), std('#fff1d6'));
    kiosk.position.set(cx, 1.9, cz + 8.5);
    kiosk.castShadow = true;
    this.group.add(kiosk);
    const kRoof = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.35, 6.6), std('#2f7fb8'));
    kRoof.position.set(cx, 3.85, cz + 8.5);
    this.group.add(kRoof);
    const kGlass = new THREE.Mesh(new THREE.BoxGeometry(5.4, 1.6, 0.12), std('#35587c', { roughness: 0.2, metalness: 0.3 }));
    kGlass.position.set(cx, 2.0, cz + 5.46);
    this.group.add(kGlass);
    // tall price sign at the road side
    const totem = new THREE.Mesh(new THREE.BoxGeometry(1.6, 5.2, 0.5), std('#2f6fb5'));
    totem.position.set(cx - s.w / 2 + 1.2, 2.7, cz - s.d / 2 - 0.4);
    totem.castShadow = true;
    this.group.add(totem);
    mkSign('加油站', 'GAS · 92 / 95', '#1e4f8f', '#ffffff', 6.4, 1.6, cx, 5.75, cz - 4.2 + 6.6, 0);
    mkSign('GAS', '¥ 7.8 / L', '#ff8a2a', '#ffffff', 1.5, 2.2, cx - s.w / 2 + 1.2, 4.6, cz - s.d / 2 - 0.1, 0);
    s._frontZ = cz - s.d / 2;
  }

  _buildLighthouse(s, std) {
    const g = new THREE.Group();
    const white = std('#f6f4ef');
    const red = std('#e24b3d');
    for (let k = 0; k < 6; k++) {
      const r0 = 2.2 - k * 0.17;
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(r0 - 0.14, r0, 3.1, 16), k % 2 === 0 ? white : red);
      seg.position.y = 1.6 + k * 3.1;
      seg.castShadow = true;
      g.add(seg);
    }
    const gallery = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 0.35, 16), std('#2f3a4a'));
    gallery.position.y = 19.0;
    g.add(gallery);
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 1.8, 12), new THREE.MeshStandardMaterial({ color: 0xfff4c2, emissive: 0xffd76a, emissiveIntensity: 1.6, roughness: 0.3 }));
    lamp.position.y = 20.0;
    g.add(lamp);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(1.5, 1.5, 14), red);
    cap.position.y = 21.6;
    g.add(cap);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.8, 0.8, 16), std('#c9cfd6'));
    base.position.y = 0.4;
    g.add(base);
    g.position.set(s.x, 0.1, s.z);
    this.group.add(g);
    this.lighthousePos = new THREE.Vector3(s.x, 20.1, s.z);
    this.lighthouseLamp = lamp;
  }

  _buildLighthouseBeam() {
    if (!this.lighthousePos) return;
    const geo = new THREE.ConeGeometry(6.5, 110, 16, 1, true);
    geo.translate(0, -55, 0);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: 0xfff2b8, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const pivot = new THREE.Group();
    pivot.position.copy(this.lighthousePos);
    const beam = new THREE.Mesh(geo, mat);
    beam.rotation.y = 0;
    pivot.add(beam);
    this.group.add(pivot);
    this.beam = { pivot, mat };
  }

  _buildLifeguard(s, std) {
    const g = new THREE.Group();
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(s.w, 2.4, s.d), std('#ffd166'));
    cabin.position.y = 2.6;
    g.add(cabin);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(s.w * 0.82, 1.5, 4), std('#e4572e'));
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 4.55;
    g.add(roof);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(s.w + 1.4, 0.18, s.d + 1.4), std('#c58a54'));
    deck.position.y = 1.35;
    g.add(deck);
    for (const [ox, oz] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.4, 0.22), std('#f5efe2'));
      leg.position.set(ox, 0.65, oz);
      g.add(leg);
    }
    const flag = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.1, 0.7), std('#e43b32'));
    flag.position.set(0, 5.6, -0.4);
    g.add(flag);
    g.position.set(s.x, 0.1, s.z);
    g.traverse((c) => { if (c.isMesh) c.castShadow = true; });
    this.group.add(g);
  }

  _buildBeachHut(s, std, p) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(s.w, s.h, s.d), std('#fff3d9'));
    body.position.y = s.h / 2 + 0.1;
    body.castShadow = true;
    g.add(body);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(s.w * 0.85, 1.4, 4), std('#ff8a5c'));
    roof.rotation.y = Math.PI / 4;
    roof.position.y = s.h + 0.8;
    g.add(roof);
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.9, 0.12), std('#2f7fb8'));
    door.position.set(0, 1.05, s.d / 2 + 0.04);
    g.add(door);
    g.position.set(s.x, 0.12, s.z);
    this.group.add(g);
  }

  /* ------------------------------ containers ------------------------------ */
  _buildContainers() {
    const geo = new THREE.BoxGeometry(2.8, 2.55, 6.2);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: getContainerTexture(), roughness: 0.7, metalness: 0.15, vertexColors: false });
    const count = OUTER_CONTAINERS.reduce((a, c) => a + c[4], 0);
    const inst = new THREE.InstancedMesh(geo, mat, count);
    inst.castShadow = true;
    inst.receiveShadow = false;
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    let i = 0;
    for (const [x, z, yaw, ci, levels] of OUTER_CONTAINERS) {
      for (let l = 0; l < levels; l++) {
        dummy.position.set(x + (l ? 0.12 : 0), 1.32 + l * 2.6, z);
        dummy.rotation.set(0, yaw + (l ? 0.03 : 0), 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        col.setHex(CONTAINER_COLORS[(ci + l * 3) % CONTAINER_COLORS.length]);
        inst.setColorAt(i, col);
        i++;
      }
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.name = 'ShippingContainers';
    this.group.add(inst);
    // corrugation ribs stamp (thin frame boxes at the ends of stacks) for a bit of detail
    const frame = new GeometryBatch();
    const dark = new THREE.MeshStandardMaterial({ color: 0x2a3340, roughness: 0.6, metalness: 0.25 });
    for (const [x, z, yaw, ci, levels] of OUTER_CONTAINERS) {
      const c = Math.cos(yaw), s = Math.sin(yaw);
      for (let l = 0; l < levels; l++) {
        for (const oz of [-3.12, 3.12]) frame.addBox(2.86, 0.14, 0.12, dark, { pos: [x + s * oz, 1.3 + l * 2.6 + 1.22, z + c * oz] });
      }
    }
    this.group.add(frame.build({ castShadow: false, receiveShadow: false, name: 'ContainerFrames' }));
  }

  /* ------------------------------- cranes ------------------------------- */
  _buildCranes() {
    const p = this.palette;
    const b = new GeometryBatch();
    const yellow = new THREE.MeshStandardMaterial({ color: 0xf2b134, roughness: 0.55, metalness: 0.3 });
    const dark = p.metalDark;
    const red = new THREE.MeshStandardMaterial({ color: 0xe24b3d, roughness: 0.5, metalness: 0.2 });
    for (const [cx, cz] of [[291, -24], [291, 40]]) {
      // portal legs
      for (const sx of [-4.5, 4.5]) for (const sz of [-4, 4]) {
        b.addBox(0.7, 15, 0.7, yellow, { pos: [cx + sx, 7.5, cz + sz] });
      }
      // portal beams
      for (const sz of [-4, 4]) b.addBox(10.2, 0.8, 0.75, yellow, { pos: [cx, 9.2, cz + sz] });
      for (const sx of [-4.5, 4.5]) b.addBox(0.7, 0.7, 8.8, yellow, { pos: [cx + sx, 9.2, cz] });
      // boom reaching out over the water (+x) and a short back reach
      b.addBox(46, 0.95, 1.3, yellow, { pos: [cx + 15, 15.4, cz] });
      b.addBox(0.9, 8.5, 0.9, yellow, { pos: [cx - 1, 19.4, cz] });
      b.addBox(1.2, 0.6, 0.9, dark, { pos: [cx + 34, 15.4, cz - 0.5], rot: [0, 0, 0.35] });
      // diagonal tie cables
      for (const [bx, by] of [[cx + 8, 15.9], [cx + 22, 15.9], [cx + 36, 15.9]]) {
        b.addBeam(new THREE.Vector3(cx - 1, 23.6, cz), new THREE.Vector3(bx, by, cz), 0.06, dark);
      }
      // trolley + cabin + spreader
      const tx = cx + 26;
      b.addBox(2.6, 0.8, 2.0, red, { pos: [tx, 14.8, cz] });
      b.addBox(2.4, 2.2, 2.6, yellow, { pos: [tx - 3, 13.4, cz + 0.2] });
      b.addBox(0.08, 9.5, 0.08, dark, { pos: [tx - 0.8, 9.6, cz - 0.6] });
      b.addBox(0.08, 9.5, 0.08, dark, { pos: [tx + 0.8, 9.6, cz + 0.6] });
      b.addBox(2.6, 0.35, 6.0, dark, { pos: [tx, 4.75, cz] });
    }
    this.group.add(b.build({ castShadow: true, receiveShadow: false, name: 'HarborCranes' }));
  }

  /* ----------------------------- ships & boats ----------------------------- */
  _buildShipAndBoats() {
    const std = (color, o = {}) => cachedStd(color, o, { roughness: 0.7, metalness: 0.05 });
    // cargo ship anchored off the quay
    const ship = new THREE.Group();
    const hull = new THREE.Mesh(roundedBox(11, 7, 62, 2.2, 2), std('#1f4f7a', { roughness: 0.55 }));
    hull.position.y = 2.4;
    ship.add(hull);
    const stripe = new THREE.Mesh(roundedBox(11.2, 1.1, 62.2, 0.5, 1), std('#e24b3d'));
    stripe.position.y = 4.6;
    ship.add(stripe);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.4, 58), std('#b8573a'));
    deck.position.y = 6.05;
    ship.add(deck);
    const cCols = ['#e4572e', '#2f7fb8', '#f2b134', '#2e9d6b', '#b44fd1', '#d7dde6'];
    let ci = 0;
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 2; col++) {
        for (let stack = 0; stack < 2; stack++) {
          if ((row + col + stack) % 5 === 0) continue;
          const c = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.5, 6.0), std(cCols[ci++ % cCols.length], { roughness: 0.65, map: getContainerTexture() }));
          c.position.set(-2.6 + col * 5.2, 7.5 + stack * 2.55, -20 + row * 14 + stack * 0.2);
          ship.add(c);
        }
      }
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(9, 9, 9), std('#f4f1ea'));
    bridge.position.set(0, 10.6, 22);
    ship.add(bridge);
    const funnel = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 4.2, 10), std('#e24b3d'));
    funnel.position.set(0, 16.8, 24.5);
    ship.add(funnel);
    ship.position.set(336, -0.3, -46);
    ship.rotation.y = 0.05;
    ship.traverse((c) => { if (c.isMesh) c.castShadow = false; });
    this.group.add(ship);

    // small moored fishing boats near the pier (bob with the waves)
    const mkBoat = (x, z, color, yaw) => {
      const g = new THREE.Group();
      const h = new THREE.Mesh(roundedBox(2.6, 1.1, 6.2, 0.45, 1), std(color, { roughness: 0.55 }));
      h.position.y = 0.35;
      g.add(h);
      const trim = new THREE.Mesh(roundedBox(2.7, 0.25, 6.3, 0.1, 1), std('#fff3d6'));
      trim.position.y = 0.8;
      g.add(trim);
      const cab = new THREE.Mesh(roundedBox(1.8, 1.3, 1.9, 0.3, 1), std('#f6f4ef'));
      cab.position.set(0, 1.35, -1.1);
      g.add(cab);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3.6, 6), std('#8b5e3c'));
      mast.position.set(0, 2.6, 0.6);
      g.add(mast);
      g.position.set(x, 0.05, z);
      g.rotation.y = yaw;
      g.userData = { baseY: 0.05, phase: x * 0.4 + z * 0.2, yaw };
      g.traverse((c) => { if (c.isMesh) c.castShadow = true; });
      this.group.add(g);
      this.boats.push(g);
    };
    mkBoat(310, 2, 0x2f8fb8, 0.15);
    mkBoat(318, 37, 0xe4572e, -0.2);
    mkBoat(342, 18, 0xf2b134, Math.PI / 2 + 0.1);
  }

  /* ------------------------------- pier ------------------------------- */
  _buildPier() {
    const p = OUTER.pier;
    const cx = (p.x0 + p.x1) / 2;
    const cz = (p.z0 + p.z1) / 2;
    const len = p.x1 - p.x0;
    const wid = p.z1 - p.z0;
    const deckMat = new THREE.MeshStandardMaterial({ map: makePlankTexture(), roughness: 0.85 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(len, 0.3, wid), deckMat);
    deck.position.set(cx, p.y - 0.15, cz);
    deck.receiveShadow = true;
    deck.castShadow = true;
    this.group.add(deck);
    // posts + railings
    const b = new GeometryBatch();
    const woodDark = this.palette.woodDark;
    for (let x = p.x0 + 3; x < p.x1; x += 7.5) {
      for (const s of [-1, 1]) {
        b.addCylinder(0.22, 0.26, 4.6, woodDark, { pos: [x, -1.4, cz + s * (wid / 2 - 0.5)], segments: 8 });
        b.addBox(0.16, 1.05, 0.16, woodDark, { pos: [x, p.y + 0.55, cz + s * (wid / 2 - 0.55)] });
      }
    }
    for (const s of [-1, 1]) {
      b.addBox(len - 2, 0.1, 0.14, woodDark, { pos: [cx, p.y + 1.05, cz + s * (wid / 2 - 0.55)] });
    }
    // end stop rail
    for (let z = cz - wid / 2 + 1; z <= cz + wid / 2 - 1; z += 2.2) {
      b.addBox(0.14, 1.05, 0.14, woodDark, { pos: [p.x1 - 0.55, p.y + 0.55, z] });
    }
    b.addBox(0.14, 0.12, wid - 1.6, woodDark, { pos: [p.x1 - 0.55, p.y + 1.05, cz] });
    // lamp posts on the pier
    for (const x of [298, 314, 330]) {
      b.addCylinder(0.07, 0.1, 4.2, this.palette.metalDark, { pos: [x, p.y + 2.1, cz + wid / 2 - 1.0], segments: 6 });
      b.addSphere(0.24, this.palette.emissiveWarm, { pos: [x, p.y + 4.2, cz + wid / 2 - 1.0], segments: 8 });
    }
    // crates & barrels on the pier
    const crate = this.palette.wood;
    for (const [x, z, s] of [[296, 15, 1.1], [297.4, 16.2, 0.85], [306, 23.4, 1.0], [323, 14.4, 1.2], [324.3, 15.5, 0.8]]) {
      b.addRoundedBox(s, s, s, 0.06, crate, { pos: [x, p.y + s / 2, z] });
    }
    for (const [x, z] of [[305, 14.2], [320, 23.2], [328, 22.5]]) {
      b.addCylinder(0.42, 0.42, 1.05, new THREE.MeshStandardMaterial({ color: 0x2f6fb5, roughness: 0.55 }), { pos: [x, p.y + 0.52, z], segments: 10 });
    }
    this.group.add(b.build({ castShadow: true, receiveShadow: true, name: 'PierProps' }));
    // glowing ring marker for the mission spot at the pier end (hidden until used)
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.12, 8, 24), new THREE.MeshBasicMaterial({ color: 0xffd447, toneMapped: false }));
    ring.rotation.x = Math.PI / 2;
    ring.position.set(HARBOR_POIS.spawnPier.x, p.y + 0.08, HARBOR_POIS.spawnPier.z);
    ring.visible = false;
    this.group.add(ring);
  }

  /* --------------------------- palms & umbrellas --------------------------- */
  _buildPalmsAndUmbrellas() {
    const p = this.palette;
    const trunkB = new GeometryBatch();
    const leafB = new GeometryBatch();
    const leafGeo = new THREE.ConeGeometry(0.42, 2.9, 4);
    leafGeo.translate(0, 1.45, 0);
    const rng = mulberry32(777);
    for (const [x, z, h] of OUTER_PALMS) {
      // slightly curved trunk: 3 stacked segments
      const lean = rng() * 0.24 - 0.12;
      let py = 0.05;
      let px = x;
      for (let k = 0; k < 3; k++) {
        const hh = h / 3;
        const r0 = 0.24 - k * 0.045;
        trunkB.addCylinder(r0 - 0.03, r0, hh, p.trunkLight, { pos: [px, py + hh / 2, z], rot: [0, 0, lean * 0.5], segments: 7 });
        py += hh;
        px += Math.sin(lean * 0.5) * hh * 0.6;
      }
      const top = py;
      for (let f = 0; f < 7; f++) {
        const a = (f / 7) * TAU + rng() * 0.4;
        const droop = 1.15 + rng() * 0.4;
        leafB.add(leafGeo, f % 2 ? p.leafGreen : p.leafLight, {
          pos: [px, top + 0.1, z],
          rot: [0, a, droop],
          scale: [1, 1 + rng() * 0.25, 1],
        });
      }
    }
    this.group.add(trunkB.build({ castShadow: true, receiveShadow: false, name: 'PalmTrunks' }));
    this.group.add(leafB.build({ castShadow: true, receiveShadow: false, name: 'PalmLeaves' }));

    // beach umbrellas
    const umbB = new GeometryBatch();
    const poleM = p.metalLight;
    // 4.0: share umbrella / towel materials by colour so the batch merges (24 meshes → ~10)
    const umbMats = UMBRELLA_COLORS.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, side: THREE.DoubleSide }));
    const towelMats = UMBRELLA_COLORS.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 }));
    for (const [x, z, ci] of OUTER_UMBRELLAS) {
      const mat = umbMats[ci % UMBRELLA_COLORS.length];
      umbB.addCylinder(0.05, 0.06, 2.5, poleM, { pos: [x, 1.3, z], segments: 6 });
      umbB.add(new THREE.ConeGeometry(1.9, 0.75, 10, 1, true), mat, { pos: [x, 2.55, z] });
      // towel
      umbB.addBox(1.0, 0.03, 1.9, towelMats[(ci + 2) % UMBRELLA_COLORS.length], { pos: [x + 1.4, 0.2, z + 0.5], rot: [0, 0.3, 0] });
    }
    this.group.add(umbB.build({ castShadow: true, receiveShadow: true, name: 'BeachUmbrellas' }));
    // beach volley net near z=150
    const netB = new GeometryBatch();
    for (const s of [-1, 1]) netB.addCylinder(0.07, 0.08, 2.4, p.metalLight, { pos: [292 + s * 4.2, 1.35, 150], segments: 6 });
    netB.addBox(8.4, 0.08, 0.06, p.white, { pos: [292, 2.35, 150] });
    netB.addBox(8.4, 0.85, 0.03, new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, roughness: 0.9 }), { pos: [292, 1.92, 150] });
    this.group.add(netB.build({ castShadow: false, receiveShadow: false, name: 'BeachNet' }));
  }

  /* ------------------------------- misc props ------------------------------- */
  _buildProps() {
    const p = this.palette;
    const b = new GeometryBatch();
    // bollards along the quay edge
    for (let z = OUTER.quay.z0 + 6; z < OUTER.quay.z1; z += 9) {
      if (z > 10 && z < 28) continue; // pier mouth
      b.addCylinder(0.2, 0.26, 0.95, p.metalDark, { pos: [OUTER.quay.x1 - 1.6, 0.62, z], segments: 8 });
    }
    // benches on the boardwalk
    for (let z = 72; z < 236; z += 26) {
      if (z > 176 && z < 226) continue;
      b.addBox(0.55, 0.1, 2.6, p.wood, { pos: [279.6, 0.62, z] });
      b.addBox(0.1, 0.62, 2.6, p.wood, { pos: [279.95, 0.92, z] });
      for (const oz of [-0.9, 0.9]) b.addBox(0.5, 0.5, 0.12, p.metalDark, { pos: [279.6, 0.36, z + oz] });
    }
    // beach shower poles & lifebuoys
    for (const z of [100, 176]) {
      b.addCylinder(0.07, 0.08, 2.6, p.metalLight, { pos: [282.4, 1.4, z], segments: 6 });
      b.add(new THREE.TorusGeometry(0.34, 0.09, 8, 16), new THREE.MeshStandardMaterial({ color: 0xff5a45, roughness: 0.6 }), { pos: [282.4, 1.9, z + 0.18] });
    }
    this.group.add(b.build({ castShadow: true, receiveShadow: true, name: 'OuterProps' }));
  }

  /* ------------------------------- viaduct ------------------------------- */
  _buildViaduct() {
    const b = OUTER.bridge;
    const p = this.palette;
    const std = (color, o = {}) => cachedStd(color, o, { roughness: 0.88, metalness: 0.02 });
    const deckMat = new THREE.MeshStandardMaterial({ map: cloneTex(p.textures.asphaltTex, 2, 26), roughness: 0.95 });
    const sideM = std('#c9ccd1');
    const bGroup = new THREE.Group();
    const W = b.halfW * 2 + 0.4;
    const x = b.x;
    // deck (flat part)
    const zDeckMid = (b.zDeckN + b.zDeckS) / 2;
    const deckLen = b.zDeckS - b.zDeckN;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(W, 0.34, deckLen), deckMat);
    deck.position.set(x, b.deckY - 0.17, zDeckMid);
    deck.receiveShadow = true;
    deck.castShadow = true;
    bGroup.add(deck);
    // side fascia beams
    for (const s of [-1, 1]) {
      const fascia = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.75, deckLen), sideM);
      fascia.position.set(x + s * (W / 2 - 0.1), b.deckY - 0.42, zDeckMid);
      fascia.castShadow = true;
      bGroup.add(fascia);
      // guard rail
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, deckLen), std('#ffd166'));
      rail.position.set(x + s * (b.halfW - 0.25), b.deckY + 0.75, zDeckMid);
      bGroup.add(rail);
      for (let z = b.zDeckN + 2; z < b.zDeckS; z += 6) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.8, 0.1), std('#8f98a3', { metalness: 0.4, roughness: 0.4 }));
        post.position.set(x + s * (b.halfW - 0.25), b.deckY + 0.38, z);
        bGroup.add(post);
      }
    }
    // ramp helper: box rotated around X to follow slope
    const addRamp = (z0, z1, upAtZ0) => {
      const len = Math.abs(z1 - z0);
      const dz = z1 - z0;
      const dy = b.deckY - 0.02;
      const slope = Math.atan2(dy, Math.abs(dz));
      const geoLen = Math.hypot(len, dy);
      const ramp = new THREE.Mesh(new THREE.BoxGeometry(W, 0.32, geoLen), deckMat);
      ramp.position.set(x, (b.deckY + 0.02) / 2 - 0.16, (z0 + z1) / 2);
      // z0 is always the low (ground) end
      ramp.rotation.x = upAtZ0 ? -slope : slope;
      ramp.receiveShadow = true;
      ramp.castShadow = true;
      bGroup.add(ramp);
      for (const s of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, geoLen), std('#ffd166'));
        rail.position.set(x + s * (b.halfW - 0.25), (b.deckY + 0.02) / 2 + 0.6, (z0 + z1) / 2);
        rail.rotation.x = ramp.rotation.x;
        bGroup.add(rail);
        const fas = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.62, geoLen), sideM);
        fas.position.set(x + s * (W / 2 - 0.1), (b.deckY + 0.02) / 2 - 0.35, (z0 + z1) / 2);
        fas.rotation.x = ramp.rotation.x;
        bGroup.add(fas);
      }
    };
    // north ramp rises from z=b.zRampN (low) to z=b.zDeckN (high); arr with z0=low end
    addRamp(b.zRampN, b.zDeckN, false);
    addRamp(b.zDeckS, b.zRampS, true);
    // centre dashes on the deck
    const dashB = new GeometryBatch();
    for (let z = b.zDeckN + 3; z < b.zDeckS - 2; z += 6.5) dashB.addBox(0.2, 0.02, 2.4, p.paint, { pos: [x, b.deckY + 0.015, z] });
    for (const s of [-1, 1]) dashB.addBox(0.14, 0.02, deckLen - 2, p.paintWarm, { pos: [x + s * (b.halfW - 0.55), b.deckY + 0.015, zDeckMid] });
    bGroup.add(dashB.build({ castShadow: false, receiveShadow: false, name: 'ViaductPaint' }));
    // pillars (skip the spans over the crossing roads at z = -60, 0, 60, 120)
    const pierM = std('#b9bdc4');
    const pillarB = new GeometryBatch();
    for (const pz of [-46, -30, -15, 16, 30, 45, 75, 90, 108, -50]) {
      if (Math.abs(pz - 0) < 7 || Math.abs(pz - 60) < 7 || Math.abs(pz - (-60)) < 7) continue;
      const ground = 0.02;
      // local deck height (ramps included)
      let topY = b.deckY - 0.4;
      if (pz < b.zDeckN) topY = 0.02 + ((pz - b.zRampN) / (b.zDeckN - b.zRampN)) * (b.deckY - 0.02) - 0.4;
      else if (pz > b.zDeckS) topY = b.deckY - ((pz - b.zDeckS) / (b.zRampS - b.zDeckS)) * (b.deckY - 0.02) - 0.4;
      const h = Math.max(1, topY - ground);
      for (const sx of [-3.6, 3.6]) {
        pillarB.addCylinder(0.42, 0.5, h, pierM, { pos: [x + sx, ground + h / 2, pz], segments: 10 });
      }
      pillarB.addBox(8.6, 0.55, 1.5, pierM, { pos: [x, topY - 0.25, pz] });
    }
    // ramp entry pillars
    for (const pz of [b.zRampN + 6, b.zRampS - 6]) {
      const topY = 0.9;
      for (const sx of [-3.6, 3.6]) pillarB.addCylinder(0.36, 0.42, 1.2, pierM, { pos: [x + sx, 0.5, pz], segments: 8 });
    }
    bGroup.add(pillarB.build({ castShadow: true, receiveShadow: false, name: 'ViaductPiers' }));
    // street lights along the deck edge
    const lampB = new GeometryBatch();
    const glowB = new GeometryBatch();
    for (const pz of [-30, -12, 6, 24, 42, 78, 90]) {
      for (const s of [-1, 1]) {
        if ((pz + s) % 2 === 0) continue;
        lampB.addCylinder(0.07, 0.09, 4.6, p.metalDark, { pos: [x + s * (b.halfW - 0.3), b.deckY + 2.3, pz], segments: 6 });
        lampB.addBox(0.42, 0.08, 0.95, p.metalDark, { pos: [x + s * (b.halfW - 0.65), b.deckY + 4.6, pz] });
        glowB.addSphere(0.2, p.emissiveWarm, { pos: [x + s * (b.halfW - 0.95), b.deckY + 4.5, pz], segments: 8, scale: [1, 0.55, 1] });
      }
    }
    bGroup.add(lampB.build({ castShadow: false, receiveShadow: false, name: 'ViaductLamps' }));
    bGroup.add(glowB.build({ castShadow: false, receiveShadow: false, name: 'ViaductLampGlows' }));
    // yellow clearance bar at each underpass + "高架桥" sign on the deck edge
    const barM = new THREE.MeshStandardMaterial({ color: 0xffc93c, roughness: 0.6 });
    for (const cz of [0, 60]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(W - 0.6, 0.22, 0.3), barM);
      bar.position.set(x, 4.75, cz + 0.0001 + 0);
      bGroup.add(bar);
    }
    this.group.add(bGroup);
    const tex = makeRoundedSignTexture({ text: '海港高架', sub: 'HARBOR VIADUCT', bg: '#1d6fb8', fg: '#ffffff', border: '#ffffff', w: 512, h: 128 });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 1.35), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, transparent: true, alphaTest: 0.05, side: THREE.DoubleSide }));
    sign.position.set(x - b.halfW - 0.4, b.deckY + 3.4, b.zDeckN + 14);
    sign.rotation.y = -Math.PI / 2;
    this.group.add(sign);
    for (const sz of [-2.4, 2.4]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.6, 0.14), p.metalDark);
      post.position.set(x - b.halfW - 0.2, b.deckY + 1.6, b.zDeckN + 14);
      post.position.z = b.zDeckN + 14 + sz;
      this.group.add(post);
    }
  }

  /* ------------------------------- tunnel ------------------------------- */
  _buildTunnel() {
    const T = OUTER.tunnel;
    const cx = (T.x0 + T.x1) / 2;
    const cz = (T.z0 + T.z1) / 2;
    const len = T.z1 - T.z0;
    const rockA = new THREE.MeshStandardMaterial({ color: 0x9c9388, roughness: 1, flatShading: true });
    const rockB = new THREE.MeshStandardMaterial({ color: 0x87807a, roughness: 1, flatShading: true });
    const rockC = new THREE.MeshStandardMaterial({ color: 0xb0a695, roughness: 1, flatShading: true });
    const grassM = new THREE.MeshStandardMaterial({ color: 0x6fae58, roughness: 1, flatShading: true });
    const hill = new THREE.Group();
    const ico = new THREE.IcosahedronGeometry(1, 1);
    const lumps = [
      [253, 3.5, 201, 13, 9.5, 17, rockA], [260, 6.5, 198, 8, 6.5, 11, rockB],
      [249, 1.2, 207, 7, 4.5, 8, rockC], [292.5, 3.2, 201, 8.5, 7.2, 16.5, rockA],
      [296, 1.4, 194, 4.6, 3.8, 6, rockB], [276, 11.8, 201, 34, 4.4, 19, rockB],
      [268, 12.2, 192, 12, 3.8, 9, rockA], [285, 12.0, 210, 12, 3.8, 9, rockA],
      [252, 11.2, 200, 10, 2.8, 12, grassM], [289, 10.2, 203, 7, 2.2, 10, grassM],
    ];
    for (const [x, y, z, sx, sy, sz, mat] of lumps) {
      const m = new THREE.Mesh(ico, mat);
      m.position.set(x, y, z);
      m.scale.set(sx, sy, sz);
      m.castShadow = true;
      m.receiveShadow = true;
      hill.add(m);
    }
    this.group.add(hill);

    // tunnel bore (portal frames + dark interior shell)
    const portalM = new THREE.MeshStandardMaterial({ color: 0xcfcac0, roughness: 0.9 });
    const innerM = new THREE.MeshStandardMaterial({ color: 0x2a2f38, roughness: 0.95, side: THREE.BackSide });
    const b = new GeometryBatch();
    for (const z of [T.z0, T.z1]) {
      b.addBox(13.4, 2.0, 1.4, portalM, { pos: [cx, 6.05, z] });
      b.addBox(1.5, 5.6, 1.4, portalM, { pos: [T.x0 - 0.15, 2.85, z] });
      b.addBox(1.5, 5.6, 1.4, portalM, { pos: [T.x1 + 0.15, 2.85, z] });
      // striped warning band
      b.addBox(10.8, 0.3, 1.44, this.palette.paintWarm, { pos: [cx, 5.25, z] });
    }
    this.group.add(b.build({ castShadow: false, receiveShadow: false, name: 'TunnelPortals' }));
    // interior shell (inward-facing box)
    const shell = new THREE.Mesh(new THREE.BoxGeometry(T.x1 - T.x0 + 0.4, 5.6, len + 0.4), innerM);
    shell.position.set(cx, 2.8, cz);
    this.group.add(shell);
    // ceiling lights
    const lights = new GeometryBatch();
    const warmM = new THREE.MeshStandardMaterial({ color: 0xfff0c0, emissive: 0xffc861, emissiveIntensity: 1.8, roughness: 0.4 });
    for (let z = T.z0 + 4; z <= T.z1 - 3; z += 7) {
      lights.addBox(3.6, 0.1, 0.5, warmM, { pos: [cx, 5.35, z] });
    }
    this.group.add(lights.build({ castShadow: false, receiveShadow: false, name: 'TunnelLights' }));
    this.tunnelLightMat = warmM;
  }

  /** Called by SkySystem each frame with lighting/weather colours. */
  setEnvironment({ skyTop, skyHorizon, sunDir, sunColor, sunI = 1, storm = 0, fogColor, fogNear = 118, fogFar = 330, daylight = 1, rain = 0 }) {
    const u = this.waterUniforms;
    if (skyTop) u.uSkyTop.value.copy(skyTop);
    if (skyHorizon) u.uSkyHorizon.value.copy(skyHorizon);
    if (sunDir) u.uSunDir.value.copy(sunDir);
    if (sunColor) u.uSunColor.value.copy(sunColor);
    u.uSunI.value = sunI;
    u.uStorm.value = storm;
    if (fogColor) u.uFogColor.value.copy(fogColor);
    u.uFogNear.value = fogNear;
    u.uFogFar.value = fogFar;
    this._daylight = daylight;
    this._night = 1 - Math.min(1, Math.max(0, (daylight - 0.25) / 0.45));
    u.uNight.value = this._night;
    u.uRain.value = rain;
  }

  update(dt, elapsed) {
    const t = (this.time += dt);
    this.waterUniforms.uTime.value = t;
    // bobbing boats
    for (const b of this.boats) {
      const u = b.userData;
      b.position.y = u.baseY + Math.sin(t * 1.1 + u.phase) * 0.12;
      b.rotation.z = Math.sin(t * 0.9 + u.phase) * 0.07;
      b.rotation.x = Math.cos(t * 0.7 + u.phase) * 0.045;
    }
    // lighthouse beam sweeps at night
    if (this.beam) {
      const night = this._night || 0;
      this.beam.mat.opacity = night * 0.22;
      this.beam.pivot.rotation.y = t * 0.55;
    }
  }
}

function cloneTex(tex, rx, ry) {
  const t = tex.clone();
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.needsUpdate = true;
  return t;
}

let _plankTex = null;
function makePlankTexture() {
  if (_plankTex) return _plankTex;
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  const rng = mulberry32(9901);
  g.fillStyle = '#b9834f';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 8; i++) {
    const y = i * 16;
    const shade = 186 + Math.floor(rng() * 22);
    g.fillStyle = `rgb(${shade + 16},${shade - 26},${shade - 74})`;
    g.fillRect(0, y, 128, 15);
    // bevel highlight along the top edge + deep groove between planks
    g.fillStyle = 'rgba(255,232,190,0.22)';
    g.fillRect(0, y, 128, 1.2);
    g.fillStyle = 'rgba(60,32,14,0.45)';
    g.fillRect(0, y + 15, 128, 1.4);
    // wood grain streaks
    for (let k = 0; k < 5; k++) {
      g.fillStyle = k % 2 ? 'rgba(96,58,26,0.20)' : 'rgba(255,226,180,0.14)';
      const gy = y + 2.5 + rng() * 10;
      g.fillRect(rng() * 60, gy, 30 + rng() * 60, 0.9);
    }
    // butt joints between plank ends
    g.fillStyle = 'rgba(70,40,18,0.34)';
    for (let k = 0; k < 3; k++) {
      const x = ((i * 37 + k * 53) % 118) + 4;
      g.fillRect(x, y, 1.4, 15);
      // nail heads beside the joints
      g.fillStyle = 'rgba(40,32,28,0.55)';
      g.fillRect(x + 2.5, y + 4, 1.4, 1.4);
      g.fillRect(x + 2.5, y + 10, 1.4, 1.4);
      g.fillStyle = 'rgba(70,40,18,0.34)';
    }
    // occasional knot
    if (rng() > 0.68) {
      const kx = 14 + rng() * 100, ky = y + 5 + rng() * 5;
      g.fillStyle = 'rgba(92,54,24,0.5)';
      g.beginPath(); g.ellipse(kx, ky, 2.6, 1.6, 0.3, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(120,74,36,0.65)';
      g.beginPath(); g.ellipse(kx, ky, 1.2, 0.7, 0.3, 0, Math.PI * 2); g.fill();
    }
  }
  // soft weathering streaks
  for (let i = 0; i < 10; i++) {
    g.fillStyle = rng() > 0.5 ? 'rgba(255,235,200,0.06)' : 'rgba(60,36,18,0.08)';
    g.fillRect(rng() * 128, 0, 2 + rng() * 5, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  _plankTex = tex;
  return tex;
}

let _containerTex = null;
function getContainerTexture() {
  if (!_containerTex) _containerTex = makeContainerTexture();
  return _containerTex;
}
