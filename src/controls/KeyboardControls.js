const KEY_ACTIONS = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowUp: 'accel',
  KeyW: 'accel',
  ArrowDown: 'brake',
  KeyS: 'brake',
  Space: 'jump',
  ShiftLeft: 'boost',
  ShiftRight: 'boost',
  KeyE: 'boost',
  Escape: 'pause',
  KeyP: 'pause',
  KeyF: 'interact',
  KeyJ: 'attack',
  KeyQ: 'cycleWeapon',
  KeyM: 'missions',
  KeyK: 'profile',
  KeyC: 'camera',
  KeyV: 'camera',
  Enter: 'enter',
  NumpadEnter: 'enter',
};

const GAME_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'KeyA', 'KeyD', 'KeyW', 'KeyS', 'ShiftLeft', 'ShiftRight', 'KeyE', 'KeyF', 'KeyJ', 'KeyM', 'KeyK', 'KeyQ']);

/**
 * Desktop keyboard controls.
 * A/← steer left, D/→ steer right, W/↑ accelerate, S/↓ brake,
 * Space jump, Shift/E boost, F steal bike / dismount, J attack, Q cycle melee weapon, Esc pause, C toggle overhead camera, Enter confirm.
 */
export class KeyboardControls {
  constructor(handlers = {}) {
    this.handlers = handlers;
    this.down = new Set();
    this._onKeyDown = this._onKeyDown.bind(this);
    this._onKeyUp = this._onKeyUp.bind(this);
    this._onBlur = this._onBlur.bind(this);
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
  }

  _shouldIgnore(event) {
    const t = event.target;
    if (!t) return false;
    const tag = t.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    return false;
  }

  _onKeyDown(event) {
    if (this._shouldIgnore(event)) return;
    const action = KEY_ACTIONS[event.code];
    if (!action) return;
    const h = this.handlers;
    h.onAnyInput?.();

    const capture = h.shouldCapture?.(action, event) ?? true;
    if (GAME_KEYS.has(event.code) && capture) event.preventDefault();

    if (action === 'left' || action === 'right' || action === 'accel' || action === 'brake') {
      if (!this.down.has(action)) {
        this.down.add(action);
        if (action === 'left') h.onSteer?.(-1, true);
        else if (action === 'right') h.onSteer?.(1, true);
        else if (action === 'accel') h.onAccel?.(true);
        else h.onBrake?.(true);
      }
      return;
    }
    if (event.repeat) return;

    switch (action) {
      case 'jump':
        if (capture) h.onJump?.();
        break;
      case 'boost':
        if (capture) h.onBoost?.();
        break;
      case 'interact':
        if (capture) h.onInteract?.();
        break;
      case 'attack':
        if (capture) h.onAttack?.();
        break;
      case 'cycleWeapon':
        if (capture) h.onCycleWeapon?.();
        break;
      case 'missions':
        if (capture) h.onMissions?.();
        break;
      case 'profile':
        if (capture) h.onProfile?.();
        break;
      case 'pause':
        h.onPause?.();
        break;
      case 'camera':
        if (capture) h.onCamera?.();
        break;
      case 'enter':
        if (capture) h.onEnter?.();
        break;
      default:
        break;
    }
  }

  _onKeyUp(event) {
    const action = KEY_ACTIONS[event.code];
    if (!action) return;
    if (action === 'left' || action === 'right' || action === 'accel' || action === 'brake') {
      if (!this.down.has(action)) return;
      this.down.delete(action);
      if (action === 'left') this.handlers.onSteer?.(-1, false);
      else if (action === 'right') this.handlers.onSteer?.(1, false);
      else if (action === 'accel') this.handlers.onAccel?.(false);
      else this.handlers.onBrake?.(false);
    }
  }

  _onBlur() {
    if (this.down.has('left')) this.handlers.onSteer?.(-1, false);
    if (this.down.has('right')) this.handlers.onSteer?.(1, false);
    if (this.down.has('accel')) this.handlers.onAccel?.(false);
    if (this.down.has('brake')) this.handlers.onBrake?.(false);
    this.down.clear();
  }

  /** Clear any held keys (used when pausing or opening a modal). */
  releaseAll() {
    this._onBlur();
  }

  destroy() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('blur', this._onBlur);
  }
}
