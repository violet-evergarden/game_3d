import * as THREE from 'three';
import { SceneManager } from '../scene/SceneManager.js';
import { Lighting } from '../scene/Lighting.js';
import { Environment } from '../scene/Environment.js';
import { OuterWorld } from '../scene/OuterWorld.js';
import { Carnival } from '../scene/Carnival.js';
import { StuntRamps } from '../scene/StuntRamps.js';
import { SkySystem } from '../scene/SkySystem.js';
import { WeatherFx } from '../scene/WeatherFx.js';
import { NightLights } from '../scene/NightLights.js';
import { Interiors, INTERIOR_BY_ID, INTERIOR_Y } from '../scene/Interiors.js';
import { Economy } from './Economy.js';
import { MissionSystem } from './Missions.js';
import { GameMenus } from '../ui/GameMenus.js';
import { CityGrid } from '../scene/CityGrid.js';
import { Pedestrians } from '../scene/Pedestrians.js';
import { Effects } from '../scene/Effects.js';
import { CameraController } from '../scene/CameraController.js';
import { createPalette } from '../scene/palette.js';
import { setTextureAnisotropy } from '../scene/textures.js';
import { Pelican } from '../characters/Pelican.js';
import { GameState } from './GameState.js';
import { GameLoop } from './GameLoop.js';
import { DifficultySystem } from './DifficultySystem.js';
import { SpawnSystem } from './SpawnSystem.js';
import { CollisionSystem } from './CollisionSystem.js';
import { AudioManager } from '../audio/AudioManager.js';
import { KeyboardControls } from '../controls/KeyboardControls.js';
import { TouchControls } from '../controls/TouchControls.js';
import { Menu } from '../ui/Menu.js';
import { HUD } from '../ui/HUD.js';
import { PauseMenu } from '../ui/PauseMenu.js';
import { GameOver } from '../ui/GameOver.js';
import { Modals } from '../ui/Modals.js';
import { hydrateIcons } from '../ui/icons.js';
import {
  PLAYER_BASE_SPEED,
  PLAYER_MAX_SPEED,
  BOOST_SPEED,
  BOOST_DURATION,
  BOOST_COOLDOWN,
  PLAYER_MAX_HP,
  SHIELD_MAX,
  DAMAGE,
  INVULNERABLE_TIME,
  JUMP_VELOCITY,
  JUMP_GRAVITY,
  JUMP_AIR_SPEED,
  FISH_TYPES,
  PELICAN_SCALE,
} from './constants.js';
import { isRoad, isOnRing, DISCOVERY_SPOTS, LANE_OFFSET, menuPose, MENU_LOOP_LENGTH } from './cityLayout.js';
import { FOOT_SPAWN, isCityWalkable, groundHeightAt } from './walkArea.js';
import { ParkedBikes } from '../entities/ParkedBike.js';
import { Radar } from '../ui/Radar.js';
import { DriveCar, ParkedCars, VEHICLE_STATS, CAR_LABELS } from '../entities/DriveCar.js';
import { Thugs } from '../entities/Thugs.js';
import { PoliceSystem } from './PoliceSystem.js';
import { TrafficManager } from './TrafficManager.js';
import { CityLifeManager, SHOP_HOURS } from './CityLifeManager.js';
import { NPCScheduleManager } from './NPCScheduleManager.js';
import { PoliceDispatchManager } from './PoliceDispatchManager.js';
import { InteractionManager } from './InteractionManager.js';
import { DynamicEventManager } from './DynamicEventManager.js';
import { Progression } from './Progression.js';
import { AchievementsManager } from './Achievements.js';
import { CollectibleManager } from './Collectibles.js';
import { RaceManager } from './RaceManager.js';
import { JobsManager } from './JobsManager.js';
import { StuntManager, TRICK } from './Stunts.js';
import { STUNT_CHALLENGES, STUNT_CHALLENGE, StuntChallengeState, challengeById } from './StuntChallenge.js';
import { RING_TOSS, RingTossRound } from './RingToss.js';
import { PROJECTILE, slingshotShot, stepShot, shotHits } from './Projectiles.js';
import { BOOMERANG, throwBoomerang, stepBoomerang, boomerangHits } from './Boomerang.js';
import { weaponDef, ownedWeaponIds, cycleWeapon, resolveWeaponStats } from './Weapons.js';
import { createWantedSearchState, resetWantedSearchState, updateWantedSearchState, canEscapeWanted } from './WantedSearch.js';
import { ChaptersManager } from './Chapters.js';
import { WaypointSystem, radarRangeForMode } from './WaypointSystem.js';
import { applyDamage, grantShield, secondWindRevive, tickHealth } from './Health.js';
import { SaveSystem } from './SaveSystem.js';
import { buildHudState } from './HudState.js';
import { RideSystem } from './RideSystem.js';
import { dailyStatus, claimDaily, localDayKey } from './DailyChallenge.js';
import { resolveBikeStats, bikeType } from './BikeTypes.js';
import { getCarPrototype, prewarmCarPrototypes } from '../entities/TrafficCar.js';
import { clamp, damp, pick, rand, wrapAngle } from '../utils/math.js';
import { loadSettings, saveSettings, loadStats, saveStats } from '../utils/storage.js';

