import * as THREE from 'three';
import { SceneManager } from '../scene/SceneManager.js';
import { Lighting } from '../scene/Lighting.js';
import { Environment } from '../scene/Environment.js';
import { Roundabout } from '../scene/Roundabout.js';
import { City } from '../scene/City.js';
import { OuterCity } from '../scene/OuterCity.js';
import { Pedestrians } from '../scene/Pedestrians.js';
import { Effects } from '../scene/Effects.js';
import { CameraController } from '../scene/CameraController.js';
import { createPalette } from '../scene/palette.js';
import { setTextureAnisotropy } from '../scene/textures.js';
import { Pelican } from '../characters/Pelican.js';
import { GameState } from './GameState.js';
import { GameLoop } from './GameLoop.js';
import { DifficultySystem } from './DifficultySystem.js';
import { ScoreSystem } from './ScoreSystem.js';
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
  NUM_LANES,
  LANE_RADII,
  DEFAULT_LANE,
  PLAYER_BASE_SPEED,
  PLAYER_MIN_SPEED,
  PLAYER_MAX_SPEED,
  BOOST_SPEED,
  BOOST_DURATION,
  BOOST_COOLDOWN,
  MAX_LIVES,
  INVULNERABLE_TIME,
  LANE_CHANGE_TIME,
  JUMP_VELOCITY,
  JUMP_GRAVITY,
  JUMP_AIR_SPEED,
  JUMP_STUNT_BONUS,
  FISH_TYPES,
} from './constants.js';
import { clamp, damp, lerp, pick, rand, TAU } from '../utils/math.js';
import {
  loadSettings,
  saveSettings,
  saveBestScore,
  loadStats,
  saveStats,
} from '../utils/storage.js';

