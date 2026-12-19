import * as THREE from 'three';
import {
  makeAsphaltTexture,
  makeSidewalkTexture,
  makePlazaTexture,
  makeGrassTexture,
  makeRoofTexture,
} from './textures.js';
import { MAT } from './MaterialLibrary.js';

function cloneRepeat(tex, rx, ry) {
  const t = tex.clone();
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.needsUpdate = true;
  return t;
}

/**
 * Shared scene materials. Keeping them in one palette means static batches can
 * merge across modules and GPU programs / textures are reused everywhere.
 */
export function createPalette() {
  const asphaltTex = makeAsphaltTexture();
  const sidewalkTex = makeSidewalkTexture();
  const plazaTex = makePlazaTexture();
  const grassTex = makeGrassTexture();
  const roofTex = makeRoofTexture('#c7c2ba');

  const std = (opts) => new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, ...opts });

  const p = {
    textures: { asphaltTex, sidewalkTex, plazaTex, grassTex, roofTex },

    // Ground / road
    asphaltRing: std({ map: cloneRepeat(asphaltTex, 9, 9), roughness: 0.96 }),
    asphaltRoad: std({ map: cloneRepeat(asphaltTex, 2.2, 20), roughness: 0.96 }),
    paving: std({ map: cloneRepeat(sidewalkTex, 9, 9), roughness: 0.92 }),
    plaza: std({ map: cloneRepeat(plazaTex, 7, 7), roughness: 0.9 }),
    grass: std({ map: cloneRepeat(grassTex, 9, 9), roughness: 1 }),
    grassPlain: std({ color: 0x76c24e, roughness: 1 }),
    soil: std({ color: 0x7b5539, roughness: 1 }),
    paint: std({ color: 0xfaf7ee, roughness: 0.75 }),
    paintWarm: std({ color: 0xffd166, roughness: 0.75 }),
    paintDim: std({ color: 0xe8e4d9, roughness: 0.8 }),
    curbCream: std({ color: 0xfbf3e4, roughness: 0.85 }),
    curbCoral: std({ color: 0xff7461, roughness: 0.8 }),
    stone: std({ color: 0xf0e6d4, roughness: 0.88 }),
    stoneShade: std({ color: 0xd9cbb5, roughness: 0.9 }),
    stoneDark: std({ color: 0x9aa3b2, roughness: 0.9 }),

    // Metals & misc
    metalDark: std({ color: 0x343c4b, roughness: 0.55, metalness: 0.35 }),
    metalGreen: std({ color: 0x2f5b4e, roughness: 0.55, metalness: 0.25 }),
    metalLight: std({ color: 0xcbd5e1, roughness: 0.35, metalness: 0.65 }),
    gold: std({ color: 0xffc53d, roughness: 0.28, metalness: 0.75, emissive: 0x6b3a00, emissiveIntensity: 0.25 }),
    wood: std({ color: 0xc58a54, roughness: 0.85 }),
    woodDark: std({ color: 0x8b5e3c, roughness: 0.85 }),
    trunk: std({ color: 0x8a5a3c, roughness: 0.95, flatShading: true }),
    trunkLight: std({ color: 0xa9754c, roughness: 0.95, flatShading: true }),
    emissiveWarm: std({ color: 0xfff1bf, emissive: 0xffd477, emissiveIntensity: 1.6, roughness: 0.4 }),
    emissiveRed: std({ color: 0xff5a4e, emissive: 0xff2d20, emissiveIntensity: 1.2, roughness: 0.4 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x9adcf7, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.72, clearcoat: 1.0, clearcoatRoughness: 0.04, envMapIntensity: 1.45, depthWrite: false }),
    glassDark: std({ color: 0x345070, roughness: 0.2, metalness: 0.45 }),
    water: std({ color: 0x4fc3f7, roughness: 0.15, metalness: 0.05, transparent: true, opacity: 0.88, emissive: 0x0c4a6e, emissiveIntensity: 0.25 }),
    white: std({ color: 0xffffff, roughness: 0.7 }),
    black: std({ color: 0x1f2530, roughness: 0.7 }),

    // Foliage
    leafDeep: std({ color: 0x2f8a4a, roughness: 0.95, flatShading: true }),
    leafGreen: std({ color: 0x49a94f, roughness: 0.95, flatShading: true }),
    leafLight: std({ color: 0x7bc95a, roughness: 0.95, flatShading: true }),
    leafLime: std({ color: 0xa4d95c, roughness: 0.95, flatShading: true }),
    leafTeal: std({ color: 0x2f9d8a, roughness: 0.95, flatShading: true }),
    leafBlossom: std({ color: 0xffa8c5, roughness: 0.9, flatShading: true }),
    leafAutumn: std({ color: 0xf6b24a, roughness: 0.95, flatShading: true }),

    // Flowers
    flowerPink: std({ color: 0xff7aa8, roughness: 0.75, emissive: 0x4a0f24, emissiveIntensity: 0.25 }),
    flowerYellow: std({ color: 0xffd447, roughness: 0.75, emissive: 0x4a3500, emissiveIntensity: 0.25 }),
    flowerCoral: std({ color: 0xff7a59, roughness: 0.75, emissive: 0x4a1800, emissiveIntensity: 0.25 }),
    flowerWhite: std({ color: 0xfff8ec, roughness: 0.75 }),
    flowerPurple: std({ color: 0xb28cff, roughness: 0.75, emissive: 0x24104a, emissiveIntensity: 0.25 }),
    flowerStem: std({ color: 0x3e9a4c, roughness: 0.95 }),
    hedge: std({ color: 0x3c9450, roughness: 1, flatShading: true }),
    hedgeLight: std({ color: 0x62b55c, roughness: 1, flatShading: true }),
    lilyPad: std({ color: 0x52b768, roughness: 0.8 }),

    // Roofs
    roofSlab: std({ color: 0xb9b3aa, roughness: 0.95 }),
    roofTerracotta: std({ color: 0xd9714a, roughness: 0.9 }),
    roofTeal: std({ color: 0x2a8c88, roughness: 0.85 }),
    roofBlue: std({ color: 0x476b9e, roughness: 0.85 }),
    roofCream: std({ color: 0xf2e3c8, roughness: 0.9 }),
  };
  // ---- unified PBR wet-response registry (rain gloss on ground surfaces) ----
  MAT.registerWet(p.asphaltRing, { wetRoughness: 0.24, wetMetalness: 0.48, wetDarken: 0.58, wetEnv: 1.6 });
  MAT.registerWet(p.asphaltRoad, { wetRoughness: 0.24, wetMetalness: 0.48, wetDarken: 0.58, wetEnv: 1.6 });
  MAT.registerWet(p.paving, { wetRoughness: 0.42, wetMetalness: 0.22, wetDarken: 0.8, wetEnv: 1.3 });
  MAT.registerWet(p.plaza, { wetRoughness: 0.36, wetMetalness: 0.26, wetDarken: 0.78, wetEnv: 1.35 });
  MAT.registerWet(p.stone, { wetRoughness: 0.5, wetMetalness: 0.12, wetDarken: 0.86, wetEnv: 1.2 });
  MAT.registerWet(p.stoneShade, { wetRoughness: 0.5, wetMetalness: 0.12, wetDarken: 0.84, wetEnv: 1.2 });
  MAT.registerWet(p.grass, { wetRoughness: 0.78, wetMetalness: 0.02, wetDarken: 0.84, wetEnv: 1.15 });
  MAT.registerWet(p.grassPlain, { wetRoughness: 0.78, wetMetalness: 0.02, wetDarken: 0.82, wetEnv: 1.15 });
  MAT.registerWet(p.paint, { wetRoughness: 0.32, wetMetalness: 0.18, wetDarken: 0.9, wetEnv: 1.25 });
  MAT.registerWet(p.paintWarm, { wetRoughness: 0.32, wetMetalness: 0.18, wetDarken: 0.9, wetEnv: 1.25 });
  MAT.registerWet(p.roofSlab, { wetRoughness: 0.4, wetMetalness: 0.2, wetDarken: 0.8, wetEnv: 1.3 });
  MAT.registerWet(p.roofTerracotta, { wetRoughness: 0.42, wetMetalness: 0.12, wetDarken: 0.82, wetEnv: 1.25 });
  MAT.registerWet(p.roofTeal, { wetRoughness: 0.38, wetMetalness: 0.16, wetDarken: 0.82, wetEnv: 1.3 });
  MAT.registerWet(p.roofBlue, { wetRoughness: 0.38, wetMetalness: 0.16, wetDarken: 0.82, wetEnv: 1.3 });
  MAT.registerWet(p.wood, { wetRoughness: 0.5, wetMetalness: 0.08, wetDarken: 0.76, wetEnv: 1.25 });
  MAT.registerWet(p.woodDark, { wetRoughness: 0.5, wetMetalness: 0.08, wetDarken: 0.76, wetEnv: 1.25 });
  return p;
}
