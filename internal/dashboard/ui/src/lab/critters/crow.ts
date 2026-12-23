import { crowGaze, crowRig, EYE, FOOTPRINTS, grounded, REFERENCE, SIDLE_SPEED, WALK_SPEED, type CrowPose, type RigCrow } from '../../lib/theme/harvest/crow-rig';
import crowAlert from '../crow-pose-alert.webp';
import crowFlightDown from '../crow-pose-flight-down-2.webp';
import crowFlightUp from '../crow-pose-flight-up-2.webp';
import crowLand from '../crow-pose-land-2.webp';
import crowPeck from '../crow-pose-peck.webp';
import crowReference from '../crow-reference.webp';
import crowTakeoff from '../crow-pose-takeoff-2.webp';
import crowWalk from '../crow-pose-walk.webp';
import { byEye, type Drawing } from '../drawings';
import { birdMoment, type BirdMode } from './bird-modes';
import type { Moment, RigCritter } from './critter';

// September's carrion crow: its ground poses on the stage's floor, its
// flight poses held up in the air above it. Pecking, the take-off, the
// flare and the settle each replay on a loop so they can be scrubbed
// through, at the harvest note's wingbeat, 3.8 a second.
const BEATS = 3.8;
const MODES: BirdMode<CrowPose>[] = [
  { label: 'stand', pose: 'stand' }, { label: 'walk', pose: 'walk' }, { label: 'sidle', pose: 'sidle' },
  { label: 'peck', pose: 'peck', every: 350 }, { label: 'alert', pose: 'alert' },
  { label: 'take-off', pose: 'takeoff', every: 1500, beats: BEATS }, { label: 'flap', pose: 'flap', beats: BEATS },
  { label: 'skim', pose: 'skim', beats: BEATS }, { label: 'glide', pose: 'glide' },
  { label: 'flare', pose: 'flare', every: 600, beats: BEATS }, { label: 'settle', pose: 'settle', every: 900 },
];
const AIRBORNE = ['flap', 'skim', 'glide'];

// Each key pose laid over the rig eye to eye; the sizes and eyes are
// design-docs/harvest/export.py's printed output.
const onEye = byEye(EYE);
const DRAWINGS: Record<string, Drawing> = {
  standing: { src: crowReference, ...REFERENCE, at: REFERENCE, mode: 'stand' },
  walk: onEye(crowWalk, 37.08, 25.67, { x: 29.69, y: 3.16 }, 'walk'),
  peck: onEye(crowPeck, 38.58, 27.58, { x: 34.77, y: 20.51 }, 'peck'),
  alert: onEye(crowAlert, 33.67, 30.25, { x: 26.07, y: 2.69 }, 'alert'),
  'take-off': onEye(crowTakeoff, 41.33, 39.42, { x: 33.44, y: 12.94 }, 'take-off'),
  'flight up': onEye(crowFlightUp, 39.5, 27.83, { x: 32, y: 16.12 }, 'flap'),
  'flight down': onEye(crowFlightDown, 42.58, 28.17, { x: 34.65, y: 3.02 }),
  land: onEye(crowLand, 39.67, 36.83, { x: 31.23, y: 12.89 }, 'flare'),
};

export const crowAt = (at: Moment): RigCrow => birdMoment(MODES, at);

export const crow = {
  kind: 'rig',
  name: 'crow',
  modes: MODES.map((m) => m.label),
  speed: WALK_SPEED,
  walking: ['walk', 'sidle'],
  pace: (mode, speed) => (mode === 'sidle' ? (speed * SIDLE_SPEED) / WALK_SPEED : speed),
  lift: (mode) => (AIRBORNE.includes(mode) ? 20 : 0),
  pose: (at, { still, gaze }) => crowRig(crowAt(at), { now: at.now, still, gaze: grounded(crowAt(at).pose) ? gaze : 0 }),
  gaze: (dir, cursor) => crowGaze(dir, { x: 0, y: 0 }, cursor),
  box: (at) => FOOTPRINTS[crowAt(at).pose],
  drawings: DRAWINGS,
  // Before its skeleton was its own, read off the drawing, its spine
  // numbered only the points it found (the body pivot SJ1, the tail root
  // SJ2) and ran through the hip, and in the air the shoulder.
  aliases: { SJ1: 'SJ2', SJ2: 'SJ3', SB2: 'SB1', SB3: 'SB1' },
} satisfies RigCritter;
