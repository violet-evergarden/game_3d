import * as THREE from 'three';
import { SceneManager } from '../scene/SceneManager.js';
import { Lighting } from '../scene/Lighting.js';
import { Environment } from '../scene/Environment.js';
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
import { ScoreSystem, CITY_COMPLETE_BONUS } from './ScoreSystem.js';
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
  MAX_LIVES,
  INVULNERABLE_TIME,
  JUMP_VELOCITY,
  JUMP_GRAVITY,
  JUMP_AIR_SPEED,
  JUMP_STUNT_BONUS,
  FISH_TYPES,
} from './constants.js';
import { isRoad, isOnRing, DISCOVERY_SPOTS, LANE_OFFSET, menuPose, MENU_LOOP_LENGTH } from './cityLayout.js';
import { clamp, damp, pick, rand, wrapAngle } from '../utils/math.js';
import { loadSettings, saveSettings, saveBestScore, loadStats, saveStats } from '../utils/storage.js';

const $ = (id) => document.getElementById(id);
const MENU_SPEED = 5.2;
const START = { x: LANE_OFFSET, z: 53, yaw: Math.PI }; // northbound lane of the central avenue, heading north
const SHIELD_DURATION = 10;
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
    this.pedestrians = new Pedestrians(this.sm.scene, { quality });
    this.effects = new Effects(this.sm.scene);

    this.pelican = new Pelican();
    this.sm.scene.add(this.pelican.root);
    this.cameraCtrl = new CameraController(this.sm.camera);

    // ---------- Gameplay systems ----------
    this.difficulty = new DifficultySystem();
    this.score = new ScoreSystem();
    this.spawn = new SpawnSystem(this.sm.scene, this.difficulty, {});
    this.spawn.group.visible = false;
    this.collision = new CollisionSystem(this.spawn);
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
    this.player.x = START.x;
    this.player.z = START.z;
    this.player.yaw = START.yaw;

    // ---------- UI ----------
    hydrateIcons(document);
    this.modals = new Modals({
      settings: this.settings,
      onChange: (s, key) => this._onSettingsChange(s, key),
      onResetRecord: () => this._onResetRecord(),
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
    canvas.addEventListener('wheel', this._onWheel, { passive: false });

    this._unlockAudio = () => this.audio.unlock();
    window.addEventListener('pointerdown', this._unlockAudio, true);
    window.addEventListener('keydown', this._unlockAudio, true);

    this._onVisibility = () => {
      if (document.hidden) {
        if (this.state === GameState.PLAYING) this.pauseRun(true);
        this.audio.suspend();
      } else this.audio.resume();
    };
    document.addEventListener('visibilitychange', this._onVisibility);
    this._onBlur = () => {
      if (this.state === GameState.PLAYING && !this.isTouch) this.pauseRun(true);
    };
    window.addEventListener('blur', this._onBlur);
    this.app.addEventListener('contextmenu', (e) => e.preventDefault());

    this._v = {
      hit: new THREE.Vector3(),
      proj: new THREE.Vector3(),
      viewState: { x: 0, z: 0, yaw: 0, speed: 0, boost: 0, steer: 0, jumpY: 0, aspect: 1 },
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
      x: START.x, z: START.z, yaw: START.yaw,
      speed: PLAYER_BASE_SPEED, steerInput: 0, steerVis: 0, accelVisual: 0.2,
      lives: MAX_LIVES, invulnerable: 0, shieldT: 0, magnetT: 0, boostT: 0, boostCooldown: 0,
      jumpY: 0, jumpVel: 0, grounded: true, boosting: false,
      visited: new Set(), curbCooldown: 0, seenRing: false,
    };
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
    this._setAppState(GameState.MENU);
    this.audio.setScene('MENU');
    this.audio.setRiding(false, 0, 0);

    const p = this.player;
    this._menuDist = 0;
    const pose = menuPose(this._menuDist, this._menuOut);
    p.x = pose.x;
    p.z = pose.z;
    p.yaw = pose.yaw;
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
    p.visited = new Set();
    this._jumpOver.clear();
    this._resetInputs();

    this.spawn.reset(p);
    this.spawn.group.visible = false;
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
    this.menu.show(this.score.best, this.settings);
    hydrateIcons(this.app);
    if (!initial) this._syncSettingsUI();
  }

  startRun() {
    if (this.state === GameState.PLAYING) return;
    this.audio.unlock();
    this.state = GameState.PLAYING;
    this.dying = false;
    this.deathTimer = 0;
    this.elapsed = 0;
    this._boostSparkAcc = 0;
    this._qualityTimer = 0;
    this._setAppState(GameState.PLAYING);

    const p = this.player;
    p.x = START.x;
    p.z = START.z;
    p.yaw = START.yaw;
    p.speed = PLAYER_BASE_SPEED;
    p.steerInput = 0;
    p.steerVis = 0;
    p.accelVisual = 0.2;
    p.lives = MAX_LIVES;
    p.invulnerable = 1.0;
    p.shieldT = 0;
    p.magnetT = 0;
    p.boostT = 0;
    p.boostCooldown = 0;
    p.jumpY = 0;
    p.jumpVel = 0;
    p.grounded = true;
    p.boosting = false;
    p.visited = new Set();
    p.curbCooldown = 0;
    p.seenRing = false;
    this._jumpOver.clear();
    this._floaterSide = 0;
    this._resetInputs();

    this.difficulty.reset();
    this.score.reset();
    this.spawn.reset(p);
    this.spawn.group.visible = true;

    this.pelican.root.visible = true;
    this.pelican.root.position.set(p.x, 0, p.z);
    this.pelican.root.rotation.y = p.yaw;
    this.pelican.ringBell();

    this.menu.hide();
    this.pauseMenu.hide();
    this.gameOverUI.hide();
    this.modals.close(true);
    this.hud.clearTransient();
    this.hud.show({ best: this.score.best, lives: MAX_LIVES });
    this.hud.setViewLabel('追尾');
    this.cameraCtrl.setOverhead(false);
    this.cameraCtrl.resetChase(this._viewState(0, 0), true);
    this.audio.setScene('PLAYING');
    this.audio.sfxStart();
    this.audio.setRiding(true, 0.35, 0);
    this.hud.toast({ title: '出发！', sub: `自由探索整座城市与环城大道，发现全部 ${DISCOVERY_SPOTS.length} 个路口`, icon: 'flag', variant: 'lap', duration: 2200 });
  }

  restartRun() {
    if (this.state === GameState.PAUSED) this._saveBestIfNeeded();
    this.hud.clearTransient();
    this.startRun();
  }

  pauseRun(silent = false) {
    if (this.state !== GameState.PLAYING || this.dying) return;
    this.state = GameState.PAUSED;
    this._setAppState(GameState.PAUSED);
    this._resetInputs();
    this.audio.setRiding(false, 0, 0);
    this.audio.setScene('PAUSED');
    this.pauseMenu.show({
      score: this.score.score,
      laps: this.score.discoverCount,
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
    if (this.state === GameState.PAUSED || this.state === GameState.GAME_OVER) this._saveBestIfNeeded();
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
    if (this.state === GameState.MENU) this.startRun();
    else if (this.state === GameState.GAME_OVER) this.restartRun();
    else if (this.state === GameState.PAUSED) this.resumeRun();
  }

  toggleCamera() {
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
    this.player.boostT = 0;
    this.player.boosting = false;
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
    this.pelican.root.position.y = 0;
    this.pelican.root.visible = true;
    this.audio.setRiding(false, 0, 0);
    this.audio.setScene('GAME_OVER');

    const isRecord = this.score.commit();
    this.stats.games += 1;
    this.stats.totalFish += this.score.fishCount;
    this.stats.totalDiscover = (this.stats.totalDiscover || 0) + this.score.discoverCount;
    saveStats(this.stats);

    this.hud.hide();
    this.gameOverUI.show({
      score: this.score.score,
      fishCount: this.score.fishCount,
      lapCount: this.score.discoverCount,
      best: this.score.best,
      isRecord,
      time: this.elapsed,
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
    if (!p.grounded) return false;
    p.grounded = false;
    p.jumpVel = JUMP_VELOCITY;
    this._jumpOver.clear();
    this.audio.sfxJump();
    this.effects.jumpDust(this._v.hit.set(p.x, 0.05, p.z), 8, 0.9);
    this.hud._tipEl?.classList.remove('visible');
    return true;
  }

  _onLand() {
    const p = this.player;
    this.pelican.triggerLand();
    this.audio.sfxLand();
    this.effects.jumpDust(this._v.hit.set(p.x, 0.05, p.z), 10, 1.15);
    this.cameraCtrl.addShake(0.16);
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
    this.effects.confetti(this._v.hit.set(p.x, 0.4, p.z), [0xffd447, 0xff9a3c, 0x7be8ff, 0xffffff]);
    this.hud.toast({ title: '冲刺！', sub: '冲呀——挡路的汽车会被撞开', icon: 'bolt', variant: 'boost', duration: 1600 });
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
    return vs;
  }

  /* ------------------------------------------------------------------ */
  /* Main frame                                                           */
  /* ------------------------------------------------------------------ */

  _frame(dt) {
    this.time += dt;
    this.env.update(dt, this.time, this.cameraCtrl.overheadBlend);
    this.cityGrid.update(dt, this.time);
    this.pedestrians.update(dt, this.time);
    this.lighting.follow(this.player.x, this.player.z);

    if (this.state === GameState.MENU) this._updateMenu(dt);
    else if (this.state === GameState.PLAYING) this._updatePlaying(dt);
    else {
      if (this.state === GameState.PAUSED) this.pelican.update(dt, { speed: 0, menu: false, grounded: true });
      this.cameraCtrl.update(dt, this._viewState(0, 0));
    }

    // Overhead camera climbs high above the city: push the fog back so the map
    // stays crisp instead of washing out at portrait/tablet aspect ratios.
    const fog = this.sm.scene.fog;
    if (fog) {
      const camY = this.sm.camera.position.y;
      fog.near = Math.max(118, camY * 1.12);
      fog.far = Math.max(330, camY * 2.75);
    }

    this.effects.update(dt, this.sm.camera, this.sm.renderer);
    if (this.currentQuality !== 'high') {
      this._shadowFrame = (this._shadowFrame + 1) % 2;
      this.sm.renderer.shadowMap.needsUpdate = this._shadowFrame === 0;
    }
    this.sm.render();
  }

  _updateMenu(dt) {
    const p = this.player;
    this._menuDist = (this._menuDist + MENU_SPEED * dt) % MENU_LOOP_LENGTH;
    const pose = menuPose(this._menuDist, this._menuOut);
    p.x = pose.x;
    p.z = pose.z;
    p.yaw = pose.yaw;
    p.speed = MENU_SPEED;
    p.steerVis = 0;
    p.jumpY = 0;
    this.pelican.root.position.set(p.x, 0, p.z);
    this.pelican.root.rotation.y = p.yaw;
    this.pelican.update(dt, { speed: MENU_SPEED, menu: true, steer: 0, accel: 0.25, boosting: false, shield: false, grounded: true, jumpVel: 0 });
    this.cameraCtrl.update(dt, this._viewState(0, 0));
    this.audio.setRiding(false, 0, 0);
  }

  _updatePlaying(dt) {
    const p = this.player;
    const d = this.difficulty;
    const simDt = this.dying ? dt * 0.55 : dt;
    if (!this.dying) this.elapsed += dt;

    // ---------- Timers ----------
    if (p.boostCooldown > 0) p.boostCooldown = Math.max(0, p.boostCooldown - dt);
    if (p.boostT > 0) {
      p.boostT = Math.max(0, p.boostT - dt);
      if (p.boostT === 0) this.hud.toast({ title: '冲刺结束', sub: '继续在城市里自由骑行吧', icon: 'check', variant: 'combo', duration: 1300 });
    }
    p.boosting = p.boostT > 0;
    if (p.invulnerable > 0) p.invulnerable = Math.max(0, p.invulnerable - dt);
    if (p.curbCooldown > 0) p.curbCooldown = Math.max(0, p.curbCooldown - dt);
    if (p.shieldT > 0) {
      p.shieldT = Math.max(0, p.shieldT - dt);
      if (p.shieldT === 0) this.hud.toast({ title: '护盾消失', sub: '注意躲避车辆', icon: 'shield', variant: 'combo', duration: 1400 });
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
    p.steerVis = damp(p.steerVis, steerIn, 7.5, dt);

    // ---------- Speed ----------
    let targetSpeed;
    let accelInput;
    if (this.dying) {
      targetSpeed = 2.0;
      accelInput = -0.2;
    } else if (p.boosting) {
      targetSpeed = BOOST_SPEED;
      accelInput = 1;
    } else if (this.keys.brake && !this.keys.accel) {
      targetSpeed = 0;
      accelInput = -1;
    } else if (this.keys.accel && !this.keys.brake) {
      targetSpeed = PLAYER_MAX_SPEED;
      accelInput = 1;
    } else {
      targetSpeed = PLAYER_BASE_SPEED;
      accelInput = 0.2;
    }
    if (!p.grounded && !this.dying && !p.boosting) {
      targetSpeed = Math.max(targetSpeed, JUMP_AIR_SPEED);
      accelInput = Math.max(accelInput, 0.75);
    }
    const rate = targetSpeed > p.speed ? (p.boosting ? 6.5 : p.grounded ? 3.4 : 6.0) : this.keys.brake ? 6.0 : 3.6;
    p.speed = damp(p.speed, targetSpeed, rate, simDt);
    if (p.speed < 0.02) p.speed = 0;
    if (!p.boosting && !this.dying) p.speed = Math.min(p.speed, PLAYER_MAX_SPEED + 0.2);
    p.accelVisual = damp(p.accelVisual, accelInput, 6, dt);

    // Turn the handlebars (needs some forward speed, reduced while airborne)
    const steerFactor = clamp(p.speed / 4.2, 0, 1) * (p.grounded ? 1 : 0.4);
    p.yaw -= p.steerVis * 1.95 * steerFactor * (p.speed > 10.5 ? 0.82 : 1) * simDt;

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

    // ---------- Movement with kerb / city-edge constraint ----------
    const fx = Math.sin(p.yaw);
    const fz = Math.cos(p.yaw);
    const step = p.speed * simDt;
    if (step > 0.0005) {
      const nx = p.x + fx * step;
      const nz = p.z + fz * step;
      if (isRoad(nx, nz, 0.62)) {
        p.x = nx;
        p.z = nz;
      } else {
        let moved = false;
        if (isRoad(nx, p.z, 0.62)) { p.x = nx; moved = true; }
        if (isRoad(p.x, nz, 0.62)) { p.z = nz; moved = true; }
        if (!moved) {
          p.speed *= Math.max(0, 1 - 6 * dt);
          if (p.curbCooldown <= 0) {
            p.curbCooldown = 0.55;
            this.audio.sfxClick();
            this.cameraCtrl.addShake(0.1);
          }
        } else {
          p.speed *= Math.max(0, 1 - 0.9 * dt);
        }
      }
    }

    // ---------- Pelican ----------
    this.pelican.root.position.set(p.x, p.jumpY, p.z);
    this.pelican.root.rotation.y = p.yaw;
    this.pelican.update(dt, {
      speed: p.speed,
      steer: p.steerVis,
      accel: p.accelVisual,
      boosting: p.boosting,
      shield: p.shieldT > 0,
      crashed: this.dying,
      grounded: p.grounded,
      jumpVel: p.jumpVel,
      menu: false,
    });
    if (p.invulnerable > 0 && this.elapsed > 1.15 && !this.dying && !p.boosting) {
      this.pelican.root.visible = Math.floor(this.elapsed * 15) % 2 === 0;
    } else this.pelican.root.visible = true;

    // ---------- Difficulty ----------
    const newPhase = d.update(dt, this.elapsed);
    if (newPhase && !this.dying) {
      this.hud.toast({ title: `难度提升：${newPhase.name}`, sub: newPhase.hint, icon: 'flag', variant: 'phase', duration: 2800 });
      this.audio.sfxBell();
    }

    // ---------- Boost sparks ----------
    if (p.boosting) {
      this._boostSparkAcc += dt * 46;
      while (this._boostSparkAcc >= 1) {
        this._boostSparkAcc -= 1;
        this._v.hit.set(p.x - fx * rand(0.5, 1.6) + rand(-0.4, 0.4), rand(0.25, 1.9), p.z - fz * rand(0.5, 1.6) + rand(-0.4, 0.4));
        this.effects.boostSpark(this._v.hit, pick(this._trailColors));
      }
    }

    // ---------- Ring boulevard welcome + crossroad discovery ----------
    if (!this.dying) {
      if (!p.seenRing && isOnRing(p.x, p.z)) {
        p.seenRing = true;
        this.hud.toast({ title: '驶入环城环岛！', sub: '三车道单向环城大道，沿着它骑一圈看看整座城市吧', icon: 'flag', variant: 'phase', duration: 2800 });
        this.audio.sfxBell();
      }
      this._discoverCrossroads();
    }

    // ---------- Collisions & pickups ----------
    this.collision.updatePlayer(p.x, p.z, p.yaw);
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
    this.spawn.update(simDt, this.elapsed, p, { magnet: p.magnetT > 0, overhead: this.cameraCtrl.overhead });

    // ---------- Camera ----------
    this.cameraCtrl.update(dt, this._viewState(p.steerVis, p.boosting ? 1 : 0));

    // ---------- HUD ----------
    const cdFracReady = p.boostCooldown > 0 ? 1 - p.boostCooldown / BOOST_COOLDOWN : 1;
    const powerups = [];
    if (p.boostT > 0) powerups.push({ type: 'boost', remaining: p.boostT, duration: BOOST_DURATION });
    if (p.shieldT > 0) powerups.push({ type: 'shield', remaining: p.shieldT, duration: SHIELD_DURATION });
    if (p.magnetT > 0) powerups.push({ type: 'magnet', remaining: p.magnetT, duration: MAGNET_DURATION });
    this.hud.update({
      score: this.score.score,
      best: Math.max(this.score.best, this.score.score),
      laps: p.visited.size,
      lapProgress: p.visited.size / DISCOVERY_SPOTS.length,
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
    const speed01 = clamp(p.speed / (BOOST_SPEED - 1), 0, 1);
    this.audio.setRiding(!this.dying && p.speed > 0.4, speed01, p.boosting ? 1 : 0);

    if (this.dying) {
      this.deathTimer -= dt;
      if (this.deathTimer <= 0) {
        this._finishGameOver();
        return;
      }
    }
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

  _discoverCrossroads() {
    const p = this.player;
    for (let i = 0; i < DISCOVERY_SPOTS.length; i++) {
      const it = DISCOVERY_SPOTS[i];
      if (p.visited.has(i)) continue;
      const dx = p.x - it.x;
      const dz = p.z - it.z;
      if (dx * dx + dz * dz > it.r * it.r) continue;
      p.visited.add(i);
      const bonus = this.score.addDiscover(20);
      const wp = this._v.hit.set(it.x, 0.9, it.z);
      this.effects.ring(wp, [0xffe066, 0x7be8ff, 0xffffff], 2.2, 12);
      this.effects.burst(wp, { count: 10, colors: [0xffe066, 0xffffff, 0x7be8ff], speed: [2, 4.2], up: 3.2, size: [0.16, 0.3], life: [0.4, 0.65], gravity: 5, radius: 0.5 });
      this.audio.sfxStunt();
      this._floaterWorld({ text: it.ring ? `环城入口 +${bonus}` : `新路口 +${bonus}`, sub: `${p.visited.size} / ${DISCOVERY_SPOTS.length}`, variant: 'bonus', world: wp, lift: 1.6 });
      if (p.visited.size === DISCOVERY_SPOTS.length) {
        const full = this.score.addStunt(CITY_COMPLETE_BONUS);
        this.hud.toast({ title: '全城路口探索完成！', sub: `额外奖励 +${full} 分，继续自由骑行吧`, icon: 'flag', variant: 'record', duration: 3000 });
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
    const collected = this.collision.collectFish();
    for (const fish of collected) {
      fish.beginCollect();
      const def = FISH_TYPES[fish.type] || FISH_TYPES.small;
      const pts = this.score.addFish(fish.type);
      const pos = new THREE.Vector3(fish.x, fish.y || 1, fish.z);
      this.effects.collectFish(pos, fish.type);
      this.audio.sfxCollect(fish.type);
      this.pelican.triggerChomp(def.color, fish.type !== 'small');
      const variant = fish.type === 'golden' ? 'golden' : fish.type === 'special' ? 'special' : 'score';
      const sub = fish.type === 'golden' ? '金鱼' : fish.type === 'special' ? '鱼王！' : '';
      this._floaterWorld({ text: `+${pts}`, sub, variant, world: pos, lift: 0.5 });
      if (fish.type === 'special') {
        this.hud.toast({ title: '鱼王！+100 分', sub: '这可是城市里最稀有的美味', icon: 'fish', variant: 'special', duration: 2200 });
        this.effects.ring(pos, [0xff6fb0, 0xffe066, 0x5eead4], 3.0, 20);
      } else if (fish.type === 'golden') {
        this.effects.ring(pos, [0xffd23f, 0xfff3b0], 1.6, 10);
      }
    }
    const pu = this.collision.checkPowerUps();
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
    this.effects.confetti(pos, palette[type] || palette.shield);
    this.effects.ring(pos, palette[type] || palette.shield, 2.2, 14);
    this.audio.sfxPowerUp(type);
    this.hud.powerUpToast(type);
    this._floaterWorld({ text: { shield: '护盾！', magnet: '磁铁！', boost: '冲刺！', banana: '香蕉皮！' }[type], variant: 'bonus', world: pos, lift: 0.7 });
    if (type === 'shield') p.shieldT = SHIELD_DURATION;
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
    const bonus = this.score.addStunt(JUMP_STUNT_BONUS);
    this.effects.burst(hitPos, { count: 10, colors: [0xffe066, 0xffffff, 0x7be8ff], speed: [2, 4.6], up: 3.4, size: [0.16, 0.32], life: [0.4, 0.65], gravity: 5, radius: 0.45 });
    this.effects.ring(hitPos, [0xffe066, 0xffffff], 1.7, 8);
    this.audio.sfxStunt();
    this._floaterWorld({ text: `飞跃 +${bonus}`, sub: '漂亮的一跳！', variant: 'golden', world: hitPos, lift: 1.5 });
  }

  _handleCarCollision(car) {
    const p = this.player;
    const cp = car;
    const hitPos = this._v.hit.set(cp.x, 0.9, cp.z);
    const dir = Math.random() < 0.5 ? -1 : 1;

    if (p.boosting) {
      car.skid(dir);
      this.effects.crash(new THREE.Vector3(cp.x, 0.9, cp.z));
      this.effects.confetti(hitPos, [0xffd447, 0xff9a3c, 0xffffff, 0x7be8ff]);
      this.audio.sfxHorn(0.18, car.type === 'bus' || car.type === 'delivery', 0, true);
      this.cameraCtrl.addShake(0.32);
      this._floaterWorld({ text: '撞开！', variant: 'golden', world: new THREE.Vector3(cp.x, 0.9, cp.z), lift: 1.2 });
      return;
    }
    if (this._isAirborneOver(car)) {
      this._awardFlyOver(`car-${car.id}`, new THREE.Vector3(cp.x, 0.9, cp.z));
      return;
    }
    if (p.shieldT > 0) {
      p.shieldT = 0;
      p.invulnerable = 1.4;
      car.skid(dir);
      this.pelican.triggerBlock();
      this.effects.shieldBreak(new THREE.Vector3(cp.x, 0.9, cp.z));
      this.audio.sfxShieldBlock();
      this.cameraCtrl.addShake(0.5);
      this.hud.toast({ title: '护盾挡住了！', sub: '替你挡下了一次碰撞', icon: 'shield', variant: 'shield', duration: 1900 });
      this._floaterWorld({ text: '护盾抵挡！', variant: 'bonus', world: new THREE.Vector3(cp.x, 0.9, cp.z), lift: 1.2 });
      return;
    }
    p.lives -= 1;
    p.invulnerable = INVULNERABLE_TIME;
    p.boostT = 0;
    p.boosting = false;
    p.speed *= 0.4;
    car.skid(dir);
    this.pelican.triggerHit();
    this.cameraCtrl.addShake(1.05);
    this.effects.crash(hitPos);
    const heavy = car.type === 'bus' || car.type === 'delivery';
    this.audio.sfxHorn(heavy ? 0.36 : 0.24, heavy, 0, true);
    this.audio.sfxCrash();
    this.hud.flashHit();
    this.hud.setLives(p.lives);
    this._floaterWorld({ text: '爱心 -1', sub: heavy ? '小心大公交！' : '撞到汽车啦！', variant: 'danger', world: new THREE.Vector3(cp.x, 0.9, cp.z), lift: 1.4 });
    if (p.lives <= 0) this._beginDying();
    else if (p.lives === 1) this.hud.toast({ title: '只剩最后一颗爱心啦！', sub: '稳住车把，注意躲避车辆', icon: 'heart', variant: 'banana', duration: 2200 });
  }

  _handleHazardCollision(ob) {
    const p = this.player;
    const op = ob.group.position;
    const hitPos = new THREE.Vector3(op.x, 0.8, op.z);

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
      this._awardFlyOver(`ob-${ob.id}`, hitPos);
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
    p.speed *= 0.45;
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
    if (p.lives <= 0) this._beginDying();
    else if (p.lives === 1) this.hud.toast({ title: '只剩最后一颗爱心啦！', sub: '稳住车把，注意躲避路障', icon: 'heart', variant: 'banana', duration: 2200 });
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
