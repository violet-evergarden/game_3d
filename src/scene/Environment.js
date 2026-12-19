import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GeometryBatch } from '../utils/three.js';
import { SUN_DIRECTION } from './Lighting.js';
import { makeGrassTexture } from './textures.js';
import { mulberry32, TAU } from '../utils/math.js';
import { QUALITY_PRESETS } from './SceneManager.js';

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

/**
 * Sky dome, drifting low-poly clouds, distant pastel hills, base ground and a
 * few seagulls circling above the roundabout.
 */
export class Environment {
  constructor(scene, { quality = 'high' } = {}) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'Environment';
    scene.add(this.group);
    this.time = 0;
    this.quality = quality;
    this.preset = QUALITY_PRESETS[quality] || QUALITY_PRESETS.high;

    this._buildSky();
    this._buildGround();
    this._buildHills();
    this._buildClouds(13);
    this.clouds.forEach((c, i) => { c.userData.tierHidden = i >= (this.preset.clouds ?? 9); });
    this._buildCloudShadows();
    this._buildGulls();
    this._buildAirplane();
  }

  applyQuality(quality) {
    this.quality = quality;
    this.preset = QUALITY_PRESETS[quality] || QUALITY_PRESETS.high;
    if (this.cloudShadows) this.cloudShadows.visible = this.preset.cloudShadows;
    // toggle extra cloud groups for the tier (cheap, no rebuild)
    this.clouds.forEach((c, i) => { c.userData.tierHidden = i >= this.preset.clouds; });
  }

  _buildSky() {
    const uniforms = {
      topColor: { value: new THREE.Color(0x2f93e6) },
      midColor: { value: new THREE.Color(0x7ecbff) },
      horizonColor: { value: new THREE.Color(0xdff4ff) },
      bottomColor: { value: new THREE.Color(0xc8e8f2) },
      sunColor: { value: new THREE.Color(0xfff4d2) },
      sunDir: { value: SUN_DIRECTION.clone() },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vDir = normalize(position);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 horizonColor;
        uniform vec3 bottomColor;
        uniform vec3 sunColor;
        uniform vec3 sunDir;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float h = d.y;
          vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.22, h));
          col = mix(col, topColor, smoothstep(0.18, 0.72, h));
          col = mix(col, bottomColor, smoothstep(0.0, -0.28, h));
          float sd = max(dot(d, sunDir), 0.0);
          float disc = smoothstep(0.9975, 0.9990, sd);
          float glow = pow(sd, 14.0) * 0.28 + pow(sd, 3.0) * 0.10;
          col += sunColor * (disc * 1.1 + glow);
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1900, 32, 20), mat);
    dome.name = 'SkyDome';
    dome.renderOrder = -10;
    dome.frustumCulled = false;
    this.group.add(dome);
    this.skyDome = dome;
  }

  _buildGround() {
    const grass = makeGrassTexture();
    grass.repeat.set(60, 60);
    const mat = new THREE.MeshStandardMaterial({
      map: grass,
      color: 0xd9f0c2,
      roughness: 1,
      metalness: 0,
    });
    const geo = new THREE.CircleGeometry(545, 72);
    geo.rotateX(-Math.PI / 2);
    const ground = new THREE.Mesh(geo, mat);
    ground.position.y = -0.08;
    ground.receiveShadow = true;
    ground.name = 'BaseGround';
    this.group.add(ground);

    // Tidier mown lawn between the city blocks and the ring boulevard.
    const outerGrass = new THREE.Mesh(
      new THREE.RingGeometry(116.5, 159.2, 128, 1),
      new THREE.MeshStandardMaterial({ color: 0x8fce6c, roughness: 1 }),
    );
    outerGrass.rotation.x = -Math.PI / 2;
    outerGrass.position.y = -0.05;
    outerGrass.receiveShadow = true;
    this.group.add(outerGrass);
  }

  _buildHills() {
    const rng = mulberry32(404);
    const batch = new GeometryBatch();
    const dome = new THREE.SphereGeometry(1, 10, 5, 0, TAU, 0, Math.PI / 2);
    const mats = [
      new THREE.MeshStandardMaterial({ color: 0x6fae9e, roughness: 1, flatShading: true }),
      new THREE.MeshStandardMaterial({ color: 0x5f9d95, roughness: 1, flatShading: true }),
      new THREE.MeshStandardMaterial({ color: 0x7db8a8, roughness: 1, flatShading: true }),
      new THREE.MeshStandardMaterial({ color: 0x69aaa6, roughness: 1, flatShading: true }),
    ];
    // Gentle rolling hills on the far horizon
    const count = 20;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + rng() * 0.14;
      const r = 520 + rng() * 130;
      const rx = 70 + rng() * 60;
      const ry = 18 + rng() * 20;
      const rz = 52 + rng() * 44;
      batch.add(dome, mats[i % mats.length], {
        pos: [Math.cos(a) * r, -2.5, -Math.sin(a) * r],
        rot: [0, -a + rng() * 0.8, 0],
        scale: [rx, ry, rz],
      });
    }
    // Taller mountain range ringing the map (low-poly peaks with snow caps)
    const rockMats = [
      new THREE.MeshStandardMaterial({ color: 0x8a9aa8, roughness: 1, flatShading: true }),
      new THREE.MeshStandardMaterial({ color: 0x7d8d9e, roughness: 1, flatShading: true }),
      new THREE.MeshStandardMaterial({ color: 0x95a3ae, roughness: 1, flatShading: true }),
      new THREE.MeshStandardMaterial({ color: 0x848f8d, roughness: 1, flatShading: true }),
    ];
    const snowMats = [
      new THREE.MeshStandardMaterial({ color: 0xf6fbff, roughness: 0.95, flatShading: true }),
      new THREE.MeshStandardMaterial({ color: 0xe9f3fb, roughness: 0.95, flatShading: true }),
    ];
    const peakGeo = new THREE.ConeGeometry(1, 1, 7, 2);
    peakGeo.translate(0, 0.5, 0);
    const peaks = 26;
    for (let i = 0; i < peaks; i++) {
      const a = (i / peaks) * TAU + rng() * 0.18 + 0.08;
      const r = 640 + rng() * 170;
      const h = 95 + rng() * 95;
      const rad = 88 + rng() * 78;
      const px = Math.cos(a) * r;
      const pz = -Math.sin(a) * r;
      batch.add(peakGeo, rockMats[i % rockMats.length], {
        pos: [px, -4, pz],
        rot: [0, rng() * TAU, 0],
        scale: [rad, h, rad * (0.8 + rng() * 0.35)],
      });
      // snow cap
      batch.add(peakGeo, snowMats[i % snowMats.length], {
        pos: [px, -4 + h * 0.68, pz],
        rot: [0, rng() * TAU, 0],
        scale: [rad * 0.34, h * 0.34, rad * 0.34 * (0.8 + rng() * 0.2)],
      });
      if (i % 3 === 0) {
        const a2 = a + 0.09;
        const r2 = r + 95;
        const h2 = 70 + rng() * 70;
        batch.add(peakGeo, rockMats[(i + 1) % rockMats.length], {
          pos: [Math.cos(a2) * r2, -4, -Math.sin(a2) * r2],
          rot: [0, rng() * TAU, 0],
          scale: [rad * 0.72, h2, rad * 0.7],
        });
      }
    }
    const hills = batch.build({ castShadow: false, receiveShadow: false, name: 'DistantHills' });
    this.group.add(hills);
  }

  _buildClouds(count = 9) {
    this.clouds = [];
    const rng = mulberry32(808);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 1,
      metalness: 0,
      flatShading: true,
      transparent: true,
      opacity: 0.94,
      fog: false,
    });
    this.cloudMaterial = mat;
    const sphere = new THREE.SphereGeometry(1, 9, 6);
    for (let i = 0; i < count; i++) {
      const batch = new GeometryBatch();
      const puffs = 4 + Math.floor(rng() * 3);
      for (let p = 0; p < puffs; p++) {
        const px = (p - (puffs - 1) / 2) * 4.2 + (rng() - 0.5) * 1.8;
        const py = (rng() - 0.5) * 1.6 + (p === Math.floor(puffs / 2) ? 1.4 : 0);
        const pz = (rng() - 0.5) * 3.2;
        const s = 2.8 + rng() * 2.4 + (p === Math.floor(puffs / 2) ? 1.4 : 0);
        batch.add(sphere, mat, {
          pos: [px, py, pz],
          scale: [s * 1.25, s * 0.72, s],
          rot: [rng() * 0.4, rng() * TAU, rng() * 0.3],
        });
      }
      const cloud = batch.build({ castShadow: false, receiveShadow: false, name: 'Cloud' });
      const angle = (i / count) * TAU + rng() * 0.5;
      const radius = 70 + rng() * 170;
      const y = 40 + rng() * 24;
      cloud.position.set(Math.cos(angle) * radius, y, -Math.sin(angle) * radius);
      cloud.userData = {
        speed: 0.55 + rng() * 0.65,
        bob: rng() * TAU,
        baseY: y,
      };
      cloud.rotation.y = rng() * 0.8 - 0.4;
      this.group.add(cloud);
      this.clouds.push(cloud);
    }
  }

  /** Soft moving cloud shadows on the ground (1 InstancedMesh, 1 draw call). */
  _buildCloudShadows() {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    grd.addColorStop(0, 'rgba(10,22,40,0.62)');
    grd.addColorStop(0.45, 'rgba(10,22,40,0.42)');
    grd.addColorStop(0.8, 'rgba(10,22,40,0.12)');
    grd.addColorStop(1, 'rgba(10,22,40,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
    // a few lobes so the blob reads as a cloud rather than a circle
    const lobe = (x, y, r) => {
      const lg = g.createRadialGradient(x, y, 2, x, y, r);
      lg.addColorStop(0, 'rgba(10,22,40,0.34)');
      lg.addColorStop(1, 'rgba(10,22,40,0)');
      g.fillStyle = lg;
      g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    };
    const rng = mulberry32(5151);
    for (let i = 0; i < 6; i++) lobe(18 + rng() * 92, 18 + rng() * 92, 20 + rng() * 22);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.shadowTex = tex;
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      map: tex, transparent: true, opacity: 0, depthWrite: false, color: 0x0a1628,
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, fog: false,
    });
    this.cloudShadowMat = mat;
    const n = Math.max(1, this.clouds.length);
    this.cloudShadows = new THREE.InstancedMesh(geo, mat, n);
    this.cloudShadows.frustumCulled = false;
    this.cloudShadows.renderOrder = 3;
    this.cloudShadows.name = 'CloudShadows';
    this.cloudShadows.visible = Boolean(this.preset.cloudShadows);
    const dummy = new THREE.Object3D();
    const r2 = mulberry32(7272);
    for (let i = 0; i < n; i++) {
      const cloud = this.clouds[i % this.clouds.length];
      dummy.position.set(0, 0.27, 0);
      dummy.rotation.set(0, r2() * TAU, 0);
      const w = 34 + r2() * 34;
      dummy.scale.set(w, 1, w * (0.62 + r2() * 0.3));
      dummy.updateMatrix();
      this.cloudShadows.setMatrixAt(i, dummy.matrix);
      this.cloudShadows.userData = this.cloudShadows.userData || {};
      cloud.userData.shadowRot = dummy.rotation.y;
      cloud.userData.shadowW = w;
      cloud.userData.shadowD = w * (0.62 + r2() * 0.2);
    }
    this.cloudShadows.instanceMatrix.needsUpdate = true;
    this.group.add(this.cloudShadows);
    this._csDummy = new THREE.Object3D();
  }

  _buildGulls() {
    this.gulls = [];
    const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });
    const bodyGeo = new THREE.SphereGeometry(0.14, 8, 6);
    bodyGeo.scale(0.8, 0.8, 2.1);
    // One merged wing shape (inner wing + grey tip as a single geometry)
    const wingGeo = new THREE.BufferGeometry();
    const wingMain = new THREE.BoxGeometry(0.95, 0.035, 0.32).translate(0.475, 0, 0);
    const wingTip = new THREE.BoxGeometry(0.3, 0.03, 0.22).translate(1.08, 0, 0);
    const mergedWing = mergeGeometries([wingMain.toNonIndexed(), wingTip.toNonIndexed()], false);
    wingGeo.copy(mergedWing);
    for (let i = 0; i < 4; i++) {
      const gull = new THREE.Group();
      const body = new THREE.Mesh(bodyGeo, white);
      gull.add(body);
      const wingL = new THREE.Group();
      const wl = new THREE.Mesh(wingGeo, white);
      wingL.add(wl);
      wingL.position.set(0.06, 0.04, 0.04);
      const wingR = new THREE.Group();
      const wr = new THREE.Mesh(wingGeo, white);
      wingR.add(wr);
      wingR.position.set(-0.06, 0.04, 0.04);
      wingR.rotation.y = Math.PI;
      gull.add(wingL, wingR);
      gull.scale.setScalar(0.85 + (i % 2) * 0.2);
      gull.userData = {
        radius: 46 + i * 17,
        height: 30 + i * 4.5,
        speed: 0.085 + i * 0.015,
        phase: i * 1.6,
        flap: 5.2 + i * 0.5,
      };
      this.group.add(gull);
      this.gulls.push({ group: gull, wingL, wingR });
    }
  }

  /** A chunky low-poly airliner lazily circling above the bay with blinking nav lights. */
  _buildAirplane() {
    const g = new THREE.Group();
    const white = new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.55, metalness: 0.15 });
    const blue = new THREE.MeshStandardMaterial({ color: 0x2f6fd0, roughness: 0.5, metalness: 0.2 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x2a3340, roughness: 0.6 });
    // Fuselage (along z, nose toward -z)
    const body = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.35, 17, 12, 1), white);
    body.rotation.x = Math.PI / 2;
    g.add(body);
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(1.57, 1.42, 12, 12, 1, true), blue);
    stripe.rotation.x = Math.PI / 2;
    stripe.scale.set(1.002, 1, 0.34);
    stripe.position.set(0, -0.25, 0.4);
    g.add(stripe);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(1.5, 12, 8), white);
    nose.scale.set(1, 0.92, 1.7);
    nose.position.z = -8.4;
    g.add(nose);
    const tailCone = new THREE.Mesh(new THREE.ConeGeometry(1.35, 5, 10), white);
    tailCone.rotation.x = Math.PI / 2;
    tailCone.scale.set(1, 0.85, 1);
    tailCone.position.z = 10.8;
    g.add(tailCone);
    // Wings + tailplane + fins
    const wing = new THREE.Mesh(new THREE.BoxGeometry(30, 0.32, 4.6), white);
    wing.position.set(0, -0.35, -0.6);
    g.add(wing);
    const wingTipL = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.36, 3.0), blue);
    wingTipL.position.set(14.6, -0.25, -0.2); wingTipL.rotation.y = -0.22;
    const wingTipR = wingTipL.clone(); wingTipR.position.x = -14.6; wingTipR.rotation.y = 0.22;
    g.add(wingTipL, wingTipR);
    const tailplane = new THREE.Mesh(new THREE.BoxGeometry(11, 0.26, 2.6), white);
    tailplane.position.set(0, 0.25, 10.0);
    g.add(tailplane);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.34, 5.6, 3.4), blue);
    fin.position.set(0, 3.0, 9.6); fin.rotation.x = -0.28;
    g.add(fin);
    for (const sx of [-5.2, 5.2]) {
      const eng = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.7, 3.6, 10), dark);
      eng.rotation.x = Math.PI / 2; eng.position.set(sx, -0.95, 1.2);
      g.add(eng);
      const cowl = new THREE.Mesh(new THREE.CylinderGeometry(0.98, 0.98, 0.5, 10), white);
      cowl.rotation.x = Math.PI / 2; cowl.position.set(sx, -0.95, -0.45);
      g.add(cowl);
    }
    // Cockpit glass + lit cabin windows (HDR so they catch bloom at night)
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.55, 1.2), new THREE.MeshStandardMaterial({ color: 0x1b2a3c, roughness: 0.15, metalness: 0.6 }));
    glass.position.set(0, 0.85, -7.8); glass.rotation.x = 0.25;
    g.add(glass);
    const navL = new THREE.Mesh(new THREE.SphereGeometry(0.32, 6, 5), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff2a2a).multiplyScalar(3.2) }));
    navL.position.set(-15.2, -0.2, 0.2);
    const navR = new THREE.Mesh(new THREE.SphereGeometry(0.32, 6, 5), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x2aff6a).multiplyScalar(3.2) }));
    navR.position.set(15.2, -0.2, 0.2);
    const strobeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffffff).multiplyScalar(3.6) });
    const strobT = new THREE.Mesh(new THREE.SphereGeometry(0.3, 6, 5), strobeMat);
    strobT.position.set(0, 5.8, 10.4); // tail fin top
    const strobeB = new THREE.Mesh(new THREE.SphereGeometry(0.3, 6, 5), strobeMat);
    strobeB.position.set(0, -1.5, 0.5); // belly beacon
    g.add(navL, navR, strobT, strobeB);
    g.traverse((o) => { o.castShadow = false; o.receiveShadow = false; });
    g.scale.setScalar(1.15);
    this.airplane = { group: g, navL, navR, strobT, strobB: strobeB };
    this.group.add(g);
  }

  update(dt, elapsed, overheadBlend = 0, sky = null) {
    // Airliner: wide lazy orbit high above the city & bay, gentle bank into the turn.
    if (this.airplane) {
      const air = this.airplane;
      const a = this.time * 0.052 + 0.9;
      const R = 300;
      const x = Math.cos(a) * R + 60;
      const z = -Math.sin(a) * R + 70;
      air.group.position.set(x, 96 + Math.sin(this.time * 0.21) * 3.2, z);
      // heading: tangent of the circle (dx, dz) = (-sin a, -cos a) → yaw so that forward (sin yaw, cos yaw) = tangent
      air.group.rotation.set(Math.sin(this.time * 0.21 + 1) * 0.035, Math.atan2(-Math.sin(a), -Math.cos(a)), 0.16, 'YXZ');
      const blink = (Math.sin(this.time * 5.2) > 0.55) ? 1 : 0.12;
      air.strobT.visible = blink > 0.5;
      air.strobB.visible = !air.strobT.visible;
      air.strobT.scale.setScalar(0.8 + 0.5 * (Math.sin(this.time * 5.2) * 0.5 + 0.5));
    }

    this.time += dt;
    const t = this.time;

    // Clouds drift between the camera and the map in overhead view: fade them out.
    const cloudVis = Math.max(0, 1 - overheadBlend * 1.3);
    const cloudOp = 0.94 * cloudVis;
    if (Math.abs(cloudOp - this.cloudMaterial.opacity) > 0.01) {
      this.cloudMaterial.opacity = cloudOp;
      this.cloudMaterial.visible = cloudOp > 0.02;
    }

    // Drifting clouds (wind-scaled) + matching ground shadows
    const wind = sky?.wind ?? 0.6;
    const windK = 0.65 + wind * 0.55;
    const sunD = sky?.out?.sunDir;
    const dayK = sky?.daylight ?? 1;
    const cloudiness = sky?.cloud ?? 0.2;
    const shadowStrength = clamp01(dayK * 1.15) * clamp01((0.62 - cloudiness) / 0.42) * clamp01((sunD ? sunD.y : 1) * 1.3) * (1 - overheadBlend * 0.75);
    if (this.cloudShadowMat) this.cloudShadowMat.opacity = 0.34 * shadowStrength;
    if (this.cloudShadows) this.cloudShadows.visible = Boolean(this.preset.cloudShadows) && shadowStrength > 0.02;
    const sd = this._csDummy;
    for (let i = 0; i < this.clouds.length; i++) {
      const cloud = this.clouds[i];
      const u = cloud.userData;
      u.speedCur = (u.speedCur ?? u.speed) + ((u.speed * windK) - (u.speedCur ?? u.speed)) * Math.min(1, dt * 1.5);
      cloud.position.x += u.speedCur * dt;
      if (cloud.position.x > 300) cloud.position.x = -300;
      cloud.position.y = u.baseY + Math.sin(t * 0.25 + u.bob) * 0.8;
      cloud.visible = !u.tierHidden && (!sky || cloudiness < 0.98 || i < 3);
      if (this.cloudShadows && this.preset.cloudShadows) {
        // project the cloud onto the ground along the sun direction
        const k = sunD ? Math.min(0.55, cloud.position.y / Math.max(14, sunD.y * 95)) : 0.3;
        sd.position.set(
          cloud.position.x - (sunD ? sunD.x : 0.3) * k * 40,
          0.27,
          cloud.position.z - (sunD ? sunD.z : 0.25) * k * 40,
        );
        sd.rotation.set(0, u.shadowRot || 0, 0);
        sd.scale.set(u.shadowW || 40, 1, u.shadowD || 28);
        sd.updateMatrix();
        this.cloudShadows.setMatrixAt(i, sd.matrix);
      }
    }
    if (this.cloudShadows && this.cloudShadows.visible) this.cloudShadows.instanceMatrix.needsUpdate = true;

    // Seagulls lazily circling above the city.
    for (const { group, wingL, wingR } of this.gulls) {
      const u = group.userData;
      const a = t * u.speed + u.phase;
      group.position.set(Math.cos(a) * u.radius, u.height + Math.sin(t * 0.6 + u.phase) * 1.2, -Math.sin(a) * u.radius);
      // Face along tangent
      group.rotation.set(0, a + Math.PI, Math.sin(t * 0.3 + u.phase) * 0.18);
      const flap = Math.sin(t * u.flap + u.phase);
      wingL.rotation.z = 0.25 + flap * 0.55;
      // wingR is rotated PI around Y, so positive z-rotation flaps it downward; negate.
      wingR.rotation.z = 0.25 + flap * 0.55;
    }
  }
}
