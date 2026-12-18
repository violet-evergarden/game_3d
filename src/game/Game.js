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
import { FOOT_SPAWN, isCityWalkable, groundHeightAt } from './walkArea.js';
import { ParkedBikes } from '../entities/ParkedBike.js';
import { Radar } from '../ui/Radar.js';
import { clamp, damp, pick, rand, wrapAngle } from '../utils/math.js';
import { loadSettings, saveSettings, saveBestScore, loadStats, saveStats } from '../utils/storage.js';

const $ = (id) => document.getElementById(id);
const MENU_SPEED = 5.2;
const FOOT_WALK_SPEED = 5.0;
const FOOT_BACK_SPEED = 2.7;
const FOOT_BOOST_SPEED = 9.0;
const FOOT_JUMP_VELOCITY = 5.1;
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
    this._nearBike = null;
    this._frameCount = 0;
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
    $('btn-action').addEventListener('click', () => {
      this.audio.unlock();
      this.audio.sfxClick();
      this.tryInteract();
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
      onInteract: () => this.tryInteract(),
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
      lives: MAX_LIVES, invulnerable: 0, shieldT: 0, magnetT: 0, boostT: 0, boostCooldown: 0,
      jumpY: 0, jumpVel: 0, grounded: true, boosting: false,
      visited: new Set(), curbCooldown: 0, seenRing: false,
      knockVx: 0, knockVz: 0, currentBike: null, actionCooldown: 0,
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
    this.bikes.reset();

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
    p.knockVx = 0;
    p.knockVz = 0;
    p.currentBike = null;
    p.actionCooldown = 0;
    this._jumpOver.clear();
    this._floaterSide = 0;
    this._nearBike = null;
    this.stealMarker.visible = false;
    this._resetInputs();
    this.bikes.reset();

    this.difficulty.reset();
    this.score.reset();
    this.spawn.reset(p);
    this.spawn.group.visible = true;

    this.pelican.setOnFoot(true);
    this.pelican.root.visible = true;
    this.pelican.root.position.set(p.x, p.groundY, p.z);
    this.pelican.root.rotation.y = p.yaw;

    this.menu.hide();
    this.pauseMenu.hide();
    this.gameOverUI.hide();
    this.modals.close(true);
    this.hud.clearTransient();
    this.hud.show({ best: this.score.best, lives: MAX_LIVES, mode: 'foot' });
    this.hud.setViewLabel('追尾');
    this.cameraCtrl.setOverhead(false);
    this.cameraCtrl.resetChase(this._viewState(0, 0), true);
    this.audio.setScene('PLAYING');
    this.audio.sfxStart();
    this.audio.setRiding(false, 0, 0);
    this.hud.toast({ title: '步行出发！', sub: '走到自行车旁按 F 抢车（手机点「抢车」）', icon: 'bike', variant: 'lap', duration: 2800 });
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
    this.player.knockVx = 0;
    this.player.knockVz = 0;
    this.player.speed = 0;
    this.pelican.root.position.y = this.player.groundY || 0;
    this.pelican.root.visible = true;
    this.stealMarker.visible = false;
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
    const foot = p.mode === 'foot';
    p.jumpVel = foot ? FOOT_JUMP_VELOCITY : JUMP_VELOCITY;
    if (!foot) this._jumpOver.clear();
    this.audio.sfxJump();
    this.effects.jumpDust(this._v.hit.set(p.x, (p.groundY || 0) + 0.05, p.z), foot ? 5 : 8, foot ? 0.7 : 0.9);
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
    const foot = p.mode === 'foot';
    p.boostT = BOOST_DURATION;
    p.boostCooldown = free ? Math.max(p.boostCooldown, BOOST_COOLDOWN * 0.85) : BOOST_COOLDOWN;
    p.boosting = true;
    this.pelican.triggerBoost();
    if (!foot) {
      this.pelican.ringBell();
      this.audio.sfxBell();
    }
    this.audio.sfxBoost();
    this.cameraCtrl.addShake(0.22);
    this.effects.confetti(this._v.hit.set(p.x, (p.groundY || 0) + 0.5, p.z), [0xffd447, 0xff9a3c, 0x7be8ff, 0xffffff]);
    this.hud.toast({
      title: '冲刺！',
      sub: foot ? '飞毛腿冲刺！小心别撞上来往车辆' : '冲呀——挡路的汽车会被撞开',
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
      if (this.state === GameState.PAUSED) this.pelican.update(dt, { speed: 0, menu: false, grounded: true, onFoot: this.player.mode === 'foot' });
      this.cameraCtrl.update(dt, this._viewState(0, 0));
    }
    if (this.state === GameState.PLAYING) {
      this._frameCount++;
      if ((this._frameCount & 1) === 0) {
        const pl = this.player;
        this.radar.draw({
          x: pl.x, z: pl.z, yaw: pl.yaw, mode: pl.mode,
          bikes: this.bikes.list, cars: this.spawn.cars, elapsed: this.elapsed,
        });
      }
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
    const d = this.difficulty;
    const simDt = this.dying ? dt * 0.55 : dt;
    if (!this.dying) this.elapsed += dt;
    const foot = p.mode === 'foot';

    // ---------- Timers ----------
    if (p.boostCooldown > 0) p.boostCooldown = Math.max(0, p.boostCooldown - dt);
    if (p.boostT > 0) {
      p.boostT = Math.max(0, p.boostT - dt);
      if (p.boostT === 0) this.hud.toast({ title: '冲刺结束', sub: foot ? '继续探索这座城市吧' : '继续在城市里自由骑行吧', icon: 'check', variant: 'combo', duration: 1300 });
    }
    p.boosting = p.boostT > 0;
    if (p.invulnerable > 0) p.invulnerable = Math.max(0, p.invulnerable - dt);
    if (p.curbCooldown > 0) p.curbCooldown = Math.max(0, p.curbCooldown - dt);
    if (p.actionCooldown > 0) p.actionCooldown = Math.max(0, p.actionCooldown - dt);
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
    p.steerVis = damp(p.steerVis, steerIn, foot ? 10 : 7.5, dt);

    if (foot) {
      // =================== ON FOOT (GTA-style walking) ===================
      let targetSpeed = 0;
      let accelInput = 0;
      if (this.dying) {
        targetSpeed = 0;
        accelInput = -0.2;
      } else if (p.boosting) {
        targetSpeed = FOOT_BOOST_SPEED;
        accelInput = 1;
      } else if (this.keys.accel && !this.keys.brake) {
        targetSpeed = FOOT_WALK_SPEED;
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
      p.yaw -= p.steerVis * turnRate * (p.grounded ? 1 : 0.55) * simDt;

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

    // Ground height (sidewalk / park slabs are raised 0.2 m above the asphalt)
    p.groundY = damp(p.groundY || 0, groundHeightAt(p.x, p.z), 16, dt);

    // ---------- Pelican ----------
    this.pelican.root.position.set(p.x, p.groundY + p.jumpY, p.z);
    this.pelican.root.rotation.y = p.yaw;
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
      const fx = Math.sin(p.yaw);
      const fz = Math.cos(p.yaw);
      this._boostSparkAcc += dt * 46;
      while (this._boostSparkAcc >= 1) {
        this._boostSparkAcc -= 1;
        this._v.hit.set(
          p.x - fx * rand(0.5, 1.6) + rand(-0.4, 0.4),
          (p.groundY || 0) + (foot ? rand(0.15, 1.35) : rand(0.25, 1.9)),
          p.z - fz * rand(0.5, 1.6) + rand(-0.4, 0.4),
        );
        this.effects.boostSpark(this._v.hit, pick(this._trailColors));
      }
    }

    // ---------- Bike steal prompt + ring welcome + crossroad discovery ----------
    this._updateInteraction(dt);
    if (!this.dying) {
      if (!p.seenRing && p.mode === 'bike' && isOnRing(p.x, p.z)) {
        p.seenRing = true;
        this.hud.toast({ title: '驶入环城环岛！', sub: '三车道单向环城大道，沿着它骑一圈看看整座城市吧', icon: 'flag', variant: 'phase', duration: 2800 });
        this.audio.sfxBell();
      }
      this._discoverCrossroads();
    }

    // ---------- Collisions & pickups ----------
    this.collision.updatePlayer(p.x, p.z, p.yaw, foot ? 0.1 : 0.34);
    if (!this.dying) {
      this._collectPickups();
      if (p.invulnerable <= 0) {
        const car = this.collision.checkCars((c) => !foot && this._jumpOver.has(`car-${c.id}`));
        if (car) this._handleCarCollision(car);
        if (!this.dying) {
          const hazard = this.collision.checkHazards((o) => !foot && this._jumpOver.has(`ob-${o.id}`));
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
      speed: Math.abs(p.speed),
      phaseName: d.phase.name,
      phaseHint: d.phase.hint,
      phaseProgress: d.progress,
      lives: p.lives,
      boostReady: p.boostT <= 0 && p.boostCooldown <= 0,
      boostCdFrac: cdFracReady,
      boostCdRemaining: p.boostCooldown,
      boostActive: p.boosting,
      powerups,
      mode: p.mode,
      canSteal: Boolean(this._nearBike),
    });

    // ---------- Audio ambience ----------
    const speed01 = clamp(Math.abs(p.speed) / (foot ? FOOT_BOOST_SPEED : BOOST_SPEED - 1), 0, 1);
    this.audio.setRiding(!this.dying && !foot && p.speed > 0.4, speed01, p.boosting && !foot ? 1 : 0);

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
    const can = foot
      ? (x, z) => isCityWalkable(x, z, 0.42)
      : (x, z) => isRoad(x, z, 0.62) || isCityWalkable(x, z, 0.5);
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

  /** Find the nearest parked bike (for the "steal" prompt & 3D marker). */
  _updateInteraction(dt) {
    const p = this.player;
    if (p.mode !== 'foot' || this.dying) {
      this._nearBike = null;
      this.stealMarker.visible = false;
      return;
    }
    const near = this.bikes.nearest(p.x, p.z, 2.8);
    this._nearBike = near;
    const mark = near || this.bikes.nearest(p.x, p.z, 8.5);
    if (mark) {
      const gy = groundHeightAt(mark.x, mark.z);
      this.stealMarker.visible = true;
      this.stealMarker.position.set(mark.x, gy + 2.55 + Math.sin(this.time * 3.6) * 0.12, mark.z);
      this.stealMarker.rotation.y += dt * 2.0;
      const sc = near ? 0.9 + Math.sin(this.time * 7) * 0.07 : 0.74;
      this.stealMarker.scale.setScalar(sc);
    } else {
      this.stealMarker.visible = false;
    }
  }

  /** F key / 「抢车」「下车」button: mount a parked bike, or hop off the current one. */
  tryInteract() {
    if (this.state !== GameState.PLAYING || this.dying) return;
    const p = this.player;
    if (p.actionCooldown > 0) return;
    if (p.mode === 'foot') {
      const bike = this._nearBike || this.bikes.nearest(p.x, p.z, 2.8);
      if (bike) this._mountBike(bike);
    } else {
      this._dismountBike();
    }
  }

  _mountBike(bike) {
    const p = this.player;
    p.actionCooldown = 0.4;
    this.bikes.take(bike);
    p.currentBike = bike;
    p.mode = 'bike';
    p.speed = 4.2;
    p.jumpY = 0;
    p.jumpVel = 0;
    p.grounded = true;
    p.knockVx = 0;
    p.knockVz = 0;
    p.steerVis = 0;
    p.accelVisual = 0.4;
    p.curbCooldown = 0;
    this._nearBike = null;
    this.stealMarker.visible = false;
    this.pelican.setOnFoot(false);
    this.pelican.root.position.set(p.x, p.groundY, p.z);
    this.pelican.root.rotation.y = p.yaw;
    this.pelican.ringBell();
    this.audio.sfxBell();
    this.audio.sfxPowerUp('boost');
    this.effects.confetti(this._v.hit.set(p.x, (p.groundY || 0) + 1.1, p.z), [0xffd447, 0x7be8ff, 0xffffff, 0x5eead4]);
    this.effects.ring(this._v.hit, [0xffe066, 0xffffff], 1.8, 10);
    this.hud.toast({ title: '抢到自行车！', sub: '骑上它去探索整座城市吧（按 F 下车）', icon: 'bike', variant: 'boost', duration: 2300 });
    this.hud.setMode('bike');
    this._floaterWorld({ text: '抢车成功！', variant: 'golden', world: new THREE.Vector3(p.x, (p.groundY || 0) + 1.3, p.z), lift: 1.2 });
    this.cameraCtrl.addShake(0.12);
  }

  _dismountBike() {
    const p = this.player;
    p.actionCooldown = 0.4;
    const bike = p.currentBike;
    p.mode = 'foot';
    p.speed = 0;
    p.steerVis = 0;
    p.jumpY = 0;
    p.jumpVel = 0;
    p.grounded = true;
    p.boosting = false;
    p.boostT = 0;
    p.currentBike = null;
    this.pelican.setOnFoot(true);
    this.pelican.root.position.set(p.x, p.groundY, p.z);
    this.audio.sfxLand();
    this.effects.jumpDust(this._v.hit.set(p.x, (p.groundY || 0) + 0.05, p.z), 8, 0.9);
    if (bike) {
      // Park the bike right beside the pelican (or underfoot if that side is blocked)
      const rx = -Math.cos(p.yaw);
      const rz = Math.sin(p.yaw);
      let bx = p.x + rx * 0.78;
      let bz = p.z + rz * 0.78;
      if (!isCityWalkable(bx, bz, 0.12)) { bx = p.x; bz = p.z; }
      this.bikes.drop(bike, bx, bz, p.yaw);
    }
    this.hud.setMode('foot');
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
    const heavy = car.type === 'bus' || car.type === 'delivery';

    // On foot (GTA-style): getting run over throws the pelican back & costs a heart
    if (p.mode === 'foot') {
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
    this.audio.sfxHorn(heavy ? 0.36 : 0.24, heavy, 0, true);
    this.audio.sfxCrash();
    this.hud.flashHit();
    this.hud.setLives(p.lives);
    this._floaterWorld({ text: '爱心 -1', sub: heavy ? '小心大公交！' : '撞到汽车啦！', variant: 'danger', world: new THREE.Vector3(cp.x, 0.9, cp.z), lift: 1.4 });
    if (p.lives <= 0) this._beginDying();
    else if (p.lives === 1) this.hud.toast({ title: '只剩最后一颗爱心啦！', sub: '稳住车把，注意躲避车辆', icon: 'heart', variant: 'banana', duration: 2200 });
  }

  /** Being hit while on foot: shield check, knock-back impulse, pop into the air, lose a heart. */
  _footImpact(srcX, srcZ, srcYaw, hitPos, heavy) {
    const p = this.player;
    if (p.shieldT > 0) {
      p.shieldT = 0;
      p.invulnerable = 1.6;
      this.pelican.triggerBlock();
      this.effects.shieldBreak(hitPos);
      this.audio.sfxShieldBlock();
      this.cameraCtrl.addShake(0.45);
      this.hud.toast({ title: '护盾挡住了！', sub: '替你挡下了一次撞击', icon: 'shield', variant: 'shield', duration: 1900 });
      this._floaterWorld({ text: '护盾抵挡！', variant: 'bonus', world: hitPos, lift: 1.2 });
      return;
    }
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
    p.lives -= 1;
    p.invulnerable = INVULNERABLE_TIME;
    p.boostT = 0;
    p.boosting = false;
    p.speed = 0;
    this.pelican.triggerHit();
    this.cameraCtrl.addShake(1.05);
    this.effects.crash(hitPos);
    this.audio.sfxHorn(heavy ? 0.36 : 0.26, heavy, 0, true);
    this.audio.sfxCrash();
    this.hud.flashHit();
    this.hud.setLives(p.lives);
    this._floaterWorld({ text: '爱心 -1', sub: '被撞飞啦！', variant: 'danger', world: hitPos, lift: 1.4 });
    if (p.lives <= 0) this._beginDying();
    else if (p.lives === 1) this.hud.toast({ title: '只剩最后一颗爱心啦！', sub: '走路也要小心来往车辆', icon: 'heart', variant: 'banana', duration: 2200 });
  }

  _handleHazardCollision(ob) {
    const p = this.player;
    const op = ob.group.position;
    const hitPos = new THREE.Vector3(op.x, 0.8, op.z);

    if (p.mode === 'foot') {
      const ox = ob.gx, oz = ob.gz, oyaw = ob.gyaw;
      this.spawn.consumeHazard(ob);
      this._footImpact(ox, oz, oyaw, hitPos, true);
      return;
    }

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
