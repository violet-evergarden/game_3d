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
  KeyC: 'camera',
  KeyV: 'camera',
  Enter: 'enter',
  NumpadEnter: 'enter',
};

const GAME_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'KeyA', 'KeyD', 'KeyW', 'KeyS', 'ShiftLeft', 'ShiftRight', 'KeyE']);

/**
 * Desktop keyboard controls.
 * A/← left lane, D/→ right lane, W/↑ accelerate, S/↓ brake,
 * Space jump, Shift/E boost, Esc pause, C toggle overhead camera, Enter confirm.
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

    if (action === 'accel' || action === 'brake') {
      if (!this.down.has(action)) {
        this.down.add(action);
        if (action === 'accel') h.onAccel?.(true);
        else h.onBrake?.(true);
      }
      return;
    }
    if (event.repeat) return;

    switch (action) {
      case 'left':
        if (capture) h.onLane?.(-1);
        break;
      case 'right':
        if (capture) h.onLane?.(1);
        break;
      case 'jump':
        if (capture) h.onJump?.();
        break;
      case 'boost':
        if (capture) h.onBoost?.();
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
    if (action === 'accel' || action === 'brake') {
      this.down.delete(action);
      if (action === 'accel') this.handlers.onAccel?.(false);
      else this.handlers.onBrake?.(false);
    }
  }

  _onBlur() {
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
