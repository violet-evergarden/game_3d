import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AudioManager, lowHpHeartbeatInterval } from '../../src/audio/AudioManager.js';

describe('low-HP heartbeat audio (4.13)', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('exposes the tuned normal / critical heartbeat intervals', () => {
    const normal = lowHpHeartbeatInterval(false);
    const critical = lowHpHeartbeatInterval(true);
    expect(normal).toBeGreaterThan(0.5);
    expect(normal).toBeLessThan(1.4);
    expect(critical).toBeGreaterThan(0.3);
    expect(critical).toBeLessThan(normal);
    expect(lowHpHeartbeatInterval()).toBe(normal);
    expect(lowHpHeartbeatInterval(undefined)).toBe(normal);
    expect(lowHpHeartbeatInterval(null)).toBe(normal);
    expect(lowHpHeartbeatInterval(1)).toBe(normal); // only boolean true selects critical
    expect(lowHpHeartbeatInterval('true')).toBe(normal);
  });

  it('schedules lub-dub beats while active, switches to the critical tempo and stops cleanly', () => {
    const am = new AudioManager({ sfx: true });
    am.ctx = { state: 'running', currentTime: 0 };
    const beat = vi.fn();
    am._playLowHpBeat = beat;
    am.setLowHp(true, false);
    expect(am._lowHpRequested).toBe(true);
    expect(am._lowHpOn).toBe(true);
    expect(am._lowHpCritical).toBe(false);
    // first beat arrives after the short arming delay (LOW_HP_RETRY_DELAY = 0.25 s)
    vi.advanceTimersByTime(240);
    expect(beat).not.toHaveBeenCalled();
    vi.advanceTimersByTime(20);
    expect(beat).toHaveBeenCalledTimes(1);
    expect(beat).toHaveBeenLastCalledWith(false);
    // next normal beat after ~0.95 s
    vi.advanceTimersByTime(900);
    expect(beat).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(70);
    expect(beat).toHaveBeenCalledTimes(2);
    expect(beat).toHaveBeenLastCalledWith(false);
    // same-state call does not reset the armed timer
    am.setLowHp(true, false);
    vi.advanceTimersByTime(200);
    expect(beat).toHaveBeenCalledTimes(2);
    // switching to critical restarts promptly and beats faster
    am.setLowHp(true, true);
    vi.advanceTimersByTime(260);
    expect(beat).toHaveBeenCalledTimes(3);
    expect(beat).toHaveBeenLastCalledWith(true);
    vi.advanceTimersByTime(630);
    expect(beat).toHaveBeenCalledTimes(4);
    expect(beat).toHaveBeenLastCalledWith(true);
    // stop clears the loop; no more beats
    am.setLowHp(false);
    expect(am._lowHpOn).toBe(false);
    expect(am._lowHpRequested).toBe(false);
    expect(am._lowHpTimer).toBe(null);
    vi.advanceTimersByTime(5000);
    expect(beat).toHaveBeenCalledTimes(4);
    // repeated stop is safe
    am.setLowHp(false);
    expect(beat).toHaveBeenCalledTimes(4);
  });

  it('follows the SFX switch: pauses when muted and resumes when re-enabled', () => {
    const am = new AudioManager({ sfx: true });
    am.ctx = { state: 'running', currentTime: 0 };
    am._updateGains = () => {};
    const beat = vi.fn();
    am._playLowHpBeat = beat;
    am.setLowHp(true, true);
    vi.advanceTimersByTime(260);
    expect(beat).toHaveBeenCalledTimes(1);
    am.setSfxEnabled(false);
    expect(am._lowHpOn).toBe(false);
    expect(am._lowHpTimer).toBe(null);
    vi.advanceTimersByTime(3000);
    expect(beat).toHaveBeenCalledTimes(1);
    am.setSfxEnabled(true);
    expect(am._lowHpOn).toBe(true);
    vi.advanceTimersByTime(260);
    expect(beat).toHaveBeenCalledTimes(2);
    expect(beat).toHaveBeenLastCalledWith(true);
    am.setLowHp(false);
    am.setSfxEnabled(false);
    am.setSfxEnabled(true);
    vi.advanceTimersByTime(1000);
    expect(beat).toHaveBeenCalledTimes(2); // not requested → stays silent
  });

  it('arms before audio unlock and waits out a suspended context without beating', () => {
    const am = new AudioManager({ sfx: true });
    expect(am.ctx).toBe(null);
    am.setLowHp(true, false);
    expect(am._lowHpRequested).toBe(true);
    expect(am._lowHpOn).toBe(true);
    expect(am._lowHpTimer).toBe(null); // no ctx yet → nothing scheduled
    const beat = vi.fn();
    am._playLowHpBeat = beat;
    // simulate unlock(): ctx exists, state running → unlock's hook schedules
    am.ctx = { state: 'suspended', currentTime: 0, suspend: () => Promise.resolve(), resume: () => Promise.resolve() };
    am._scheduleLowHpBeat(0);
    vi.advanceTimersByTime(300);
    expect(beat).not.toHaveBeenCalled(); // suspended context: retry, no beat
    am.ctx.state = 'running';
    vi.advanceTimersByTime(300);
    expect(beat).toHaveBeenCalledTimes(1);
    expect(beat).toHaveBeenLastCalledWith(false);
    // suspend() holds the timer; resume() re-arms it
    am.suspend();
    expect(am._lowHpTimer).toBe(null);
    vi.advanceTimersByTime(2000);
    expect(beat).toHaveBeenCalledTimes(1);
    am.resume();
    vi.advanceTimersByTime(300);
    expect(beat).toHaveBeenCalledTimes(2);
    am.setLowHp(false);
  });

  it('_playLowHpBeat synthesizes a two-beat thump and is a no-op without context / SFX', () => {
    const am = new AudioManager({ sfx: true });
    const tones = [];
    am._tone = (opts) => tones.push(opts);
    am.ctx = { state: 'running', currentTime: 1 };
    am._playLowHpBeat(false);
    expect(tones).toHaveLength(3);
    expect(tones[0]).toMatchObject({ freq: 60, type: 'sine', dur: 0.16, vol: 0.17 });
    expect(tones[2]).toMatchObject({ freq: 67.2, type: 'sine', dur: 0.13, vol: 0.17 * 0.72 });
    expect(tones[2].t).toBeCloseTo(1 + 0.13, 6); // second beat delayed after the first
    tones.length = 0;
    am._playLowHpBeat(true);
    expect(tones).toHaveLength(3);
    expect(tones[0]).toMatchObject({ freq: 72, type: 'sine', vol: 0.21 });
    expect(tones[0].vol).toBeGreaterThan(0.17);
    tones.length = 0;
    am.ctx = null;
    am._playLowHpBeat(false);
    expect(tones).toHaveLength(0);
    am.ctx = { state: 'running', currentTime: 1 };
    am.sfxOn = false;
    am._playLowHpBeat(false);
    expect(tones).toHaveLength(0);
  });
});