const $ = (id) => document.getElementById(id);
const MENU_SPEED = 5.6;
const MENU_ANGLE = 0.36;
const SHIELD_DURATION = 10;
const MAGNET_DURATION = 8;

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.app = $('app');

    // ---------- Device & settings ----------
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
    this.roundabout = new Roundabout(this.sm.scene, this.palette, { quality });
    this.city = new City(this.sm.scene, this.palette, { quality });
    this.outerCity = new OuterCity(this.sm.scene, this.palette, { quality });
    this.pedestrians = new Pedestrians(this.sm.scene, { quality });
    this.effects = new Effects(this.sm.scene);

    this.pelican = new Pelican();
    this.sm.scene.add(this.pelican.root);
    this.cameraCtrl = new CameraController(this.sm.camera);

    // ---------- Gameplay systems ----------
    this.difficulty = new DifficultySystem();
    this.score = new ScoreSystem();
    this.spawn = new SpawnSystem(this.sm.scene, this.difficulty, {
      onMerge: (car) => this._onCarMerged(car),
    });
    this.spawn.group.visible = false;
    this.collision = new CollisionSystem(this.spawn);

    this.stats = loadStats();

    // ---------- State ----------
    this.state = GameState.MENU;
    this.time = 0; // ambience clock
    this.elapsed = 0; // run timer (only advances while PLAYING)
    this.dying = false;
    this.deathTimer = 0;
    this.keys = { accel: false, brake: false };
    this._boostSparkAcc = 0;
    this._qualityTimer = 0;
    this._jumpOver = new Set();
    this._prevOverhead = false;

    const startLane = DEFAULT_LANE;
    this.player = {
      angle: MENU_ANGLE,
      radius: LANE_RADII[startLane],
      lane: startLane,
      targetLane: startLane,
      laneFrom: LANE_RADII[startLane],
      laneTo: LANE_RADII[startLane],
      laneT: 1,
      laneDir: 0,
      laneActive: false,
      radialVel: 0,
      speed: MENU_SPEED,
      lives: MAX_LIVES,
      invulnerable: 0,
      shieldT: 0,
      magnetT: 0,
      boostT: 0,
      boostCooldown: 0,
      jumpY: 0,
      jumpVel: 0,
      grounded: true,
      lapProgress: 0,
      steerTarget: 0,
      accelVisual: 0.12,
      boosting: false,
    };

    // ---------- UI ----------
    hydrateIcons(document);
    this.modals = new Modals({
      settings: this.settings,
      onChange: (s, key) => this._onSettingsChange(s, key),
      onResetRecord: () => this._onResetRecord(),
      audio: this.audio,
    });

    this.menu = new Menu({
      onStart: () => this.startRun({ fromMenu: true }),
      onToggleMusic: () => this._toggleMusic(),
      onToggleSfx: () => this._toggleSfx(),
      onOpenSettings: () => this._openModal('settings'),
      onOpenHelp: () => this._openModal('help'),
      audio: this.audio,
    });
    this.hud = new HUD({ audio: this.audio, isTouch: this.isTouch });
    this.pauseMenu = new PauseMenu({
      onResume: () => this.resumeRun(),
      onRestart: () => this.restartRun(),
      onHome: () => this.goHome(),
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

    hydrateIcons(this.app);
    this.menu.sync(this.settings, this.score.best);
    this._applyLeftHanded();

    // HUD buttons
    $('btn-pause').addEventListener('click', () => {
      this.audio.unlock();
      this.audio.sfxClick();
      this.pauseRun();
    });
    $('btn-camera').addEventListener('click', () => {
      this.audio.unlock();
      this.toggleCamera();
    });

    // ---------- Input ----------
    this.keyboard = new KeyboardControls({
      onAnyInput: () => this.audio.unlock(),
      shouldCapture: (action) => {
        if (this.modals.isOpen()) return false;
        if (this.state === GameState.PLAYING) return true;
        return action === 'enter' || action === 'left' || action === 'right';
      },
      onLane: (dir) => this.changeLane(dir),
      onAccel: (held) => {
        this.keys.accel = held;
      },
      onBrake: (held) => {
        this.keys.brake = held;
      },
      onJump: () => this.tryJump(),
      onBoost: () => this.tryBoost(),
      onPause: () => this.onPauseKey(),
      onCamera: () => {
        if (this.state === GameState.PLAYING) this.toggleCamera();
      },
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
        onLane: (dir) => this.changeLane(dir),
        onAccel: (held) => {
          this.keys.accel = held;
        },
        onBrake: (held) => {
          this.keys.brake = held;
        },
        onBoost: () => this.tryBoost(),
        onJump: () => this.tryJump(),
      },
    });

    // Wheel zoom
    this._onWheel = (e) => {
      if (this.modals.isOpen()) return;
      if (this.state === GameState.PLAYING || this.state === GameState.MENU) {
        e.preventDefault();
        this.cameraCtrl.zoomBy(e.deltaY, 0.0008);
      }
    };
    canvas.addEventListener('wheel', this._onWheel, { passive: false });

    // Global first-gesture audio unlock
    this._unlockAudio = () => this.audio.unlock();
    window.addEventListener('pointerdown', this._unlockAudio, true);
    window.addEventListener('keydown', this._unlockAudio, true);

    // Pause when leaving the tab; release keys
    this._onVisibility = () => {
      if (document.hidden) {
        if (this.state === GameState.PLAYING) this.pauseRun(true);
        this.audio.suspend();
      } else {
        this.audio.resume();
      }
    };
    document.addEventListener('visibilitychange', this._onVisibility);
    this._onBlur = () => {
      // If the window loses focus mid-run, pause so nothing unfair happens.
      if (this.state === GameState.PLAYING && !this.isTouch) this.pauseRun(true);
    };
    window.addEventListener('blur', this._onBlur);

    // Prevent context menu on long-press controls
    this.app.addEventListener('contextmenu', (e) => e.preventDefault());

    // ---------- Reusable temp vectors ----------
    this._v = {
      pos: new THREE.Vector3(),
      hit: new THREE.Vector3(),
      proj: new THREE.Vector3(),
      forward: new THREE.Vector3(),
      viewState: { angle: 0, radius: 0, speed: 0, boost: 0, steer: 0, aspect: 1 },
    };

    // Particle emission budget for boost
    this._trailColors = [0xffd447, 0xff9a3c, 0xffffff, 0x7be8ff];

    // Place the rider in the menu showcase
    this._enterMenu(true);

    // Start the one and only render loop
    this.loop = new GameLoop((dt, now) => this._frame(dt, now));
    this.loop.start();

    // First-frame boot hand-off
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        $('boot-screen')?.classList.add('done');
        this.app.classList.remove('state-boot');
      });
    });

    // Debug handle (used by automated smoke tests and curious players)
    window.__pelicanGame = this;
  }

  /* ------------------------------------------------------------------ */
  /* Quality & settings                                                   */
  /* ------------------------------------------------------------------ */

  _resolveQuality(setting) {
    if (setting && setting !== 'auto') return setting;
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
  }

  _applyLeftHanded() {
    this.app.classList.toggle('left-handed', Boolean(this.settings.leftHanded));
  }

  _persistSettings() {
    saveSettings(this.settings);
  }

  _syncSettingsUI() {
    this.menu.sync(this.settings, this.score.best);
    this.pauseMenu.sync(this.settings);
    this.modals.sync();
    this.hud.setBest(this.score.best);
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

  _onResetRecord() {
    this.score.best = 0;
    saveBestScore(0);
    this._syncSettingsUI();
    this.hud.setBest(0);
    this.menu.sync(this.settings, 0);
  }

  _openModal(name) {
    if (this.state === GameState.PLAYING) this.pauseRun(true);
    this.audio.unlock();
    this.modals.open(name);
  }

  _saveBestIfNeeded() {
    if (this.score.score > this.score.best) {
      this.score.best = this.score.score;
      saveBestScore(this.score.best);
    }
  }

  /* ------------------------------------------------------------------ */
  /* State transitions                                                    */
  /* ------------------------------------------------------------------ */

  _setAppState(state) {
    this.app.classList.remove('state-boot', 'state-menu', 'state-playing', 'state-paused', 'state-gameover');
    this.app.classList.add(`state-${state.toLowerCase()}`);
  }

  _enterMenu(initial = false) {
    this.state = GameState.MENU;
    this.dying = false;
    this.deathTimer = 0;
    this._setAppState(GameState.MENU);
    this.audio.setScene('MENU');
    this.audio.setRiding(false, 0, 0);

    const p = this.player;
    p.angle = MENU_ANGLE;
    p.radius = LANE_RADII[DEFAULT_LANE];
    p.lane = DEFAULT_LANE;
    p.targetLane = DEFAULT_LANE;
    p.laneActive = false;
    p.laneT = 1;
    p.radialVel = 0;
    p.speed = MENU_SPEED;
    p.steerTarget = 0;
    p.accelVisual = 0.12;
    p.boosting = false;
    p.boostT = 0;
    p.boostCooldown = 0;
    p.shieldT = 0;
    p.magnetT = 0;
    p.invulnerable = 0;
    p.jumpY = 0;
    p.jumpVel = 0;
    p.grounded = true;
    p.lapProgress = 0;
    this._jumpOver.clear();

    this.keys.accel = false;
    this.keys.brake = false;
    this.keyboard.releaseAll();
    this.touch.releaseAll();

    this.spawn.reset(p.angle, DEFAULT_LANE);
    this.spawn.group.visible = false;
    this.pelican.root.visible = true;
    this.pelican.placeOnRoundabout(p.angle, p.radius, 0, MENU_SPEED);

    this.cameraCtrl.setMode('menu');
    this.cameraCtrl.setOverhead(false);
    this.hud.hide();
    this.hud.clearTransient();
    this.pauseMenu.hide();
    this.gameOverUI.hide();
    this.modals.close(true);

    this.menu.show(this.score.best, this.settings);
    hydrateIcons(this.app);
    if (!initial) this._syncSettingsUI();
  }

  startRun({ fromMenu = true, hardSnap = false } = {}) {
    if (this.state === GameState.PLAYING) return;
    this.audio.unlock();
    this.state = GameState.PLAYING;
    this.dying = false;
    this.deathTimer = 0;
    this.elapsed = 0;
    this._boostSparkAcc = 0;
    this._qualityTimer = 0;
    this._jumpOver = new Set();
    this._setAppState(GameState.PLAYING);

    const p = this.player;
    // Continue from the current angle so the camera can swoop in seamlessly.
    p.lane = DEFAULT_LANE;
    p.targetLane = DEFAULT_LANE;
    p.radius = LANE_RADII[DEFAULT_LANE];
    p.laneFrom = p.radius;
    p.laneTo = p.radius;
    p.laneT = 1;
    p.laneActive = false;
    p.laneDir = 0;
    p.radialVel = 0;
    p.speed = PLAYER_BASE_SPEED;
    p.lives = MAX_LIVES;
    p.invulnerable = 1.0;
    p.shieldT = 0;
    p.magnetT = 0;
    p.boostT = 0;
    p.boostCooldown = 0;
    p.jumpY = 0;
    p.jumpVel = 0;
    p.grounded = true;
    p.lapProgress = 0;
    p.steerTarget = 0;
    this._jumpOver.clear();
    p.accelVisual = 0.2;
    p.boosting = false;

    this.keys.accel = false;
    this.keys.brake = false;
    this.keyboard.releaseAll();
    this.touch.releaseAll();

    this.difficulty.reset();
    this.score.reset();
    this.spawn.reset(p.angle, DEFAULT_LANE);
    this.spawn.group.visible = true;

    this.pelican.root.visible = true;
    this.pelican.placeOnRoundabout(p.angle, p.radius, 0, p.speed);
    this.pelican.ringBell();

    this.menu.hide();
    this.pauseMenu.hide();
    this.gameOverUI.hide();
    this.modals.close(true);

    this.hud.clearTransient();
    this.hud.show({ best: this.score.best, lives: MAX_LIVES });
    this.hud.setViewLabel('追尾');

    this.cameraCtrl.setOverhead(false);
    this.cameraCtrl.resetChase(this._viewState(0), hardSnap || !fromMenu);
    this.audio.setScene('PLAYING');
    this.audio.sfxStart();
    this.audio.setRiding(true, 0.35, 0);

    if (!fromMenu) {
      // Brief ready toast after a retry
      this.hud.toast({ title: '出发！', sub: '再绕环岛一大圈', icon: 'flag', variant: 'lap', duration: 1500 });
    }
  }

  restartRun() {
    if (this.state === GameState.PAUSED) this._saveBestIfNeeded();
    this.hud.clearTransient();
    this.startRun({ fromMenu: false, hardSnap: true });
  }

  pauseRun(silent = false) {
    if (this.state !== GameState.PLAYING || this.dying) return;
    this.state = GameState.PAUSED;
    this._setAppState(GameState.PAUSED);
    this.keys.accel = false;
    this.keys.brake = false;
    this.keyboard.releaseAll();
    this.touch.releaseAll();
    this.audio.setRiding(false, 0, 0);
    this.audio.setScene('PAUSED');
    this.pauseMenu.show({
      score: this.score.score,
      laps: this.score.lapCount,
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
    if (this.state === GameState.PAUSED || this.state === GameState.GAME_OVER) {
      this._saveBestIfNeeded();
    }
    this.modals.close(true);
    this._enterMenu(false);
  }

  onPauseKey() {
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
    if (this.state === GameState.MENU) this.startRun({ fromMenu: true });
    else if (this.state === GameState.GAME_OVER) this.restartRun();
    else if (this.state === GameState.PAUSED) this.resumeRun();
  }

  toggleCamera() {
    if (this.state !== GameState.PLAYING) return;
    const overhead = this.cameraCtrl.toggleView();
    this.hud.setViewLabel(overhead ? '俯视' : '追尾');
    this.audio.sfxClick();
  }

  _beginDying() {
    if (this.dying) return;
    this.dying = true;
    this.deathTimer = 1.0;
    this.player.boostT = 0;
    this.player.boosting = false;
    this.keys.accel = false;
    this.keys.brake = false;
    this.keyboard.releaseAll();
    this.touch.releaseAll();
    this.cameraCtrl.addShake(0.7);
  }

  _finishGameOver() {
    this.state = GameState.GAME_OVER;
    this._setAppState(GameState.GAME_OVER);
    this.dying = false;
    this.player.jumpY = 0;
    this.player.jumpVel = 0;
    this.player.grounded = true;
    this.pelican.root.position.y = 0;
    this.pelican.root.visible = true;
    this.audio.setRiding(false, 0, 0);
    this.audio.setScene('GAME_OVER');

    const isRecord = this.score.commit();
    this.stats.games += 1;
    this.stats.totalFish += this.score.fishCount;
    this.stats.totalLaps += this.score.lapCount;
    saveStats(this.stats);

    this.hud.hide();
    this.gameOverUI.show({
      score: this.score.score,
      fishCount: this.score.fishCount,
      lapCount: this.score.lapCount,
      best: this.score.best,
      isRecord,
      time: this.elapsed,
    });
    this.audio.sfxGameOver();
    this._syncSettingsUI();
  }

  /* ------------------------------------------------------------------ */
  /* Player actions                                                       */
  /* ------------------------------------------------------------------ */

  changeLane(dir) {
    if (this.state !== GameState.PLAYING || this.dying) return;
    const p = this.player;
    const next = clamp(p.targetLane + dir, 0, NUM_LANES - 1);
    if (next === p.targetLane) {
      // At the edge of the road: little reminder, no lane change
      this.audio.sfxClick();
      return;
    }
    p.targetLane = next;
    p.laneFrom = p.radius;
    p.laneTo = LANE_RADII[next];
    p.laneT = 0;
    p.laneActive = true;
    p.laneDir = Math.sign(p.laneTo - p.laneFrom) || dir;
    p.lane = next;
    this.audio.sfxClick();
    this.hud._tipEl?.classList.remove('visible');
  }

  tryJump() {
    if (this.state !== GameState.PLAYING || this.dying) return false;
    const p = this.player;
    if (!p.grounded) return false;
    p.grounded = false;
    p.jumpVel = JUMP_VELOCITY;
    this._jumpOver.clear();
    this.audio.sfxJump();
    const root = this.pelican.root.position;
    this.effects.jumpDust(this._v.hit.set(root.x, 0.05, root.z), 8, 0.9);
    this.hud._tipEl?.classList.remove('visible');
    return true;
  }

  _onLand() {
    const root = this.pelican.root.position;
    this.pelican.triggerLand();
    this.audio.sfxLand();
    this.effects.jumpDust(this._v.hit.set(root.x, 0.05, root.z), 10, 1.15);
    this.cameraCtrl.addShake(0.16);
    // Entities cleared during this leap stay cleared until the next jump, so a
    // slightly early landing on a car's tail never punishes a well-timed hop.
  }

  tryBoost(free = false) {
    if (this.state !== GameState.PLAYING || this.dying) return false;
    const p = this.player;
    if (p.boostT > 0) return false;
    if (!free && p.boostCooldown > 0) {
      this.audio.sfxClick();
      return false;
    }
    p.boostT = BOOST_DURATION;
    p.boostCooldown = free ? Math.max(p.boostCooldown, BOOST_COOLDOWN * 0.85) : BOOST_COOLDOWN;
    p.boosting = true;
    this.pelican.triggerBoost();
    this.pelican.ringBell();
    this.audio.sfxBoost();
    this.audio.sfxBell();
    this.cameraCtrl.addShake(0.22);
    const pos = this.pelican.root.position;
    this.effects.confetti(this._v.hit.set(pos.x, 0.4, pos.z), [0xffd447, 0xff9a3c, 0x7be8ff, 0xffffff]);
    this.hud.toast({ title: '冲刺！', sub: '冲呀——挡路的汽车会被撞开', icon: 'bolt', variant: 'boost', duration: 1600 });
    return true;
  }

  _onCarMerged(car) {
    if (this.state !== GameState.PLAYING) return;
    const heavy = car.type === 'bus' || car.type === 'delivery';
    this.audio.sfxHorn(heavy ? 0.34 : 0.2, heavy, rand(-0.4, 0.4), false);
  }

  /* ------------------------------------------------------------------ */
  /* Projection helpers                                                   */
  /* ------------------------------------------------------------------ */

  _projectToScreen(worldPos) {
    const v = this._v.proj.copy(worldPos).project(this.sm.camera);
    if (v.z > 1.2 || v.z < -1) return null;
    const x = (v.x * 0.5 + 0.5) * this.sm.width;
    const y = (-v.y * 0.5 + 0.5) * this.sm.height;
    return { x, y };
  }

  _floaterWorld({ text, sub = '', variant = 'score', world, lift = 0 }) {
    const w = this._v.proj.copy(world);
    w.y += lift;
    const s = this._projectToScreen(w);
    if (!s) return;
    // Alternate left / right so rapid-fire pickups stay readable.
    this._floaterSide = -(this._floaterSide || 0) || 1;
    const x = clamp(s.x + this._floaterSide * 30, 54, this.sm.width - 54);
    const y = clamp(s.y + (this._floaterSide > 0 ? 0 : -14), 120, this.sm.height - 160);
    this.hud.spawnFloater({ text, sub, x, y, variant });
  }

  _viewState(steer = 0, boost = 0) {
    const p = this.player;
    const vs = this._v.viewState;
    vs.angle = p.angle;
    vs.radius = p.radius;
    vs.speed = p.speed;
    vs.boost = boost;
    vs.steer = steer;
    vs.jumpY = p.jumpY || 0;
    vs.aspect = this.sm.aspect;
    return vs;
  }

  /* ------------------------------------------------------------------ */
  /* Main frame                                                           */
  /* ------------------------------------------------------------------ */

  _frame(dt, now) {
    this.time += dt;

    // Ambience always animates, even under menus / pause.
    this.roundabout.update(dt, this.time);
    this.city.update(dt, this.time);
    this.outerCity.update(dt, this.time);
    this.pedestrians.update(dt, this.time);
    this.env.update(dt, this.time);

    if (this.state === GameState.MENU) {
      this._updateMenu(dt);
    } else if (this.state === GameState.PLAYING) {
      this._updatePlaying(dt);
    } else {
      // PAUSED / GAME_OVER: freeze gameplay but let the camera & particles settle
      if (this.state === GameState.PAUSED) {
        this.pelican.update(dt, { speed: 0, menu: false, steering: 0 });
      }
      this.cameraCtrl.update(dt, this._viewState(0, 0));
    }

    // Particles, then render. On medium/low quality the shadow map is refreshed
    // every other frame — invisible in motion and much cheaper on integrated GPUs.
    this.effects.update(dt, this.sm.camera, this.sm.renderer);
    if (this.currentQuality !== 'high') {
      this._shadowFrame = ((this._shadowFrame || 0) + 1) % 2;
      this.sm.renderer.shadowMap.needsUpdate = this._shadowFrame === 0;
    }
    this.sm.render();
  }

  _updateMenu(dt) {
    const p = this.player;
    p.radius = LANE_RADII[DEFAULT_LANE];
    p.laneT = 1;
    p.laneActive = false;
    p.speed = MENU_SPEED;
    p.angle += (p.speed / p.radius) * dt;
    p.steerTarget = 0;

    this.pelican.placeOnRoundabout(p.angle, p.radius, 0, p.speed);
    this.pelican.update(dt, { speed: p.speed, menu: true, steer: 0, accel: 0.25, boosting: false, shield: false });

    this.cameraCtrl.update(dt, this._viewState(0, 0));
    this.audio.setRiding(false, 0, 0);
  }

  _updatePlaying(dt) {
    const p = this.player;
    const d = this.difficulty;
    const simDt = this.dying ? dt * 0.55 : dt;

    if (!this.dying) this.elapsed += dt;

    // ---------- Boosting & timed effects ----------
    if (p.boostCooldown > 0) p.boostCooldown = Math.max(0, p.boostCooldown - dt);
    if (p.boostT > 0) {
      p.boostT = Math.max(0, p.boostT - dt);
      if (p.boostT === 0) {
        p.boosting = false;
        this.hud.toast({ title: '冲刺结束', sub: '继续稳稳地绕圈吧', icon: 'check', variant: 'combo', duration: 1300 });
      }
    }
    p.boosting = p.boostT > 0;
    if (p.invulnerable > 0) p.invulnerable = Math.max(0, p.invulnerable - dt);
    if (p.shieldT > 0) {
      p.shieldT = Math.max(0, p.shieldT - dt);
      if (p.shieldT === 0) {
        this.hud.toast({ title: '护盾消失', sub: '注意躲避车辆', icon: 'shield', variant: 'combo', duration: 1400 });
      }
    }
    if (p.magnetT > 0) p.magnetT = Math.max(0, p.magnetT - dt);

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

    // ---------- Speed ----------
    let targetSpeed;
    let accelInput = 0;
    if (this.dying) {
      targetSpeed = 2.0;
    } else if (p.boosting) {
      targetSpeed = BOOST_SPEED;
      accelInput = 1;
    } else if (this.keys.brake && !this.keys.accel) {
      targetSpeed = PLAYER_MIN_SPEED;
      accelInput = -1;
    } else if (this.keys.accel && !this.keys.brake) {
      targetSpeed = PLAYER_MAX_SPEED;
      accelInput = 1;
    } else {
      targetSpeed = PLAYER_BASE_SPEED;
      accelInput = 0.15;
    }
    if (!p.grounded && !this.dying && !p.boosting) {
      // Hopping gives a short forward surge so the pelican clears the vehicle in one leap.
      targetSpeed = Math.max(targetSpeed, JUMP_AIR_SPEED);
      accelInput = Math.max(accelInput, 0.75);
    }
    const rate = targetSpeed > p.speed ? (p.boosting ? 6.5 : p.grounded ? 3.1 : 6.0) : 4.2;
    p.speed = damp(p.speed, targetSpeed, rate, simDt);
    if (!p.boosting && !this.dying) {
      p.speed = clamp(p.speed, PLAYER_MIN_SPEED * 0.92, PLAYER_MAX_SPEED + 0.2);
    }
    p.accelVisual = damp(p.accelVisual, accelInput, 6, dt);

    // ---------- Lane interpolation ----------
    let steerInput = 0;
    if (p.laneActive) {
      p.laneT = Math.min(1, p.laneT + dt / LANE_CHANGE_TIME);
      const t = p.laneT;
      const ease = t * t * (3 - 2 * t);
      p.radius = lerp(p.laneFrom, p.laneTo, ease);
      p.radialVel = ((p.laneTo - p.laneFrom) * 6 * t * (1 - t)) / LANE_CHANGE_TIME;
      steerInput = p.laneDir * Math.min(1, Math.sin(Math.PI * Math.pow(t, 0.8)) * 1.35);
      if (t >= 1) {
        p.radius = p.laneTo;
        p.radialVel = 0;
        p.laneActive = false;
        p.laneT = 1;
        p.lane = p.targetLane;
      }
    } else {
      p.radialVel = 0;
      p.radius = LANE_RADII[p.lane];
    }
    if (this.dying) steerInput = 0;
    p.steerTarget = steerInput;

    // ---------- Forward motion along the roundabout ----------
    const dAngle = (p.speed / p.radius) * simDt;
    p.angle += dAngle;
    if (!this.dying) {
      p.lapProgress += dAngle;
      if (p.lapProgress >= TAU) {
        p.lapProgress -= TAU;
        this._onLapComplete();
      }
    }

    // ---------- Place & animate the pelican ----------
    this.pelican.placeOnRoundabout(p.angle, p.radius, p.radialVel * 0.35, p.speed);
    this.pelican.root.position.y = p.jumpY;
    this.pelican.update(dt, {
      speed: p.speed,
      steer: p.steerTarget,
      accel: p.accelVisual,
      boosting: p.boosting,
      shield: p.shieldT > 0,
      crashed: this.dying,
      grounded: p.grounded,
      jumpVel: p.jumpVel,
      menu: false,
    });

    // Invulnerability blink (unless dying / boosting)
    if (p.invulnerable > 0 && this.elapsed > 1.15 && !this.dying && !p.boosting) {
      this.pelican.root.visible = Math.floor(this.elapsed * 15) % 2 === 0;
    } else {
      this.pelican.root.visible = true;
    }

    // ---------- Difficulty ----------
    const newPhase = d.update(dt, this.elapsed);
    if (newPhase && !this.dying) {
      this.hud.toast({ title: `难度提升：${newPhase.name}`, sub: newPhase.hint, icon: 'flag', variant: 'phase', duration: 2800 });
      this.audio.sfxBell();
    }

    // ---------- Boost trail sparks ----------
    if (p.boosting) {
      this._boostSparkAcc += dt * 46;
      const rootPos = this.pelican.root.position;
      const fx = -Math.sin(p.angle);
      const fz = -Math.cos(p.angle);
      while (this._boostSparkAcc >= 1) {
        this._boostSparkAcc -= 1;
        this._v.pos.set(
          rootPos.x - fx * rand(0.5, 1.5) + rand(-0.35, 0.35),
          rand(0.25, 1.9),
          rootPos.z - fz * rand(0.5, 1.5) + rand(-0.35, 0.35),
        );
        this.effects.boostSpark(this._v.pos, pick(this._trailColors));
      }
    }

    // ---------- Collisions & pickups ----------
    this.collision.updatePlayer(p.angle, p.radius);
    if (!this.dying) {
      this._collectPickups();
      if (p.invulnerable <= 0) {
        const car = this.collision.checkCars((c) => this._jumpOver.has(`car-${c.id}`));
        if (car) this._handleCarCollision(car);
        if (!this.dying) {
          const hazard = this.collision.checkHazards((o) => this._jumpOver.has(`ob-${o.id}`));
          if (hazard) this._handleHazardCollision(hazard);
        }
      }
    }

    // ---------- Entities ----------
    this.spawn.update(this.dying ? simDt : dt, this.elapsed, p, {
      magnet: p.magnetT > 0,
    });

    // ---------- Camera ----------
    this.cameraCtrl.update(dt, this._viewState(p.steerTarget, p.boosting ? 1 : 0));

    // ---------- HUD ----------
    const cdFracReady = p.boostCooldown > 0 ? 1 - p.boostCooldown / BOOST_COOLDOWN : 1;
    const powerups = [];
    if (p.boostT > 0) powerups.push({ type: 'boost', remaining: p.boostT, duration: BOOST_DURATION });
    if (p.shieldT > 0) powerups.push({ type: 'shield', remaining: p.shieldT, duration: SHIELD_DURATION });
    if (p.magnetT > 0) powerups.push({ type: 'magnet', remaining: p.magnetT, duration: MAGNET_DURATION });
    this.hud.update({
      score: this.score.score,
      best: Math.max(this.score.best, this.score.score),
      laps: this.score.lapCount,
      lapProgress: p.lapProgress / TAU,
      time: this.elapsed,
      speed: p.speed,
      phaseName: d.phase.name,
      phaseHint: d.phase.hint,
      phaseProgress: d.progress,
      lives: p.lives,
      boostReady: p.boostT <= 0 && p.boostCooldown <= 0,
      boostCdFrac: cdFracReady,
      boostCdRemaining: p.boostCooldown,
      boostActive: p.boosting,
      powerups,
    });

    // ---------- Audio ambience ----------
    const speed01 = clamp((p.speed - 2) / (BOOST_SPEED - 2), 0, 1);
    this.audio.setRiding(!this.dying, speed01, p.boosting ? 1 : 0);

    // ---------- Death sequence ----------
    if (this.dying) {
      this.deathTimer -= dt;
      if (this.deathTimer <= 0) {
        this._finishGameOver();
        return;
      }
    }

    // ---------- Adaptive resolution ----------
    this._updateAdaptiveQuality(dt);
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

  /* ------------------------------------------------------------------ */
  /* Pickups & collisions                                                 */
  /* ------------------------------------------------------------------ */

  _onLapComplete() {
    const bonus = this.score.addLap();
    const pos = this.pelican.root.position;
    this.effects.lapBurst(this._v.hit.set(pos.x, 1.2, pos.z));
    this.audio.sfxLap();
    this.pelican.ringBell();
    this.hud.toast({
      title: `完成第 ${this.score.lapCount} 圈！`,
      sub: `绕圈奖励 +${bonus} 分`,
      icon: 'flag',
      variant: 'lap',
      duration: 2200,
    });
    this.hud.spawnFloater({
      text: `+${bonus}`,
      sub: '完成一圈',
      variant: 'bonus',
      x: clamp(this.sm.width * 0.5, 80, this.sm.width - 80),
      y: clamp(this.sm.height * 0.42, 150, this.sm.height - 200),
    });
  }

  _collectPickups() {
    const p = this.player;

    // Fish
    const collected = this.collision.collectFish();
    for (const fish of collected) {
      fish.beginCollect();
      const def = FISH_TYPES[fish.type] || FISH_TYPES.small;
      const pts = this.score.addFish(fish.type);
      const pos = fish.group.position.clone();
      this.effects.collectFish(pos, fish.type);
      this.audio.sfxCollect(fish.type);
      this.pelican.triggerChomp(def.color, fish.type !== 'small');
      const variant = fish.type === 'golden' ? 'golden' : fish.type === 'special' ? 'special' : 'score';
      const sub = fish.type === 'golden' ? '金鱼' : fish.type === 'special' ? '鱼王！' : '';
      this._floaterWorld({ text: `+${pts}`, sub, variant, world: pos, lift: 0.5 });
      if (fish.type === 'special') {
        this.hud.toast({ title: '鱼王！+100 分', sub: '这可是环岛上最稀有的美味', icon: 'fish', variant: 'special', duration: 2200 });
        this.effects.ring(pos, [0xff6fb0, 0xffe066, 0x5eead4], 3.0, 20);
      } else if (fish.type === 'golden') {
        // small extra sparkle ring
        this.effects.ring(pos, [0xffd23f, 0xfff3b0], 1.6, 10);
      }
    }

    // Power-ups
    const pu = this.collision.checkPowerUps();
    if (pu) this._collectPowerUp(pu);
  }

  _collectPowerUp(pu) {
    const p = this.player;
    const type = pu.type;
    const pos = pu.group.position.clone();
    const palette = {
      shield: [0x58d7ff, 0xbdeeff, 0xffffff],
      magnet: [0xf43f5e, 0xffd6dd, 0xffffff],
      boost: [0xffd447, 0xff9a3c, 0xffffff],
      banana: [0xffd21f, 0xfff3a6, 0x7be495],
    };
    this.spawn.consumePowerUp(pu);
    this.effects.confetti(pos, palette[type] || palette.shield);
    this.effects.ring(pos, palette[type] || palette.shield, 2.2, 14);
    this.audio.sfxPowerUp(type);
    this.hud.powerUpToast(type);
    this._floaterWorld({
      text: { shield: '护盾！', magnet: '磁铁！', boost: '冲刺！', banana: '香蕉皮！' }[type],
      variant: 'bonus',
      world: pos,
      lift: 0.7,
    });

    if (type === 'shield') {
      p.shieldT = SHIELD_DURATION;
    } else if (type === 'magnet') {
      p.magnetT = MAGNET_DURATION;
    } else if (type === 'boost') {
      this.tryBoost(true);
    } else if (type === 'banana') {
      const cars = this.spawn.skidCarsNear(p.angle, p.radius, 34);
      this.audio.sfxBananaSkid();
      cars.forEach((car, i) => {
        const cp = car.group.position;
        this.effects.confetti(this._v.hit.set(cp.x, 0.8, cp.z), [0xffd21f, 0xffffff, 0xfff3a6, 0x9ca3af]);
        if (i < 3) this.effects.smoke(this._v.hit, 0xd1d5db, 0.7);
      });
      if (cars.length > 0) {
        this.hud.toast({
          title: `香蕉皮命中 ${cars.length} 辆车！`,
          sub: '附近的汽车全都原地打滑啦',
          icon: 'banana',
          variant: 'banana',
          duration: 2000,
        });
        this.cameraCtrl.addShake(0.22);
      }
    }
  }

  _isAirborneOver(ent) {
    const p = this.player;
    if (p.grounded) return false;
    const clearance = ent.clearHeight ?? (ent.height ?? 1.4) + 0.12;
    return p.jumpY >= clearance;
  }

  _awardFlyOver(ent, key, hitPos) {
    if (this._jumpOver.has(key)) return;
    this._jumpOver.add(key);
    const bonus = this.score.addStunt(JUMP_STUNT_BONUS);
    this.effects.burst(hitPos, { count: 10, colors: [0xffe066, 0xffffff, 0x7be8ff], speed: [2, 4.6], up: 3.4, size: [0.16, 0.32], life: [0.4, 0.65], gravity: 5, radius: 0.45 });
    this.effects.ring(hitPos, [0xffe066, 0xffffff], 1.7, 8);
    this.audio.sfxStunt();
    this._floaterWorld({ text: `飞跃 +${bonus}`, sub: '漂亮的一跳！', variant: 'golden', world: hitPos, lift: 1.5 });
  }

  _handleCarCollision(car) {
    const p = this.player;
    const cp = car.group.position;
    const hitPos = this._v.hit.set(cp.x, 0.9, cp.z);
    const dir = Math.random() < 0.5 ? -1 : 1;

    // Boosting: smash through traffic!
    if (p.boosting) {
      car.skid(dir);
      this.effects.crash(hitPos);
      this.effects.confetti(hitPos, [0xffd447, 0xff9a3c, 0xffffff, 0x7be8ff]);
      this.audio.sfxHorn(0.18, car.type === 'bus' || car.type === 'delivery', 0, true);
      this.cameraCtrl.addShake(0.32);
      this._floaterWorld({ text: '撞开！', variant: 'golden', world: hitPos, lift: 1.2 });
      return;
    }

    // Airborne and high enough to clear the vehicle → stunt bonus, no damage
    if (this._isAirborneOver(car)) {
      this._awardFlyOver(car, `car-${car.id}`, hitPos);
      return;
    }

    // Shield absorbs one collision
    if (p.shieldT > 0) {
      p.shieldT = 0;
      p.invulnerable = 1.4;
      car.skid(dir);
      this.pelican.triggerBlock();
      this.effects.shieldBreak(hitPos);
      this.audio.sfxShieldBlock();
      this.cameraCtrl.addShake(0.5);
      this.hud.toast({ title: '护盾挡住了！', sub: '替你挡下了一次碰撞', icon: 'shield', variant: 'shield', duration: 1900 });
      this._floaterWorld({ text: '护盾抵挡！', variant: 'bonus', world: hitPos, lift: 1.2 });
      return;
    }

    // Normal hit
    p.lives -= 1;
    p.invulnerable = INVULNERABLE_TIME;
    p.boostT = 0;
    p.boosting = false;
    p.speed *= 0.45;
    car.skid(dir);
    this.pelican.triggerHit();
    this.cameraCtrl.addShake(1.05);
    this.effects.crash(hitPos);
    this.audio.sfxHorn(car.type === 'bus' || car.type === 'delivery' ? 0.36 : 0.24, car.type === 'bus' || car.type === 'delivery', 0, true);
    this.audio.sfxCrash();
    this.hud.flashHit();
    this.hud.setLives(p.lives);
    this._floaterWorld({ text: '爱心 -1', sub: car.type === 'bus' ? '小心大公交！' : '撞到汽车啦！', variant: 'danger', world: hitPos, lift: 1.4 });

    if (p.lives <= 0) {
      this._beginDying();
    } else if (p.lives === 1) {
      this.hud.toast({ title: '只剩最后一颗爱心啦！', sub: '稳住方向，注意躲避车辆', icon: 'heart', variant: 'banana', duration: 2200 });
    }
  }

  _handleHazardCollision(ob) {
    const p = this.player;
    const op = ob.group.position;
    const hitPos = this._v.hit.set(op.x, 0.8, op.z);

    if (p.boosting) {
      this.spawn.consumeHazard(ob);
      this.effects.crash(hitPos);
      this.effects.confetti(hitPos, [0xffd447, 0xff9a3c, 0xffffff]);
      this.audio.sfxHorn(0.15, true, 0, true);
      this.cameraCtrl.addShake(0.3);
      this._floaterWorld({ text: '撞飞路障！', variant: 'golden', world: hitPos, lift: 1.2 });
      return;
    }

    if (this._isAirborneOver(ob)) {
      this._awardFlyOver(ob, `ob-${ob.id}`, hitPos);
      return;
    }

    if (p.shieldT > 0) {
      p.shieldT = 0;
      p.invulnerable = 1.4;
      this.spawn.consumeHazard(ob);
      this.pelican.triggerBlock();
      this.effects.shieldBreak(hitPos);
      this.audio.sfxShieldBlock();
      this.cameraCtrl.addShake(0.45);
      this.hud.toast({ title: '护盾挡住了路障！', sub: '替你挡下了一次碰撞', icon: 'shield', variant: 'shield', duration: 1900 });
      return;
    }

    p.lives -= 1;
    p.invulnerable = INVULNERABLE_TIME;
    p.boostT = 0;
    p.boosting = false;
    p.speed *= 0.5;
    this.spawn.consumeHazard(ob);
    this.pelican.triggerHit();
    this.cameraCtrl.addShake(1.0);
    this.effects.crash(hitPos);
    this.effects.burst(hitPos, { count: 14, colors: [0xff7a1a, 0xffd23f, 0xffffff], speed: [3, 7], up: 4.5, size: [0.2, 0.4] });
    this.audio.sfxHazardHit();
    this.audio.sfxCrash();
    this.hud.flashHit();
    this.hud.setLives(p.lives);
    this._floaterWorld({ text: '爱心 -1', sub: '撞到施工路障车啦！', variant: 'danger', world: hitPos, lift: 1.4 });
    if (p.lives <= 0) {
      this._beginDying();
    } else if (p.lives === 1) {
      this.hud.toast({ title: '只剩最后一颗爱心啦！', sub: '稳住方向，注意躲避路障', icon: 'heart', variant: 'banana', duration: 2200 });
    }
  }

  destroy() {
    this.loop?.stop();
    this.keyboard?.destroy();
    this.touch?.destroy();
    document.removeEventListener('visibilitychange', this._onVisibility);
    window.removeEventListener('blur', this._onBlur);
    this.canvas.removeEventListener('wheel', this._onWheel);
    window.removeEventListener('pointerdown', this._unlockAudio, true);
    window.removeEventListener('keydown', this._unlockAudio, true);
    this.audio?.suspend();
  }
}
