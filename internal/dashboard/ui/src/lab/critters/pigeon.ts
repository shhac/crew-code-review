import { BEATS, EYE, FOOTPRINTS, pigeonRig, REFERENCE, WALK_SPEED, SHY_SPEED, type PigeonPose, type RigPigeon } from '../../lib/theme/wimbledon/pigeon-rig';
import { byEye, type Drawing } from '../drawings';
import pigeonAlert from '../pigeon-pose-alert.webp';
import pigeonFlightDown from '../pigeon-pose-flight-down.webp';
import pigeonFlightUp from '../pigeon-pose-flight-up.webp';
import pigeonLand from '../pigeon-pose-land.webp';
import pigeonPeck from '../pigeon-pose-peck.webp';
import pigeonTakeoff from '../pigeon-pose-takeoff.webp';
import pigeonWalkHold from '../pigeon-pose-walk-hold.webp';
import pigeonWalkThrust from '../pigeon-pose-walk-thrust.webp';
import pigeonReference from '../pigeon-reference.webp';
import { birdMoment, type BirdMode } from './bird-modes';
import type { Moment, RigCritter } from './critter';

// The feral pigeon of summer tennis: its ground poses on the stage's floor,
// its flight held up in the air above it. A peck, the take-off, the landing
// flare and the settle each replay on a loop so they can be scrubbed
// through, at the note's wingbeats: 7 a second in the quick strokes of
// taking off and landing, 5.5 in level flight.
const MODES: BirdMode<PigeonPose>[] = [
  { label: 'stand', pose: 'stand' }, { label: 'walk', pose: 'walk' }, { label: 'shy', pose: 'walk' },
  { label: 'peck', pose: 'peck', every: 450 }, { label: 'alert', pose: 'alert' },
  { label: 'take-off', pose: 'takeoff', every: 1500, beats: BEATS.quick }, { label: 'fly', pose: 'fly', beats: BEATS.cruise },
  { label: 'land', pose: 'land', every: 700, beats: BEATS.quick }, { label: 'settle', pose: 'settle', every: 600 },
];

// How far below the key pose's eye the rig's is, so a key pose is laid over
// the rig eye to eye; sizes and eyes in drawing units, as
// design-docs/wimbledon/export.py writes them.
const onEye = byEye(EYE);
const DRAWINGS: Record<string, Drawing> = {
  standing: { src: pigeonReference, ...REFERENCE, at: REFERENCE, mode: 'stand' },
  'walk, thrust': onEye(pigeonWalkThrust, 26.42, 16.67, { x: 23.17, y: 1.78 }, 'walk'),
  'walk, hold': onEye(pigeonWalkHold, 20.65, 15.6, { x: 17.62, y: 1.8 }),
  peck: onEye(pigeonPeck, 20.64, 13.47, { x: 18.97, y: 9.5 }, 'peck'),
  alert: onEye(pigeonAlert, 18.92, 18.8, { x: 15.69, y: 1.41 }, 'alert'),
  'take-off': onEye(pigeonTakeoff, 21.3, 22.98, { x: 18.14, y: 8.32 }, 'take-off'),
  'flight, down': onEye(pigeonFlightDown, 23.29, 15.45, { x: 20.2, y: 1.82 }, 'fly'),
  'flight, up': onEye(pigeonFlightUp, 22.67, 11.84, { x: 19.76, y: 3.76 }),
  land: onEye(pigeonLand, 23.89, 28.28, { x: 20.11, y: 10.22 }, 'land'),
};

export const pigeonAt = (at: Moment): RigPigeon => ({ ...birdMoment(MODES, at), brisk: at.mode === 'shy' });

export const pigeon = {
  kind: 'rig',
  name: 'pigeon',
  modes: MODES.map((m) => m.label),
  speed: WALK_SPEED,
  walking: ['walk', 'shy'],
  pace: (mode, speed) => (mode === 'shy' ? (speed * SHY_SPEED) / WALK_SPEED : speed),
  lift: (mode) => (mode === 'fly' ? 14 : 0),
  pose: (at, { still }) => pigeonRig(pigeonAt(at), { now: at.now, still }),
  box: (at) => FOOTPRINTS[pigeonAt(at).pose],
  drawings: DRAWINGS,
  // Before its skeleton was its own, read off the drawing, its spine ran
  // through its hip (and in the air its shoulder) on the way to the tail.
  aliases: { SB3: 'SB2', SB4: 'SB2' },
} satisfies RigCritter;
