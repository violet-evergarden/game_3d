import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GeometryBatch } from '../utils/three.js';
import { SUN_DIRECTION } from './Lighting.js';
import { makeGrassTexture } from './textures.js';
import { mulberry32, TAU } from '../utils/math.js';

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

    this._buildSky();
    this._buildGround();
    this._buildHills();
    this._buildClouds(quality);
    this._buildGulls();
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
      toneMapped: false,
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
    grass.repeat.set(110, 110);
    const mat = new THREE.MeshStandardMaterial({
      map: grass,
      color: 0xd9f0c2,
      roughness: 1,
      metalness: 0,
    });
    const geo = new THREE.CircleGeometry(1100, 72);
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
    const mats = [
      new THREE.MeshStandardMaterial({ color: 0x8ecfb6, roughness: 1, flatShading: true }),
      new THREE.MeshStandardMaterial({ color: 0x7cc3ae, roughness: 1, flatShading: true }),
      new THREE.MeshStandardMaterial({ color: 0xa2d9bf, roughness: 1, flatShading: true }),
      new THREE.MeshStandardMaterial({ color: 0x88c8bb, roughness: 1, flatShading: true }),
    ];
    const batch = new GeometryBatch();
    const dome = new THREE.SphereGeometry(1, 10, 5, 0, TAU, 0, Math.PI / 2);
    const count = 24;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + rng() * 0.14;
      const r = 470 + rng() * 130;
      const rx = 70 + rng() * 60;
      const ry = 18 + rng() * 22;
      const rz = 52 + rng() * 44;
      batch.add(dome, mats[i % mats.length], {
        pos: [Math.cos(a) * r, -2.5, -Math.sin(a) * r],
        rot: [0, -a + rng() * 0.8, 0],
        scale: [rx, ry, rz],
      });
      if (i % 3 === 0) {
        const a2 = a + 0.1;
        const r2 = r + 55;
        batch.add(dome, mats[(i + 1) % mats.length], {
          pos: [Math.cos(a2) * r2, -2.5, -Math.sin(a2) * r2],
          rot: [0, -a2 + rng(), 0],
          scale: [rx * 0.8, ry * 1.25, rz * 0.8],
        });
      }
    }
    const hills = batch.build({ castShadow: false, receiveShadow: false, name: 'DistantHills' });
    this.group.add(hills);
  }

  _buildClouds(quality) {
    this.clouds = [];
    const count = quality === 'low' ? 6 : 9;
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

  update(dt, elapsed, overheadBlend = 0) {
    this.time += dt;
    const t = this.time;

    // Clouds drift between the camera and the map in overhead view: fade them out.
    const cloudVis = Math.max(0, 1 - overheadBlend * 1.3);
    const cloudOp = 0.94 * cloudVis;
    if (Math.abs(cloudOp - this.cloudMaterial.opacity) > 0.01) {
      this.cloudMaterial.opacity = cloudOp;
      this.cloudMaterial.visible = cloudOp > 0.02;
    }

    // Drifting clouds
    for (const cloud of this.clouds) {
      const u = cloud.userData;
      cloud.position.x += u.speed * dt;
      if (cloud.position.x > 300) cloud.position.x = -300;
      cloud.position.y = u.baseY + Math.sin(t * 0.25 + u.bob) * 0.8;
    }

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