const $ = (id) => document.getElementById(id);
const MENU_SPEED = 5.2;
const CAR_PELICAN_SCALE = PELICAN_SCALE * 0.74;
const FOOT_WALK_SPEED = 5.0;
const FOOT_BACK_SPEED = 2.7;
const FOOT_BOOST_SPEED = 9.0;
const FOOT_JUMP_VELOCITY = 5.1;
const MAGNET_DURATION = 8;

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.app = $('app');

    const coarse = window.matchMedia?.('(hover: none), (pointer: coarse)')?.matches;
    this.isTouch = Boolean(coarse || 'ontouchstart' in window);
    this.isMobileUA = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
    if (this.isTouch) document.body.classList.add('is-touch');

    this.settings = loadSettings();
    this.audio = new AudioManager({ music: this.settings.music, sfx: this.settings.sfx });

    const quality = this._resolveQuality(this.settings.quality);
    this.currentQuality = quality;

    // ---------- Rendering & world ----------
    this.sm = new SceneManager(canvas, { quality });
    setTextureAnisotropy(this.sm.renderer.capabilities.getMaxAnisotropy());
    this.lighting = new Lighting(this.sm.scene, this.sm.renderer, { quality });
    this.palette = createPalette();
    this.env = new Environment(this.sm.scene, { quality });
    this.cityGrid = new CityGrid(this.sm.scene, this.palette, { quality });
    this.outerWorld = new OuterWorld(this.sm.scene, this.palette, { quality });
    this.carnival = new Carnival(this);
    this.stuntRamps = new StuntRamps(this.sm.scene, this.palette);
    this.weatherFx = new WeatherFx(this.sm.scene, { quality });
    this.sky = new SkySystem(this.sm.scene, this.lighting, this.env, { quality });
    this.sky.onThunder = (seed) => this.audio.sfxThunder?.(seed);
    this.nightLights = new NightLights(this.sm.scene, this.cityGrid, this.palette, this.outerWorld);
    this.pedestrians = new Pedestrians(this.sm.scene, { quality });
    this.effects = new Effects(this.sm.scene, { quality });

    this.pelican = new Pelican();
    this.sm.scene.add(this.pelican.root);
    this.cameraCtrl = new CameraController(this.sm.camera);
    this.interiors = new Interiors(this.sm.scene);

    // ---------- Gameplay systems ----------
    this.difficulty = new DifficultySystem();
    this._runStats = { fish: 0, discoveries: 0 };
    this.economy = new Economy();
    this.progression = new Progression(this.economy);
    this.spawn = new SpawnSystem(this.sm.scene, this.difficulty, {});
    this.spawn.group.visible = false;
    this.collision = new CollisionSystem(this.spawn);
    this.bikes = new ParkedBikes(this.sm.scene);
    this.radar = new Radar($('radar'));
    this.stealMarker = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 0.5, 4),
      new THREE.MeshBasicMaterial({ color: 0xffd447, toneMapped: false }),
    );
    this.stealMarker.rotation.x = Math.PI;
    this.stealMarker.visible = false;
    this.stealMarker.name = 'StealMarker';
    this.sm.scene.add(this.stealMarker);
    // 4.1/4.4 custom waypoint (click the radar to set / clear) — extracted to WaypointSystem
    this._listeners = [];
    this._waypoints = new WaypointSystem(this);
    this.rides = new RideSystem(this);
    this._wpGroup = this._waypoints.group;
    this._wpChip = this._waypoints.chip;
    this._wpDist = this._waypoints.distEl;
    this._nearBike = null;
    this._interiorPrompt = null;
    this._servicePrompt = null;
    this._hiddenT = 0;
    this._disguiseT = 0;
    this._wantedVehicleKey = null;
    this._frameCount = 0;
    this.parkedCars = new ParkedCars(this.sm.scene);
    this.thugs = new Thugs(this.sm.scene);
    this.police = new PoliceSystem(this.sm.scene, this.spawn, this);
    this.spawn.parkedCars = this.parkedCars;
    this.spawn.policeCars = this.police.cars;

    // ---------- 3.0 Dynamic city simulation ----------
    this._cityPrompt = null;
    this.traffic = new TrafficManager(this, this.spawn.graph);
    this.spawn.traffic = this.traffic;
    this.cityLife = new CityLifeManager(this);
    this.cityLife.reset();
    this.npcSchedule = new NPCScheduleManager(this);
    this.npcSchedule.init();
    this.policeDispatch = new PoliceDispatchManager(this);
    this.interactions = new InteractionManager(this);
    this.events = new DynamicEventManager(this);
    // ---------- 4.0 growth, collection, races, achievements & save ----------
    this.achievements = new AchievementsManager(this);
    this.collectibles = new CollectibleManager(this);
    this.races = new RaceManager(this);
    this.jobs = new JobsManager(this);
    this.chapters = new ChaptersManager(this);
    this.stunts = new StuntManager(this);
    this.stuntChallenge = new StuntChallengeState();
    this._challengeLoaner = null;
    this.ringToss = new RingTossRound();
    this.ringStall = null;
    // 4.8: slingshot stone projectiles (pooled meshes; pure motion in Projectiles.js)
    this.shots = [];
    this._shotMeshes = [];
    {
      const shotGeo = new THREE.SphereGeometry(0.11, 8, 6);
      const shotMat = new THREE.MeshStandardMaterial({ color: 0x9aa7b8, roughness: 0.7, metalness: 0.15, emissive: 0x1b2533, emissiveIntensity: 0.4 });
      for (let i = 0; i < PROJECTILE.MAX_ACTIVE; i++) {
        const m = new THREE.Mesh(shotGeo, shotMat);
        m.visible = false;
        m.frustumCulled = false;
        m.userData.busy = false;
        this.sm.scene.add(m);
        this._shotMeshes.push(m);
      }
    }
    // 4.10: boomerang throws (pooled V-shaped props; pure motion in Boomerang.js)
    this.boomerangs = [];
    this._boomerangMeshes = [];
    {
      const armGeo = new THREE.BoxGeometry(0.46, 0.075, 0.13);
      const armMat = new THREE.MeshStandardMaterial({ color: 0xe0a458, roughness: 0.55, metalness: 0.15, emissive: 0x4a2a00, emissiveIntensity: 0.3 });
      for (let i = 0; i < BOOMERANG.MAX_ACTIVE; i++) {
        const grp = new THREE.Group();
        grp.name = `Boomerang_${i}`;
        const a = new THREE.Mesh(armGeo, armMat);
        a.position.set(0.17, 0, 0.17);
        a.rotation.y = -Math.PI / 4;
        const b = new THREE.Mesh(armGeo, armMat);
        b.position.set(0.17, 0, -0.17);
        b.rotation.y = Math.PI / 4;
        grp.add(a, b);
        grp.visible = false;
        grp.userData.busy = false;
        this.sm.scene.add(grp);
        this._boomerangMeshes.push(grp);
      }
    }
    this.saveSystem = new SaveSystem(this);
    this.secondWindReadyAt = 0;
    this.vehicle = null;
    this._interactTarget = null;
    this.heat = 0;
    this.wantedStars = 0;
    this.lastCrimeT = -99;
    // 4.9: wanted search circle (last-seen area) + 5-star escape tracking
    this.wantedSearch = createWantedSearchState();
    this._wantedMaxStars = 0;
    this._searchOutsideTold = false;
    this.lastHitCause = 'crash';
    this._carHitCd = new Map();
    this._lastHeatToastT = -9;
    this.lastAttackT = -9;
    this.lastHappyT = -9;
    this.stats = loadStats();

    // ---------- State ----------
    this.state = GameState.MENU;
    this.time = 0;
    this.elapsed = 0;
    this.dying = false;
    this.deathTimer = 0;
    this.keys = { accel: false, brake: false, steerLeft: false, steerRight: false };
    this._flickSteer = 0;
    this._flickT = 0;
    this._boostSparkAcc = 0;
    this._qualityTimer = 0;
    this._shadowFrame = 0;
    this._jumpOver = new Set();
    this._floaterSide = 0;
    this._menuDist = 0;
    this._menuOut = { x: 0, z: 0, yaw: 0 };
    this._trailColors = [0xffd447, 0xff9a3c, 0xffffff, 0x7be8ff];

    this.player = this._freshPlayer();
    this.player.x = FOOT_SPAWN.x;
    this.player.z = FOOT_SPAWN.z;
    this.player.yaw = FOOT_SPAWN.yaw;

    // ---------- UI ----------
    hydrateIcons(document);
    this.modals = new Modals({
      settings: this.settings,
      onChange: (s, key) => this._onSettingsChange(s, key),
      audio: this.audio,
    });
    this.menu = new Menu({
      onStart: () => this.startRun(),
      onToggleMusic: () => this._toggleMusic(),
      onToggleSfx: () => this._toggleSfx(),
      onOpenSettings: () => this._openModal('settings'),
      onOpenHelp: () => this._openModal('help'),
      audio: this.audio,
    });
    this.hud = new HUD({ audio: this.audio, isTouch: this.isTouch });
    this.hud.onCycleWeapon = () => {
      this.audio.unlock();
      this.cycleWeapon();
    };
    this.pauseMenu = new PauseMenu({
      onResume: () => this.resumeRun(),
      onRestart: () => this.restartRun(),
      onHome: () => this.goHome(),
      onOpenProfile: () => this._openProfileFromPause(),
      onOpenMissions: () => this._openMissionsFromPause(),
      onToggleMusic: () => this._toggleMusic(),
      onToggleSfx: () => this._toggleSfx(),
      onOpenSettings: () => this._openModal('settings'),
      audio: this.audio,
    });
    this.gameOverUI = new GameOver({
      onRetry: () => this.restartRun(),
      onHome: () => this.goHome(),
      audio: this.audio,
    });
    this.missions = new MissionSystem(this, this.economy);
    this.menus = new GameMenus(this);
    hydrateIcons(this.app);
    this._applyOutfit();
    this._syncWeaponHud();
    // 4.0: light-weight warm-up of the drive rig materials (the shared SpotLight in
    // Lighting already keeps the scene shader variants stable, so hopping into a car
    // no longer triggers a large shader recompile).
    try {
      const warm = new DriveCar('sport', 0, 0, 0, 0);
      warm.group.position.set(0, -60, 0);
      warm.setNight(0);
      this.sm.scene.add(warm.group);
      this.sm.renderer.compile(warm.group, this.sm.camera);
      this.sm.scene.remove(warm.group);
      prewarmCarPrototypes();
    } catch { /* non-fatal */ }
    this.menu.sync(this.settings);
    this._applyLeftHanded();

    this._listeners = this._listeners || [];
    this._listen($('btn-pause'), 'click', () => {
      this.audio.unlock();
      this.audio.sfxClick();
      this.pauseRun();
    });
    this._listen($('btn-missions'), 'click', () => {
      this.audio.unlock();
      this.onMissionsKey();
    });
    this._listen($('btn-profile'), 'click', () => {
      this.audio.unlock();
      this.onProfileKey();
    });
    this._listen($('btn-camera'), 'click', () => {
      this.audio.unlock();
      this.toggleCamera();
    });
    this._listen($('btn-action'), 'click', () => {
      this.audio.unlock();
      this.audio.sfxClick();
      this.tryInteract();
    });
    this._listen($('btn-attack'), 'click', () => {
      this.audio.unlock();
      this.tryAttack();
    });
    this._listen(this.radar.canvas, 'pointerdown', (e) => {
      if (this.state !== GameState.PLAYING || this.menus.isOpen() || this.modals.isOpen() || this.player.inside) return;
      if (e.button !== undefined && e.button !== 0) return;
      e.preventDefault();
      this._onRadarClick(e);
    });
    this._listen(canvas, 'pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button === 0 && this.state === GameState.PLAYING && this.player.mode === 'foot' && !this.modals.isOpen()) {
        this.audio.unlock();
        this.tryAttack();
      }
    });

    // ---------- Input ----------
    this.keyboard = new KeyboardControls({
      onAnyInput: () => this.audio.unlock(),
      shouldCapture: (action) => {
        if (this.modals.isOpen() || this.menus?.isOpen()) return false;
        if (this.state === GameState.PLAYING) return true;
        return action === 'enter';
      },
      onSteer: (dir, held) => {
        if (dir < 0) this.keys.steerLeft = held;
        else this.keys.steerRight = held;
      },
      onAccel: (held) => { this.keys.accel = held; },
      onBrake: (held) => { this.keys.brake = held; },
      onJump: () => this.tryJump(),
      onBoost: () => this.tryBoost(),
      onInteract: () => this.tryInteract(),
      onAttack: () => this.tryAttack(),
      onCycleWeapon: () => {
        if (this.state === GameState.PLAYING) this.cycleWeapon();
      },
      onMissions: () => this.onMissionsKey(),
      onProfile: () => this.onProfileKey(),
      onPause: () => this.onPauseKey(),
      onCamera: () => { if (this.state === GameState.PLAYING) this.toggleCamera(); },
      onEnter: () => this.onEnterKey(),
    });

    this.touch = new TouchControls({
      buttons: {
        left: $('btn-left'),
        right: $('btn-right'),
        brake: $('btn-brake'),
        accel: $('btn-accel'),
        boost: $('btn-boost'),
        jump: $('btn-jump'),
      },
      swipeTarget: canvas,
      handlers: {
        onAnyInput: () => this.audio.unlock(),
        onSteer: (dir, held) => {
          if (dir < 0) this.keys.steerLeft = held;
          else this.keys.steerRight = held;
        },
        onAccel: (held) => { this.keys.accel = held; },
        onBrake: (held) => { this.keys.brake = held; },
        onBoost: () => this.tryBoost(),
        onJump: () => this.tryJump(),
        onFlick: (dir) => this.onFlick(dir),
      },
    });

    this._onWheel = (e) => {
      if (this.modals.isOpen()) return;
      if (this.state === GameState.PLAYING || this.state === GameState.MENU) {
        e.preventDefault();
        this.cameraCtrl.zoomBy(e.deltaY, 0.0008);
      }
    };
    this._listen(canvas, 'wheel', this._onWheel, { passive: false });

    this._unlockAudio = () => this.audio.unlock();
    this._listen(window, 'pointerdown', this._unlockAudio, true);
    this._listen(window, 'keydown', this._unlockAudio, true);

    this._onVisibility = () => {
      if (document.hidden) {
        if (this.state === GameState.PLAYING) this.pauseRun(true);
        this.audio.suspend();
      } else this.audio.resume();
    };
    this._listen(document, 'visibilitychange', this._onVisibility);
    this._onBlur = () => {
      if (this.state === GameState.PLAYING && !this.isTouch) this.pauseRun(true);
    };
    this._listen(window, 'blur', this._onBlur);
    this._listen(this.app, 'contextmenu', (e) => e.preventDefault());
    // 4.3 fallback for browsers without `overflow: clip`: keep the stage pinned at scroll origin
    this._listen(this.app, 'scroll', () => {
      if (this.app.scrollTop || this.app.scrollLeft) { this.app.scrollTop = 0; this.app.scrollLeft = 0; }
    });

    this._v = {
      hit: new THREE.Vector3(),
      proj: new THREE.Vector3(),
      viewState: { x: 0, z: 0, yaw: 0, speed: 0, boost: 0, steer: 0, jumpY: 0, aspect: 1, mode: 'foot', groundY: 0 },
    };

    this._enterMenu(true);
    this.loop = new GameLoop((dt) => this._frame(dt));
    this.loop.start();
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        $('boot-screen')?.classList.add('done');
        this.app.classList.remove('state-boot');
      });
    });
    window.__pelicanGame = this;
  }

  _freshPlayer() {
    return {
      x: FOOT_SPAWN.x, z: FOOT_SPAWN.z, yaw: FOOT_SPAWN.yaw,
      mode: 'foot', groundY: 0.2,
      speed: 0, steerInput: 0, steerVis: 0, accelVisual: 0.2,
      hp: PLAYER_MAX_HP, maxHp: PLAYER_MAX_HP, shieldHp: 0, shieldT: 0, invulnerable: 0, magnetT: 0, boostT: 0, boostCooldown: 0,
      jumpY: 0, jumpVel: 0, grounded: true, boosting: false, sitting: null,
      visited: new Set(), curbCooldown: 0, seenRing: false,
      knockVx: 0, knockVz: 0, currentBike: null, actionCooldown: 0, attackCooldown: 0,
      inside: null, emotion: 'neutral', jumpCount: 0, bikeType: 'standard',
      ride: null, trickSpin: 0, trickFlip: 0,
    };
  }

  /* ------------------------------------------------------------------ */
  /* Quality & settings                                                   */
  /* ------------------------------------------------------------------ */

  _resolveQuality(setting) {
    if (setting && setting !== 'auto') return ['low', 'medium', 'high', 'ultra'].includes(setting) ? setting : 'high';
    if (this.isTouch || this.isMobileUA) {
      const mem = navigator.deviceMemory || 4;
      const cores = navigator.hardwareConcurrency || 4;
      return mem <= 2 || cores <= 2 ? 'low' : 'medium';
    }
    const cores = navigator.hardwareConcurrency || 8;
    return cores <= 4 ? 'medium' : 'high';
  }

  _applyQuality(setting) {
    const q = this._resolveQuality(setting);
    this.currentQuality = q;
    this.sm.setQuality(q);
    this.lighting.applyQuality(q);
    this.weatherFx?.setQuality(q);
    this.effects?.setQuality(q);
    this.env?.applyQuality(q);
  }

  _applyLeftHanded() {
    this.app.classList.toggle('left-handed', Boolean(this.settings.leftHanded));
  }

  _persistSettings() {
    saveSettings(this.settings);
  }

  _syncSettingsUI() {
    if (this.modals) this.modals.settings = this.settings; // keep the modal bound to the latest settings object
    this.menu.sync(this.settings);
    this.pauseMenu.sync(this.settings);
    this.modals.sync();
  }

  _toggleMusic() {
    this.audio.unlock();
    this.settings.music = !this.settings.music;
    this.audio.setMusicEnabled(this.settings.music);
    this._persistSettings();
    this._syncSettingsUI();
  }

  _toggleSfx() {
    this.audio.unlock();
    this.settings.sfx = !this.settings.sfx;
    this.audio.setSfxEnabled(this.settings.sfx);
    this._persistSettings();
    this._syncSettingsUI();
  }

  _onSettingsChange(s, key) {
    this.settings = { ...s };
    this.audio.setMusicEnabled(this.settings.music);
    this.audio.setSfxEnabled(this.settings.sfx);
    if (key === 'quality') this._applyQuality(this.settings.quality);
    if (key === 'leftHanded') this._applyLeftHanded();
    this._persistSettings();
    this._syncSettingsUI();
  }

  _openModal(name) {
    if (this.state === GameState.PLAYING) this.pauseRun(true);
    this.audio.unlock();
    this.modals.open(name);
  }

  /* ------------------------------------------------------------------ */
  /* State transitions                                                    */
  /* ------------------------------------------------------------------ */

  _setAppState(state) {
    this.app.classList.remove('state-boot', 'state-menu', 'state-playing', 'state-paused', 'state-gameover');
    this.app.classList.add(`state-${state.toLowerCase()}`);
  }

  _resetInputs() {
    this.keys.accel = false;
    this.keys.brake = false;
    this.keys.steerLeft = false;
    this.keys.steerRight = false;
    this._flickT = 0;
    this._flickSteer = 0;
    this.keyboard.releaseAll();
    this.touch.releaseAll();
  }

  _enterMenu(initial = false) {
    this.state = GameState.MENU;
    this.dying = false;
    this.deathTimer = 0;
    this._cancelStuntChallenge({ silent: true });
    this._cancelRingToss({ silent: true });
    this._clearShots();
    this._clearBoomerangs();
    this.carnival?.clearRingFx?.();
    this._setAppState(GameState.MENU);
    this.audio.setScene('MENU');
    this.audio.setMusicContext?.({ region: 'city', night: 0, chase: 0, race: 0 });
    this.audio.setRiding(false, 0, 0);
    this.audio.setEngine(false, 'car', 0, 0);
    this.audio.setSiren(false, 0);

    const p = this.player;
    if (p.ride) this.carnival?.cancelRide();
    p.ride = null;
    this.hud?.setActionOverride?.(null);
    if (p.inside) { p.inside = null; this.interiors.leave(); }
    this._menuDist = 0;
    const pose = menuPose(this._menuDist, this._menuOut);
    p.x = pose.x;
    p.z = pose.z;
    p.yaw = pose.yaw;
    p.mode = 'bike';
    p.groundY = 0;
    p.speed = MENU_SPEED;
    p.steerVis = 0;
    p.jumpY = 0;
    p.jumpVel = 0;
    p.grounded = true;
    p.boosting = false;
    p.boostT = 0;
    p.boostCooldown = 0;
    p.shieldT = 0;
    p.magnetT = 0;
    p.invulnerable = 0;
    p.knockVx = 0;
    p.knockVz = 0;
    p.curbCooldown = 0;
    p.actionCooldown = 0;
    p.currentBike = null;
    p.visited = new Set();
    this._jumpOver.clear();
    this._nearBike = null;
    this.stealMarker.visible = false;
    this._resetInputs();
    p.attackCooldown = 0;
    if (this.vehicle) { this.parkedCars.park(this.vehicle); }
    this.vehicle = null;
    this.spawn.playerVehicle = null;
    this.pelican.root.scale.setScalar(PELICAN_SCALE);
    this.bikes.reset();
    this.parkedCars.reset();
    this.thugs.reset();
    this.police.reset();
    this._resetWanted();
    this._interactTarget = null;
    this.lastHitCause = 'crash';
    this.stealMarker.visible = false;

    this.spawn.reset(p);
    this.spawn.group.visible = false;
    this.pelican.setOnFoot(false);
    this.pelican.root.visible = true;
    this.pelican.root.position.set(p.x, 0, p.z);
    this.pelican.root.rotation.y = p.yaw;

    this.cameraCtrl.setMode('menu');
    this.cameraCtrl.setOverhead(false);
    this.hud.hide();
    this.hud.clearTransient();
    this.pauseMenu.hide();
    this.gameOverUI.hide();
    this.modals.close(true);
    this.menu.show(this.settings);
    hydrateIcons(this.app);
    if (!initial) this._syncSettingsUI();
  }

  startRun(force = false) {
    if (this.state === GameState.PLAYING && !force) return;
    this.audio.unlock();
    this.state = GameState.PLAYING;
    this.dying = false;
    this.deathTimer = 0;
    this.elapsed = 0;
    this._boostSparkAcc = 0;
    this._qualityTimer = 0;
    this._setAppState(GameState.PLAYING);

    const p = this.player;
    // Every run starts on foot in front of the bike shop — walk over and steal a bike!
    p.x = FOOT_SPAWN.x;
    p.z = FOOT_SPAWN.z;
    p.yaw = FOOT_SPAWN.yaw;
    p.mode = 'foot';
    p.groundY = groundHeightAt(p.x, p.z);
    p.speed = 0;
    p.steerInput = 0;
    p.steerVis = 0;
    p.accelVisual = 0.1;
    p.maxHp = this.maxHp();
    p.hp = p.maxHp;
    p.invulnerable = 1.0;
    p.shieldHp = 0;
    p.shieldT = 0;
    p.magnetT = 0;
    p.boostT = 0;
    p.boostCooldown = 0;
    p.jumpY = 0;
    p.jumpVel = 0;
    p.grounded = true;
    p.boosting = false;
    // restore discovered crossroads from the save so completed spots don't re-award XP every run
    {
      const sv = this.economy.data.stats.visits || {};
      p.visited = new Set(Object.keys(sv)
        .filter((k) => /^\d+$/.test(k) && sv[k])
        .map(Number)
        .filter((i) => Number.isInteger(i) && i >= 0 && i < DISCOVERY_SPOTS.length));
    }
    p.curbCooldown = 0;
    p.seenRing = false;
    p.knockVx = 0;
    p.knockVz = 0;
    p.currentBike = null;
    p.jumpCount = 0;
    p.bikeType = 'standard';
    p.actionCooldown = 0;
    p.inside = null;
    p.ride = null;
    p.trickSpin = 0;
    p.trickFlip = 0;
    this.carnival?.cancelRide();
    this.stunts?.resetRamps();
    this.stuntChallenge?.cancel?.();
    this._removeChallengeLoaner();
    this.ringToss?.cancel?.();
    this.ringStall = null;
    this._clearShots();
    this._clearBoomerangs();
    this.carnival?.clearRingFx?.();
    this.interiors.leave();
    this.menus.close();
    this.missions.abandon(true);
    this._interiorPrompt = null;
    this._servicePrompt = null;
    this._jumpOver.clear();
    this._floaterSide = 0;
    this._nearBike = null;
    this.stealMarker.visible = false;
    this._resetInputs();
    p.attackCooldown = 0;
    if (this.vehicle) { this.parkedCars.park(this.vehicle); }
    this.vehicle = null;
    this.spawn.playerVehicle = null;
    this.pelican.root.scale.setScalar(PELICAN_SCALE);
    this.bikes.reset();
    this.parkedCars.reset();
    this.thugs.reset();
    this.police.reset();
    this._resetWanted();
    this._interactTarget = null;
    this.setWaypoint(null);
    this.lastHitCause = 'crash';
    this._carHitCd.clear();

    this.difficulty.reset();
    this._runStats = { fish: 0, discoveries: 0 };
    this.events.reset();
    this.races.reset();
    this.jobs.reset();
    this.collectibles.sync();
    this.secondWindReadyAt = 0;
    if (this._growth) { this._growth.swim = false; Object.assign(this._growth, { walk: 0, bike: 0, drive: 0, night: 0, air: 0, speedCar: 0, bikeSpeed: 0, t: 0 }); }
    this.policeDispatch.reset();
    this.traffic.reset();
    this.interactions.reset();
    this._cityPrompt = null;
    this.spawn.reset(p);
    this.spawn.group.visible = true;
    this.cityLife.reset();
    this.npcSchedule.reset();

    this.pelican.setOnFoot(true);
    this.pelican.root.visible = true;
    this.pelican.root.position.set(p.x, p.groundY, p.z);
    this.pelican.root.rotation.y = p.yaw;

    this.menu.hide();
    this.pauseMenu.hide();
    this.gameOverUI.hide();
    this.modals.close(true);
    this.hud.clearTransient();
    this.hud.setMaxHp(this.maxHp());
    this.hud.setHp(p.hp, this.maxHp(), false);
    this.hud.show({ mode: 'foot', hp: p.hp, maxHp: this.maxHp() });
    this._syncWeaponHud();
    this.hud.setViewLabel('追尾');
    this.cameraCtrl.setOverhead(false);
    this.cameraCtrl.resetChase(this._viewState(0, 0), true);
    this.audio.setScene('PLAYING');
    this.audio.sfxStart();
    this.audio.setRiding(false, 0, 0);
    this.audio.setEngine(false, 'car', 0, 0);
    this._applyOutfit();
    this.hud.toast({ title: '步行出发！', sub: '走近自行车或汽车按 F 抢车 · 按 J 攻击 · 按 Q 切换近战武器（手机点下方按钮）', icon: 'bike', variant: 'lap', duration: 3000 });
  }

  restartRun() {
    this.hud.clearTransient();
    this.startRun();
  }

  pauseRun(silent = false) {
    if (this.state !== GameState.PLAYING || this.dying) return;
    this.state = GameState.PAUSED;
    this._setAppState(GameState.PAUSED);
    this._resetInputs();
    this.audio.setRiding(false, 0, 0);
    this.audio.setEngine(false, 'car', 0, 0);
    this.audio.setSiren(false, 0);
    this.audio.setScene('PAUSED');
    this.pauseMenu.show({
      level: this.progression.level,
      coins: this.economy.coins,
      time: this.elapsed,
      settings: this.settings,
    });
    if (!silent) this.audio.sfxClick();
  }

  resumeRun() {
    if (this.state !== GameState.PAUSED) return;
    if (this.modals.isOpen()) this.modals.close();
    this.state = GameState.PLAYING;
    this._setAppState(GameState.PLAYING);
    this.pauseMenu.hide();
    this.audio.setScene('PLAYING');
  }

  goHome() {
    this.modals.close(true);
    this._enterMenu(false);
  }

  onMissionsKey() {
    if (this.menus.isOpen()) return;
    if (this.state === GameState.PLAYING && this.modals.isOpen()) return;
    if (this.state !== GameState.PLAYING) return;
    this.audio.unlock();
    this.audio.sfxButton();
    this._resetInputs();
    this.menus.openMissions();
  }

  /** K / 成长 button: open the growth · collection · achievements · races panel. */
  onProfileKey() {
    if (this.menus.isOpen()) return;
    if (this.state === GameState.PLAYING && this.modals.isOpen()) return;
    if (this.state !== GameState.PLAYING) return;
    this.audio.unlock();
    this.audio.sfxButton();
    this._resetInputs();
    this.menus.openProfile('growth');
  }

  /** Current custom waypoint ({ x, z } or null) — owned by WaypointSystem. */
  get waypoint() { return this._waypoints?.target || null; }

  /** Maximum HP: base 100 + Vitality skill (+20 per level, up to 160). */
  maxHp() {
    return Math.max(PLAYER_MAX_HP, this.progression?.mods().maxHp || PLAYER_MAX_HP);
  }

  /**
   * 4.6 GTA-style damage: shield pool (40) absorbs first, overflow hits HP; invulnerability
   * frames are respected; lethal damage triggers Second Wind once (1 HP + invulnerability)
   * or starts the dying sequence. Returns the pure applyDamage result (with `applied`).
   */
  _damagePlayer(amount, { cause = this.lastHitCause, floater = '', toastSub = '' } = {}) {
    const p = this.player;
    if (!p || this.dying) return { applied: false, absorbed: 0, hpLoss: 0, hp: p?.hp || 0, shieldHp: p?.shieldHp || 0, shieldBroken: false, died: p?.hp <= 0 };
    const res = applyDamage(p, amount, { ignoreInvulnerable: false });
    if (!res.applied) return res;
    const hpPos = this._v.hit.set(p.x, (p.groundY || 0) + 1.2, p.z);
    if (res.absorbed > 0) {
      p.shieldHp = res.shieldHp;
      p.invulnerable = Math.max(p.invulnerable || 0, 0.8);
      // 4.8: shield-absorb achievement progress + lifetime stat
      this.achievements?.notify?.('shieldAbsorb', res.absorbed);
      const st = this.economy?.data?.stats;
      if (st) { st.shieldAbsorbed = (st.shieldAbsorbed || 0) + res.absorbed; this.economy.save?.(); }
      if (res.shieldBroken) {
        p.shieldT = 0;
        p.invulnerable = Math.max(p.invulnerable, 1.4);
        this.pelican?.triggerBlock?.();
        this.effects?.shieldBreak?.(hpPos);
        this.audio?.sfxShieldBlock?.();
        this.cameraCtrl?.addShake?.(0.45);
        this.hud.toast({ title: '护盾破碎！', sub: res.hpLoss > 0 ? `护盾吸收 ${Math.round(res.absorbed)} 伤害后碎裂 · 剩余 HP ${Math.ceil(res.hp)}` : `护甲耗尽 · 剩余 HP ${Math.ceil(res.hp)}`, icon: 'shield', variant: 'warn', duration: 2000 });
      } else {
        this.hud.toast({ title: `护盾吸收 ${Math.round(res.absorbed)} 点伤害`, sub: `剩余护甲 ${Math.ceil(res.shieldHp)} / ${SHIELD_MAX}${res.hpLoss > 0 ? ` · HP ${Math.ceil(res.hp)} / ${this.maxHp()}` : ''}`, icon: 'shield', variant: 'shield', duration: 1500 });
      }
    }
    if (res.hpLoss > 0) {
      p.hp = res.hp;
      p.invulnerable = INVULNERABLE_TIME;
      this.pelican?.triggerHit?.();
      this.hud.flashHit?.();
      this.effects?.hurtFlash?.(this._v.hit.set(p.x, (p.groundY || 0) + 1.3, p.z));
      this.hud.setHp(p.hp, this.maxHp(), true);
      this.lastHitCause = cause;
      this._floaterWorld?.({ text: `-${Math.round(res.hpLoss)} HP`, sub: floater || toastSub || '', variant: 'danger', world: new THREE.Vector3(p.x, (p.groundY || 0) + 1.5, p.z), lift: 1.4 });
    }
    if (res.died) {
      if (!this._trySecondWind()) this._beginDying();
      return res;
    }
    if (res.hpLoss > 0 && p.hp <= this.maxHp() * 0.25) {
      this.hud.toast({ title: '生命值告急！', sub: `仅剩 ${Math.ceil(p.hp)} HP——去售货机 / 小吃摊回血，或远离危险`, icon: 'heart', variant: 'banana', duration: 2200 });
    }
    return res;
  }

  /** Award XP (from pickups, missions, races, chests, achievements…). Returns amount granted. */
  addXp(amount, source = '') {
    const v = Math.floor(Number(amount) || 0);
    if (v <= 0 || !this.progression) return 0;
    const levels = this.progression.addXp(v);
    this.economy.save();
    for (const lv of levels) {
      this.hud?.toast({ title: `升级！Lv.${lv}`, sub: '获得 1 点技能点 · 按 K 打开成长面板分配技能', icon: 'star', variant: 'golden', duration: 3200 });
      this.audio?.sfxMissionComplete?.();
      if (this.effects && this.player) {
        this.effects.celebrate?.(this._v.hit.set(this.player.x, (this.player.groundY || 0) + 1.8, this.player.z));
      }
      this.lastHappyT = this.elapsed;
      this.achievements?.notify('level', lv);
    }
    void source;
    return v;
  }

  /** Achievement unlocked callback (from AchievementsManager). */
  onAchievementUnlocked(def) {
    this.hud?.toast({
      title: `成就解锁：${def.name}`,
      sub: `${def.desc} · +¥${def.reward.coins}${def.reward.xp ? ` · +${def.reward.xp} EXP` : ''}${def.reward.sp ? ' · 技能点 +1' : ''}`,
      icon: def.hidden ? 'sparkles' : 'trophy', variant: 'combo', duration: 3000,
    });
    this.audio?.sfxSecret?.();
    if (this.effects && this.player) this.effects.coinBurst?.(this._v.hit.set(this.player.x, (this.player.groundY || 0) + 1.7, this.player.z));
  }

  /** Effective bicycle physics stats for the bike currently ridden (+ skills). */
  _bikeStats() {
    const type = this.player.currentBike?.type || 'standard';
    return resolveBikeStats(type, this.progression.mods(), this.economy.data.bikes.upgrades?.[type]);
  }

  /** Second Wind special skill: survive one lethal hit at 1 HP every 60 seconds. */
  _trySecondWind() {
    const gm = this.progression.mods();
    if (!gm.secondWind) return false;
    if (this.elapsed < (this.secondWindReadyAt || 0)) return false;
    const p = this.player;
    if ((p.hp || 0) > 0) return false;
    const revive = secondWindRevive(p) || { hp: 1, invulnerable: 3.2 };
    p.hp = revive.hp;
    p.invulnerable = Math.max(p.invulnerable || 0, revive.invulnerable);
    p.maxHp = this.maxHp();
    this.secondWindReadyAt = this.elapsed + 60;
    this.hud.setHp(p.hp, p.maxHp, false);
    this.hud.flashHit?.();
    this.hud.toast({ title: '浴火重生！', sub: '特殊技能触发：以 1 HP 撑住 · 60 秒后可再次触发', icon: 'shield', variant: 'shield', duration: 2800 });
    this.audio.sfxPowerUp?.('shield');
    this.cameraCtrl.addShake(0.45);
    this.effects.ring(this._v.hit.set(p.x, (p.groundY || 0) + 1.1, p.z), [0xc084fc, 0xffe066, 0xffffff], 3.2, 20);
    this.effects.burst(this._v.hit.set(p.x, (p.groundY || 0) + 1.2, p.z), { count: 26, colors: [0xc084fc, 0xffe066, 0xffffff], speed: [3, 7], up: 5, size: [0.2, 0.4], life: [0.5, 0.9], gravity: 6 });
    this.lastHappyT = this.elapsed;
    return true;
  }

  /* ------------------------------------------------------------------ */
  /* 4.7 melee weapons                                                    */
  /* ------------------------------------------------------------------ */

  _weaponProfile() {
    const eco = this.economy;
    if (!eco?.data) return { owned: ['fists'], active: 'fists' };
    if (!eco.data.weapons) eco.data.weapons = { owned: ['fists'], active: 'fists' };
    return eco.data.weapons;
  }

  _currentWeapon() {
    // 4.9: return a resolved copy with the current weapon-upgrade level applied
    return resolveWeaponStats(weaponDef(this.economy?.data?.weapons?.active), this.economy?.data?.weaponUpgrades);
  }

  _syncWeaponHud() {
    const def = this._currentWeapon();
    const owned = ownedWeaponIds(this.economy?.data?.weapons);
    this.pelican?.setWeapon?.(def.id);
    if (!this.hud?.setWeapon) return;
    const hudDef = def.upgradeLevel > 0 ? { ...def, sub: `${def.sub} · 强化 Lv.${def.upgradeLevel}` } : def;
    this.hud.setWeapon(hudDef, { canCycle: owned.length > 1 });
  }

  /** 4.9: called from the garage weapon locker menu. */
  upgradeWeapon(id) {
    const eco = this.economy;
    if (typeof eco.upgradeWeapon !== 'function') return { ok: false, reason: '商店暂不可用' };
    const res = eco.upgradeWeapon(id);
    if (!res?.ok) return res || { ok: false, reason: '强化失败' };
    this.achievements?.notify?.('weaponUpgrade', 1);
    this._syncWeaponHud();
    return res;
  }

  /** 4.7: cycle through owned melee weapons (Q key / click the weapon chip). */
  cycleWeapon(dir = 1) {
    if (this.state !== GameState.PLAYING) return this._currentWeapon().id;
    const p = this.player;
    if (this.dying || p.ride || this.ringToss?.active) return this._currentWeapon().id;
    const w = this._weaponProfile();
    const owned = ownedWeaponIds(w);
    if (owned.length <= 1) {
      this.audio?.sfxClick?.();
      this.hud?.toast({ title: '还没有其他武器', sub: '去修车厂车库的「工具柜」购买武器', icon: 'wrench', variant: 'info', duration: 1900 });
      return w.active || 'fists';
    }
    const id = cycleWeapon(w, dir);
    this.economy.save?.();
    this._syncWeaponHud();
    this.audio?.sfxButton?.();
    const def = weaponDef(id);
    this.hud?.toast({ title: `装备：${def.name}`, sub: def.desc, icon: def.icon, variant: 'info', duration: 1500 });
    return id;
  }

  /** 4.7: called from the garage weapon locker menu. */
  buyWeapon(id) {
    const def = weaponDef(id);
    if (def.id === 'fists') return { ok: false, reason: '徒手无需购买' };
    const eco = this.economy;
    if (typeof eco.buyWeapon !== 'function') return { ok: false, reason: '商店暂不可用' };
    const res = eco.buyWeapon(def.id);
    if (!res?.ok) return res || { ok: false, reason: '买不了' };
    this.achievements?.notify?.('weaponBuy', 1);
    this._syncWeaponHud();
    return res;
  }

  equipWeapon(id) {
    const eco = this.economy;
    if (typeof eco.setWeapon !== 'function') return false;
    const ok = eco.setWeapon(id);
    if (ok) this._syncWeaponHud();
    return ok;
  }

  /* ------------------------------------------------------------------ */
  /* 4.8 slingshot projectiles                                            */
  /* ------------------------------------------------------------------ */

  _acquireShotMesh(shot) {
    const m = this._shotMeshes.find((mesh) => !mesh.userData.busy);
    if (!m) return;
    m.userData.busy = true;
    m.visible = true;
    m.position.set(shot.x, shot.y, shot.z);
    shot.mesh = m;
  }

  _releaseShotMesh(shot) {
    if (!shot?.mesh) return;
    shot.mesh.userData.busy = false;
    shot.mesh.visible = false;
    shot.mesh = null;
  }

  _endShot(shot) {
    if (!shot) return;
    shot.active = false;
    this._releaseShotMesh(shot);
  }

  _clearShots() {
    if (!this.shots) return;
    for (const shot of this.shots) this._endShot(shot);
    this.shots = [];
  }

  _fireSlingshot(wDef, fx, fz) {
    const p = this.player;
    const shot = slingshotShot({
      x: p.x + fx * 0.55,
      z: p.z + fz * 0.55,
      groundY: p.groundY || 0,
      yaw: p.yaw,
      def: wDef,
    });
    this._acquireShotMesh(shot);
    this.shots.push(shot);
    while (this.shots.length > PROJECTILE.MAX_ACTIVE) {
      this._endShot(this.shots.shift());
    }
    this.audio?.sfxSlingshot?.(false);
    this.cameraCtrl?.addShake?.(0.07);
    this.effects?.ring?.(this._v.hit.set(p.x + fx * 0.6, (p.groundY || 0) + 1.05, p.z + fz * 0.6), [0xcbd5e1, 0xffffff], 0.8, 6);
  }

  _updateShots(dt) {
    if (!this.shots.length) return;
    for (const shot of this.shots) {
      if (!shot.active) continue;
      const step = stepShot(shot, dt);
      if (shot.mesh) shot.mesh.position.set(shot.x, shot.y, shot.z);
      if (step?.hitRange) { this._endShot(shot); continue; }
      let hit = false;

      // 1) thugs
      for (const thug of this.thugs.list) {
        if (thug.state === 'ko') continue;
        if (!shotHits(shot, thug, PROJECTILE.HIT_RADIUS_THUG)) continue;
        const inv = 1 / (shot.speed || 1);
        const res = this.thugs.hitByPlayer(thug, shot.vx * inv, shot.vz * inv, shot.damage, { knock: shot.knock, stun: shot.stun });
        this.achievements?.notify?.('punchHit', 1);
        this.audio?.sfxSlingshot?.(true);
        this.cameraCtrl?.addShake?.(0.14);
        this.effects?.burst?.(this._v.hit.set(thug.x, 1.15, thug.z), { count: 10, colors: [0xe2e8f0, 0x94a3b8, 0xffe066], speed: [2, 4.5], up: 3, size: [0.12, 0.24], life: [0.25, 0.45], gravity: 6, radius: 0.3 });
        this._floaterWorld?.({
          text: res.ko ? '弹弓放倒！' : '命中！',
          sub: res.ko ? '混混被击倒 · +12 EXP' : (shot.stun > 0 ? `石子命中 · 麻痹 ${shot.stun}s` : '石子命中'),
          variant: res.ko ? 'golden' : 'score',
          world: new THREE.Vector3(thug.x, 1.5, thug.z),
          lift: 1.0,
        });
        if (res.ko) {
          this.audio?.sfxStunt?.();
          this.audio?.sfxHorn?.(0.2, false, 0, true);
          this.pedestrians.alarm(thug.x, thug.z, 9);
          this._addHeat(0.6, '街头斗殴！');
          this.economy.bump('ko', 1);
          this.missions?.notify?.('ko', 1);
          this.achievements?.notify?.('ko', 1);
          this.achievements?.notify?.('koSlingshot', 1);
          const st = this.economy.data.stats || (this.economy.data.stats = {});
          st.weaponKos = (st.weaponKos || 0) + 1;
          this.economy.save?.();
          this.addXp(12, 'ko');
        } else {
          this.pedestrians.alarm(thug.x, thug.z, 7);
        }
        hit = true;
        break;
      }

      // 2) pedestrians
      if (!hit && this.pedestrians) {
        const ped = this.pedestrians.hitTest(shot.x, shot.z, PROJECTILE.HIT_RADIUS_PED + 0.15)
          || (Math.hypot(shot.x - shot.px, shot.z - shot.pz) > 0.5
            ? this.pedestrians.hitTest((shot.x + shot.px) / 2, (shot.z + shot.pz) / 2, PROJECTILE.HIT_RADIUS_PED + 0.15)
            : null);
        if (ped) {
          ped.fleeT = 5.5;
          ped.hitCd = 3;
          this.audio?.sfxSlingshot?.(true);
          this.effects?.burst?.(this._v.hit.set(ped.wx, 1.15, ped.wz), { count: 8, colors: [0xe2e8f0, 0x94a3b8], speed: [2, 4], up: 3, size: [0.12, 0.24], life: [0.25, 0.45], gravity: 6, radius: 0.3 });
          this.pedestrians.alarm(ped.wx, ped.wz, 10, 6);
          this._floaterWorld?.({ text: '弹弓打路人！', variant: 'danger', world: new THREE.Vector3(ped.wx, 1.5, ped.wz), lift: 1.2 });
          this._addHeat(1, '殴打路人！');
          this.achievements?.notify?.('punchHit', 1);
          hit = true;
        }
      }

      // 3) parked cars / live traffic
      if (!hit) {
        for (const pc of this.parkedCars.list) {
          if (pc.taken) continue;
          if (Math.abs(pc.x - shot.x) > 3 || Math.abs(pc.z - shot.z) > 3) continue;
          if (!shotHits(shot, pc, PROJECTILE.HIT_RADIUS_CAR)) continue;
          this.audio?.sfxSlingshot?.(true);
          this.audio?.sfxHorn?.(0.2, pc.type === 'bus' || pc.type === 'delivery', 0, true);
          this.effects?.ring?.(this._v.hit.set(shot.x, 0.9, shot.z), [0xcbd5e1, 0xffffff], 1.0, 6);
          if (this.elapsed - (this._carHitCd.get(`p${pc.id}`) || -9) > 3) {
            this._carHitCd.set(`p${pc.id}`, this.elapsed);
            this._addHeat(0.5, '砸车泄愤！');
            this.achievements?.notify?.('punchHit', 1);
          }
          this._floaterWorld?.({ text: '啪！', variant: 'score', world: new THREE.Vector3(pc.x, 1.4, pc.z), lift: 1.0 });
          hit = true;
          break;
        }
      }
      if (!hit) {
        for (const c of this.spawn.cars) {
          if (!c.active || c.skidded) continue;
          if (Math.abs(c.x - shot.x) > 4 || Math.abs(c.z - shot.z) > 4) continue;
          if (!shotHits(shot, c, PROJECTILE.HIT_RADIUS_CAR)) continue;
          this.audio?.sfxSlingshot?.(true);
          this.audio?.sfxHorn?.(0.22, c.type === 'bus' || c.type === 'delivery', 0, true);
          if (this.elapsed - (this._carHitCd.get(`t${c.id}`) || -9) > 3) {
            this._carHitCd.set(`t${c.id}`, this.elapsed);
            this._addHeat(0.5, '砸车泄愤！');
            this.achievements?.notify?.('punchHit', 1);
          }
          this._floaterWorld?.({ text: '啪！', variant: 'score', world: new THREE.Vector3(c.x, 1.4, c.z), lift: 1.0 });
          hit = true;
          break;
        }
      }
      if (hit) this._endShot(shot);
    }
    if (this.shots.some((sh) => !sh.active)) this.shots = this.shots.filter((sh) => sh.active);
  }

  /* ------------------------------------------------------------------ */
  /* 4.10 boomerang throws                                                */
  /* ------------------------------------------------------------------ */

  _acquireBoomerangMesh(shot) {
    const m = this._boomerangMeshes.find((mesh) => !mesh.userData.busy);
    if (!m) return;
    m.userData.busy = true;
    m.visible = true;
    m.position.set(shot.x, shot.y, shot.z);
    shot.mesh = m;
  }

  _releaseBoomerangMesh(shot) {
    if (!shot?.mesh) return;
    shot.mesh.userData.busy = false;
    shot.mesh.visible = false;
    shot.mesh = null;
  }

  _endBoomerang(shot) {
    if (!shot) return;
    shot.active = false;
    this._releaseBoomerangMesh(shot);
  }

  _clearBoomerangs() {
    if (!this.boomerangs) return;
    for (const shot of this.boomerangs) this._endBoomerang(shot);
    this.boomerangs = [];
  }

  _fireBoomerang(wDef, fx, fz) {
    const p = this.player;
    const shot = throwBoomerang({
      x: p.x + fx * 0.5,
      z: p.z + fz * 0.5,
      groundY: p.groundY || 0,
      yaw: p.yaw,
      def: wDef,
    });
    shot._hitThugs = new Set();
    shot._hitPeds = new Set();
    shot._hitCars = new Set();
    this._acquireBoomerangMesh(shot);
    this.boomerangs.push(shot);
    while (this.boomerangs.length > BOOMERANG.MAX_ACTIVE) {
      this._endBoomerang(this.boomerangs.shift());
    }
    this.audio?.sfxBoomerang?.('throw');
    this.cameraCtrl?.addShake?.(0.08);
    this.effects?.ring?.(this._v.hit.set(p.x + fx * 0.5, (p.groundY || 0) + 1.1, p.z + fz * 0.5), [0xffd447, 0xfff3df], 0.9, 6);
  }

  _updateBoomerangs(dt) {
    if (!this.boomerangs.length) return;
    const p = this.player;
    for (const shot of this.boomerangs) {
      if (!shot.active) continue;
      const step = stepBoomerang(shot, dt, p);
      if (shot.mesh) {
        shot.mesh.position.set(shot.x, shot.y, shot.z);
        shot.mesh.rotation.y += dt * 17;
        shot.mesh.rotation.z = 0.22 * Math.sin(shot.age * 18);
      }
      if (step.caught) {
        this.audio?.sfxBoomerang?.('catch');
        this.effects?.ring?.(this._v.hit.set(p.x, (p.groundY || 0) + 1.1, p.z), [0xffd447, 0xffffff], 1.0, 6);
        this._endBoomerang(shot);
        continue;
      }
      if (!shot.active) { this._endBoomerang(shot); continue; }

      // 1) thugs — every thug is hit at most once per throw, but the boomerang keeps flying
      for (const thug of this.thugs.list) {
        if (thug.state === 'ko' || shot._hitThugs.has(thug)) continue;
        if (!boomerangHits(shot, thug, BOOMERANG.HIT_RADIUS_THUG)) continue;
        shot._hitThugs.add(thug);
        const inv = 1 / (Math.hypot(shot.vx, shot.vz) || 1);
        const res = this.thugs.hitByPlayer(thug, shot.vx * inv, shot.vz * inv, shot.damage, { knock: shot.knock, stun: shot.stun });
        this.achievements?.notify?.('punchHit', 1);
        this.audio?.sfxBoomerang?.('hit');
        this.cameraCtrl?.addShake?.(0.14);
        this.effects?.burst?.(this._v.hit.set(thug.x, 1.15, thug.z), { count: 10, colors: [0xffd447, 0xffffff, 0xd98b4a], speed: [2, 4.5], up: 3, size: [0.12, 0.24], life: [0.25, 0.45], gravity: 6, radius: 0.3 });
        this._floaterWorld?.({
          text: res.ko ? '回旋镖放倒！' : '回旋命中！',
          sub: res.ko ? '混混被击倒 · +12 EXP' : (shot.stun > 0 ? `回旋镖命中 · 麻痹 ${shot.stun}s` : '回旋镖命中'),
          variant: res.ko ? 'golden' : 'score',
          world: new THREE.Vector3(thug.x, 1.5, thug.z), lift: 1.0,
        });
        if (res.ko) {
          this.audio?.sfxStunt?.();
          this.audio?.sfxHorn?.(0.2, false, 0, true);
          this.pedestrians.alarm(thug.x, thug.z, 9);
          this._addHeat(0.6, '街头斗殴！');
          this.economy.bump('ko', 1);
          this.missions?.notify?.('ko', 1);
          this.achievements?.notify?.('ko', 1);
          this.achievements?.notify?.('koBoomerang', 1);
          const st = this.economy.data.stats || (this.economy.data.stats = {});
          st.weaponKos = (st.weaponKos || 0) + 1;
          this.economy.save?.();
          this.addXp(12, 'ko');
        } else {
          this.pedestrians.alarm(thug.x, thug.z, 7);
        }
      }

      // 2) pedestrians (once per throw)
      if (this.pedestrians) {
        const ped = this.pedestrians.hitTest(shot.x, shot.z, BOOMERANG.HIT_RADIUS_PED + 0.15)
          || (Math.hypot(shot.x - shot.px, shot.z - shot.pz) > 0.5
            ? this.pedestrians.hitTest((shot.x + shot.px) / 2, (shot.z + shot.pz) / 2, BOOMERANG.HIT_RADIUS_PED + 0.15)
            : null);
        if (ped && !shot._hitPeds.has(ped)) {
          shot._hitPeds.add(ped);
          ped.fleeT = 5.5;
          ped.hitCd = 3;
          this.audio?.sfxBoomerang?.('hit');
          this.effects?.burst?.(this._v.hit.set(ped.wx, 1.15, ped.wz), { count: 8, colors: [0xffd447, 0xffffff], speed: [2, 4], up: 3, size: [0.12, 0.24], life: [0.25, 0.45], gravity: 6, radius: 0.3 });
          this.pedestrians.alarm(ped.wx, ped.wz, 10, 6);
          this._floaterWorld?.({ text: '回旋镖打路人！', variant: 'danger', world: new THREE.Vector3(ped.wx, 1.5, ped.wz), lift: 1.2 });
          this._addHeat(1, '殴打路人！');
          this.achievements?.notify?.('punchHit', 1);
        }
      }

      // 3) parked cars / live traffic (once per vehicle per throw)
      for (const pc of this.parkedCars.list) {
        if (pc.taken || shot._hitCars.has(pc)) continue;
        if (Math.abs(pc.x - shot.x) > 3 || Math.abs(pc.z - shot.z) > 3) continue;
        if (!boomerangHits(shot, pc, BOOMERANG.HIT_RADIUS_CAR)) continue;
        shot._hitCars.add(pc);
        this.audio?.sfxBoomerang?.('hit');
        this.audio?.sfxHorn?.(0.2, pc.type === 'bus' || pc.type === 'delivery', 0, true);
        this.effects?.ring?.(this._v.hit.set(shot.x, 0.9, shot.z), [0xffd447, 0xffffff], 1.0, 6);
        if (this.elapsed - (this._carHitCd.get(`p${pc.id}`) || -9) > 3) {
          this._carHitCd.set(`p${pc.id}`, this.elapsed);
          this._addHeat(0.5, '砸车泄愤！');
          this.achievements?.notify?.('punchHit', 1);
        }
        this._floaterWorld?.({ text: '咚！', variant: 'score', world: new THREE.Vector3(pc.x, 1.4, pc.z), lift: 1.0 });
      }
      for (const c of this.spawn.cars) {
        if (!c.active || c.skidded || shot._hitCars.has(c)) continue;
        if (Math.abs(c.x - shot.x) > 4 || Math.abs(c.z - shot.z) > 4) continue;
        if (!boomerangHits(shot, c, BOOMERANG.HIT_RADIUS_CAR)) continue;
        shot._hitCars.add(c);
        this.audio?.sfxBoomerang?.('hit');
        this.audio?.sfxHorn?.(0.22, c.type === 'bus' || c.type === 'delivery', 0, true);
        if (this.elapsed - (this._carHitCd.get(`t${c.id}`) || -9) > 3) {
          this._carHitCd.set(`t${c.id}`, this.elapsed);
          this._addHeat(0.5, '砸车泄愤！');
          this.achievements?.notify?.('punchHit', 1);
        }
        this._floaterWorld?.({ text: '咚！', variant: 'score', world: new THREE.Vector3(c.x, 1.4, c.z), lift: 1.0 });
      }
    }
    if (this.boomerangs.some((sh) => !sh.active)) {
      for (const sh of this.boomerangs) if (!sh.active) this._releaseBoomerangMesh(sh);
      this.boomerangs = this.boomerangs.filter((sh) => sh.active);
    }
  }

  /* ------------------------------------------------------------------ */
  /* 4.7 beach stunt combo challenge                                      */
  /* ------------------------------------------------------------------ */

  startStuntChallenge(siteId = 'beach') {
    if (this.state !== GameState.PLAYING || this.dying) return false;
    const p = this.player;
    if (this.stuntChallenge.active) return false;
    const cfg = challengeById(siteId);
    if (p.inside || p.ride || p.sitting) return false;
    if (this.races?.isActive?.()) {
      this.audio?.sfxClick?.();
      this.hud.toast({ title: '比赛进行中', sub: '先完成或放弃当前比赛，再来挑战特技', icon: 'flag', variant: 'banana', duration: 1800 });
      return false;
    }
    if (p.mode === 'car') {
      this.audio?.sfxClick?.();
      this.hud.toast({ title: '需要自行车', sub: '请先下车，再来报名特技挑战', icon: 'bike', variant: 'banana', duration: 1800 });
      return false;
    }
    this._cancelRingToss({ silent: true });
    if (p.mode === 'foot') {
      const type = this.economy.data.bikes?.active || 'standard';
      const st = cfg.start;
      const bike = this.bikes.addTemp(type, st.x, st.z, st.yaw);
      this._mountBike(bike, { silent: true });
      if (this.player.mode !== 'bike') {
        this.bikes.removeTemp(bike);
        this.hud.toast({ title: '无法借用特技车', icon: 'bike', variant: 'banana', duration: 1500 });
        return false;
      }
      this._challengeLoaner = bike;
      p.x = st.x;
      p.z = st.z;
      p.yaw = st.yaw;
      p.speed = 0;
      p.steerVis = 0;
      p.jumpY = 0;
      p.jumpVel = 0;
      p.grounded = true;
      p.knockVx = 0;
      p.knockVz = 0;
      p.groundY = groundHeightAt(st.x, st.z, 0);
      this.pelican.root.position.set(p.x, p.groundY, p.z);
      this.pelican.root.rotation.y = p.yaw;
      this.cameraCtrl.resetChase(this._viewState(0, 0), true);
    }
    p.attackCooldown = 0;
    this.stuntChallenge.start(cfg.id);
    this.audio?.sfxPowerUp?.('boost');
    this.lastHappyT = this.elapsed;
    const goldMin = Math.max(...cfg.tiers.map((t) => t.min));
    this.hud.toast({
      title: `${cfg.name}开始！`,
      sub: `${cfg.duration} 秒内冲上飞坡做转体 / 后空翻 · 转体 1 分 / 后空翻 3 分 / 连招 +2 · ${goldMin} 分金牌`,
      icon: 'sparkles', variant: 'phase', duration: 3000,
    });
    this._floaterWorld?.({
      text: `${cfg.shortName}特技挑战！`,
      sub: `${cfg.duration} 秒 · 冲坡做动作`,
      variant: 'golden',
      world: new THREE.Vector3(p.x, (p.groundY || 0) + 2.2, p.z),
      lift: 1.2,
    });
    return true;
  }

  _removeChallengeLoaner() {
    const bike = this._challengeLoaner;
    this._challengeLoaner = null;
    if (!bike) return;
    if (this.player.currentBike === bike) this._dismountBike?.({ silent: true });
    this.bikes?.removeTemp?.(bike);
  }

  _cancelStuntChallenge({ silent = false } = {}) {
    const was = Boolean(this.stuntChallenge?.active);
    this.stuntChallenge?.cancel?.();
    this.hud?.hideChallenge?.();
    this._removeChallengeLoaner();
    if (was && !silent) {
      this.hud?.toast({ title: '已退出特技挑战', sub: '随时可以回到沙滩 / 码头 / 球场的挑战牌重新报名', icon: 'bolt', variant: 'info', duration: 1800 });
    }
  }

  _finishStuntChallenge(result) {
    const res = result || this.stuntChallenge.evaluate();
    const cfg = challengeById(res.siteId || this.stuntChallenge.siteId || 'beach');
    const st = this.economy.data.stats || (this.economy.data.stats = {});
    if (!st.stuntChallengeBests || typeof st.stuntChallengeBests !== 'object') st.stuntChallengeBests = { beach: 0, quay: 0, court: 0 };
    const prevBest = Number(st.stuntChallengeBests[cfg.id] || 0);
    const score = res.score || 0;
    const isRecord = score > prevBest;
    st.stuntChallengeBests[cfg.id] = Math.max(prevBest, score);
    st.stuntChallenges = (st.stuntChallenges || 0) + 1;
    st.stuntChallengeBest = Math.max(st.stuntChallengeBest || 0, score);
    if (res.coins > 0) this.economy.addCoins(res.coins);
    if (res.xp > 0) this.addXp(res.xp, 'stunt');
    // 4.10: daily stunt challenge — first completion of today's featured site pays a bonus
    let dailyClaimed = null;
    const todayKey = localDayKey();
    const dailyNow = dailyStatus(this.economy.data, todayKey);
    if (dailyNow.siteId === cfg.id && !dailyNow.done) {
      const claim = claimDaily(this.economy.data, todayKey);
      if (claim.ok) {
        dailyClaimed = claim;
        this.economy.addCoins(claim.bonusCoins);
        this.addXp(claim.bonusXp, 'stunt');
        st.dailyChallenges = (st.dailyChallenges || 0) + 1;
        this.achievements?.notify?.('dailyChallenge', 1);
      }
    }
    this.economy.save();
    this.achievements?.notify?.('stuntChallenge', 1);
    if (res.tierId === 'gold') this.achievements?.notify?.('stuntChallengeGold', 1);
    if (STUNT_CHALLENGES.every((c) => (st.stuntChallengeBests[c.id] || 0) > 0)) this.achievements?.notify?.('stuntChallengeAll', 1);
    const p = this.player;
    const pos = this._v.hit.set(p.x, (p.groundY || 0) + 1.6, p.z);
    const recordTxt = isRecord && score > 0 ? ' · 新纪录！' : '';
    if (res.tier) {
      this.audio?.sfxMissionComplete?.();
      this.pelican?.ringBell?.();
      this.effects?.celebrate?.(pos);
      this.effects?.ring?.(pos, [res.tier.color, 0xffe066, 0xffffff], 3.2, 20);
      this.effects?.confetti?.(pos, [res.tier.color, 0xffd447, 0xfff3df]);
      const dailyTxt = dailyClaimed ? ` · 每日挑战 +¥${dailyClaimed.bonusCoins} / +${dailyClaimed.bonusXp} EXP` : '';
      this.hud.toast({
        title: `${cfg.name} · ${res.name}！`,
        sub: `${score} 分${recordTxt} · +¥${res.coins} · +${res.xp} EXP${dailyTxt}`,
        icon: res.tierId === 'gold' ? 'trophy' : 'medal',
        variant: 'golden', duration: 3200,
      });
      this.lastHappyT = this.elapsed;
    } else {
      this.audio?.sfxMissionFail?.();
      const bronzeMin = Math.min(...cfg.tiers.map((t) => t.min));
      const dailyTxt = dailyClaimed ? ` · 每日挑战 +¥${dailyClaimed.bonusCoins} / +${dailyClaimed.bonusXp} EXP` : '';
      this.hud.toast({
        title: `${cfg.name}结束`,
        sub: `${score} 分${recordTxt} · 铜牌需要 ${bronzeMin} 分，再来一次吧${dailyTxt}`,
        icon: 'bolt', variant: 'banana', duration: 2600,
      });
    }
    this._floaterWorld?.({
      text: res.tier ? res.name : '挑战结束',
      sub: `${res.score} 分`,
      variant: res.tier ? 'golden' : 'score',
      world: this._v.hit.set(p.x, (p.groundY || 0) + 2.0, p.z),
      lift: 1.6,
    });
    this.hud?.hideChallenge?.();
    this._removeChallengeLoaner();
  }

  /* ------------------------------------------------------------------ */
  /* 4.7 carnival lucky ring toss                                         */
  /* ------------------------------------------------------------------ */

  startRingToss(prompt) {
    if (this.state !== GameState.PLAYING || this.dying) return false;
    const p = this.player;
    if (p.mode !== 'foot' || p.inside || p.ride || p.sitting) return false;
    if (this.ringToss?.active) return false;
    if (this.stuntChallenge?.active) {
      this.hud.toast({ title: '特技挑战进行中', sub: '先完成特技挑战，再来套圈吧', icon: 'sparkles', variant: 'banana', duration: 1800 });
      return false;
    }
    const price = Number.isFinite(prompt?.price) ? prompt.price : RING_TOSS.cost;
    if (!this.economy.spend(price)) {
      this.audio?.sfxClick?.();
      this.hud.toast({ title: '金币不够', sub: `幸运套圈需要 ¥${price}`, icon: 'coin', variant: 'banana', duration: 1600 });
      return false;
    }
    this.economy.save?.();
    this.ringStall = { x: Number.isFinite(prompt?.x) ? prompt.x : 295.6, z: Number.isFinite(prompt?.z) ? prompt.z : 234.2 };
    this.ringToss.start();
    p.attackCooldown = 0;
    this.hud.setAttackOverride?.('投圈', 'trophy');
    this.audio?.sfxCoin?.();
    this.hud.toast({
      title: '幸运套圈开始！',
      sub: `-¥${price} · ${RING_TOSS.rings} 个圈 · 指针滑到中心时按 J / 点击「投圈」`,
      icon: 'sparkles', variant: 'phase', duration: 2600,
    });
    return true;
  }

  _updateRingToss(dt) {
    const rt = this.ringToss;
    if (!rt?.active) return;
    const p = this.player;
    if (p.mode !== 'foot' || p.inside || p.ride || p.sitting || this.dying) {
      this._cancelRingToss({ silent: true });
      return;
    }
    if (this.ringStall && Math.hypot(p.x - this.ringStall.x, p.z - this.ringStall.z) > 6.5) {
      this._cancelRingToss({ silent: false });
      return;
    }
    const up = rt.update(dt);
    if (up?.expired) this._finishRingToss(up.summary);
  }

  _throwRing() {
    const rt = this.ringToss;
    if (!rt?.active) return false;
    const p = this.player;
    if (p.attackCooldown > 0) return false;
    const res = rt.throwRing();
    if (!res) return false;
    p.attackCooldown = 0.32;
    this.pelican?.triggerPunch?.();
    this.audio?.sfxPunch?.(false, 'fists');
    // 4.9: visible 3D ring flight from the pelican's hand to the stall pegs
    this.carnival?.throwRingFx?.({
      fromX: p.x, fromZ: p.z, fromY: (p.groundY || 0) + 1.1, result: res,
      index: Math.max(0, RING_TOSS.rings - 1 - (rt.ringsLeft ?? 0)),
    });
    const anchor = this._v.hit.set(
      this.ringStall?.x ?? p.x,
      1.35,
      (this.ringStall?.z ?? p.z) + 2.2,
    );
    if (res.coins > 0) this.economy.addCoins(res.coins);
    if (res.xp > 0) this.addXp(res.xp, 'carnival');
    const st = this.economy.data.stats || (this.economy.data.stats = {});
    if (res.landed) st.ringTossRings = (st.ringTossRings || 0) + 1;
    if (res.id === 'perfect') st.ringTossPerfects = (st.ringTossPerfects || 0) + 1;
    this.economy.save();
    if (res.landed) {
      this.audio?.sfxCollect?.(res.id === 'perfect' ? 'golden' : 'small');
      this.effects?.ring?.(anchor, [0x22d3ee, 0xffd447, 0xffffff], 1.4 + res.tier * 0.5, 8 + res.tier * 4);
      this.effects?.confetti?.(anchor, [0x22d3ee, 0xff8a5c, 0xffd447, 0xfff3df]);
      if (res.id === 'perfect') this.audio?.sfxPowerUp?.('shield');
      this.lastHappyT = this.elapsed;
    }
    this._floaterWorld?.({
      text: res.label,
      sub: res.coins > 0 ? `+¥${res.coins} · +${res.xp} EXP` : '谢谢惠顾',
      variant: res.id === 'perfect' ? 'golden' : res.landed ? 'bonus' : 'score',
      world: anchor,
      lift: 1.2,
    });
    if (res.done) this._finishRingToss(res.summary);
    return true;
  }

  _finishRingToss(summary) {
    const rt = this.ringToss;
    const res = summary || (rt?.finish?.() || null);
    rt?.cancel?.();
    this.hud.hideRingToss?.();
    this.hud.setAttackOverride?.(null);
    this._syncWeaponHud();
    if (!res) return;
    const st = this.economy.data.stats || (this.economy.data.stats = {});
    st.ringTossGames = (st.ringTossGames || 0) + 1;
    let bonusCoins = 0;
    let bonusXp = 0;
    if (res.allBonus) {
      bonusCoins = res.bonusCoins ?? RING_TOSS.allBonus.coins;
      bonusXp = res.bonusXp ?? RING_TOSS.allBonus.xp;
      if (bonusCoins > 0) this.economy.addCoins(bonusCoins);
      if (bonusXp > 0) this.addXp(bonusXp, 'carnival');
    }
    this.economy.save();
    this.achievements?.notify?.('ringTossPlay', 1);
    if (res.landed >= RING_TOSS.rings) this.achievements?.notify?.('ringTossAll', 1);
    if (res.perfects >= RING_TOSS.rings) this.achievements?.notify?.('ringTossPerfect3', 1);
    const p = this.player;
    const pos = this._v.hit.set(p.x, (p.groundY || 0) + 1.7, p.z);
    if (res.allBonus) {
      this.audio?.sfxMissionComplete?.();
      this.pelican?.ringBell?.();
      this.effects?.celebrate?.(pos);
      this.effects?.ring?.(pos, [0x22d3ee, 0xffd447, 0xffffff], 3.4, 22);
      this.effects?.confetti?.(pos, [0x22d3ee, 0xff8a5c, 0xffd447, 0xfff3df]);
      this.lastHappyT = this.elapsed;
    } else if (res.landed > 0) {
      this.audio?.sfxCash?.();
    } else {
      this.audio?.sfxClick?.();
    }
    const bonusTxt = res.allBonus ? `（含三环全中奖励 +¥${bonusCoins} · +${bonusXp} EXP）` : '';
    this.hud.toast({
      title: res.allBonus ? `幸运套圈 · ${res.title}` : '幸运套圈结束',
      sub: `套中 ${res.landed}/${RING_TOSS.rings} · 本轮共 +¥${res.coins} · +${res.xp} EXP${bonusTxt}`,
      icon: res.allBonus ? 'trophy' : 'sparkles',
      variant: res.allBonus ? 'golden' : res.landed > 0 ? 'combo' : 'banana',
      duration: res.allBonus ? 3000 : 2200,
    });
    this._floaterWorld?.({
      text: res.allBonus ? res.title : `套中 ${res.landed} 环`,
      sub: `+¥${res.coins}${res.xp ? ` · +${res.xp} EXP` : ''}`,
      variant: res.allBonus ? 'golden' : res.landed > 0 ? 'bonus' : 'score',
      world: this._v.hit.set(p.x, (p.groundY || 0) + 2.0, p.z),
      lift: 1.4,
    });
  }

  _cancelRingToss({ silent = false } = {}) {
    const rt = this.ringToss;
    const was = Boolean(rt?.active);
    rt?.cancel?.();
    if (was) {
      this.hud.hideRingToss?.();
      this.hud.setAttackOverride?.(null);
      this._syncWeaponHud();
      if (!silent) {
        this.hud.toast({ title: '离开了套圈摊', sub: '本轮套圈已结束', icon: 'sparkles', variant: 'info', duration: 1600 });
      }
    }
  }

  /** Distance / speed / airtime tracking → achievement events (flushed every 0.3 s). */
  _updateGrowth(dt) {
    const p = this.player;
    const g = this._growth || (this._growth = { walk: 0, bike: 0, drive: 0, night: 0, air: 0, speedCar: 0, bikeSpeed: 0, t: 0, swim: false });
    const foot = p.mode === 'foot' && !p.inside && !p.sitting;
    const inCar = p.mode === 'car' && this.vehicle;
    if (foot && Math.abs(p.speed) > 0.2) g.walk += Math.abs(p.speed) * dt;
    else if (p.mode === 'bike') {
      const sp = Math.abs(p.speed);
      g.bike += sp * dt;
      if (!p.grounded) g.air += dt;
      g.bikeSpeed = Math.max(g.bikeSpeed, sp * 3.6);
    } else if (inCar) {
      const sp = Math.abs(this.vehicle.speed);
      g.drive += sp * dt;
      if (this.sky.night > 0.5) g.night += sp * dt;
      g.speedCar = Math.max(g.speedCar, sp * 3.6);
      if (this.sky.storm > 0.45) this.achievements.notify('stormDrive', 1);
    }
    if (p.swimming && !g.swim) { g.swim = true; this.achievements.notify('swim', 1); }
    g.t += dt;
    if (g.t >= 0.3) {
      g.t = 0;
      // 4.3: persist cumulative travel records (read by chapter goals & long-term stats)
      const rec = this.economy.data.records;
      const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
      let dirty = false;
      if (g.walk > 0.01) { rec.walkDist = n(rec.walkDist) + g.walk; this.achievements.notify('walkDist', g.walk); dirty = true; }
      if (g.bike > 0.01) { rec.bikeDist = n(rec.bikeDist) + g.bike; this.achievements.notify('bikeDist', g.bike); dirty = true; }
      if (g.drive > 0.01) { rec.driveDist = n(rec.driveDist) + g.drive; this.achievements.notify('driveDist', g.drive); dirty = true; }
      if (g.night > 0.01) this.achievements.notify('nightDrive', g.night);
      if (g.air > 0.01) { rec.airTime = n(rec.airTime) + g.air; this.achievements.notify('airTime', g.air); dirty = true; }
      if (g.speedCar > 0) this.achievements.notify('speedCar', g.speedCar);
      if (g.bikeSpeed > 0) this.achievements.notify('bikeSpeed', g.bikeSpeed);
      const top = Math.max(g.speedCar, g.bikeSpeed);
      if (top > (rec.bestSpeed || 0)) {
        rec.bestSpeed = Math.round(top);
        dirty = true;
      }
      if (dirty) this.economy.save();
      g.walk = g.bike = g.drive = g.night = g.air = 0; g.speedCar = 0; g.bikeSpeed = 0;
      this._updateVisits();
    }
  };

  /** Landmark / district visits (first time grants XP + feeds exploration achievements). */
  _updateVisits() {
    const p = this.player;
    if (p.inside) return;
    const x = p.x, z = p.z;
    const visited = this.economy.data.stats.visits || (this.economy.data.stats.visits = {});
    const mark = (id, label) => {
      if (visited[id]) return;
      visited[id] = true;
      this.economy.save();
      this.addXp(5, 'visit');
      this.hud?.toast({ title: `发现地标：${label}`, sub: '+5 EXP · 已记录到探索图鉴', icon: 'flag', variant: 'info', duration: 1700 });
      if (id === 'harbor') this.achievements.notify('visitHarbor', 1);
      if (id === 'beach') this.achievements.notify('visitBeach', 1);
      if (id === 'pier') this.achievements.notify('visitPier', 1);
    };
    const dist = (ax, az) => Math.hypot(x - ax, z - az);
    if (dist(17, 17) < 11.5) mark('park', '中央公园');
    if (dist(-85, 17) < 12) mark('court', '街头球场');
    if (dist(46, 38) < 9) mark('cinema', '星光影院');
    if (dist(85, -2.5) < 10) mark('police', '警察局');
    if (dist(-88, -72.5) < 11) mark('arcade', '星光电玩城');
    if (x > 282 && x <= 300 && z >= 60 && z <= 240) mark('beach', '阳光沙滩');
    if (x >= 290 && x <= 335 && z >= 12 && z <= 26) mark('pier', '木栈码头');
    if (dist(288, -92) < 12) mark('lighthouse', '海角灯塔');
    if (dist(290.5, 227) < 15.5) mark('carnival', '海滨嘉年华');
    if (x > 262 && x < 290 && z > 184 && z < 220) mark('tunnel', '穿山隧道');
    if (x > 178 && x <= 300 && !(x > 282 && z >= 60)) mark('harbor', '海港新区');
  }

  /* ------------------------- 4.1 waypoint navigation ----------------------- */

  /** Radar range (metres) for the current mode — shared by drawing and click inverse-mapping. */
  _radarRange(mode = this.player.mode) {
    return radarRangeForMode(mode);
  }

  _onRadarClick(e) {
    this._waypoints?.onRadarClick(e);
  }

  setWaypoint(x, z) {
    this._waypoints?.set(x, z);
  }

  clearWaypoint() {
    this._waypoints?.clear();
  }

  _updateWaypoint(dt) {
    this._waypoints?.update(dt);
  }

  /** 4.2 pause menu shortcuts: open the profile / mission board on top of the pause screen. */
  _openProfileFromPause() {
    if (this.state !== GameState.PAUSED || this.menus.isOpen()) return;
    this.audio.unlock();
    this.audio.sfxButton();
    this.menus.openProfile('growth');
  }

  _openMissionsFromPause() {
    if (this.state !== GameState.PAUSED || this.menus.isOpen()) return;
    this.audio.unlock();
    this.audio.sfxButton();
    this.menus.openMissions();
  }

  /** 4.2: per-frame update while riding a carnival ride (Ferris wheel / carousel). */
  onPauseKey() {
    if (this.menus.isOpen()) {
      if (this.menus.kind === 'bail') { this.audio.sfxClick(); return; }
      this.audio.sfxClick();
      this.menus.close();
      return;
    }
    if (this.modals.isOpen()) {
      this.audio.sfxClick();
      this.modals.close();
      return;
    }
    if (this.state === GameState.PLAYING) {
      this.audio.unlock();
      this.pauseRun();
    } else if (this.state === GameState.PAUSED) {
      this.audio.sfxButton();
      this.resumeRun();
    }
  }

  onEnterKey() {
    if (this.modals.isOpen()) return;
    if (this.state === GameState.MENU) this.startRun();
    else if (this.state === GameState.GAME_OVER) this.restartRun();
    else if (this.state === GameState.PAUSED) this.resumeRun();
  }

  toggleCamera() {
    if (this.player?.inside) return;
    if (this.state !== GameState.PLAYING) return;
    const overhead = this.cameraCtrl.toggleView();
    this.hud.setViewLabel(overhead ? '俯视' : '追尾');
    this.audio.sfxClick();
  }

  onFlick(dir) {
    if (this.state !== GameState.PLAYING || this.dying) return;
    this._flickSteer = dir;
    this._flickT = 0.3;
  }

  _beginDying() {
    if (this.dying) return;
    this.dying = true;
    this.deathTimer = 1.0;
    this._cancelStuntChallenge({ silent: true });
    this._cancelRingToss({ silent: true });
    this.player.boostT = 0;
    this.player.boosting = false;
    this.player.trickSpin = 0;
    this.player.trickFlip = 0;
    this._resetInputs();
    this.cameraCtrl.addShake(0.7);
  }

  _finishGameOver() {
    this.state = GameState.GAME_OVER;
    this._setAppState(GameState.GAME_OVER);
    this.dying = false;
    this.player.jumpY = 0;
    this.player.jumpVel = 0;
    this.player.grounded = true;
    this.player.knockVx = 0;
    this.player.knockVz = 0;
    this.player.speed = 0;
    this.pelican.root.position.y = this.player.groundY || 0;
    this.pelican.root.visible = true;
    this.stealMarker.visible = false;
    this.audio.setRiding(false, 0, 0);
    this.audio.setEngine(false, 'car', 0, 0);
    this.audio.setSiren(false, 0);
    this.audio.setScene('GAME_OVER');

    this.stats.games += 1;
    this.stats.totalFish += this._runStats?.fish || 0;
    this.stats.totalDiscover = (this.stats.totalDiscover || 0) + (this._runStats?.discoveries || 0);
    saveStats(this.stats);

    // Police bust: if the pelican can afford bail, offer the jail / bail dialog instead.
    if (this.lastHitCause === 'police') {
      const fine = Math.min(600, 120 + 80 * Math.max(1, this.wantedStars));
      if (this.economy.canAfford(fine)) {
        this.hud.hide();
        this.audio.sfxGameOver();
        this.menus.openBail({ fine, stars: Math.max(1, this.wantedStars) });
        this._syncSettingsUI();
        return;
      }
    }
    this.hud.hide();
    this.gameOverUI.show({
      time: this.elapsed,
      reason: this.lastHitCause,
      level: this.progression.level,
      coins: this.economy.coins,
      kills: this.economy.data.stats.ko || 0,
    });
    this.audio.sfxGameOver();
    this._syncSettingsUI();
  }

  /* ------------------------------------------------------------------ */
  /* Actions                                                              */
  /* ------------------------------------------------------------------ */

  tryJump() {
    if (this.state !== GameState.PLAYING || this.dying) return false;
    const p = this.player;
    if (p.ride) { this.carnival.endRide('manual'); return false; }
    if (p.sitting) { this.interactions.standUp(); return false; }
    if (p.mode === 'car') {
      // Space in a car: friendly horn!
      this.audio.sfxHorn(0.3, ['bus', 'delivery', 'truck', 'firetruck', 'ambulance'].includes(p.vehicle?.type), 0, true, p.vehicle?.engineType);
      return false;
    }
    const foot = p.mode === 'foot';
    if (foot && p.swimming) return false;
    const gm = this.progression.mods();
    // 4.0: Double Jump special skill — one extra hop mid-air (foot or bike)
    if (!p.grounded) {
      if (gm.doubleJump && (p.jumpCount || 0) < 2) {
        p.jumpCount = (p.jumpCount || 0) + 1;
        p.jumpVel = (foot ? FOOT_JUMP_VELOCITY : JUMP_VELOCITY) * 0.92 * gm.jumpMul;
        this.pelican.triggerBoost?.();
        this.audio.sfxJump();
        this.effects.ring(this._v.hit.set(p.x, (p.groundY || 0) + 0.5 + p.jumpY, p.z), [0xffe066, 0x7be8ff, 0xffffff], 1.8, 10);
        this._floaterWorld({ text: '二段跳！', variant: 'bonus', world: new THREE.Vector3(p.x, (p.groundY || 0) + p.jumpY + 1.6, p.z), lift: 1.2 });
        return true;
      }
      return false;
    }
    p.grounded = false;
    p.jumpCount = 1;
    p.trickSpin = 0;
    p.trickFlip = 0;
    if (foot && !p.inside && Math.abs(p.speed) > 1.6) {
      // running jump → forward somersault vault (clears low obstacles & benches)
      p.jumpVel = 6.6 * gm.jumpMul;
      this.pelican.triggerVault();
    } else {
      p.jumpVel = foot ? FOOT_JUMP_VELOCITY * gm.jumpMul : Math.max(JUMP_VELOCITY, this._bikeStats().jump);
    }
    if (!foot) {
      this._jumpOver.clear();
      this.achievements?.notify('bikeJump', 1);
      this.stunts?.hintOnce();
    }
    this.audio.sfxJump();
    this.effects.jumpDust(this._v.hit.set(p.x, (p.groundY || 0) + 0.05, p.z), foot ? 5 : 8, foot ? 0.7 : 0.9);
    this.hud._tipEl?.classList.remove('visible');
    return true;
  }

  _onLand() {
    const p = this.player;
    p.jumpCount = 0;
    const stuntRes = this.stunts?.onLand(p);
    if (stuntRes && this.stuntChallenge?.active) {
      const add = this.stuntChallenge.addTrick({ spins: stuntRes.spins, flips: stuntRes.flips });
      if (add) {
        const cpos = this._v.hit.set(p.x, (p.groundY || 0) + 2.2, p.z);
        this.hud.toast({ title: `特技挑战 +${add.points} 分！`, sub: `${add.label} · 总分 ${add.total} 分`, icon: 'sparkles', variant: 'combo', duration: 1600 });
        this._floaterWorld?.({ text: `+${add.points} 分`, sub: `挑战总分 ${add.total}`, variant: 'golden', world: cpos, lift: 1.4 });
        this.effects?.ring?.(cpos, [0xfb923c, 0xffd447, 0xffffff], 2.0, 12);
      }
    }
    this.pelican.triggerLand();
    this.audio.sfxLand();
    this.effects.landDust(this._v.hit.set(p.x, 0.05, p.z), 10, 1.15);
    if (p.swimming) this.effects.waterRipple(p.x, -0.02, p.z, 2.4);
    this.cameraCtrl.addShake(0.16);
  }

  tryBoost(free = false) {
    if (this.state !== GameState.PLAYING || this.dying) return false;
    const p = this.player;
    if (p.ride) return false; // no boosting while riding a carnival ride
    if (p.boostT > 0) return false;
    if (!free && p.boostCooldown > 0) {
      this.audio.sfxClick();
      return false;
    }
    const foot = p.mode === 'foot';
    const inCar = p.mode === 'car';
    const gm = this.progression.mods();
    p.boostT = BOOST_DURATION * gm.boostDurMul;
    const boostCd = BOOST_COOLDOWN * gm.boostCdMul;
    p.boostCooldown = free ? Math.max(p.boostCooldown, boostCd * 0.85) : boostCd;
    p.boosting = true;
    this.pelican.triggerBoost();
    if (p.mode === 'bike') {
      this.pelican.ringBell();
      this.audio.sfxBell();
    }
    this.audio.sfxBoost();
    this.cameraCtrl.addShake(0.22);
    this.effects.confetti(this._v.hit.set(p.x, (p.groundY || 0) + 0.5, p.z), [0xffd447, 0xff9a3c, 0x7be8ff, 0xffffff]);
    this.hud.toast({
      title: '冲刺！',
      sub: foot ? '飞毛腿冲刺！小心别撞上来往车辆' : inCar ? '氮气加速！小心别把车撞坏' : '冲呀——挡路的汽车会被撞开',
      icon: 'bolt', variant: 'boost', duration: 1600,
    });
    return true;
  }

  /* ------------------------------------------------------------------ */
  /* Projection helpers                                                   */
  /* ------------------------------------------------------------------ */

  _projectToScreen(worldPos) {
    const v = this._v.proj.copy(worldPos).project(this.sm.camera);
    if (v.z > 1.2 || v.z < -1) return null;
    return { x: (v.x * 0.5 + 0.5) * this.sm.width, y: (-v.y * 0.5 + 0.5) * this.sm.height };
  }

  _floaterWorld({ text, sub = '', variant = 'score', world, lift = 0 }) {
    const w = this._v.proj.copy(world);
    w.y += lift;
    const s = this._projectToScreen(w);
    if (!s) return;
    this._floaterSide = -(this._floaterSide || 0) || 1;
    const x = clamp(s.x + this._floaterSide * 30, 54, this.sm.width - 54);
    const y = clamp(s.y + (this._floaterSide > 0 ? 0 : -14), 120, this.sm.height - 160);
    this.hud.spawnFloater({ text, sub, x, y, variant });
  }

  _viewState(steer = 0, boost = 0) {
    const p = this.player;
    const vs = this._v.viewState;
    vs.x = p.x;
    vs.z = p.z;
    vs.yaw = p.yaw;
    vs.speed = p.speed;
    vs.boost = boost;
    vs.steer = steer;
    vs.jumpY = p.jumpY || 0;
    vs.aspect = this.sm.aspect;
    vs.mode = p.mode;
    vs.groundY = p.groundY || 0;
    vs.inside = p.inside || null;
    vs.camBounds = p.inside ? this.interiors.camBounds() : null;
    return vs;
  }

  /* ------------------------------------------------------------------ */
  /* Main frame                                                           */
  /* ------------------------------------------------------------------ */

  /** Emotion for the pelican's facial animation (eyes, brows, beak). */
  /** 4.1: current ambience / music region for the adaptive audio director. */
  _regionNow() {
    const p = this.player;
    if (!p) return 'city';
    if (p.inside) return 'inside';
    const x = p.x, z = p.z;
    if (x > 178) {
      if (x > 268 && x < 284 && z > 186 && z < 216) return 'tunnel';
      if ((x >= 288 && x <= 336 && z >= 12 && z <= 26) || (x >= 280 && z >= 60 && z <= 240)) return 'beach';
      return 'harbor';
    }
    if (x > 4.5 && x < 29.5 && z > 4.5 && z < 29.5) return 'park';
    return 'city';
  }

  _emotionNow() {
    const p = this.player;
    if (this.dying || this.pelican.anim.hitT > 0) return 'hurt';
    if (this.elapsed - this.lastHappyT < 1.8) return 'happy';
    if (this.elapsed - this.lastAttackT < 0.6) return 'angry';
    if (this.wantedStars > 0 && (this.police.nearestPlayer ?? this.police.nearest) < 26) return 'scared';
    if (p.swimming) return 'happy';
    if (p.sitting) return 'happy';
    if (this.sky && this.sky.night > 0.7 && p.mode === 'foot' && Math.abs(p.speed) < 0.2) return 'sleepy';
    return 'neutral';
  }

  _frame(dt) {
    this.time += dt;
    this.env.update(dt, this.time, this.cameraCtrl.overheadBlend, this.sky);
    // 4.1: adaptive signal timing (shorter night cycle when the streets are quiet)
    this.cityGrid.setSignalNight?.(this.sky ? this.sky.night > 0.6 : false);
    this.cityGrid.update(dt, this.time);
    if (this.state === GameState.PLAYING && !this.menus.isOpen()) {
      this.cityLife.update(dt, this.time);
      this.npcSchedule.update(dt, this.time);
    }
    this.pedestrians.update(dt, this.time, this.player, { game: this, rain: this.sky.rain, night: this.sky.night, wanted: this.wantedStars, cars: this.spawn.cars });
    this.lighting.follow(this.player.x, this.player.z);
    this.sky.update(dt, this.time);
    this.nightLights.update(dt, this.sky, this.time, this.sm.preset.lightPools);
    this.sm.post?.setMood?.(this.sky.grade, this.sky.night);
    this.outerWorld.setEnvironment(this.sky.out);
    this.outerWorld.update(dt, this.time);
    if (this.carnival) this.carnival.update(dt, this.time, this.sky.night);
    const indoors = Boolean(this.player.inside);
    this.weatherFx.update(dt, this.time, this.sm.camera, {
      rain: indoors ? 0 : this.sky.rain, wetness: indoors ? 0 : this.sky.wetness, wind: this.sky.wind, storm: this.sky.storm,
    });

    this.interiors.update(dt, this.time, this.sky.night);
    if (this.state === GameState.MENU) this._updateMenu(dt);
    else if (this.state === GameState.PLAYING && !this.menus.isOpen()) this._updatePlaying(dt);
    else {
      if (this.state === GameState.PAUSED || this.menus.isOpen()) this.pelican.update(dt, { speed: 0, menu: false, grounded: true, onFoot: this.player.mode !== 'bike', driving: this.player.mode === 'car' });
      this.cameraCtrl.update(dt, this._viewState(0, 0));
    }
    if (this.state === GameState.PLAYING) {
      this._frameCount++;
      if ((this._frameCount & 1) === 0) {
        const pl = this.player;
        this.radar.draw({
          x: pl.x, z: pl.z, yaw: pl.yaw, mode: pl.mode,
          range: this._radarRange(pl.mode),
          bikes: this.bikes.list, cars: this.spawn.cars, police: this.police.cars, thugs: this.thugs.list, elapsed: this.elapsed,
          mission: this.missions ? this.missions.radarInfo() : null,
          events: this.events ? this.events.radarInfo() : null,
          race: this.races ? this.races.radarInfo() : null,
          job: this.jobs ? this.jobs.radarInfo() : null,
          challenge: this.stuntChallenge?.active ? { x: this.stuntChallenge.config.spot.x, z: this.stuntChallenge.config.spot.z, color: this.stuntChallenge.config.color } : null,
          wantedSearch: this.wantedStars > 0 && this.wantedSearch?.active && this.wantedSearch.radius > 0
            ? { x: this.wantedSearch.x, z: this.wantedSearch.z, radius: this.wantedSearch.radius } : null,
          waypoint: this.waypoint,
          spikes: this.police?.radarSpikes?.() || [],
          collectibles: this.collectibles ? this.collectibles.radarInfo(pl, pl.mode === 'car' ? 90 : 64) : null,
          inside: pl.inside || null,
        });
      }
    }

    // Overhead camera climbs high above the city: push the fog back so the map
    // stays crisp instead of washing out at portrait/tablet aspect ratios.
    const fog = this.sm.scene.fog;
    if (fog) {
      const camY = this.sm.camera.position.y;
      fog.near = Math.max(this.sky.fogNearBase || 118, camY * 1.12);
      fog.far = Math.max(this.sky.fogFarBase || 330, camY * 2.75);
    }

    this.effects.update(dt, this.sm.camera, this.sm.renderer);
    this.sm.render(dt);
  }

  _updateMenu(dt) {
    const p = this.player;
    this._menuDist = (this._menuDist + MENU_SPEED * dt) % MENU_LOOP_LENGTH;
    const pose = menuPose(this._menuDist, this._menuOut);
    p.x = pose.x;
    p.z = pose.z;
    p.yaw = pose.yaw;
    p.mode = 'bike';
    p.speed = MENU_SPEED;
    p.steerVis = 0;
    p.jumpY = 0;
    if (p.mode === 'bike' && this.pelican.onFoot) this.pelican.setOnFoot(false);
    this.pelican.root.position.set(p.x, 0, p.z);
    this.pelican.root.rotation.y = p.yaw;
    this.pelican.update(dt, { speed: MENU_SPEED, menu: true, steer: 0, accel: 0.25, boosting: false, shield: false, grounded: true, jumpVel: 0, onFoot: false });
    this.cameraCtrl.update(dt, this._viewState(0, 0));
    this.audio.setRiding(false, 0, 0);
  }

  _updatePlaying(dt) {
    const p = this.player;
    if (p.ride) { this.rides.update(dt); return; }
    const d = this.difficulty;
    const simDt = this.dying ? dt * 0.55 : dt;
    if (!this.dying) this.elapsed += dt;
    const foot = p.mode === 'foot';
    const inCar = p.mode === 'car';
    const gm = this.progression.mods();

    // ---------- Timers ----------
    if (p.boostCooldown > 0) p.boostCooldown = Math.max(0, p.boostCooldown - dt);
    if (p.boostT > 0) {
      p.boostT = Math.max(0, p.boostT - dt);
      if (p.boostT === 0) this.hud.toast({ title: '冲刺结束', sub: foot ? '继续探索这座城市吧' : '继续在城市里自由骑行吧', icon: 'check', variant: 'combo', duration: 1300 });
    }
    p.boosting = p.boostT > 0;
    {
      const hTick = tickHealth(p, dt);
      p.invulnerable = hTick.invulnerable;
      p.shieldT = hTick.shieldT;
      p.shieldHp = hTick.shieldHp;
      if (hTick.shieldExpired) this.hud.toast({ title: '护盾消失', sub: '护甲已耗尽，注意躲避车辆', icon: 'shield', variant: 'combo', duration: 1400 });
    }
    if (p.curbCooldown > 0) p.curbCooldown = Math.max(0, p.curbCooldown - dt);
    if (p.actionCooldown > 0) p.actionCooldown = Math.max(0, p.actionCooldown - dt);
    if (p.attackCooldown > 0) p.attackCooldown = Math.max(0, p.attackCooldown - dt);
    if (p.magnetT > 0) p.magnetT = Math.max(0, p.magnetT - dt);
    // 4.7: timed stunt challenge + ring-toss minigame clocks
    if (this.stuntChallenge?.active) {
      const scUp = this.stuntChallenge.update(dt);
      if (scUp.ended) this._finishStuntChallenge(scUp.result);
    }
    if (this.ringToss?.active) this._updateRingToss(dt);
    if (this.shots.length) this._updateShots(dt);
    if (this.boomerangs.length) this._updateBoomerangs(dt);

    // ---------- Jump physics ----------
    if (!p.grounded) {
      p.jumpVel -= JUMP_GRAVITY * dt;
      p.jumpY += p.jumpVel * dt;
      if (p.jumpY <= 0) {
        p.jumpY = 0;
        p.jumpVel = 0;
        p.grounded = true;
        this._onLand();
      }
    }

    // ---------- Steering ----------
    let steerIn = 0;
    if (!this.dying) {
      if (this.keys.steerLeft) steerIn -= 1;
      if (this.keys.steerRight) steerIn += 1;
      if (this._flickT > 0) {
        this._flickT -= dt;
        steerIn += this._flickSteer * 0.9;
      }
      steerIn = clamp(steerIn, -1, 1);
    }
    p.steerInput = steerIn;
    p.steerVis = damp(p.steerVis, steerIn, foot ? 10 : 7.5, dt);

    if (inCar && !this.vehicle) p.mode = 'foot';
    if (p.mode === 'car' && this.vehicle) {
      // =================== DRIVING A CAR ===================
      this._updateCarControl(dt, simDt);
    } else if (foot) {
      // =================== ON FOOT (GTA-style walking) ===================
      let targetSpeed = 0;
      let accelInput = 0;
      if (this.dying) {
        targetSpeed = 0;
        accelInput = -0.2;
      } else if (p.sitting) {
        targetSpeed = 0;
        accelInput = 0;
        if (this.keys.accel || this.keys.brake || Math.abs(steerIn) > 0.5) {
          this.interactions.standUp();
        }
      } else if (p.boosting) {
        targetSpeed = FOOT_BOOST_SPEED * gm.footBoostMul;
        accelInput = 1;
      } else if (this.keys.accel && !this.keys.brake) {
        targetSpeed = FOOT_WALK_SPEED * gm.runSpeedMul;
        accelInput = 0.55;
      } else if (this.keys.brake && !this.keys.accel) {
        targetSpeed = -FOOT_BACK_SPEED;
        accelInput = -0.7;
      }
      p.speed = damp(p.speed, targetSpeed, targetSpeed === 0 ? 12 : p.boosting ? 8.5 : 9, simDt);
      if (Math.abs(p.speed) < 0.03) p.speed = 0;
      p.accelVisual = damp(p.accelVisual, accelInput, 8, dt);

      // Turn on the spot or while strolling (snappier at speed)
      const turnRate = 2.25 + 1.05 * clamp(Math.abs(p.speed) / 5, 0, 1);
      if (!p.sitting) p.yaw -= p.steerVis * turnRate * (p.grounded ? 1 : 0.55) * simDt;

      const fx = Math.sin(p.yaw);
      const fz = Math.cos(p.yaw);
      if (Math.abs(p.speed) > 0.001) {
        const res = this._moveConstrained(p, fx * p.speed * simDt, fz * p.speed * simDt, true);
        if (res === 'blocked') p.speed *= 0.5;
      }
      // Knock-back from being hit by a car
      if (Math.abs(p.knockVx) + Math.abs(p.knockVz) > 0.05) {
        this._moveConstrained(p, p.knockVx * simDt, p.knockVz * simDt, true);
        const k = Math.exp(-5.5 * dt);
        p.knockVx *= k;
        p.knockVz *= k;
      } else {
        p.knockVx = 0;
        p.knockVz = 0;
      }
    } else {
      // =================== RIDING THE BICYCLE ===================
      // 4.0: per-bike stats (10 types) × bike-handling skill multipliers
      const bs = this._bikeStats();
      let targetSpeed;
      let accelInput;
      if (this.dying) {
        targetSpeed = 2.0;
        accelInput = -0.2;
      } else if (p.boosting) {
        targetSpeed = bs.boost;
        accelInput = 1;
      } else if (this.keys.brake && !this.keys.accel) {
        targetSpeed = 0;
        accelInput = -1;
      } else if (this.keys.accel && !this.keys.brake) {
        targetSpeed = bs.max;
        accelInput = 1;
      } else {
        targetSpeed = bs.base;
        accelInput = 0.2;
      }
      if (!p.grounded && !this.dying && !p.boosting) {
        targetSpeed = Math.max(targetSpeed, bs.air);
        accelInput = Math.max(accelInput, 0.75);
      }
      const rate = targetSpeed > p.speed ? (p.boosting ? 6.5 : p.grounded ? 3.4 * bs.accel : 6.0) : this.keys.brake ? 6.0 : 3.6;
      p.speed = damp(p.speed, targetSpeed, rate, simDt);
      if (p.speed < 0.02) p.speed = 0;
      if (!p.boosting && !this.dying) p.speed = Math.min(p.speed, bs.max + 0.2);
      p.accelVisual = damp(p.accelVisual, accelInput, 6, dt);

      // Turn the handlebars on the ground; 4.2: airborne steer spins (A/D) and brake backflips (S)
      if (p.grounded) {
        const steerFactor = clamp(p.speed / 4.2, 0, 1);
        p.yaw -= p.steerVis * bs.turn * steerFactor * (p.speed > bs.max * 0.82 ? 0.82 : 1) * simDt;
      } else if (!this.dying) {
        p.trickSpin = (p.trickSpin || 0) + p.steerVis * TRICK.SPIN_RATE * simDt;
        if (this.keys.brake) p.trickFlip = (p.trickFlip || 0) - TRICK.FLIP_RATE * simDt;
      }

      // Ring boulevard riding assist: with no steering input while riding with the
      // counter-clockwise flow on the ring, gently follow the curve of the road so
      // the pelican can cruise around the whole city hands-free.
      if (!this.dying && steerIn === 0 && p.grounded && p.speed > 1 && isOnRing(p.x, p.z)) {
        const r = Math.hypot(p.x, p.z) || 1;
        const tx = p.z / r; // CCW tangent = (z, −x) / r
        const tz = -p.x / r;
        const fwdDot = Math.sin(p.yaw) * tx + Math.cos(p.yaw) * tz;
        if (fwdDot > 0.2) {
          const targetYaw = Math.atan2(tx, tz);
          p.yaw += wrapAngle(targetYaw - p.yaw) * Math.min(1, simDt * 2.8);
        }
      }

      // Movement (roads, ring, and — GTA-style — sidewalks & parks too; buildings block)
      const fx = Math.sin(p.yaw);
      const fz = Math.cos(p.yaw);
      const step = p.speed * simDt;
      if (step > 0.0005) {
        const res = this._moveConstrained(p, fx * step, fz * step, false);
        if (res === 'blocked') {
          p.speed *= Math.max(0, 1 - 6 * dt);
          if (p.curbCooldown <= 0) {
            p.curbCooldown = 0.55;
            this.audio.sfxClick();
            this.cameraCtrl.addShake(0.1);
          }
        } else if (res === 'slide') {
          p.speed *= Math.max(0, 1 - 0.9 * dt);
        }
      }
    }

    // ---- sea swimming (east beach coast): slower paddling, splashes, no jumping ----
    const inSea = !inCar && !p.inside && p.mode === 'foot' && p.x > 299.0 && p.z > 60 && p.z < 240;
    if (inSea) {
      p.speed = Math.min(p.speed, 2.9);
      if (!p.swimming) {
        this.audio.sfxSplash?.(0.6);
        this.effects.ring(this._v.hit.set(p.x, -0.35, p.z), [0xd7f2ff, 0xffffff], 1.6, 10);
        this.effects.waterRipple(p.x, -0.02, p.z, 2.6);
      }
      p._rippleAcc = (p._rippleAcc || 0) + dt;
      if (p._rippleAcc > 0.42 && Math.abs(p.speed) > 0.5) {
        p._rippleAcc = 0;
        this.effects.waterRipple(p.x + rand(-0.3, 0.3), -0.02, p.z + rand(-0.3, 0.3), 1.3 + Math.min(1, Math.abs(p.speed) / 3));
      }
      p._splashAcc = (p._splashAcc || 0) + dt;
      if (p._splashAcc > 0.22 && Math.abs(p.speed) > 0.4) {
        p._splashAcc = 0;
        this.effects.burst(this._v.hit.set(p.x + rand(-0.35, 0.35), -0.22, p.z + rand(-0.35, 0.35)), { count: 3, colors: [0xffffff, 0xbfeaff], speed: [0.6, 1.6], up: 1.8, size: [0.1, 0.2], life: [0.25, 0.45], gravity: 5, radius: 0.2 });
      }
    } else if (p.swimming) {
      this.audio.sfxSplash?.(0.3);
    }
    p.swimming = inSea;

    // Ground height (sidewalk / park slabs are raised 0.2 m above the asphalt)
    if (inCar) p.groundY = this.vehicle ? this.vehicle.y : p.groundY;
    else if (p.inside) p.groundY = INTERIOR_Y;
    else p.groundY = damp(p.groundY || 0, groundHeightAt(p.x, p.z, p.groundY || 0), 16, dt);

    // 4.2: stunt ramps launch riders who hit them at speed
    if (!this.dying && !inCar && !p.inside) {
      this.stunts?.checkRamps(p);
      this.stunts?.update(simDt);
    }

    // ---------- Pelican ----------
    const emo = this._emotionNow();
    if (inCar && this.vehicle) {
      const v = this.vehicle;
      this.pelican.root.position.set(v.x, v.y, v.z);
      this.pelican.root.rotation.y = v.yaw;
      this.pelican.update(dt, {
        onFoot: true, driving: true,
        speed: 0, steer: p.steerVis, accel: v.accelVis,
        boosting: p.boosting, shield: p.shieldT > 0, crashed: this.dying, grounded: true, jumpVel: 0,
        emotion: emo, swimming: false, tumble: false,
      });
      this.pelican.root.visible = true;
    } else {
      this.pelican.root.scale.setScalar(PELICAN_SCALE);
      this.pelican.root.position.set(p.x, p.groundY + p.jumpY, p.z);
      if (p.mode === 'bike' && !p.grounded) {
        this.pelican.root.rotation.set(p.trickFlip || 0, p.yaw + (p.trickSpin || 0), 0);
      } else {
        this.pelican.root.rotation.set(0, p.yaw, 0);
      }
      this.pelican.update(dt, {
        onFoot: foot,
        speed: p.speed,
        steer: p.steerVis,
        accel: p.accelVisual,
        boosting: p.boosting,
        shield: p.shieldT > 0,
        crashed: this.dying,
        grounded: p.grounded,
        jumpVel: p.jumpVel,
        menu: false,
        emotion: emo,
        swimming: foot && Boolean(p.swimming),
        tumble: foot && !p.grounded && Math.hypot(p.knockVx, p.knockVz) > 2,
        sitting: foot && Boolean(p.sitting),
      });
      if (p.invulnerable > 0 && this.elapsed > 1.15 && !this.dying && !p.boosting) {
        this.pelican.root.visible = Math.floor(this.elapsed * 15) % 2 === 0;
      } else this.pelican.root.visible = true;
    }

    // ---------- Difficulty ----------
    const newPhase = d.update(dt, this.elapsed);
    if (newPhase && !this.dying) {
      this.hud.toast({ title: `难度提升：${newPhase.name}`, sub: newPhase.hint, icon: 'flag', variant: 'phase', duration: 2800 });
      this.audio.sfxBell();
    }

    // ---------- Boost sparks ----------
    if (p.boosting) {
      const fx = Math.sin(p.yaw);
      const fz = Math.cos(p.yaw);
      this._boostSparkAcc += dt * 46;
      while (this._boostSparkAcc >= 1) {
        this._boostSparkAcc -= 1;
        const behind = inCar ? rand(1.6, 2.8) : rand(0.5, 1.6);
        this._v.hit.set(
          p.x - fx * behind + rand(-0.4, 0.4),
          (p.groundY || 0) + (inCar ? rand(0.2, 0.9) : foot ? rand(0.15, 1.35) : rand(0.25, 1.9)),
          p.z - fz * behind + rand(-0.4, 0.4),
        );
        this.effects.boostSpark(this._v.hit, pick(this._trailColors));
      }
    }

    // ---------- Bike steal prompt + ring welcome + crossroad discovery ----------
    this._updateInteraction(dt);
    if (!this.dying) {
      if (!p.seenRing && p.mode !== 'foot' && isOnRing(p.x, p.z)) {
        p.seenRing = true;
        this.hud.toast({ title: '驶入环城环岛！', sub: '三车道单向环城大道，沿着它骑一圈看看整座城市吧', icon: 'flag', variant: 'phase', duration: 2800 });
        this.audio.sfxBell();
      }
      this._discoverCrossroads();
    }

    // ---------- Collisions & pickups ----------
    this.collision.updatePlayer(p.x, p.z, p.yaw, inCar ? 0 : foot ? 0.1 : 0.34);
    if (!this.dying) {
      this._collectPickups();
      if (!inCar && p.invulnerable <= 0) {
        const car = this.collision.checkCars((c) => !foot && this._jumpOver.has(`car-${c.id}`));
        if (car) this._handleCarCollision(car);
        if (!this.dying) {
          const hazard = this.collision.checkHazards((o) => !foot && this._jumpOver.has(`ob-${o.id}`));
          if (hazard) this._handleHazardCollision(hazard);
        }
      }
    }

    // ---------- Entities: traffic, thugs, police, wanted level ----------
    if (this.traffic) this.traffic.update(simDt, this.elapsed, p, { peds: this.pedestrians.list });
    this.spawn.update(simDt, this.elapsed, p, {
      magnet: p.magnetT > 0, overhead: this.cameraCtrl.overhead,
      night: Math.max(this.sky.night, this.sky.storm * 0.55), halos: this.sm.preset.halos,
      wet: this.weatherFx.wetLevel, effects: this.effects,
    });
    this.thugs.update(simDt, this.elapsed, this);
    this.police.update(simDt, this.elapsed, p, this.wantedStars);
    this.policeDispatch.update(simDt, this.elapsed);
    this.events.update(simDt, this.elapsed);
    this.interactions.update(simDt, this.elapsed);
    this.races.update(simDt, this.elapsed);
    this.jobs.update(simDt, this.elapsed);
    this.collectibles.update(simDt, this.elapsed, p);
    this.achievements.update(simDt);
    this.chapters?.update(simDt);
    if (!this.dying) this._updateGrowth(simDt);
    this._updateWaypoint(dt);
    if (!this.dying) this._updateWanted(simDt);

    // ---------- Camera ----------
    this.cameraCtrl.update(dt, this._viewState(p.steerVis, p.boosting ? 1 : 0));

    // ---------- HUD ----------
    this._updateServicePrompt();
    const ev = p.mode === 'car' ? this.vehicle : null;
    const curSpd = ev ? Math.abs(ev.speed) : Math.abs(p.speed);
    this.hud.update(buildHudState(this));

    // ---------- Audio ambience ----------
    const spd = curSpd;
    const speed01 = clamp(spd / (inCar ? 19 : foot ? FOOT_BOOST_SPEED : BOOST_SPEED - 1), 0, 1);
    this.audio.setRiding(!this.dying && p.mode === 'bike' && spd > 0.4, speed01, p.boosting && !foot ? 1 : 0);
    this.audio.setEngine(Boolean(ev) && !this.dying && ev.fuel > 0 && (ev.speed > 0.2 || ev.throttle > 0.05), ev?.engineType || 'car', ev ? clamp(Math.abs(ev.speed) / 19, 0, 1) : 0, ev ? clamp(ev.throttle, 0, 1) : 0);
    // 4.1 adaptive music + regional ambience (city / park / harbor / beach / pier / tunnel)
    const region = this._regionNow();
    this._region = region;
    this.audio.setMusicContext({ region, night: this.sky.night, chase: this.wantedStars > 0 ? 1 : 0, race: this.races?.isActive() ? 1 : 0 });
    this.audio.setAmbient(dt, this.sky, p.mode === 'car' ? (ev ? clamp(Math.abs(ev.speed) / 19, 0, 1) : 0) : 0, { region });
    this.missions.update(simDt, this.elapsed);

    if (this.dying) {
      this.deathTimer -= dt;
      if (this.deathTimer <= 0) {
        this._finishGameOver();
        return;
      }
    }
    this._updateAdaptiveQuality(dt);
  }

  /** Slide along buildings / kerbs when the direct step is blocked. */
  _moveConstrained(p, dx, dz, foot) {
    if (p.inside) {
      const can = (x, z) => this.interiors.canWalk(x, z, 0.36);
      const nx = p.x + dx, nz = p.z + dz;
      if (can(nx, nz)) { p.x = nx; p.z = nz; return 'ok'; }
      let moved = false;
      if (Math.abs(dx) > 1e-6 && can(nx, p.z)) { p.x = nx; moved = true; }
      if (Math.abs(dz) > 1e-6 && can(p.x, nz)) { p.z = nz; moved = true; }
      return moved ? 'slide' : 'blocked';
    }
    const parked = this.parkedCars;
    const refY = p.groundY || 0;
    const can = foot
      ? (x, z) => (isCityWalkable(x, z, 0.42, refY) || isRoad(x, z, 0.3)) && !parked.hitTest(x, z, 0.38)
      : (x, z) => (isRoad(x, z, 0.62) || isCityWalkable(x, z, 0.5, refY)) && !parked.hitTest(x, z, 0.42);
    const nx = p.x + dx;
    const nz = p.z + dz;
    if (can(nx, nz)) { p.x = nx; p.z = nz; return 'ok'; }
    let moved = false;
    if (Math.abs(dx) > 1e-6 && can(nx, p.z)) { p.x = nx; moved = true; }
    if (Math.abs(dz) > 1e-6 && can(p.x, nz)) { p.z = nz; moved = true; }
    if (moved) return 'slide';
    if (foot) {
      // Strolled straight into a round tree trunk: slip around it sideways
      const s = 0.3;
      if (Math.abs(dx) > Math.abs(dz)) {
        if (can(nx, p.z + s)) { p.x = nx; p.z += s; return 'slide'; }
        if (can(nx, p.z - s)) { p.x = nx; p.z -= s; return 'slide'; }
      } else {
        if (can(p.x + s, nz)) { p.x += s; p.z = nz; return 'slide'; }
        if (can(p.x - s, nz)) { p.x -= s; p.z = nz; return 'slide'; }
      }
    }
    return 'blocked';
  }

  _pointToCarDist(x, z, c) {
    const dx = x - c.x;
    const dz = z - c.z;
    const cs = Math.cos(c.yaw);
    const sn = Math.sin(c.yaw);
    const lx = dx * cs - dz * sn;
    const lz = dx * sn + dz * cs;
    const ex = Math.max(Math.abs(lx) - c.halfWidth, 0);
    const ez = Math.max(Math.abs(lz) - c.halfLength, 0);
    return Math.hypot(ex, ez);
  }

  /** Find the nearest stealable thing (bike / parked car / live traffic car) & move the 3D marker. */
  _updateInteraction(dt) {
    const p = this.player;
    this._interiorPrompt = null;
    this._cityPrompt = null;
    if (p.inside) {
      this._interactTarget = null;
      this._nearBike = null;
      this.stealMarker.visible = false;
      return;
    }
    if (p.mode !== 'foot' || this.dying) {
      this._interactTarget = null;
      this._nearBike = null;
      this.stealMarker.visible = false;
      return;
    }
    if (p.sitting) {
      this._interactTarget = null;
      this._nearBike = null;
      this.stealMarker.visible = false;
      this._cityPrompt = { kind: 'stand', label: '起身', icon: 'heart' };
      return;
    }
    const px = p.x;
    const pz = p.z;
    let target = null;
    let best = Infinity;
    const bike = this.bikes.nearest(px, pz, 2.8);
    if (bike) {
      const d = Math.hypot(bike.x - px, bike.z - pz) - 0.55;
      if (d < best) { best = d; target = { kind: 'bike', bike, x: bike.x, z: bike.z }; }
    }
    const pc = this.parkedCars.nearest(px, pz, 2.1);
    if (pc) {
      const d = this._pointToCarDist(px, pz, pc) + 0.1;
      if (d < best) { best = d; target = { kind: 'parked', car: pc, x: pc.x, z: pc.z }; }
    }
    for (const c of this.spawn.cars) {
      if (!c.active || c.skidded) continue;
      if (Math.abs(c.x - px) > 5 || Math.abs(c.z - pz) > 5) continue;
      const d = this._pointToCarDist(px, pz, c) + 0.35;
      if (d < 2.0 && d < best) { best = d; target = { kind: 'traffic', car: c, x: c.x, z: c.z }; }
    }
    // 3.0 street interactions: benches / vending machines / phone booths / NPC chat
    if (this.interactions) {
      const cp = this.interactions.findPrompt(px, pz, 2.4);
      if (cp && (!target || cp.dist < best - 0.15)) {
        this._cityPrompt = { kind: cp.kind, label: cp.label, icon: cp.icon, target: cp.target, owner: 'interactions' };
        target = null;
        best = cp.dist;
      }
    }
    // 4.0 collectibles: hidden chests / special vehicle unlocks (F to interact)
    if (this.collectibles) {
      const cp2 = this.collectibles.findPrompt(px, pz, 2.7);
      if (cp2 && cp2.dist < best - 0.1) {
        this._cityPrompt = { kind: cp2.kind, label: cp2.label, icon: cp2.icon, target: cp2.target, owner: 'collectibles' };
        target = null;
        best = cp2.dist;
      }
    }
    // 4.7/4.8 stunt challenge boards at all three ramps (F to start)
    if (this.stuntChallenge && !this.stuntChallenge.active) {
      for (const cfg of STUNT_CHALLENGES) {
        const sp = cfg.spot;
        const sd = Math.hypot(px - sp.x, pz - sp.z);
        if (sd <= sp.r && sd < best - 0.05) {
          this._cityPrompt = { kind: 'challenge', label: '特技挑战', icon: 'sparkles', owner: 'stunt', target: cfg.id };
          target = null;
          best = sd;
        }
      }
    }
    // 4.2 beach carnival: ride & snack prompts (F to interact)
    if (this.carnival) {
      const cp3 = this.carnival.findPrompt(px, pz);
      if (cp3 && cp3.dist < best - 0.1) {
        this._cityPrompt = { kind: cp3.kind, label: cp3.label, icon: cp3.icon, target: cp3, owner: 'carnival' };
        target = null;
        best = cp3.dist;
      }
    }
    this._interactTarget = target;
    this._nearBike = target && target.kind === 'bike' ? target.bike : null;
    if (this._cityPrompt) {
      this.stealMarker.visible = false;
      return;
    }
    // Street doors to enterable interiors (when nothing closer to steal)
    if (!target) {
      const door = this.interiors.doorNear(px, pz, 2.5);
      if (door) {
        this._interiorPrompt = { kind: 'enter', id: door.id, name: door.name, closed: this.cityLife ? !this.cityLife.isOpen(door.id) : false };
        const fx = Math.sin(door.door.yaw), fz = Math.cos(door.door.yaw);
        this.stealMarker.visible = true;
        this.stealMarker.position.set(door.door.x + fx * 0.9, 4.1 + Math.sin(this.time * 3.6) * 0.1, door.door.z + fz * 0.9);
        this.stealMarker.rotation.y += dt * 2.0;
        this.stealMarker.scale.setScalar(0.85);
        return;
      }
    }

    // 3D marker above the target (lure toward the nearest bike if nothing is in reach yet)
    let mark = target;
    if (!mark) {
      const nb = this.bikes.nearest(px, pz, 9);
      if (nb) mark = { x: nb.x, z: nb.z };
    }
    if (mark) {
      const gy = groundHeightAt(mark.x, mark.z);
      const isCar = Boolean(target && target.kind !== 'bike');
      this.stealMarker.visible = true;
      this.stealMarker.position.set(mark.x, gy + 2.45 + Math.sin(this.time * 3.6) * 0.12, mark.z);
      this.stealMarker.rotation.y += dt * 2.0;
      const sc = target ? 0.9 + Math.sin(this.time * 7) * 0.07 : 0.74;
      this.stealMarker.scale.setScalar(sc * (isCar ? 1.15 : 1));
    } else {
      this.stealMarker.visible = false;
    }
  }

  /** F key / 「抢车」「下车」button: steal a bike or car, or hop out of the current ride. */
  tryInteract() {
    if (this.state !== GameState.PLAYING || this.dying) return;
    const p = this.player;
    if (p.actionCooldown > 0) return;
    if (p.ride) { p.actionCooldown = 0.25; this.carnival.endRide('manual'); return; }
    if (p.mode === 'foot') {
      if (p.sitting) { this.interactions.standUp(); return; }
      if (p.inside) {
        const pad = this.interiors.nearestPad(p.x, p.z, 1.75);
        if (pad) this._useInteriorPad(pad);
        return;
      }
      if (this._cityPrompt) {
        const cp = this._cityPrompt;
        if (cp.kind === 'stand') { this.interactions.standUp(); return; }
        if (cp.owner === 'stunt') { this.startStuntChallenge(cp.target || 'beach'); return; }
        if (cp.owner === 'carnival' && this.carnival) { this.carnival.use(cp.target); return; }
        if (cp.owner === 'collectibles' && this.collectibles) { this.collectibles.use(cp.target); return; }
        if (this.interactions) this.interactions.use(cp);
        return;
      }
      if (this._interiorPrompt) { this._enterInterior(this._interiorPrompt.id); return; }
      const t = this._interactTarget;
      if (!t) return;
      if (t.kind === 'bike') this._mountBike(t.bike);
      else if (t.kind === 'parked') this._enterCar(t.car, 'parked');
      else if (t.kind === 'traffic') this._enterCar(t.car, 'traffic');
    } else if (p.mode === 'bike') {
      this._dismountBike();
    } else if (p.mode === 'car') {
      if (this._servicePrompt) { this._doService(); return; }
      this._exitCar();
    }
  }

  _enterInterior(id) {
    const p = this.player;
    if (this.cityLife && !this.cityLife.isOpen(id)) {
      const sl = SHOP_HOURS[id];
      this.audio.sfxClick?.();
      this.hud.toast({ title: `${sl?.name || '店铺'}已打烊`, sub: `营业时间 ${sl?.label || '白天再来吧'} · 换个时段再来逛逛`, icon: 'door', variant: 'banana', duration: 2000 });
      p.actionCooldown = 0.35;
      return;
    }
    if (p.sitting) this.interactions?.standUp(true);
    this._cancelStuntChallenge({ silent: true });
    this._cancelRingToss({ silent: true });
    this._clearShots();
    this._clearBoomerangs();
    this.carnival?.clearRingFx?.();
    const spot = this.interiors.enter(id);
    if (!spot) return;
    const def = INTERIOR_BY_ID[id];
    p.actionCooldown = 0.35;
    p.inside = id;
    p.mode = 'foot';
    p.x = spot.x;
    p.z = spot.z;
    p.yaw = spot.yaw;
    p.speed = 0;
    p.steerVis = 0;
    p.jumpY = 0;
    p.jumpVel = 0;
    p.grounded = true;
    p.knockVx = 0;
    p.knockVz = 0;
    p.groundY = spot.y ?? INTERIOR_Y;
    p.emotion = 'neutral';
    this.stealMarker.visible = false;
    this._interactTarget = null;
    this._nearBike = null;
    this._interiorPrompt = null;
    this.pelican.setOnFoot(true);
    this.pelican.root.scale.setScalar(PELICAN_SCALE);
    this.pelican.root.position.set(p.x, p.groundY, p.z);
    this.pelican.root.rotation.y = p.yaw;
    this.audio.sfxDoor();
    this.cameraCtrl.resetChase(this._viewState(0, 0), true);
    this.hud.toast({ title: `进入 ${def.name}`, sub: '走到发光圆环上按 F 互动 · 门口可离开', icon: 'flag', variant: 'phase', duration: 2200 });
    if (this.wantedStars > 0) this.hud.toast({ title: '躲起来了…', sub: '警察暂时找不到你，藏 4 秒后通缉会开始降温', icon: 'info', variant: 'phase', duration: 2400 });
  }

  _exitInterior() {
    const p = this.player;
    const id = p.inside;
    if (!id) return;
    const def = INTERIOR_BY_ID[id];
    const d = def.door;
    this.interiors.leave();
    p.inside = null;
    p.actionCooldown = 0.35;
    p.mode = 'foot';
    p.x = d.x + Math.sin(d.yaw) * 1.9;
    p.z = d.z + Math.cos(d.yaw) * 1.9;
    p.yaw = d.yaw;
    p.speed = 0;
    p.groundY = groundHeightAt(p.x, p.z);
    p.jumpY = 0;
    p.jumpVel = 0;
    p.grounded = true;
    p.knockVx = 0;
    p.knockVz = 0;
    this.pelican.root.position.set(p.x, p.groundY, p.z);
    this.pelican.root.rotation.y = p.yaw;
    this.audio.sfxDoor();
    this.cameraCtrl.resetChase(this._viewState(0, 0), true);
  }

  _useInteriorPad(pad) {
    const p = this.player;
    const eco = this.economy;
    const cost = pad.cost || 0;
    p.actionCooldown = 0.35;
    const pay = () => {
      if (cost <= 0) return true;
      if (!eco.spend(cost)) {
        this.audio.sfxClick();
        this.hud.toast({ title: '金币不足', sub: `需要 ¥${cost}`, icon: 'coin', variant: 'banana', duration: 1500 });
        return false;
      }
      return true;
    };
    switch (pad.action) {
      case 'exit':
        this._exitInterior();
        return;
      case 'buySnack': {
        const mhp = this.maxHp();
        if (p.hp >= mhp) { this.hud.toast({ title: '生命值已经满满的啦', icon: 'heart', variant: 'info', duration: 1300 }); return; }
        if (!pay()) return;
        p.hp = Math.min(mhp, p.hp + 25);
        this.hud.setHp(p.hp, mhp, false);
        this.audio.sfxEat();
        this.hud.toast({ title: '鱼干便当真香！', sub: `+25 HP · -¥${cost}`, icon: 'heart', variant: 'shield', duration: 1700 });
        return;
      }
      case 'luckySnack': {
        if (!pay()) return;
        const pick = ['shield', 'magnet', 'boost'][Math.floor(Math.random() * 3)];
        if (pick === 'shield') { const sh = grantShield(p); p.shieldT = sh.shieldT; p.shieldHp = sh.shieldHp; }
        else if (pick === 'magnet') p.magnetT = MAGNET_DURATION;
        else this.tryBoost(true);
        this.audio.sfxPowerUp(pick);
        this.hud.powerUpToast(pick);
        this.hud.toast({ title: '幸运鱼干！', sub: `随机道具：${pick === 'shield' ? '护盾' : pick === 'magnet' ? '磁铁' : '冲刺'} · -¥${cost}`, icon: 'sparkles', variant: 'combo', duration: 1700 });
        return;
      }
      case 'buyMeal': {
        const mhp = this.maxHp();
        if (p.hp >= mhp) { this.hud.toast({ title: '已经吃得饱饱的啦', icon: 'heart', variant: 'info', duration: 1300 }); return; }
        if (!pay()) return;
        p.hp = mhp;
        this.hud.setHp(p.hp, mhp, false);
        this.audio.sfxEat();
        this.hud.toast({ title: '海鲜大餐！', sub: `生命值回满 · -¥${cost}`, icon: 'heart', variant: 'combo', duration: 1900 });
        return;
      }
      case 'rest': {
        const mhp = this.maxHp();
        if (p.hp >= mhp) { this.hud.toast({ title: '精神满满，不用休息', icon: 'heart', variant: 'info', duration: 1300 }); return; }
        if (!pay()) return;
        p.hp = Math.min(mhp, p.hp + 30);
        this.hud.setHp(p.hp, mhp, false);
        this.audio.sfxClick();
        this.hud.toast({ title: '在沙发上打了个盹', sub: `+30 HP · -¥${cost}`, icon: 'heart', variant: 'shield', duration: 1600 });
        return;
      }
      case 'openOutfits':
        this.audio.sfxButton();
        this.menus.openOutfits();
        return;
      case 'openGarage':
        this.audio.sfxButton();
        this.menus.openGarage();
        return;
      case 'openWeapons':
        this.audio.sfxButton();
        this.menus.openWeapons();
        return;
      case 'arcade':
        this.menus.openArcade();
        return;
      default:
        return;
    }
  }

  _applyOutfit() {
    const def = this.economy.activeOutfit();
    if (this.pelican?.setOutfit) this.pelican.setOutfit(def);
  }

  /** Take an owned vehicle out of the garage: exit the garage and hop right in. */
  _takeOwnedVehicle(id) {
    const rec = this.economy.ownedById(id);
    if (!rec) return;
    const p = this.player;
    if (p.inside) this._exitInterior();
    const maxHp = this.economy.ownedMaxHp(rec);
    const spots = [[256, -18, 0], [250, -18, 0], [262, -18, 0]];
    const occupied = (x, z) => this.parkedCars.list.some((c) => !c.taken && Math.abs(c.x - x) < 4 && Math.abs(c.z - z) < 5);
    const sp = spots.find(([x, z]) => !occupied(x, z)) || spots[0];
    const prec = this.parkedCars.add(rec.type, rec.variant ?? 0, sp[0], sp[1], sp[2], {
      owned: true, hp: maxHp, maxHp, upgrades: rec.upgrades, fuel: undefined,
    });
    // Teleport the pelican beside the car (usually already at the garage door)
    p.x = sp[0] + 2.4;
    p.z = sp[1] + 1.6;
    p.yaw = Math.PI;
    p.groundY = groundHeightAt(p.x, p.z);
    p.actionCooldown = 0;
    this._enterCar(prec, 'parked');
    this.audio.sfxCash();
  }

  /** 4.0: summon & ride an owned bike from the profile / bike shop. */
  _takeOwnedBike(type) {
    if (!this.economy.ownsBike(type)) return false;
    const p = this.player;
    if (p.inside) this._exitInterior();
    if (p.mode === 'car') this._exitCar({ silent: true });
    if (p.mode === 'bike' && p.currentBike) this._dismountBike({ silent: true });
    this.economy.setActiveBike(type);
    const rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
    let bx = p.x + rx * 1.2, bz = p.z + rz * 1.2;
    if (!isCityWalkable(bx, bz, 0.3, p.groundY || 0) || this.parkedCars.hitTest(bx, bz, 0.6)) { bx = p.x; bz = p.z; }
    p.x = bx; p.z = bz; p.groundY = groundHeightAt(bx, bz, 0);
    const bike = this.bikes.addTemp(type, bx, bz, p.yaw);
    bike.ownedRide = true;
    this._mountBike(bike, { silent: false });
    this.audio.sfxCash?.();
    return true;
  }

  _bailOut(fine) {
    const p = this.player;
    if (!this.economy.spend(fine)) return;
    this.economy.bump('arrests', 1);
    this.economy.data.records.bailPaid = (this.economy.data.records.bailPaid || 0) + fine;
    this.economy.save();
    this.dying = false;
    this.deathTimer = 0;
    this.lastHitCause = 'crash';
    this.police.reset();
    this._resetWanted();
    // 4.3: being arrested fails an active "lose the cops" mission instead of auto-completing it
    this.missions?.fail?.('被警察逮捕了——回任务面板可以重新接取');
    if (this.vehicle) { this._explodeVehicleQuiet?.(); }
    this.vehicle = null;
    this.spawn.playerVehicle = null;
    if (p.currentBike) {
      this.bikes.drop(p.currentBike, p.x, p.z, 0);
      p.currentBike = null;
    }
    p.mode = 'foot';
    p.inside = null;
    this.interiors.leave();
    p.x = 85;
    p.z = -2.0;
    p.yaw = Math.PI;
    p.speed = 0;
    p.groundY = groundHeightAt(p.x, p.z);
    p.jumpY = 0;
    p.jumpVel = 0;
    p.grounded = true;
    p.knockVx = 0;
    p.knockVz = 0;
    p.maxHp = this.maxHp();
    p.hp = p.maxHp;
    p.invulnerable = 2.6;
    p.boosting = false;
    p.boostT = 0;
    p.shieldHp = 0;
    p.shieldT = 0;
    this.pelican.setOnFoot(true);
    this.pelican.root.scale.setScalar(PELICAN_SCALE);
    this.pelican.root.visible = true;
    this.pelican.root.position.set(p.x, p.groundY, p.z);
    this.pelican.root.rotation.y = p.yaw;
    this.state = GameState.PLAYING;
    this._setAppState(GameState.PLAYING);
    this.hud.setMaxHp(this.maxHp());
    this.hud.setHp(p.hp, p.maxHp, false);
    this.hud.show({ mode: 'foot', hp: p.hp, maxHp: p.maxHp });
    this.hud.setWanted(0);
    this.hud.clearTransient();
    this._resetInputs();
    this.cameraCtrl.resetChase(this._viewState(0, 0), true);
    this.audio.setScene('PLAYING');
    this.audio.sfxCash();
    this.sky.setTimeOfDay((this.sky.hour + 1) % 24);
    this.hud.toast({ title: '保释出狱！', sub: `缴纳保释金 ¥${fine} · 下次别被逮住啦`, icon: 'check', variant: 'combo', duration: 2600 });
  }

  _updateServicePrompt() {
    const p = this.player;
    this._servicePrompt = null;
    if (p.mode !== 'car' || this.dying || !this.vehicle) return;
    const v = this.vehicle;
    // harbor gas station forecourt
    if (Math.abs(v.x - 216) < 10.5 && v.z > 132 && v.z < 153) {
      const missing = Math.max(0, v.maxFuel - v.fuel);
      const cost = Math.ceil(missing * 0.5);
      this._servicePrompt = { kind: 'fuel', label: missing > 0.5 ? `加油 ¥${cost}` : '油箱已满', cost, missing };
      return;
    }
    // repair bay in front of the garage
    if (Math.abs(v.x - 256) < 10.5 && v.z > -27 && v.z < -5) {
      const missing = Math.max(0, v.maxHp - v.hp);
      const cost = Math.ceil(missing * 0.8);
      this._servicePrompt = { kind: 'repair', label: missing > 1 ? `修车 ¥${cost}` : '车况良好', cost, missing };
    }
  }

  _doService() {
    const sp = this._servicePrompt;
    const v = this.vehicle;
    if (!sp || !v) return;
    if (sp.kind === 'fuel') {
      if (sp.missing <= 0.5) { this.hud.toast({ title: '油箱已经满满的啦', icon: 'fuel', variant: 'info', duration: 1300 }); return; }
      if (!this.economy || !this.economy.spend(sp.cost)) { this.hud.toast({ title: '金币不足', sub: `加油需要 ¥${sp.cost}`, icon: 'coin', variant: 'banana', duration: 1600 }); return; }
      v.fuel = v.maxFuel;
      v.lowFuelWarned = false;
      this.audio.sfxRefuel?.();
      this.hud.toast({ title: '加满油啦！', sub: `-¥${sp.cost} · 油箱 ${Math.round(v.maxFuel)} L`, icon: 'fuel', variant: 'boost', duration: 1800 });
      this._floaterWorld({ text: `-¥${sp.cost}`, variant: 'golden', world: new THREE.Vector3(v.x, v.y + 1.8, v.z), lift: 1.1 });
    } else if (sp.kind === 'repair') {
      if (sp.missing <= 1) { this.hud.toast({ title: '车况良好，不用修', icon: 'wrench', variant: 'info', duration: 1300 }); return; }
      if (!this.economy || !this.economy.spend(sp.cost)) { this.hud.toast({ title: '金币不足', sub: `修车需要 ¥${sp.cost}`, icon: 'coin', variant: 'banana', duration: 1600 }); return; }
      v.hp = v.maxHp;
      v.warnedLow = false;
      this.audio.sfxRepair?.();
      this.hud.toast({ title: '修好了，焕然一新！', sub: `-¥${sp.cost} · 耐久 ${v.maxHp}/${v.maxHp}`, icon: 'wrench', variant: 'boost', duration: 1800 });
      this.effects.ring(this._v.hit.set(v.x, v.y + 0.9, v.z), [0x7be8ff, 0xffffff], 2.2, 14);
    }
  }

  _mountBike(bike, opts = {}) {
    const p = this.player;
    const silent = Boolean(opts.silent);
    if (this.ringToss?.active) this._cancelRingToss({ silent: true });
    const typeId = bikeType(bike?.type).id;
    p.actionCooldown = 0.4;
    this.bikes.take(bike);
    p.currentBike = bike;
    p.mode = 'bike';
    p.bikeType = typeId;
    p.speed = silent ? 0 : 4.2;
    p.jumpY = 0;
    p.jumpVel = 0;
    p.jumpCount = 0;
    p.grounded = true;
    p.knockVx = 0;
    p.knockVz = 0;
    p.steerVis = 0;
    p.accelVisual = 0.4;
    p.curbCooldown = 0;
    p.trickSpin = 0;
    p.trickFlip = 0;
    this._interactTarget = null;
    this._nearBike = null;
    this.stealMarker.visible = false;
    // 4.0: swap the hero bicycle model to this bike type (cached per type)
    this.pelican.root.scale.setScalar(PELICAN_SCALE);
    this.pelican.setBikeType(typeId);
    this.pelican.setOnFoot(false);
    this.pelican.root.position.set(p.x, p.groundY, p.z);
    this.pelican.root.rotation.y = p.yaw;
    // remember which bike types have been ridden (collection book)
    const ridden = this.economy.data.bikes.ridden;
    if (!ridden[typeId]) { ridden[typeId] = true; this.economy.save(); }
    if (typeId === 'golden') this.achievements?.notify('rideGolden', 1);
    this.pelican.ringBell();
    if (!silent) {
      const def = bikeType(typeId);
      this.audio.sfxBell();
      this.audio.sfxPowerUp('boost');
      this.effects.confetti(this._v.hit.set(p.x, (p.groundY || 0) + 1.1, p.z), [def.style.frame, def.style.accent || 0xffd447, 0x7be8ff, 0xffffff]);
      this.effects.ring(this._v.hit, [0xffe066, 0xffffff], 1.8, 10);
      const isOwnedRide = this.economy.ownsBike(typeId) && bike?.ownedRide;
      this.hud.toast({
        title: `${typeId === 'golden' ? '黄金座驾！' : '抢到'}${def.name}`,
        sub: `${def.desc}（按 F 下车）`,
        icon: def.icon || 'bike', variant: typeId === 'golden' ? 'golden' : 'boost', duration: 2600,
      });
      this._floaterWorld({ text: isOwnedRide ? '出发！' : '抢车成功！', variant: 'golden', world: new THREE.Vector3(p.x, (p.groundY || 0) + 1.3, p.z), lift: 1.2 });
      this.cameraCtrl.addShake(0.12);
    }
    this.hud.setMode('bike');
  }

  _dismountBike(opts = {}) {
    const p = this.player;
    const silent = Boolean(opts.silent);
    p.actionCooldown = 0.4;
    const bike = p.currentBike;
    p.mode = 'foot';
    p.speed = 0;
    p.steerVis = 0;
    p.jumpY = 0;
    p.jumpVel = 0;
    p.jumpCount = 0;
    p.grounded = true;
    p.boosting = false;
    p.boostT = 0;
    p.currentBike = null;
    p.trickSpin = 0;
    p.trickFlip = 0;
    this.pelican.root.scale.setScalar(PELICAN_SCALE);
    this.pelican.setOnFoot(true);
    this.pelican.root.position.set(p.x, p.groundY, p.z);
    if (!silent) {
      this.audio.sfxLand();
      this.effects.jumpDust(this._v.hit.set(p.x, (p.groundY || 0) + 0.05, p.z), 8, 0.9);
    }
    if (bike) {
      const rx = -Math.cos(p.yaw);
      const rz = Math.sin(p.yaw);
      let bx = p.x + rx * 0.78;
      let bz = p.z + rz * 0.78;
      if (!isCityWalkable(bx, bz, 0.12)) { bx = p.x; bz = p.z; }
      this.bikes.drop(bike, bx, bz, p.yaw);
    }
    this.hud.setMode('foot');
  }

  /* ------------------------------------------------------------------ */
  /* Cars: stealing, driving, damage & explosions                         */
  /* ------------------------------------------------------------------ */

  _enterCar(source, kind, opts = {}) {
    const p = this.player;
    const silent = Boolean(opts.silent);
    this._cancelStuntChallenge({ silent: true });
    this._cancelRingToss({ silent: true });
    this._clearShots();
    this._clearBoomerangs();
    p.actionCooldown = 0.45;
    let dc;
    let newlyStolen = true;
    if (kind === 'parked') {
      const rec = this.parkedCars.take(source);
      dc = new DriveCar(rec.type, rec.variant, rec.x, rec.z, rec.yaw, {
        group: rec.mesh, proto: getCarPrototype(rec.type, rec.variant), parkedId: rec.id, hp: rec.hp,
        maxHp: rec.maxHp, fuel: rec.fuel, upgrades: rec.upgrades || null,
      });
      dc.velYaw = rec.yaw;
      dc.group.visible = true;
      if (rec.owned) newlyStolen = false;
    } else {
      const cType = source.type, cVar = source.variant, cx = source.x, cz = source.z, cyaw = source.yaw;
      const idx = this.spawn.cars.indexOf(source);
      if (idx >= 0) this.spawn.cars.splice(idx, 1);
      source.deactivate();
      this.spawn.carPool.push(source);
      dc = new DriveCar(cType, cVar, cx, cz, cyaw, { parkedId: -1 });
      this.sm.scene.add(dc.group);
    }
    this.vehicle = dc;
    this.spawn.playerVehicle = dc;
    p.x = dc.x;
    p.z = dc.z;
    p.yaw = dc.yaw;
    p.mode = 'car';
    p.speed = dc.speed;
    p.groundY = dc.y;
    p.jumpY = 0;
    p.jumpVel = 0;
    p.grounded = true;
    p.knockVx = 0;
    p.knockVz = 0;
    p.steerVis = 0;
    p.accelVisual = 0.4;
    this._interactTarget = null;
    this._nearBike = null;
    this.stealMarker.visible = false;
    this.pelican.setOnFoot(false);
    this.pelican.root.scale.setScalar(CAR_PELICAN_SCALE);
    this.pelican.root.position.set(dc.x, dc.y, dc.z);
    this.pelican.root.rotation.y = dc.yaw;
    const isPolice = dc.type === 'police';
    const isOwned = kind === 'parked' && Boolean(source.owned);
    if (!silent) {
      this.audio.sfxHorn(0.28, ['bus', 'delivery', 'truck', 'firetruck', 'ambulance'].includes(dc.type), 0, true, dc.engineType);
      this.audio.sfxBell();
      this.cameraCtrl.addShake(0.12);
      this.hud.toast({
        title: isOwned ? '发动座驾！' : isPolice ? '抢到警车！' : '抢到汽车！',
        sub: `${CAR_LABELS[dc.type] || '汽车'} · W 加速 · S 刹车/倒车 · A/D 转向 · 空格 鸣笛 · F 下车`,
        icon: 'car', variant: isPolice ? 'wanted' : 'boost', duration: 2400,
      });
      this._floaterWorld({ text: isOwned ? '出发！' : '抢车成功！', variant: 'golden', world: new THREE.Vector3(dc.x, dc.y + 1.7, dc.z), lift: 1.2 });
    }
    this.hud.setMode('car');
    // Changed vehicle while wanted → brief disguise (police lose track faster)
    if (!silent && this.wantedStars > 0 && this._wantedVehicleKey) {
      const key = `${dc.parkedId}:${dc.type}:${dc.variant}`;
      if (key !== this._wantedVehicleKey && this._disguiseT <= 0) {
        this._disguiseT = 14;
        this._wantedEngaged = true;
        this._policePressureT = this.elapsed - 5.5;
        this.hud.toast({ title: '换车伪装！', sub: '警察暂时没认出你——保持低调 4 秒就会开始降温', icon: 'car', variant: 'phase', duration: 2200 });
      }
    }
    if (p.inside) { p.inside = null; this.interiors.leave(); }
    if (newlyStolen && !isOwned) {
      if (isPolice) this._addHeat(2, '当街抢走警车！');
      else if (kind === 'traffic') this._addHeat(1, '当街抢车！');
      else this._addHeat(1, '抢走汽车！');
    }
    if (this.missions) this.missions.notify('carEnter', 1);
    if (!silent) {
      this.achievements?.notify('carEnter', 1);
      this.addXp(5, 'car');
    }
    this.cameraCtrl.resetChase(this._viewState(0, 0), true);
  }

  _pickExitSpot(v, skipParkedId = -1) {
    const cs = Math.cos(v.yaw);
    const sn = Math.sin(v.yaw);
    const side = (v.halfWidth || 1) + 0.75;
    const back = (v.halfLength || 2) + 0.85;
    const fx = Math.sin(v.yaw);
    const fz = Math.cos(v.yaw);
    const cands = [
      [v.x + cs * side, v.z - sn * side],
      [v.x - cs * side, v.z + sn * side],
      [v.x - fx * back, v.z - fz * back],
      [v.x + fx * back, v.z + fz * back],
    ];
    for (const [x, z] of cands) {
      if (isCityWalkable(x, z, 0.42) && !this.parkedCars.hitTest(x, z, 0.42, skipParkedId)) return { x, z };
    }
    return { x: cands[0][0], z: cands[0][1] };
  }

  _exitCar(opts = {}) {
    const p = this.player;
    if (this.vehicle) this.vehicle.tireFlatT = 0; // exiting resets tyre damage (car is parked)
    const v = this.vehicle;
    const silent = Boolean(opts.silent);
    p.actionCooldown = 0.45;
    if (!v) { p.mode = 'foot'; return; }
    const parked = this.parkedCars.park(v);
    parked.owned = true;
    const spot = this._pickExitSpot(v, parked.id);
    this.vehicle = null;
    this.spawn.playerVehicle = null;
    p.mode = 'foot';
    p.x = spot.x;
    p.z = spot.z;
    p.yaw = v.yaw;
    p.speed = 0;
    p.groundY = groundHeightAt(spot.x, spot.z, v.y || 0);
    p.jumpY = 0;
    p.jumpVel = 0;
    p.grounded = true;
    p.boosting = false;
    p.boostT = 0;
    p.knockVx = 0;
    p.knockVz = 0;
    p.steerVis = 0;
    this.pelican.root.scale.setScalar(PELICAN_SCALE);
    this.pelican.setOnFoot(true);
    this.pelican.root.position.set(p.x, p.groundY, p.z);
    this.pelican.root.rotation.y = p.yaw;
    if (!silent) { this.audio.sfxClick(); this.audio.sfxLand(); }
    this.audio.setEngine(false, 'car', 0, 0);
    if (this.lighting.playerHeadlight) this.lighting.playerHeadlight.intensity = 0;
    if (!silent) this.effects.jumpDust(this._v.hit.set(p.x, p.groundY + 0.05, p.z), 7, 0.9);
    this.hud.setMode('foot');
  }

  _carOverlapsParked(v, x, z, yaw) {
    const off = Math.max(0.4, Math.min(v.halfLength - 1.0, 1.2));
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const r1 = v.halfWidth * 0.98;
    for (const c of this.parkedCars.list) {
      if (c.taken) continue;
      if (Math.abs(c.x - x) > 7 || Math.abs(c.z - z) > 7) continue;
      const off2 = Math.max(0.4, Math.min(c.halfLength - 1.0, 1.2));
      const cfx = Math.sin(c.yaw);
      const cfz = Math.cos(c.yaw);
      const r2 = c.halfWidth * 0.98;
      for (const s1 of [-1, 1]) {
        const ax = x + fx * off * s1;
        const az = z + fz * off * s1;
        for (const s2 of [-1, 1]) {
          const bx = c.x + cfx * off2 * s2;
          const bz = c.z + cfz * off2 * s2;
          if (Math.hypot(ax - bx, az - bz) < r1 + r2) return true;
        }
      }
    }
    return false;
  }

  _moveCarConstrained(v, dx, dz) {
    const can = (x, z, yaw) => (isRoad(x, z, 1.0) || isCityWalkable(x, z, 1.0, v.y || 0, false)) && !this._carOverlapsParked(v, x, z, yaw);
    const nx = v.x + dx;
    const nz = v.z + dz;
    if (can(nx, nz, v.yaw)) { v.x = nx; v.z = nz; return 'ok'; }
    let moved = false;
    if (Math.abs(dx) > 1e-6 && can(nx, v.z, v.yaw)) { v.x = nx; moved = true; }
    if (Math.abs(dz) > 1e-6 && can(v.x, nz, v.yaw)) { v.z = nz; moved = true; }
    return moved ? 'slide' : 'blocked';
  }

  _updateCarControl(dt, simDt) {
    const p = this.player;
    const v = this.vehicle;
    const st = VEHICLE_STATS[v.type] || VEHICLE_STATS.sedan;
    const up = v.upgrades || {};
    const engLv = up.engine || 0;
    const hLv = up.handling || 0;
    // 4.0: Driving skill — top speed, acceleration, steering & fuel economy
    const gmC = this.progression.mods();
    // 4.4 spike strips: punctured tyres cut top speed & grip and make the car wobble until tireFlatT expires
    const flatT = Math.max(0, v.tireFlatT || 0);
    const flatK = flatT > 0 ? Math.min(1, flatT / 0.8) : 0;
    const maxF = (p.boosting ? st.max * 1.24 : st.max) * (1 + 0.07 * engLv) * gmC.driveTopMul * (1 - 0.28 * flatK);
    const accelMul = (1 + 0.1 * engLv) * gmC.driveAccelMul;
    const turnMul = (1 + 0.06 * hLv) * gmC.driveTurnMul;
    const grip = Math.max(0.55, st.grip * (1 + 0.07 * hLv)) * (1 - 0.38 * flatK);
    const noFuel = v.fuel <= 0 && !this.dying;
    let target = 0;
    let accelIn = 0;
    if (this.dying) {
      target = 0;
      accelIn = -0.6;
    } else if (this.keys.brake && !this.keys.accel) {
      if (v.speed > 0.5) { target = 0; accelIn = -1; }
      else { target = -st.reverse * (1 + 0.05 * engLv); accelIn = -0.6; }
    } else if (this.keys.accel && !this.keys.brake && !noFuel) {
      target = maxF;
      accelIn = 1;
    } else {
      accelIn = v.speed > 0.4 ? 0.1 : 0;
    }
    const baseRate = target === 0 ? (this.keys.brake ? 4.8 : 2.7) : v.speed * target < 0 ? 10 : p.boosting ? st.accel * 1.5 : st.accel;
    v.speed = damp(v.speed, target, baseRate * (target > 0.5 ? accelMul : 1), simDt);
    if (Math.abs(v.speed) < 0.04) v.speed = 0;
    v.braking = (this.keys.brake && v.speed > 0.02) || (target === 0 && v.speed > 0.5 && accelIn < 0);
    v.reversing = v.speed < -0.3;
    // fuel consumption
    if (!this.dying && v.fuel > 0) {
      const burn = (0.14 + Math.abs(v.accelVis) * 0.85 + Math.abs(v.speed) * 0.022 + (p.boosting ? 0.6 : 0)) * simDt * gmC.driveFuelMul;
      v.fuel = Math.max(0, v.fuel - burn);
      if (!v.lowFuelWarned && v.fuel < v.maxFuel * 0.2) {
        v.lowFuelWarned = true;
        this.hud.toast({ title: '油量不足！', sub: '开到海港加油站按 F 加油 · 点击画面可打开导航任务', icon: 'fuel', variant: 'banana', duration: 2600 });
      }
      if (v.fuel <= 0) {
        this.hud.toast({ title: '没油了！', sub: '车辆熄火——按 F 下车，加油站就在工业区北侧', icon: 'fuel', variant: 'banana', duration: 2600 });
        this.audio.sfxClick();
      }
    }
    v.accelVis = damp(v.accelVis, accelIn, 6, dt);
    v.throttle = clamp(v.accelVis, 0, 1);
    p.accelVisual = v.accelVis;
    v.steerVis = p.steerVis;

    // steering: speed sensitive, inverted when reversing
    const spdK = clamp(Math.abs(v.speed) / 4.2, 0, 1) * (Math.abs(v.speed) > maxF * 0.84 ? 0.8 : 1);
    const dirSign = v.speed < -0.25 ? -1 : 1;
    v.yaw -= p.steerVis * st.turn * turnMul * spdK * dirSign * simDt;
    if (flatK > 0) {
      v.yaw += Math.sin(this.elapsed * 7.5) * 0.32 * flatK * spdK * dirSign * simDt;
      if (Math.abs(v.speed) > 2 && Math.random() < dt * 14) {
        const bx = v.x - Math.sin(v.yaw) * (v.halfLength || 2) * 0.7;
        const bz = v.z - Math.cos(v.yaw) * (v.halfLength || 2) * 0.7;
        this.effects.smoke?.(this._v.hit.set(bx, (v.y || 0) + 0.35, bz), 0x9ca3af, 0.45);
      }
    }

    // travel direction lags behind heading → drift when grip is low
    const gripK = clamp(2.2 + grip * 5.2, 2, 10);
    const slipErr = wrapAngle(v.yaw - v.velYaw);
    v.velYaw += slipErr * (1 - Math.exp(-gripK * simDt));
    if (Math.abs(v.speed) < 0.5) v.velYaw = v.yaw;
    v.slip = wrapAngle(v.yaw - v.velYaw);
    const spdNow = Math.abs(v.speed);
    v.drifting = spdNow > 6.5 && Math.abs(v.slip) > 0.13;
    if (v.drifting) {
      v.driftTime += dt;
      const pts = Math.abs(v.slip) * spdNow * dt * 3.2;
      v.driftScore += pts;
      v._driftAcc = (v._driftAcc || 0) + dt;
      if (v._driftAcc > 0.045) {
        v._driftAcc = 0;
        const fx0 = Math.sin(v.yaw), fz0 = Math.cos(v.yaw);
        const bx = v.x - fx0 * v.halfLength * 0.62;
        const bz = v.z - fz0 * v.halfLength * 0.62;
        const cs = Math.cos(v.yaw), sn = Math.sin(v.yaw);
        for (const side of [-1, 1]) {
          const wx = bx + cs * side * v.halfWidth * 0.72;
          const wz = bz - sn * side * v.halfWidth * 0.72;
          this.effects.driftSmoke(this._v.hit.set(wx, v.y + 0.26, wz), clamp(Math.abs(v.slip) * 2.4, 0.55, 1.45));
          this.effects.skidMark(wx, wz, v.yaw, v.halfWidth * 0.5);
        }
      }
      if (this.elapsed - (this._carHitCd.get('screech') || -9) > 0.45) {
        this._carHitCd.set('screech', this.elapsed);
        this.audio.sfxSkid?.(0.32);
      }
      this.missions?.notify('drift', pts);
      this.achievements?.notify('drift', pts);
      this.economy.data.records.driftTotal = Math.round((this.economy.data.records.driftTotal || 0) + pts);
    } else {
      v.driftTime = Math.max(0, v.driftTime - dt * 2);
    }

    const fx = Math.sin(v.velYaw);
    const fz = Math.cos(v.velYaw);
    const step = v.speed * simDt;
    if (Math.abs(step) > 0.0005) {
      const res = this._moveCarConstrained(v, fx * step, fz * step);
      if (res === 'blocked') {
        const impact = Math.abs(v.speed);
        v.speed *= -0.2;
        v.velYaw = v.yaw;
        v.shakeT = Math.max(v.shakeT, Math.min(0.5, impact * 0.05));
        if (impact > 4.2) {
          this.cameraCtrl.addShake(Math.min(0.8, impact * 0.055));
          this.audio.sfxCrash();
          const hp = this._v.hit.set(v.x + fx * (v.halfLength * 0.8), v.y + 0.7, v.z + fz * (v.halfLength * 0.8));
          this.effects.burst(hp, { count: 10, colors: [0xffd23f, 0xffffff, 0x9aa4b2, 0xff7a1a], speed: [2, 6], up: 3, size: [0.14, 0.3], life: [0.25, 0.5], gravity: 7, radius: 0.3 });
          this.effects.sparks(hp, { count: 20, dirX: -fx, dirZ: -fz, power: 1.15 });
          v.impact?.(Math.min(1.5, impact / 8 + 0.25));
          this._damageVehicle(impact > 9 ? 14 : 6);
        }
      } else if (res === 'slide') {
        v.velYaw += wrapAngle(v.yaw - v.velYaw) * Math.min(1, dt * 8);
        if (Math.abs(v.speed) > 5 && this.elapsed - (this._carHitCd.get('scrapeT') || -9) > 0.25) {
          this._carHitCd.set('scrapeT', this.elapsed);
          const sp = this._v.hit.set(v.x + fx * (v.halfLength * 0.7), v.y + 0.5, v.z + fz * (v.halfLength * 0.7));
          this.effects.burst(sp, { count: 5, colors: [0xffd23f, 0xffffff, 0xff8a3c], speed: [1.5, 3.5], up: 2.4, size: [0.1, 0.22], life: [0.2, 0.4], gravity: 8, radius: 0.2 });
          this.effects.sparks(sp, { count: 7, dirX: fx, dirZ: fz, power: 0.75 });
          this._damageVehicle(1.5);
        }
        v.speed *= Math.max(0, 1 - 1.25 * dt);
      }
    }

    v.spin += (v.speed * simDt) / (v.wheelRadius || 0.33);
    v.y = damp(v.y, groundHeightAt(v.x, v.z, v.y || 0), 14, dt);

    // suspension: body roll from cornering, pitch from acceleration / braking, collision shake
    const lean = p.steerVis * spdK * (0.05 + 0.022 * clamp(spdNow / 16, 0, 1)) * (1.4 - Math.min(1.1, grip) * 0.45) + clamp(v.slip, -0.5, 0.5) * 0.2;
    v.roll = damp(v.roll, lean, 8, dt);
    const targetPitch = -v.accelVis * 0.034 + (v.braking ? 0.045 : 0);
    v.pitch = damp(v.pitch, targetPitch, 7, dt);
    let shR = 0, shP = 0;
    if (v.shakeT > 0) {
      v.shakeT = Math.max(0, v.shakeT - dt);
      shR = Math.sin(this.elapsed * 62) * v.shakeT * 0.2;
      shP = Math.cos(this.elapsed * 55) * v.shakeT * 0.12;
    }
    v.group.position.set(v.x, v.y + 0.03, v.z);
    v.group.rotation.set(v.pitch + shP, v.yaw, v.roll + shR);
    // working lights (shared headlight SpotLight follows the car)
    const nightK = Math.max(this.sky.night, this.sky.storm * 0.55);
    v.setNight(nightK);
    v.updateLights(dt, p.steerVis, v.braking, v.reversing);
    const hl = this.lighting.playerHeadlight;
    if (hl) {
      const hfx = Math.sin(v.yaw), hfz = Math.cos(v.yaw);
      hl.position.set(v.x + hfx * v.halfLength * 0.6, v.y + 1.05, v.z + hfz * v.halfLength * 0.6);
      hl.target.position.set(v.x + hfx * (v.halfLength + 16), v.y + 0.2, v.z + hfz * (v.halfLength + 16));
      hl.target.updateMatrixWorld();
      hl.intensity = Math.max(0, Math.min(1, nightK)) * 78;
    }
    // 4.0: wet-road tyre spray behind the player's car
    if (!this.dying && this.weatherFx && this.weatherFx.wetLevel > 0.28 && Math.abs(v.speed) > 3.5) {
      v._sprayAcc = (v._sprayAcc || 0) + dt * (4 + Math.abs(v.speed) * 0.9) * this.weatherFx.wetLevel;
      let n = 0;
      while (v._sprayAcc >= 1 && n++ < 3) {
        v._sprayAcc -= 1;
        this.effects.tireSpray({ x: v.x, y: v.y + 0.08, z: v.z }, v.yaw, clamp(Math.abs(v.speed) / 12, 0.6, 1.4));
      }
    }

    // damage smoke & fire
    if (v.hp < 50) {
      v.smokeAcc += dt * (v.hp < 22 ? 13 : 6.5);
      while (v.smokeAcc >= 1) {
        v.smokeAcc -= 1;
        this.effects.smoke(this._v.hit.set(v.x + Math.sin(v.yaw) * (v.halfLength * 0.72) + rand(-0.25, 0.25), v.y + 1.0, v.z + Math.cos(v.yaw) * (v.halfLength * 0.72) + rand(-0.25, 0.25)), v.hp < 22 ? 0x4b5563 : 0x9ca3af, 0.55);
      }
    }
    if (v.hp < 20) {
      v.fireAcc += dt * 13;
      while (v.fireAcc >= 1) {
        v.fireAcc -= 1;
        this.effects.flame(this._v.hit.set(v.x + Math.sin(v.yaw) * (v.halfLength * 0.62) + rand(-0.2, 0.2), v.y + 1.05, v.z + Math.cos(v.yaw) * (v.halfLength * 0.62) + rand(-0.2, 0.2)));
      }
    }

    // mirror onto the player state (camera, discovery, spawning all read p.*)
    p.x = v.x;
    p.z = v.z;
    p.yaw = v.yaw;
    p.speed = v.speed;
    p.groundY = v.y;
    p.jumpY = 0;
    p.jumpVel = 0;
    p.grounded = true;

    this._updateCarWorldCollisions(dt);
  }

  _updateCarWorldCollisions(dt) {
    const v = this.vehicle;
    if (!v) return;
    if (v.crashCooldown > 0) v.crashCooldown -= dt;
    const fx = Math.sin(v.yaw);
    const fz = Math.cos(v.yaw);
    const spd = Math.abs(v.speed);
    const off = Math.max(0.4, Math.min(v.halfLength - 1.0, 1.2));

    // ---- traffic cars ----
    if (spd > 0.8 && v.crashCooldown <= 0) {
      for (const c of this.spawn.cars) {
        if (!c.active || c.skidded) continue;
        if (Math.abs(c.x - v.x) > 6 || Math.abs(c.z - v.z) > 6) continue;
        let hit = false;
        for (const s of [-1, 1]) {
          if (c.collidesCircle(v.x + fx * off * s, v.z + fz * off * s, v.halfWidth * 0.92)) { hit = true; break; }
        }
        if (!hit) continue;
        v.crashCooldown = 0.55;
        const rel = spd + c.speed;
        c.skid();
        const hx = (c.x + v.x) * 0.5;
        const hz = (c.z + v.z) * 0.5;
        this.effects.crash(new THREE.Vector3(hx, 0.9, hz));
        const ip = this._v.hit.set(hx, 0.9, hz);
        this.effects.burst(ip, { count: 10, colors: [0xffd23f, 0xffffff, 0xff7a1a], speed: [2, 5], up: 3, size: [0.14, 0.28] });
        this.effects.sparks(ip, { count: 26, dirX: -fx, dirZ: -fz, power: 1.4 });
        this.audio.sfxHorn(0.3, c.type === 'bus' || c.type === 'delivery', 0, true);
        this.audio.sfxCrash();
        this.cameraCtrl.addShake(0.55);
        v.speed *= 0.42;
        v.impact?.(Math.min(1.6, rel / 8 + 0.3));
        this._damageVehicle(Math.min(30, 4 + rel * 1.4));
        if (rel > 8) this._addHeat(0.4, '鲁莽驾驶！');
        this._floaterWorld({ text: '砰！', variant: 'danger', world: new THREE.Vector3(hx, 1.2, hz), lift: 1.0 });
        break;
      }
    }
    // ---- roadwork obstacles ----
    for (const o of this.spawn.obstacles) {
      if (!o.active) continue;
      if (Math.abs(o.gx - v.x) > 5 || Math.abs(o.gz - v.z) > 5) continue;
      if (o.collidesCircle(v.x + fx * off, v.z + fz * off, 1.15) || o.collidesCircle(v.x - fx * off, v.z - fz * off, 1.15)) {
        this.spawn.consumeHazard(o);
        this.effects.crash(new THREE.Vector3(o.gx, 0.8, o.gz));
        this.effects.sparks(this._v.hit.set(o.gx, 0.8, o.gz), { count: 18, dirX: -fx, dirZ: -fz, power: 1.1 });
        v.impact?.(0.9);
        this.audio.sfxHazardHit();
        this.cameraCtrl.addShake(0.4);
        v.speed *= 0.55;
        this._damageVehicle(10);
        this._floaterWorld({ text: '撞飞路障！', variant: 'golden', world: new THREE.Vector3(o.gx, 1.0, o.gz), lift: 1.0 });
      }
    }
    // ---- pedestrians ----
    if (spd > 2.2) {
      for (const s of [-1, 1]) {
        const ped = this.pedestrians.hitTest(v.x + fx * off * s, v.z + fz * off * s, v.halfWidth * 0.95 + 0.15);
        if (ped) {
          ped.hitCd = 5;
          this.pedestrians.alarm(ped.wx, ped.wz, 13, 6);
          this.audio.sfxHorn(0.22, false, 0, true);
          this.effects.burst(this._v.hit.set(ped.wx, 1.0, ped.wz), { count: 10, colors: [0xffffff, 0xffd23f, 0xff8a5c], speed: [2, 4.5], up: 3.4, size: [0.16, 0.3] });
          this._addHeat(1, '撞到路人！');
          this._floaterWorld({ text: '通缉 +1', variant: 'danger', world: new THREE.Vector3(ped.wx, 1.4, ped.wz), lift: 1.2 });
          v.speed *= 0.82;
          break;
        }
      }
    }
    // ---- thugs run over ----
    if (spd > 3.0) {
      for (const t of this.thugs.list) {
        if (t.state === 'ko') continue;
        if (Math.hypot(t.x - v.x, t.z - v.z) > v.halfLength + 1.0) continue;
        const dir = v.speed < 0 ? -1 : 1;
        const ko = this.thugs.hitByCar(t, fx * dir, fz * dir, clamp(spd / 10, 0, 1));
        this.audio.sfxPunch(true);
        this.effects.burst(this._v.hit.set(t.x, 1.1, t.z), { count: 8, colors: [0xffe066, 0xffffff, 0xff8a5c], speed: [2, 4.5], up: 3, size: [0.14, 0.28] });
        this.cameraCtrl.addShake(0.3);
        this._addHeat(0.4, ko ? '开车撞倒混混！' : '开车撞人！');
        v.speed *= 0.75;
        break;
      }
    }
  }

  _damageVehicle(amount) {
    const v = this.vehicle;
    if (!v || this.dying) return;
    v.hp -= amount * this.progression.mods().driveDamageMul;
    if (!v.warnedLow && v.hp <= 45) {
      v.warnedLow = true;
      this.hud.toast({ title: '车辆冒烟了！', sub: '快按 F 下车，不然就要爆炸啦', icon: 'bolt', variant: 'banana', duration: 2300 });
      this.audio.sfxClick();
    }
    if (v.hp <= 0) this._explodeVehicle();
  }

  _explodeVehicle() {
    const v = this.vehicle;
    if (!v) return;
    const p = this.player;
    const ex = v.x;
    const ez = v.z;
    const eyaw = v.yaw;
    const pos = new THREE.Vector3(ex, v.y + 0.8, ez);
    this.effects.explosion(pos);
    this.audio.sfxExplosion();
    this.audio.sfxCrash();
    this.cameraCtrl.addShake(1.3);
    this.hud.flashHit();
    this.effects?.hurtFlash?.(this._v.hit.set(this.player.x, (this.player.groundY || 0) + 1.3, this.player.z));
    this.hud.toast({ title: '汽车爆炸了！', sub: '鹈鹕被气浪掀翻在地……', icon: 'bolt', variant: 'banana', duration: 2500 });

    const rec = this.parkedCars.list.find((c) => c.taken && c.id === v.parkedId);
    if (rec) {
      rec.taken = true;
      rec.hp = rec.maxHp;
      rec.owned = false;
      if (rec.home) {
        if (rec.mesh.parent !== this.parkedCars.group) this.parkedCars.group.add(rec.mesh);
        rec.mesh.visible = false;
      } else {
        if (rec.mesh.parent) rec.mesh.parent.remove(rec.mesh);
        const idx = this.parkedCars.list.indexOf(rec);
        if (idx >= 0) this.parkedCars.list.splice(idx, 1);
      }
    } else if (v.group && v.group.parent) {
      v.group.parent.remove(v.group);
    }
    this.spawn.playerVehicle = null;
    this.vehicle = null;
    if (this.lighting.playerHeadlight) this.lighting.playerHeadlight.intensity = 0;

    const spot = this._pickExitSpot(v, rec ? rec.id : -1);
    p.mode = 'foot';
    p.x = spot.x;
    p.z = spot.z;
    p.yaw = eyaw;
    p.speed = 0;
    p.groundY = groundHeightAt(spot.x, spot.z);
    p.jumpY = 0;
    p.jumpVel = 0;
    p.grounded = true;
    p.boosting = false;
    p.boostT = 0;
    p.steerVis = 0;
    this.pelican.root.scale.setScalar(PELICAN_SCALE);
    this.pelican.setOnFoot(true);
    this.pelican.root.position.set(p.x, p.groundY, p.z);
    this.pelican.root.rotation.y = p.yaw;
    let ax = spot.x - ex;
    let az = spot.z - ez;
    const al = Math.hypot(ax, az) || 1;
    p.knockVx = (ax / al) * 8;
    p.knockVz = (az / al) * 8;
    this.lastHitCause = 'vehicle';
    this._damagePlayer(DAMAGE.explosion, { cause: 'vehicle', floater: '汽车爆炸！' });
    this.hud.setMode('foot');
  }

  /* ------------------------------------------------------------------ */
  /* Brawling, crime & wanted level                                       */
  /* ------------------------------------------------------------------ */

  /** J key / 「出拳」button / left click while walking. */
  tryAttack() {
    if (this.state !== GameState.PLAYING || this.dying) return;
    const p = this.player;
    if (p.ride) return; // cannot punch from a carnival ride
    if (this.ringToss?.active) {
      if (p.mode === 'foot' && !p.sitting) this._throwRing();
      return;
    }
    if (p.sitting) { this.interactions.standUp(); return; }
    if (p.mode !== 'foot' || p.attackCooldown > 0) return;
    const wDef = this._currentWeapon();
    const wid = wDef.id;
    p.attackCooldown = wDef.cooldown;
    this.pelican.triggerPunch();
    this.lastAttackT = this.elapsed;
    const fx = Math.sin(p.yaw);
    const fz = Math.cos(p.yaw);
    if (wDef.boomerang) { this._fireBoomerang(wDef, fx, fz); return; }
    if (wDef.ranged) { this._fireSlingshot(wDef, fx, fz); return; }
    const hitColors = wid === 'stunRod' ? [0x7be8ff, 0xffe066, 0xffffff]
      : wid === 'crowbar' ? [0xff8a5c, 0xffe066, 0xffffff]
        : wid === 'bat' ? [0xffd447, 0xffffff, 0xd98b4a]
          : [0xffe066, 0xffffff, 0xff8a5c];
    const carHitText = wid === 'bat' ? '哐！' : wid === 'crowbar' ? '铛！！' : wid === 'stunRod' ? '噼啪！' : '咚！';

    // 1) Thugs in front
    const thug = this.thugs.findPunchTarget(p.x, p.z, p.yaw, wDef.range, wDef.halfAngle);
    if (thug) {
      const res = this.thugs.hitByPlayer(thug, fx, fz, wDef.damage, { knock: wDef.knock, stun: wDef.stun });
      this.achievements?.notify('punchHit', 1);
      this.audio.sfxPunch(true, wid);
      this.cameraCtrl.addShake(wid === 'fists' ? 0.22 : 0.22 + 0.06 * (wDef.damage - 1));
      this.effects.burst(this._v.hit.set(thug.x, 1.15, thug.z), {
        count: 8 + (wDef.damage - 1) * 4, colors: hitColors,
        speed: [2, 4.5 + (wDef.damage - 1)], up: 3, size: [0.14, 0.28], life: [0.25, 0.45], gravity: 6, radius: 0.3,
      });
      if (wid === 'stunRod') this.effects.ring(this._v.hit.set(thug.x, 1.15, thug.z), [0x7be8ff, 0xffffff], 1.4, 8);
      const koText = wid === 'bat' ? '本垒打！' : wid === 'crowbar' ? '一击放倒！' : wid === 'stunRod' ? '电麻了！' : 'KO!';
      const hitText = wid === 'stunRod' ? '麻痹！' : '砰！';
      this._floaterWorld({
        text: res.ko ? koText : hitText,
        sub: res.ko ? '混混被击倒 · +12 EXP' : (wDef.stun > 0 ? `混混麻痹 ${wDef.stun}s` : ''),
        variant: res.ko ? 'golden' : 'score',
        world: new THREE.Vector3(thug.x, 1.5, thug.z),
        lift: 1.0,
      });
      if (res.ko) {
        this.audio.sfxStunt();
        this.audio.sfxHorn(0.2, false, 0, true);
        this.pedestrians.alarm(thug.x, thug.z, 9);
        this._addHeat(0.6, '街头斗殴！');
        this.economy.bump('ko', 1);
        this.missions?.notify('ko', 1);
        this.achievements?.notify('ko', 1);
        const koEvent = wid === 'bat' ? 'koBat' : wid === 'crowbar' ? 'koCrowbar' : wid === 'stunRod' ? 'koRod' : null;
        if (koEvent) this.achievements?.notify(koEvent, 1);
        if (wid !== 'fists') {
          const st = this.economy.data.stats || (this.economy.data.stats = {});
          st.weaponKos = (st.weaponKos || 0) + 1;
          this.economy.save();
        }
        this.addXp(12, 'ko');
      } else {
        // stay staggered / stunned briefly before chasing again
        this.pedestrians.alarm(thug.x, thug.z, 7);
      }
      return;
    }

    // 1.5) Dynamic event targets (thief / brawlers)
    if (this.events && this.events.onPlayerAttack(p.x, p.z, p.yaw)) return;

    // 2) Pedestrians (crime!)
    const reach = wDef.range * 0.42;
    const ped = this.pedestrians.hitTest(p.x + fx * reach, p.z + fz * reach, 1.05);
    if (ped) {
      ped.fleeT = 5.5;
      ped.hitCd = 3;
      this.audio.sfxPunch(true, wid);
      this.cameraCtrl.addShake(0.2);
      this.effects.burst(this._v.hit.set(ped.wx, 1.15, ped.wz), { count: 8, colors: hitColors, speed: [2, 4.2], up: 3, size: [0.14, 0.28], life: [0.25, 0.45], gravity: 6, radius: 0.3 });
      this.pedestrians.alarm(p.x, p.z, 10, 6);
      this._floaterWorld({ text: wid === 'fists' ? '殴打路人！' : `${wDef.name}伺候！`, variant: 'danger', world: new THREE.Vector3(ped.wx, 1.5, ped.wz), lift: 1.2 });
      this._addHeat(1, '殴打路人！');
      this.achievements?.notify('punchHit', 1);
      return;
    }

    // 3) Parked cars / live traffic cars
    const hitX = p.x + fx * reach * 1.12;
    const hitZ = p.z + fz * reach * 1.12;
    const pc = this.parkedCars.hitTest(hitX, hitZ, 0.95);
    if (pc) {
      this.audio.sfxPunch(true, wid);
      this.audio.sfxHorn(0.24, pc.type === 'bus' || pc.type === 'delivery', 0, true);
      this.cameraCtrl.addShake(0.16 + (wDef.damage - 1) * 0.04);
      this.effects.ring(this._v.hit.set(hitX, 0.8, hitZ), hitColors, 1.2 + (wDef.damage - 1) * 0.2, 6);
      if (this.elapsed - (this._carHitCd.get(`p${pc.id}`) || -9) > 3) {
        this._carHitCd.set(`p${pc.id}`, this.elapsed);
        this._addHeat(0.5, '砸车泄愤！');
        this.achievements?.notify('punchHit', 1);
      }
      this._floaterWorld({ text: carHitText, variant: 'score', world: new THREE.Vector3(pc.x, 1.4, pc.z), lift: 1.0 });
      return;
    }
    for (const c of this.spawn.cars) {
      if (!c.active || c.skidded) continue;
      if (Math.abs(c.x - hitX) > 4 || Math.abs(c.z - hitZ) > 4) continue;
      if (this._pointToCarDist(hitX, hitZ, c) < 0.95) {
        this.audio.sfxPunch(true, wid);
        this.audio.sfxHorn(0.26, c.type === 'bus' || c.type === 'delivery', 0, true);
        this.cameraCtrl.addShake(0.16 + (wDef.damage - 1) * 0.04);
        if (this.elapsed - (this._carHitCd.get(`t${c.id}`) || -9) > 3) {
          this._carHitCd.set(`t${c.id}`, this.elapsed);
          this._addHeat(0.5, '砸车泄愤！');
          this.achievements?.notify('punchHit', 1);
        }
        this._floaterWorld({ text: carHitText, variant: 'score', world: new THREE.Vector3(c.x, 1.4, c.z), lift: 1.0 });
        return;
      }
    }
    // whiff
    this.audio.sfxPunch(false, wid);
  }

  _addHeat(amount, label = '') {
    if (this.dying) return;
    const prevStars = this.wantedStars;
    this.heat = Math.min(5, this.heat + amount);
    this.lastCrimeT = this.elapsed;
    if (prevStars === 0) {
      const v = this.vehicle;
      this._wantedVehicleKey = v ? `${v.parkedId}:${v.type}:${v.variant}` : 'foot';
      this._disguiseT = 0;
      this._hiddenT = 0;
      // 4.10: a new wanted episode starts tracking from the crime scene
      if (this.police) {
        if (!this.police.lastSeen) this.police.lastSeen = { x: this.player.x, z: this.player.z };
        this.police.lastSeen.x = this.player.x;
        this.police.lastSeen.z = this.player.z;
        this.police._wasWanted = false;
        this.police.spotted = false;
      }
    }
    const stars = Math.min(5, Math.max(prevStars, Math.floor(this.heat + 1e-4)));
    if (stars > prevStars) {
      this.wantedStars = stars;
      this.hud.setWanted(stars, true);
      this.audio.sfxWanted();
      this.achievements?.notify('wanted', stars);
      this.hud.toast({ title: `通缉等级 ★${stars}`, sub: label || '警察正在赶来！', icon: 'star', variant: 'wanted', duration: 2300 });
      if (stars >= 3) this.cameraCtrl.addShake(0.12);
    } else if (label && this.elapsed - this._lastHeatToastT > 1.6) {
      this._lastHeatToastT = this.elapsed;
      this.hud.toast({ title: label, sub: `通缉热度 +${amount}`, icon: 'info', variant: 'wanted', duration: 1500 });
    }
  }

  _resetWanted() {
    this.heat = 0;
    this.wantedStars = 0;
    this.lastCrimeT = -99;
    this._lastHeatToastT = -9;
    this._wantedEngaged = false;
    this._policePressureT = -99;
    this._hiddenT = 0;
    this._disguiseT = 0;
    this._wantedVehicleKey = null;
    if (this.wantedSearch) resetWantedSearchState(this.wantedSearch);
    if (this.police) { this.police.spotted = false; this.police._wasWanted = false; }
    this._wantedMaxStars = 0;
    this._searchOutsideTold = false;
    this.hud.setWanted(0);
    this.audio.setSiren(false, 0);
  }

  _updateWanted(dt) {
    if (this.wantedStars <= 0 && this.heat <= 0) {
      if (this.wantedSearch?.active) resetWantedSearchState(this.wantedSearch);
      this._wantedMaxStars = 0;
      this._searchOutsideTold = false;
      return;
    }
    if (this._disguiseT > 0) this._disguiseT = Math.max(0, this._disguiseT - dt);
    const p = this.player;
    const hidden = Boolean(p.inside);
    const disguised = this._disguiseT > 0;
    if (this.wantedStars > 0) this._wantedMaxStars = Math.max(this._wantedMaxStars || 0, this.wantedStars);
    // 4.9: last-seen search circle — cruisers refresh it only while the player is
    // in the open and within sight range; hiding / disguise freezes the circle.
    const nearestPlayer = this.police?.nearestPlayer ?? this.police?.nearest ?? Infinity;
    const ws = updateWantedSearchState(this.wantedSearch, {
      stars: this.wantedStars, px: p.x, pz: p.z, hidden, disguised,
      canSee: this.police ? Boolean(this.police.spotted) : undefined,
      nearest: nearestPlayer, dt,
    });
    if (this.wantedStars > 0 && !hidden && !disguised) {
      if (ws.outside && !ws.spotted && !this._searchOutsideTold) {
        this._searchOutsideTold = true;
        this.hud.toast({ title: '已离开搜捕圈', sub: '保持低调 7 秒即可脱身，或躲进室内更快', icon: 'star', variant: 'info', duration: 2300 });
      } else if (ws.spotted) {
        this._searchOutsideTold = false;
      }
    }
    const decay = (rate) => {
      this.heat = Math.max(0, this.heat - dt * rate);
      const stars = Math.min(this.wantedStars, Math.floor(this.heat + 1e-4));
      if (stars !== this.wantedStars) {
        const prev = this.wantedStars;
        this.wantedStars = stars;
        this.hud.setWanted(stars, false);
        if (stars === 0 && prev > 0) {
          this.hud.toast({ title: '通缉解除！', sub: '风声过去了，继续在城市里自由行动吧', icon: 'check', variant: 'combo', duration: 2000 });
          this.audio.sfxClick();
          this.achievements?.notify('escaped', 1);
          if ((this._wantedMaxStars || 0) >= 5) this.achievements?.notify('escaped5', 1);
          this.economy.bump('escapes', 1);
          resetWantedSearchState(this.wantedSearch);
          this._wantedMaxStars = 0;
          this._searchOutsideTold = false;
        }
      }
    };
    // Hiding indoors: the police lose sight of you; after 4s out of view the heat cools fast.
    if (hidden) {
      this._wantedEngaged = true;
      this._hiddenT += dt;
      if (this._hiddenT > 4 && this.elapsed - this.lastCrimeT > 3) {
        decay(0.2);
      }
      return;
    }
    this._hiddenT = 0;
    const nearest = this.police?.nearestPlayer ?? this.police?.nearest ?? Infinity;
    // Police pressure: while a cruiser is closing in (or already on you) the
    // escape timer is frozen, so a wanted level never cools down before the
    // first responders actually arrive, nor while they keep you in sight.
    if (nearest < 18) {
      this._wantedEngaged = true;
      this._policePressureT = this.elapsed;
    }
    if (!this._wantedEngaged) {
      // No decay until the first cruiser has actually reached the player
      // (or, as a safety net, if no cruiser can be spawned at all).
      const anyCop = this.police.cars.some((c) => c.active && !c.spent);
      if (anyCop || this.elapsed - this.lastCrimeT < 12) return;
      this._wantedEngaged = true;
    }
    // 4.7/4.9: calm 7s (4s while disguised), distance from the nearest cruiser,
    // and outside the last-seen search circle (disguise waives the circle check).
    const calm = Math.min(this.elapsed - this.lastCrimeT, this.elapsed - this._policePressureT);
    if (canEscapeWanted(ws, { calm, disguised, nearest, hidden: false })) {
      decay(p.mode === 'car' ? 0.09 : 0.13);
    }
  }

  /** A thug's punch connects with the walking pelican. */
  _onThugHitsPlayer(thug, nx, nz) {
    const p = this.player;
    if (this.dying || p.mode !== 'foot') return;
    const hitPos = new THREE.Vector3(p.x, (p.groundY || 0) + 1.1, p.z);
    this.audio.sfxPunch(true);
    if (p.invulnerable > 0) return;
    p.boostT = 0;
    p.boosting = false;
    p.speed = 0;
    p.knockVx = nx * 8.5;
    p.knockVz = nz * 8.5;
    p.jumpY = 0.02;
    p.grounded = false;
    p.jumpVel = 3.0;
    this.effects.burst(hitPos, { count: 10, colors: [0xffffff, 0xffd23f, 0xff8a5c], speed: [2, 4.5], up: 3.2, size: [0.16, 0.3], life: [0.3, 0.5], gravity: 7, radius: 0.3 });
    this.audio.sfxCrash();
    this.lastHitCause = 'thug';
    const res = this._damagePlayer(DAMAGE.thug, { cause: 'thug', floater: '被混混打了一拳！' });
    if (res.applied) this.cameraCtrl.addShake(0.85);
    if (res.absorbed > 0 && res.hpLoss === 0) {
      // the shield soaked the punch: the brawler recoils instead
      thug.state = 'stagger';
      thug.stateT = 0.5;
    }
  }

  /** A police cruiser makes contact with the player (on foot, bike or in a car). */
  _onPoliceHitPlayer(cop) {
    const p = this.player;
    if (this.dying || p.ride) return; // 4.5: cannot be busted while riding a carnival ride
    // Contact always counts as the police catching up with you
    this._wantedEngaged = true;
    this._policePressureT = this.elapsed;
    const hitPos = new THREE.Vector3(cop.x, (p.groundY || 0) + 0.9, cop.z);
    this.audio.sfxHorn(0.3, false, 0, true);
    this.audio.sfxCrash();
    if (p.mode === 'car' && this.vehicle) {
      const v = this.vehicle;
      let ax = v.x - cop.x;
      let az = v.z - cop.z;
      const al = Math.hypot(ax, az) || 1;
      v.x += (ax / al) * 0.9;
      v.z += (az / al) * 0.9;
      v.speed *= 0.4;
      this.effects.crash(hitPos);
      this.cameraCtrl.addShake(0.95);
      this.hud.flashHit();
    this.effects?.hurtFlash?.(this._v.hit.set(this.player.x, (this.player.groundY || 0) + 1.3, this.player.z));
      this._floaterWorld({ text: '警车撞击！', variant: 'danger', world: new THREE.Vector3(v.x, v.y + 1.4, v.z), lift: 1.2 });
      this._damageVehicle(24);
      return;
    }
    if (p.sitting) this.interactions?.standUp(true);
    if (p.invulnerable > 0) return;
    let kx = p.x - cop.x;
    let kz = p.z - cop.z;
    const kl = Math.hypot(kx, kz) || 1;
    kx /= kl;
    kz /= kl;
    const hx = Math.sin(cop.yaw);
    const hz = Math.cos(cop.yaw);
    let ax = kx * 0.6 + hx * 0.8;
    let az = kz * 0.6 + hz * 0.8;
    const al = Math.hypot(ax, az) || 1;
    p.boostT = 0;
    p.boosting = false;
    p.knockVx = (ax / al) * 10.5;
    p.knockVz = (az / al) * 10.5;
    p.jumpY = 0.02;
    p.grounded = false;
    p.jumpVel = 3.4;
    if (p.mode === 'bike') p.speed *= 0.3;
    else p.speed = 0;
    this.effects.crash(hitPos);
    this.lastHitCause = 'police';
    const res = this._damagePlayer(DAMAGE.police, { cause: 'police', floater: '被警车撞到了！' });
    if (res.applied) this.cameraCtrl.addShake(1.05);
  }

  /** The player rams a police cruiser with their car — assaulting an officer! */
  _onPlayerRamsPolice(cop) {
    const v = this.vehicle;
    if (!v || this.dying) return;
    if (this.elapsed - (this._carHitCd.get('ramCop') || -9) < 0.8) return;
    this._carHitCd.set('ramCop', this.elapsed);
    const hitPos = new THREE.Vector3(cop.x, 0.9, cop.z);
    this.audio.sfxCrash();
    this.effects.crash(hitPos);
    this.cameraCtrl.addShake(0.65);
    v.speed *= 0.55;
    this._damageVehicle(10 + Math.min(12, Math.abs(v.speed) * 0.6));
    this._floaterWorld({ text: '袭警！', variant: 'danger', world: new THREE.Vector3(cop.x, 1.4, cop.z), lift: 1.2 });
    this._addHeat(1, '袭警！');
  }

  _updateAdaptiveQuality(dt) {
    this._qualityTimer += dt;
    if (this._qualityTimer < 3.2) return;
    this._qualityTimer = 0;
    const fps = this.loop.fps;
    if (fps > 0 && fps < 42) {
      const cur = this.sm._dynamicScale || 1;
      if (cur > 0.62) this.sm.setDynamicScale(cur - 0.14);
    }
  }

  _discoverCrossroads() {
    const p = this.player;
    for (let i = 0; i < DISCOVERY_SPOTS.length; i++) {
      const it = DISCOVERY_SPOTS[i];
      if (p.visited.has(i)) continue;
      const dx = p.x - it.x;
      const dz = p.z - it.z;
      if (dx * dx + dz * dz > it.r * it.r) continue;
      p.visited.add(i);
      if (this._runStats) this._runStats.discoveries += 1;
      this.missions?.notify('discover', 1);
      this.economy.data.stats.visits = this.economy.data.stats.visits || {};
      this.economy.data.stats.visits[i] = true;
      this.economy.save();
      this.addXp(6, 'discover');
      const wp = this._v.hit.set(it.x, 0.9, it.z);
      this.effects.ring(wp, [0xffe066, 0x7be8ff, 0xffffff], 2.2, 12);
      this.effects.burst(wp, { count: 10, colors: [0xffe066, 0xffffff, 0x7be8ff], speed: [2, 4.2], up: 3.2, size: [0.16, 0.3], life: [0.4, 0.65], gravity: 5, radius: 0.5 });
      this.audio.sfxStunt();
      this._floaterWorld({ text: it.ring ? '环城入口' : '新路口', sub: `${p.visited.size} / ${DISCOVERY_SPOTS.length} · +6 EXP`, variant: 'bonus', world: wp, lift: 1.6 });
      if (p.visited.size === DISCOVERY_SPOTS.length) {
        // 4.6: no more score — completing the whole map pays coins + XP instead
        this.economy.addCoins(150);
        this.addXp(60, 'explore');
        this.hud.toast({ title: '全城路口探索完成！', sub: '额外奖励 +¥150 · +60 EXP，继续自由骑行吧', icon: 'flag', variant: 'record', duration: 3000 });
        this.effects.lapBurst(wp);
        this.audio.sfxLap();
      }
      break;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Pickups & collisions                                                 */
  /* ------------------------------------------------------------------ */

  _collectPickups() {
    const inCar = this.player.mode === 'car';
    const collected = inCar
      ? this.spawn.collectFish(this.player.x, this.player.z, 2.3)
      : this.collision.collectFish();
    for (const fish of collected) {
      fish.beginCollect();
      const def = FISH_TYPES[fish.type] || FISH_TYPES.small;
      const xpGain = fish.type === 'small' ? 4 : fish.type === 'golden' ? 14 : 40;
      const stFish = this.economy.data.stats;
      if (fish.type === 'golden') stFish.goldenFish = (stFish.goldenFish || 0) + 1;
      else if (fish.type === 'special') stFish.specialFish = (stFish.specialFish || 0) + 1;
      else stFish.fish = (stFish.fish || 0) + 1; // 4.3: small fish count feeds the fish book / collectibles progress
      this.economy.bump('fish', 1);
      if (this._runStats) this._runStats.fish += 1;
      this.missions?.notify('fish', 1);
      this.achievements?.notify('fish', 1);
      if (fish.type === 'golden') this.achievements?.notify('goldenFish', 1);
      if (fish.type === 'special') this.achievements?.notify('specialFish', 1);
      this.addXp(xpGain, 'fish');
      const pos = new THREE.Vector3(fish.x, fish.y || 1, fish.z);
      this.effects.collectFish(pos, fish.type);
      this.audio.sfxCollect(fish.type);
      this.pelican.triggerChomp(def.color, fish.type !== 'small');
      const variant = fish.type === 'golden' ? 'golden' : fish.type === 'special' ? 'special' : 'bonus';
      const sub = fish.type === 'golden' ? '金鱼 · 图鉴 +1' : fish.type === 'special' ? '鱼王！ · 图鉴 +1' : '图鉴 +1';
      this._floaterWorld({ text: `+${xpGain} EXP`, sub, variant, world: pos, lift: 0.5 });
      if (fish.type === 'special') {
        this.hud.toast({ title: '鱼王！+40 EXP', sub: '这可是城市里最稀有的美味 · 已录入图鉴', icon: 'fish', variant: 'special', duration: 2200 });
        this.effects.ring(pos, [0xff6fb0, 0xffe066, 0x5eead4], 3.0, 20);
      } else if (fish.type === 'golden') {
        this.effects.coinBurst(pos);
      }
    }
    const pu = inCar
      ? this.spawn.findPowerUpCollision(this.player.x, this.player.z, 2.7)
      : this.collision.checkPowerUps();
    if (pu) this._collectPowerUp(pu);
  }

  _collectPowerUp(pu) {
    const p = this.player;
    const type = pu.type;
    const pos = new THREE.Vector3(pu.x, 1.1, pu.z);
    const palette = {
      shield: [0x58d7ff, 0xbdeeff, 0xffffff],
      magnet: [0xf43f5e, 0xffd6dd, 0xffffff],
      boost: [0xffd447, 0xff9a3c, 0xffffff],
      banana: [0xffd21f, 0xfff3a6, 0x7be495],
    };
    this.spawn.consumePowerUp(pu);
    this.effects.pickupBurst(pos, palette[type] || palette.shield);
    this.addXp(8, 'powerup');
    this.audio.sfxPowerUp(type);
    this.hud.powerUpToast(type);
    this._floaterWorld({ text: { shield: '护盾！', magnet: '磁铁！', boost: '冲刺！', banana: '香蕉皮！' }[type], variant: 'bonus', world: pos, lift: 0.7 });
    if (type === 'shield') { const sh = grantShield(p); p.shieldT = sh.shieldT; p.shieldHp = sh.shieldHp; }
    else if (type === 'magnet') p.magnetT = MAGNET_DURATION;
    else if (type === 'boost') this.tryBoost(true);
    else if (type === 'banana') {
      const cars = this.spawn.skidCarsNear(p.x, p.z, 34);
      this.audio.sfxBananaSkid();
      cars.forEach((car, i) => {
        this.effects.confetti(this._v.hit.set(car.x, 0.8, car.z), [0xffd21f, 0xffffff, 0xfff3a6, 0x9ca3af]);
        if (i < 3) this.effects.smoke(this._v.hit, 0xd1d5db, 0.7);
      });
      if (cars.length > 0) {
        this.hud.toast({ title: `香蕉皮命中 ${cars.length} 辆车！`, sub: '附近的汽车全都原地打滑啦', icon: 'banana', variant: 'banana', duration: 2000 });
        this.cameraCtrl.addShake(0.22);
      }
    }
  }

  _isAirborneOver(ent) {
    const p = this.player;
    if (p.grounded) return false;
    let clearance;
    if (ent.clearHeight != null) clearance = ent.clearHeight;
    else if (ent.type === 'bus' || ent.type === 'delivery') clearance = 99; // too tall to hop
    else clearance = (ent.height ?? 1.5) * 0.82; // forgiving clearance for sedans / taxis / sports cars
    return p.jumpY >= clearance;
  }

  _awardFlyOver(key, hitPos) {
    if (this._jumpOver.has(key)) return;
    this._jumpOver.add(key);
    this.missions?.notify('flyover', 1);
    this.achievements?.notify('flyover', 1);
    this.economy.bump('flyovers', 1);
    this.addXp(8, 'flyover');
    this.effects.burst(hitPos, { count: 10, colors: [0xffe066, 0xffffff, 0x7be8ff], speed: [2, 4.6], up: 3.4, size: [0.16, 0.32], life: [0.4, 0.65], gravity: 5, radius: 0.45 });
    this.effects.ring(hitPos, [0xffe066, 0xffffff], 1.7, 8);
    this.audio.sfxStunt();
    this._floaterWorld({ text: '飞跃！', sub: '+8 EXP · 漂亮的一跳', variant: 'golden', world: hitPos, lift: 1.5 });
  }

  _handleCarCollision(car) {
    const p = this.player;
    const cp = car;
    const hitPos = this._v.hit.set(cp.x, 0.9, cp.z);
    const heavy = car.type === 'bus' || car.type === 'delivery';

    // On foot (GTA-style): getting run over throws the pelican back & costs a heart
    if (p.mode === 'foot') {
      car.hitSlow = 3.6; // the driver slams the brakes and stops for a few seconds after knocking someone down
      this._footImpact(car.x, car.z, car.yaw, hitPos, heavy);
      return;
    }

    const dir = Math.random() < 0.5 ? -1 : 1;
    if (p.boosting) {
      car.skid(dir);
      this.effects.crash(new THREE.Vector3(cp.x, 0.9, cp.z));
      this.effects.confetti(hitPos, [0xffd447, 0xff9a3c, 0xffffff, 0x7be8ff]);
      this.audio.sfxHorn(0.18, heavy, 0, true);
      this.cameraCtrl.addShake(0.32);
      this._floaterWorld({ text: '撞开！', variant: 'golden', world: new THREE.Vector3(cp.x, 0.9, cp.z), lift: 1.2 });
      return;
    }
    if (this._isAirborneOver(car)) {
      this._awardFlyOver(`car-${car.id}`, new THREE.Vector3(cp.x, 0.9, cp.z));
      return;
    }
    if (p.invulnerable > 0) return;
    const res = this._damagePlayer(heavy ? DAMAGE.carHeavy : DAMAGE.carHit, { cause: 'crash', floater: heavy ? '小心大公交！' : '撞到汽车啦！' });
    if (!res.applied) return;
    p.boostT = 0;
    p.boosting = false;
    p.speed *= 0.4;
    car.skid(dir);
    this.cameraCtrl.addShake(1.05);
    this.effects.crash(hitPos);
    this.audio.sfxHorn(heavy ? 0.36 : 0.24, heavy, 0, true);
    this.audio.sfxCrash();
  }

  /** Being hit while on foot: shield pool / HP damage, knock-back impulse, pop into the air. */
  _footImpact(srcX, srcZ, srcYaw, hitPos, heavy, cause = 'crash') {
    const p = this.player;
    if (p.sitting) this.interactions?.standUp(true);
    if (p.invulnerable > 0) return;
    let kx = p.x - srcX;
    let kz = p.z - srcZ;
    const kl = Math.hypot(kx, kz) || 1;
    kx /= kl;
    kz /= kl;
    const hx = Math.sin(srcYaw);
    const hz = Math.cos(srcYaw);
    let ax = kx * 0.55 + hx * 0.75;
    let az = kz * 0.55 + hz * 0.75;
    const al = Math.hypot(ax, az) || 1;
    p.knockVx = (ax / al) * 11.5;
    p.knockVz = (az / al) * 11.5;
    p.jumpY = 0.02;
    p.grounded = false;
    p.jumpVel = 3.6;
    p.boostT = 0;
    p.boosting = false;
    p.speed = 0;
    this.lastHitCause = cause;
    this.cameraCtrl.addShake(1.05);
    this.effects.crash(hitPos);
    this.audio.sfxHorn(heavy ? 0.36 : 0.26, heavy, 0, true);
    this.audio.sfxCrash();
    this._damagePlayer(heavy ? DAMAGE.carHeavy : DAMAGE.carHit, { cause, floater: '被撞飞啦！' });
  }

  _handleHazardCollision(ob) {
    const p = this.player;
    const op = ob.group.position;
    const hitPos = new THREE.Vector3(op.x, 0.8, op.z);
    if (p.invulnerable > 0) return;
    const res = this._damagePlayer(DAMAGE.hazard, { cause: 'crash', floater: '撞到施工路障车啦！' });
    if (!res.applied) return;
    p.boostT = 0;
    p.boosting = false;
    p.speed *= 0.45;
    this.spawn.consumeHazard(ob);
    this.cameraCtrl.addShake(1.0);
    this.effects.crash(hitPos);
    this.effects.burst(hitPos, { count: 14, colors: [0xff7a1a, 0xffd23f, 0xffffff], speed: [3, 7], up: 4.5, size: [0.2, 0.4] });
    this.audio.sfxHazardHit();
    this.audio.sfxCrash();
  }

  /** Track a DOM listener so destroy() can remove every one of them (audit: no listener leaks). */
  _listen(el, type, fn, opts) {
    if (!el || !fn) return;
    el.addEventListener(type, fn, opts);
    this._listeners.push([el, type, fn, opts]);
  }

  destroy() {
    this.loop?.stop();
    this.keyboard?.destroy();
    this.touch?.destroy();
    for (const [el, type, fn, opts] of this._listeners || []) {
      try { el.removeEventListener(type, fn, opts); } catch { /* ignore */ }
    }
    this._listeners = [];
    // 4.0 systems cleanup: races / UI overlays / renderer & GPU resources
    try { this.races?.reset?.(); } catch { /* ignore */ }
    try { this.menus?.close?.(); } catch { /* ignore */ }
    try { this.modals?.close?.(true); } catch { /* ignore */ }
    try { this.hud?.clearTransient?.(); } catch { /* ignore */ }
    try { this._waypoints?.destroy?.(); } catch { /* ignore */ }
    try { this.sm?.dispose?.(); } catch { /* ignore */ }
    try { this.lighting?.dispose?.(); } catch { /* ignore */ }
    if (window.__pelicanGame === this) window.__pelicanGame = null;
    this.audio?.suspend();
  }
}
