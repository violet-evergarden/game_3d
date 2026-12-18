import * as THREE from 'three';
import { rand, TAU } from '../utils/math.js';

const MAX_PARTICLES = 420;

/**
 * Single-draw-call particle system used for fish collect pops, crashes,
 * shield bursts, power-up confetti, tyre smoke and boost sparks.
 */
export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.max = MAX_PARTICLES;
    this.cursor = 0;
    this.aliveCount = 0;

    this.positions = new Float32Array(this.max * 3);
    this.colors = new Float32Array(this.max * 3);
    this.sizes = new Float32Array(this.max);
    this.alphas = new Float32Array(this.max);
    this.parts = Array.from({ length: this.max }, () => ({
      life: 0,
      maxLife: 1,
      x: 0, y: 0, z: 0,
      vx: 0, vy: 0, vz: 0,
      gravity: 0, drag: 0,
      size: 0.2, sizeEnd: 0.05,
      r: 1, g: 1, b: 1,
      fadeIn: 0.08,
      swirl: 0,
    }));

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(this.colors, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('size', new THREE.BufferAttribute(this.sizes, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('alpha', new THREE.BufferAttribute(this.alphas, 1).setUsage(THREE.DynamicDrawUsage));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 400);

    this.material = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 600 } },
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      vertexShader: /* glsl */ `
        attribute float size;
        attribute float alpha;
        attribute vec3 color;
        uniform float uScale;
        varying float vAlpha;
        varying vec3 vColor;
        void main() {
          vAlpha = alpha;
          vColor = color;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp(size * uScale / max(0.15, -mv.z), 1.0, 160.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vAlpha;
        varying vec3 vColor;
        void main() {
          vec2 p = gl_PointCoord - 0.5;
          float d = length(p);
          if (d > 0.5) discard;
          float core = smoothstep(0.5, 0.28, d);
          float inner = smoothstep(0.2, 0.0, d);
          vec3 col = vColor + inner * 0.25;
          gl_FragColor = vec4(col, core * vAlpha);
          #include <colorspace_fragment>
        }
      `,
    });

    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    this.points.name = 'Particles';
    scene.add(this.points);

    // Tyre skid marks: a ring buffer of dark asphalt quads (one InstancedMesh).
    this.skidMax = 160;
    this.skidCursor = 0;
    const sg = new THREE.PlaneGeometry(1, 1);
    sg.rotateX(-Math.PI / 2);
    this.skidMat = new THREE.MeshBasicMaterial({ color: 0x14171c, transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    this.skidMesh = new THREE.InstancedMesh(sg, this.skidMat, this.skidMax);
    this.skidMesh.frustumCulled = false;
    this.skidMesh.renderOrder = 1;
    this.skidMesh.name = 'SkidMarks';
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < this.skidMax; i++) this.skidMesh.setMatrixAt(i, zero);
    this.skidMesh.instanceMatrix.needsUpdate = true;
    scene.add(this.skidMesh);
    this._skidDummy = new THREE.Object3D();
  }

  /** Lay a short dark tyre mark on the ground. */
  skidMark(x, z, yaw, width = 0.26, y = 0.06) {
    if (Math.abs(x) > 420 || Math.abs(z) > 420) return;
    const d = this._skidDummy;
    d.position.set(x, y, z);
    d.rotation.set(0, yaw, 0);
    d.scale.set(width, 1, 0.7);
    d.updateMatrix();
    this.skidMesh.setMatrixAt(this.skidCursor, d.matrix);
    this.skidCursor = (this.skidCursor + 1) % this.skidMax;
    this.skidMesh.instanceMatrix.needsUpdate = true;
  }

  /** A leaping flame tongue (engine fire / burning wreck). */
  flame(pos) {
    const add = (color, ox, oy, oz, size, life, vy) => {
      const col = this._color(color);
      this._spawn({
        x: pos.x + ox, y: pos.y + oy, z: pos.z + oz,
        vx: rand(-0.5, 0.5), vy: vy + rand(0.2, 0.8), vz: rand(-0.5, 0.5),
        gravity: -1.4, drag: 1.6,
        size: size * rand(0.8, 1.25), sizeEnd: size * 0.25,
        life: life * rand(0.75, 1.1), fadeIn: 0.08,
        color: col,
      });
    };
    add(0xff7a1a, 0, 0, 0, 0.7, 0.42, 1.2);
    add(0xffc93c, rand(-0.1, 0.1), 0.1, rand(-0.1, 0.1), 0.45, 0.32, 1.5);
    add(0xff3d1a, rand(-0.14, 0.14), -0.05, rand(-0.14, 0.14), 0.5, 0.5, 0.8);
    if (Math.random() < 0.35) add(0x3a3a3a, 0, 0.25, 0, 0.6, 0.7, 2.1);
  }

  _spawn(o) {
    const p = this.parts[this.cursor];
    this.cursor = (this.cursor + 1) % this.max;
    p.life = p.maxLife = o.life ?? 0.7;
    p.x = o.x; p.y = o.y; p.z = o.z;
    p.vx = o.vx ?? 0; p.vy = o.vy ?? 0; p.vz = o.vz ?? 0;
    p.gravity = o.gravity ?? 9;
    p.drag = o.drag ?? 0.6;
    p.size = o.size ?? 0.22;
    p.sizeEnd = o.sizeEnd ?? p.size * 0.25;
    p.fadeIn = o.fadeIn ?? 0.08;
    p.swirl = o.swirl ?? 0;
    p.phase = Math.random() * TAU;
    const c = o.color;
    p.r = c.r; p.g = c.g; p.b = c.b;
    return p;
  }

  _color(hex) {
    return hex && hex.isColor ? hex : new THREE.Color(hex);
  }

  /** Generic radial burst. */
  burst(pos, { count = 16, colors = [0xffffff, 0xffd23f], speed = [2.5, 6.5], up = 2.4, size = [0.18, 0.34], life = [0.45, 0.8], gravity = 9, drag = 0.7, radius = 0.15 } = {}) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const sp = rand(speed[0], speed[1]);
      const col = this._color(colors[i % colors.length]);
      this._spawn({
        x: pos.x + Math.cos(a) * radius * Math.random(),
        y: pos.y + rand(-0.15, 0.25),
        z: pos.z + Math.sin(a) * radius * Math.random(),
        vx: Math.cos(a) * sp,
        vy: rand(up * 0.4, up * 1.25) + rand(0, 1.5),
        vz: Math.sin(a) * sp,
        gravity,
        drag,
        size: rand(size[0], size[1]),
        sizeEnd: 0.03,
        life: rand(life[0], life[1]),
        fadeIn: 0.05,
        color: col,
      });
    }
  }

  collectFish(pos, type) {
    if (type === 'special') {
      this.burst(pos, { count: 28, colors: [0xffe066, 0xff6fb0, 0x5eead4, 0xffffff], speed: [3, 8], up: 4.2, size: [0.22, 0.46], life: [0.6, 1.05], gravity: 7.5 });
      this.ring(pos, [0xffe066, 0xff8ac8], 2.2);
    } else if (type === 'golden') {
      this.burst(pos, { count: 18, colors: [0xffd23f, 0xfff3b0, 0xff9e2a], speed: [2.5, 6], up: 3.4, size: [0.2, 0.38], life: [0.5, 0.9], gravity: 8 });
      this.ring(pos, [0xffd23f, 0xfff6cf], 1.4);
    } else {
      this.burst(pos, { count: 11, colors: [0x62d6ff, 0xd9f6ff, 0xffffff], speed: [2, 4.6], up: 2.8, size: [0.16, 0.3], life: [0.4, 0.7], gravity: 8.5 });
    }
  }

  /** A flat outward-flying sparkle ring (for special pickups). */
  ring(pos, colors, speed = 1.6, count = 14) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU;
      const col = this._color(colors[i % colors.length]);
      this._spawn({
        x: pos.x,
        y: pos.y + 0.1,
        z: pos.z,
        vx: Math.cos(a) * speed,
        vy: 0.6,
        vz: Math.sin(a) * speed,
        gravity: 1.2,
        drag: 2.4,
        size: 0.32,
        sizeEnd: 0.08,
        life: 0.55,
        fadeIn: 0.03,
        color: col,
      });
    }
  }

  crash(pos) {
    // Fireball sparks
    this.burst(pos, { count: 22, colors: [0xffd23f, 0xff7a1a, 0xff3d2e, 0xfff3c4], speed: [3, 9], up: 5.5, size: [0.22, 0.5], life: [0.45, 0.9], gravity: 12, radius: 0.3 });
    // Soft dark smoke puffs rising
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * TAU;
      const col = this._color(i % 2 === 0 ? 0x6b7280 : 0xd1d5db);
      this._spawn({
        x: pos.x + Math.cos(a) * 0.3,
        y: pos.y + 0.6,
        z: pos.z + Math.sin(a) * 0.3,
        vx: Math.cos(a) * rand(0.5, 1.8),
        vy: rand(1.2, 2.8),
        vz: Math.sin(a) * rand(0.5, 1.8),
        gravity: -0.3,
        drag: 1.6,
        size: rand(0.55, 0.95),
        sizeEnd: 1.2,
        life: rand(0.6, 1.1),
        fadeIn: 0.15,
        color: col,
      });
    }
  }

  shieldBreak(pos) {
    this.burst(pos, { count: 26, colors: [0x67d8ff, 0xbdeeff, 0xffffff, 0x3bb9f5], speed: [3.5, 8], up: 3.6, size: [0.2, 0.44], life: [0.4, 0.8], gravity: 4, drag: 1.6, radius: 0.5 });
    this.ring(pos, [0x67d8ff, 0xffffff], 2.6, 18);
  }

  confetti(pos, colors = [0xff6b6b, 0xffd43b, 0x63e6be, 0x74c0fc, 0xb197fc, 0xffa94d]) {
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * TAU;
      const sp = rand(1.5, 5.5);
      const col = this._color(colors[i % colors.length]);
      this._spawn({
        x: pos.x + rand(-0.2, 0.2),
        y: pos.y + 0.9,
        z: pos.z + rand(-0.2, 0.2),
        vx: Math.cos(a) * sp,
        vy: rand(2.2, 5.2),
        vz: Math.sin(a) * sp,
        gravity: 7.5,
        drag: 0.9,
        size: rand(0.16, 0.32),
        sizeEnd: 0.06,
        life: rand(0.55, 1.0),
        fadeIn: 0.04,
        color: col,
      });
    }
  }

  lapBurst(pos) {
    this.burst(pos, { count: 24, colors: [0xffe066, 0xffffff, 0x5eead4, 0xff9f5a], speed: [3.5, 7.5], up: 4.5, size: [0.2, 0.4], life: [0.6, 1.0], gravity: 6.5, radius: 0.6 });
  }

  smoke(pos, color = 0x9ca3af, size = 0.45) {
    const col = this._color(color);
    this._spawn({
      x: pos.x + rand(-0.25, 0.25),
      y: pos.y + rand(0.05, 0.3),
      z: pos.z + rand(-0.25, 0.25),
      vx: rand(-0.9, 0.9),
      vy: rand(0.5, 1.4),
      vz: rand(-0.9, 0.9),
      gravity: -0.25,
      drag: 1.4,
      size: rand(size * 0.7, size * 1.2),
      sizeEnd: size * 2.2,
      life: rand(0.35, 0.65),
      fadeIn: 0.1,
      color: col,
    });
  }

  jumpDust(pos, count = 9, strong = 1) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + rand(-0.3, 0.3);
      const sp = rand(1.2, 3.2) * strong;
      const col = this._color(i % 2 === 0 ? 0xfff3dc : 0xe3d1b4);
      this._spawn({
        x: pos.x + Math.cos(a) * 0.25,
        y: pos.y + 0.12,
        z: pos.z + Math.sin(a) * 0.25,
        vx: Math.cos(a) * sp,
        vy: rand(0.7, 2.0) * strong,
        vz: Math.sin(a) * sp,
        gravity: 3.2,
        drag: 2.2,
        size: rand(0.22, 0.42) * strong,
        sizeEnd: 0.06,
        life: rand(0.32, 0.55),
        fadeIn: 0.05,
        color: col,
      });
    }
  }

  boostSpark(pos, color = 0xffc94d) {
    const col = this._color(Array.isArray(color) ? color[Math.floor(Math.random() * color.length)] : color);
    this._spawn({
      x: pos.x + rand(-0.35, 0.35),
      y: pos.y + rand(0.1, 1.6),
      z: pos.z + rand(-0.35, 0.35),
      vx: rand(-0.6, 0.6),
      vy: rand(0.4, 1.6),
      vz: rand(-0.6, 0.6),
      gravity: -0.4,
      drag: 1.2,
      size: rand(0.16, 0.34),
      sizeEnd: 0.02,
      life: rand(0.25, 0.5),
      fadeIn: 0.02,
      color: col,
    });
  }

  update(dt, camera, renderer) {
    // Point size scale so world-space sizes stay consistent across FOV and DPR.
    const hPix = renderer.domElement.height || 900;
    const fov = (camera.fov * Math.PI) / 180;
    this.material.uniforms.uScale.value = hPix / (2 * Math.tan(fov / 2));

    let alive = 0;
    for (let i = 0; i < this.max; i++) {
      const p = this.parts[i];
      if (p.life > 0) {
        p.life -= dt;
        if (p.life <= 0) {
          this.alphas[i] = 0;
          this.sizes[i] = 0;
          continue;
        }
        const dampF = Math.exp(-p.drag * dt);
        p.vx *= dampF;
        p.vz *= dampF;
        p.vy -= p.gravity * dt;
        p.vy *= Math.exp(-p.drag * 0.35 * dt);
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        if (p.y < 0.04) {
          p.y = 0.04;
          p.vy = Math.abs(p.vy) * 0.28;
          p.vx *= 0.6;
          p.vz *= 0.6;
        }
        const t = 1 - p.life / p.maxLife;
        const fadeIn = p.fadeIn > 0 ? Math.min(1, t / p.fadeIn) : 1;
        const fadeOut = t > 0.6 ? Math.max(0, 1 - (t - 0.6) / 0.4) : 1;
        this.alphas[i] = fadeIn * fadeOut;
        this.sizes[i] = p.size + (p.sizeEnd - p.size) * t * t;
        this.positions[i * 3] = p.x;
        this.positions[i * 3 + 1] = p.y;
        this.positions[i * 3 + 2] = p.z;
        this.colors[i * 3] = p.r;
        this.colors[i * 3 + 1] = p.g;
        this.colors[i * 3 + 2] = p.b;
        alive++;
      } else {
        this.alphas[i] = 0;
        this.sizes[i] = 0;
      }
    }
    this.aliveCount = alive;
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.color.needsUpdate = true;
    g.attributes.size.needsUpdate = true;
    g.attributes.alpha.needsUpdate = true;
  }
}
