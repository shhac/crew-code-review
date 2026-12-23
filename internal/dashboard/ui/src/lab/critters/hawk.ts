import { BEATS, EYE, FOOTPRINTS, hawkRig, REFERENCE, type HawkPose, type RigHawk } from '../../lib/theme/wimbledon/hawk-rig';
import { byEye, type Drawing } from '../drawings';
import hawkFlapDown from '../hawk-pose-flap-down.webp';
import hawkFlapUp from '../hawk-pose-flap-up.webp';
import hawkGlide from '../hawk-pose-glide.webp';
import { modeOf, type Moment, type RigCritter } from './critter';

// The Harris's hawk of summer tennis, held up in the air over the stage: it
// only ever flies, gliding low along a row of ledges and now and then
// flapping, at about 4.5 beats a second.
const MODES: { label: string; pose: HawkPose }[] = [{ label: 'glide', pose: 'glide' }, { label: 'flap', pose: 'flap' }];

// How far below the key pose's eye the rig's is, so a key pose is laid over
// the rig eye to eye; sizes and eyes in drawing units, as
// design-docs/wimbledon/export.py writes them.
const onEye = byEye(EYE);
const DRAWINGS: Record<string, Drawing> = {
  glide: { src: hawkGlide, ...REFERENCE, at: REFERENCE, mode: 'glide' },
  'flap, down': onEye(hawkFlapDown, 29.04, 22.18, { x: 25.49, y: 2.28 }, 'flap'),
  'flap, up': onEye(hawkFlapUp, 27.42, 24.94, { x: 23.85, y: 17.95 }),
};

export const hawkAt = ({ mode, now }: Moment): RigHawk => {
  const pick = modeOf(MODES, mode);
  return { pose: pick.pose, seed: 2, beat: (BEATS * now) / 1000, gaze: 0 };
};

export const hawk = {
  kind: 'rig',
  name: 'hawk',
  modes: MODES.map((m) => m.label),
  speed: 0,
  walking: [],
  lift: 8,
  pose: (at, { still }) => hawkRig(hawkAt(at), { now: at.now, still }),
  box: (at) => FOOTPRINTS[hawkAt(at).pose],
  drawings: DRAWINGS,
  // Before its skeleton was its own, read off the drawing, its spine was
  // its head joint and body pivot (SJ1), through the shoulder.
  aliases: { SJ1: 'SJ2', SB1: 'SB0' },
} satisfies RigCritter;
