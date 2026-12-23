import { describe, expect, it } from 'vitest';
import { birdMoment, type BirdMode } from './bird-modes';
import { modeOf } from './critter';

const MODES: BirdMode<'stand' | 'takeoff' | 'flap'>[] = [
  { label: 'stand', pose: 'stand' }, { label: 'take-off', pose: 'takeoff', every: 1000, beats: 4 }, { label: 'flap', pose: 'flap', beats: 3 },
];

describe('modeOf', () => {
  it("finds a mode by the lab's label, and the first for one it does not have", () => {
    expect(modeOf(MODES, 'flap')).toBe(MODES[2]);
    expect(modeOf(MODES, 'swim')).toBe(MODES[0]);
  });
});

describe('birdMoment', () => {
  it('stands with its wings still, wherever it has walked', () => {
    expect(birdMoment(MODES, { mode: 'stand', now: 5000, walked: 12 })).toEqual({ pose: 'stand', walked: 12, seed: 1, beat: 0, t: 0 });
  });

  it('counts wingbeats on through a pose that never ends', () => {
    expect(birdMoment(MODES, { mode: 'flap', now: 5000, walked: 0 })).toMatchObject({ beat: 15, t: 0 });
  });

  it('replays one that does, a take-off from half a beat before its first stroke', () => {
    expect(birdMoment(MODES, { mode: 'take-off', now: 3000, walked: 0 })).toMatchObject({ beat: -0.5, t: 0 });
    expect(birdMoment(MODES, { mode: 'take-off', now: 3250, walked: 0 })).toMatchObject({ beat: 0.5, t: 0.25 });
  });
});
