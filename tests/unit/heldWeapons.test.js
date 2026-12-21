import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import {
  HELD_WEAPON_IDS,
  normalizeHeldWeaponId,
  HeldWeaponRig,
} from '../../src/characters/HeldWeapons.js';

describe('held weapon props (4.11) — boomerang model & throw pose', () => {
  it('accepts all six weapon ids and normalises unknown ids to fists', () => {
    expect(HELD_WEAPON_IDS).toEqual(['fists', 'bat', 'crowbar', 'stunRod', 'slingshot', 'boomerang']);
    expect(Object.isFrozen(HELD_WEAPON_IDS)).toBe(true);
    for (const id of HELD_WEAPON_IDS) expect(normalizeHeldWeaponId(id)).toBe(id);
    for (const bad of ['bogus', '', null, undefined, 42, {}, 'BOOMERANG']) {
      expect(normalizeHeldWeaponId(bad)).toBe('fists');
    }
  });

  it('builds a low-poly V boomerang prop once and caches it', () => {
    const rig = new HeldWeaponRig(new THREE.Group());
    expect(rig.select('boomerang')).toBe('boomerang');
    const w = rig.weapons.boomerang;
    expect(w).toBeTruthy();
    expect(w.group.name).toBe('HeldWeapon_boomerang');
    // two maple arms + two cream tip bands + red-brown grip wrap
    expect(w.group.children.length).toBe(5);
    const meshes = [];
    w.group.traverse((o) => { if (o.isMesh) meshes.push(o); });
    expect(meshes.length).toBe(5);
    for (const m of meshes) {
      expect(m.castShadow).toBe(false);
      expect(m.receiveShadow).toBe(false);
      expect(m.material).toBeTruthy();
    }
    // every mesh has finite, non-empty bounds (geometry built correctly)
    for (const m of meshes) {
      m.geometry.computeBoundingBox();
      const bb = m.geometry.boundingBox;
      expect(Number.isFinite(bb.min.x)).toBe(true);
      expect(bb.max.x - bb.min.x).toBeGreaterThan(0.01);
    }
    const again = rig.select('boomerang');
    expect(again).toBe('boomerang');
    expect(rig.weapons.boomerang).toBe(w);
  });

  it('shows the boomerang only while on foot with the rig visible, and hides it for fists / other props', () => {
    const rig = new HeldWeaponRig(new THREE.Group());
    expect(rig.root.visible).toBe(false);
    rig.select('boomerang');
    expect(rig.root.visible).toBe(false); // not shown until setVisible(true)

    rig.setVisible(true);
    expect(rig.root.visible).toBe(true);
    expect(rig.weapons.boomerang.group.visible).toBe(true);
    expect(rig.root.userData.heldWeapon).toBe('boomerang');

    // switching to another weapon hides the boomerang and shows the new prop
    rig.select('bat');
    expect(rig.weapons.boomerang.group.visible).toBe(false);
    expect(rig.weapons.bat.group.visible).toBe(true);
    rig.select('boomerang');
    expect(rig.weapons.boomerang.group.visible).toBe(true);
    expect(rig.weapons.bat.group.visible).toBe(false);

    // fists hides the whole rig
    rig.select('fists');
    expect(rig.root.visible).toBe(false);
    expect(rig.weapons.boomerang.group.visible).toBe(false);

    // hiding the rig (bike / car) hides the prop; showing again restores it
    rig.select('boomerang');
    rig.setVisible(false);
    expect(rig.root.visible).toBe(false);
    expect(rig.weapons.boomerang.group.visible).toBe(false);
    rig.setVisible(true);
    expect(rig.root.visible).toBe(true);
    expect(rig.weapons.boomerang.group.visible).toBe(true);
  });

  it('drives a discus-style throw pose from punchP and returns to rest when idle / hidden / fists', () => {
    const rig = new HeldWeaponRig(new THREE.Group());
    rig.select('boomerang');
    rig.setVisible(true);
    rig.updatePose(-1, 1.0);
    const rest = { rx: rig.mount.rotation.x, ry: rig.mount.rotation.y, rz: rig.mount.rotation.z, z: rig.mount.position.z };
    // wind-up (punchP 0.2) and release (punchP 0.5) both differ noticeably from rest
    rig.updatePose(0.2, 1.0);
    const wind = { rx: rig.mount.rotation.x, ry: rig.mount.rotation.y, rz: rig.mount.rotation.z, z: rig.mount.position.z };
    expect(Math.abs(wind.ry - rest.ry)).toBeGreaterThan(0.3);
    expect(Math.abs(wind.z - rest.z)).toBeGreaterThan(0.01);
    rig.updatePose(0.5, 1.2);
    const strike = { rx: rig.mount.rotation.x, ry: rig.mount.rotation.y, rz: rig.mount.rotation.z, z: rig.mount.position.z };
    expect(Math.abs(strike.ry - rest.ry)).toBeGreaterThan(0.3);
    expect(Math.abs(strike.z - rest.z)).toBeGreaterThan(0.01);
    expect(Math.abs(strike.ry - wind.ry)).toBeGreaterThan(0.5);
    // idle / hidden / fists reset to the base pose
    rig.updatePose(-1, 1.3);
    expect(rig.mount.rotation.y).toBeCloseTo(rest.ry, 6);
    expect(rig.mount.position.z).toBeCloseTo(rest.z, 6);
    rig.updatePose(0.4, 1.4);
    expect(Math.abs(rig.mount.rotation.y - rest.ry)).toBeGreaterThan(0.1);
    rig.setVisible(false);
    rig.updatePose(0.4, 1.5);
    expect(rig.mount.rotation.y).toBeCloseTo(rest.ry, 6);
    expect(rig.mount.position.z).toBeCloseTo(rest.z, 6);
    rig.setVisible(true);
    rig.select('fists');
    rig.updatePose(0.4, 1.6);
    expect(rig.mount.rotation.y).toBeCloseTo(rest.ry, 6);
  });

  it('keeps the existing props intact alongside the boomerang', () => {
    const rig = new HeldWeaponRig(new THREE.Group());
    rig.setVisible(true);
    for (const id of ['bat', 'crowbar', 'stunRod', 'slingshot']) {
      expect(rig.select(id)).toBe(id);
      expect(rig.weapons[id]?.group?.children?.length || 0).toBeGreaterThan(0);
      expect(rig.weapons[id].group.visible).toBe(true);
      expect(() => rig.updatePose(0.35, 1.0)).not.toThrow();
    }
    // stun rod glow still pulses and the slingshot band still draws on wind-up
    rig.select('slingshot');
    rig.updatePose(0.2, 1.0);
    expect(rig.weapons.slingshot.bandRoot.scale.z).toBeGreaterThan(1);
    rig.updatePose(-1, 1.0);
    expect(rig.weapons.slingshot.bandRoot.scale.z).toBe(1);
  });

  it('4.12: setSuppressed hides the prop without changing shown / activeId and restores cleanly', () => {
    const rig = new HeldWeaponRig(new THREE.Group());
    rig.select('boomerang');
    rig.setVisible(true);
    expect(rig.root.visible).toBe(true);
    expect(rig.weapons.boomerang.group.visible).toBe(true);
    rig.setSuppressed(true);
    expect(rig.suppressed).toBe(true);
    expect(rig.shown).toBe(true);
    expect(rig.activeId).toBe('boomerang');
    expect(rig.root.visible).toBe(false);
    expect(rig.weapons.boomerang.group.visible).toBe(false);
    // calling again is a no-op; pose still returns to rest while suppressed
    rig.setSuppressed(true);
    expect(rig.root.visible).toBe(false);
    rig.updatePose(-1, 1.0);
    rig.setSuppressed(false);
    expect(rig.root.visible).toBe(true);
    expect(rig.weapons.boomerang.group.visible).toBe(true);
    // switching weapons while suppressed keeps the new prop hidden too
    rig.setSuppressed(true);
    rig.select('bat');
    expect(rig.weapons.bat.group.visible).toBe(false);
    expect(rig.root.visible).toBe(false);
    rig.setSuppressed(false);
    expect(rig.weapons.bat.group.visible).toBe(true);
    expect(rig.weapons.boomerang.group.visible).toBe(false);
    // hiding the rig and suppressing interplay
    rig.select('boomerang');
    rig.setVisible(false);
    rig.setSuppressed(true);
    rig.setSuppressed(false);
    expect(rig.root.visible).toBe(false);
    rig.setVisible(true);
    expect(rig.root.visible).toBe(true);
    expect(rig.weapons.boomerang.group.visible).toBe(true);
  });
});
