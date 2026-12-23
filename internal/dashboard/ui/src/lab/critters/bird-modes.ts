import { modeOf, type Moment } from './critter';

// What the lab can show a walking, flying bird doing: `every` how often (ms)
// a pose that runs its course replays, so it can be scrubbed through, and
// `beats` its wingbeats a second.
export type BirdMode<Pose extends string> = { label: string; pose: Pose; every?: number; beats?: number };

// The bird a rig draws, at a moment of the lab's.
export function birdMoment<Pose extends string>(modes: readonly BirdMode<Pose>[], { mode, now, walked }: Moment) {
  const { pose, every, beats = 0 } = modeOf(modes, mode);
  const time = every ? now % every : now;
  const beat = (beats * time) / 1000;
  // A take-off opens its wings for half a beat before the first stroke.
  return { pose, walked, seed: 1, beat: pose === 'takeoff' ? beat - 0.5 : beat, t: every ? time / every : 0 };
}
