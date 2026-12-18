/**
 * Mobile touch controls:
 *  - virtual buttons for left / right lane, brake, accelerate, boost and jump
 *  - horizontal swipe on the play field to switch lanes
 * Works with mouse pointers too, so the on-screen dock is also clickable on desktop.
 */
export class TouchControls {
  constructor({ buttons, swipeTarget, handlers = {} }) {
    this.buttons = buttons;
    this.swipeTarget = swipeTarget;
    this.handlers = handlers;
    this.enabled = true;
    this._cleanups = [];
    this._heldPointers = new Map();

    for (const [action, el] of Object.entries(buttons)) {
      if (!el) continue;
      this._bindButton(action, el);
    }
    if (swipeTarget) this._bindSwipe(swipeTarget);
  }

  _bindButton(action, el) {
    const down = (e) => {
      if (!this.enabled) return;
      e.preventDefault();
      e.stopPropagation();
      this.handlers.onAnyInput?.();
      if (action === 'left') {
        this.handlers.onLane?.(-1);
        el.classList.add('pressed');
        const up = () => el.classList.remove('pressed');
        el.addEventListener('pointerup', up, { once: true });
        el.addEventListener('pointercancel', up, { once: true });
        el.addEventListener('pointerleave', up, { once: true });
        return;
      }
      if (action === 'right') {
        this.handlers.onLane?.(1);
        el.classList.add('pressed');
        const up = () => el.classList.remove('pressed');
        el.addEventListener('pointerup', up, { once: true });
        el.addEventListener('pointercancel', up, { once: true });
        el.addEventListener('pointerleave', up, { once: true });
        return;
      }
      if (action === 'boost' || action === 'jump') {
        if (action === 'boost') this.handlers.onBoost?.();
        else this.handlers.onJump?.();
        el.classList.add('pressed');
        const up = () => el.classList.remove('pressed');
        el.addEventListener('pointerup', up, { once: true });
        el.addEventListener('pointercancel', up, { once: true });
        return;
      }
      // Hold buttons: accelerate / brake
      const pointerId = e.pointerId;
      this._heldPointers.set(pointerId, action);
      el.classList.add('pressed');
      try {
        el.setPointerCapture(pointerId);
      } catch {
        /* ignore */
      }
      if (action === 'accel') this.handlers.onAccel?.(true);
      if (action === 'brake') this.handlers.onBrake?.(true);
    };

    const up = (e) => {
      const pointerId = e.pointerId;
      const held = this._heldPointers.get(pointerId);
      if (!held) return;
      this._heldPointers.delete(pointerId);
      el.classList.remove('pressed');
      if (held === 'accel') this.handlers.onAccel?.(false);
      if (held === 'brake') this.handlers.onBrake?.(false);
    };

    const blockContext = (e) => e.preventDefault();

    el.addEventListener('pointerdown', down, { passive: false });
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('lostpointercapture', up);
    el.addEventListener('contextmenu', blockContext);
    this._cleanups.push(() => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.removeEventListener('lostpointercapture', up);
      el.removeEventListener('contextmenu', blockContext);
    });
  }

  _bindSwipe(target) {
    let startX = 0;
    let startY = 0;
    let startT = 0;
    let pointerId = null;

    const down = (e) => {
      if (!this.enabled) return;
      if (e.target.closest && e.target.closest('button, a, .no-swipe, input, .modal-card, .hud-button')) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      pointerId = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      startT = performance.now();
      this.handlers.onAnyInput?.();
    };
    const up = (e) => {
      if (pointerId === null || e.pointerId !== pointerId) return;
      pointerId = null;
      if (!this.enabled) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      const dt = performance.now() - startT;
      if (dt < 650 && Math.abs(dx) > 34 && Math.abs(dx) > Math.abs(dy) * 1.15) {
        this.handlers.onLane?.(dx < 0 ? -1 : 1);
      }
    };
    const cancel = (e) => {
      if (e.pointerId === pointerId) pointerId = null;
    };
    target.addEventListener('pointerdown', down, { passive: true });
    target.addEventListener('pointerup', up, { passive: true });
    target.addEventListener('pointercancel', cancel, { passive: true });
    this._cleanups.push(() => {
      target.removeEventListener('pointerdown', down);
      target.removeEventListener('pointerup', up);
      target.removeEventListener('pointercancel', cancel);
    });
  }

  /** Release every held button (e.g. on pause / state change). */
  releaseAll() {
    for (const action of this._heldPointers.values()) {
      if (action === 'accel') this.handlers.onAccel?.(false);
      if (action === 'brake') this.handlers.onBrake?.(false);
    }
    this._heldPointers.clear();
    for (const el of Object.values(this.buttons)) el?.classList.remove('pressed');
  }

  setEnabled(v) {
    this.enabled = Boolean(v);
    if (!this.enabled) this.releaseAll();
  }

  destroy() {
    this.releaseAll();
    for (const fn of this._cleanups) fn();
    this._cleanups.length = 0;
  }
}
