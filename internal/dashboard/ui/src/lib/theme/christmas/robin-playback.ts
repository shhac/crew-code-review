import { smooth } from '../math';
import { mixPartsPose, partsPose, type PartsPose } from './parts-pose';
import type { Action, Bird } from './robin';

const standing = () => partsPose(0, 'still');

// What a bird is doing, named so that a change of it can be seen, and how it
// is held for that.
type Doing = { name: string; pose: PartsPose };

function flying(action: Action, age: number, from: PartsPose): PartsPose {
  const join = Math.min(120, action.duration * 0.2);
  // Enter with the wing extended back; fold again before the feet land.
  const wings = partsPose(age + 150, 'flight');
  const landing = smooth((age - action.duration + 300) / 180);
  const aloft = { ...wings, headAngle: wings.headAngle - 10 * landing };
  if (age < join) return mixPartsPose(from, aloft, smooth(age / join));
  const lookingUp = { ...standing(), headAngle: -12 };
  return mixPartsPose(lookingUp, aloft, smooth((action.duration - age) / join));
}

function hopping(action: Action, age: number): PartsPose {
  const progress = Math.min(1, age / action.duration);
  const time = progress < 0.5 ? 700 + progress * 1100 : 1250 + (progress - 0.5) * 1340;
  // World-space travel already supplies the lift; keep only articulation.
  return { ...partsPose(time, 'hop'), lift: 0 };
}

function atRest(elapsed: number): Doing {
  const phase = elapsed % 12000;
  if (phase >= 6000 && phase < 8200) return { name: 'peck', pose: partsPose(phase - 6000 + 700, 'peck') };
  return { name: 'idle', pose: partsPose(elapsed, 'alive') };
}

const nameOf = (action: Action) => `${action.kind}:${action.start}`;

// What it was last doing, since when, how it was held as that began, and how
// it was held last.
type Played = { epoch: number | null; lastTime: number; name: string; changedAt: number; transition: PartsPose; previous: PartsPose };

const unplayed = (): Played => ({ epoch: null, lastTime: -Infinity, name: '', changedAt: 0, transition: standing(), previous: standing() });

// The scene owns travel and randomness. This player only articulates the bird
// at that position, using the same drawings and joint model as the art lab.
export function createRobinPlayback(phaseOffset = 0) {
  const played = unplayed();
  const reset = () => { Object.assign(played, unplayed()); };

  const doing = (bird: Bird, now: number, elapsed: number): Doing => {
    const { action } = bird;
    if (!action) return bird.alert ? { name: 'alert', pose: { ...standing(), headAngle: -7 } } : atRest(elapsed);
    const name = nameOf(action);
    const age = Math.max(0, now - action.start);
    if (action.kind === 'hop') return { name, pose: hopping(action, age) };
    return { name, pose: flying(action, age, name === played.name ? played.transition : played.previous) };
  };

  return {
    reset,
    pose(bird: Bird, now: number, reduced = false): PartsPose {
      if (!Number.isFinite(now)) throw new Error('Invalid animation clock');
      if (reduced || !bird.perch) { reset(); return standing(); }
      if (now < played.lastTime) reset();
      played.lastTime = now;
      played.epoch ??= now;
      const { name, pose } = doing(bird, now, now - played.epoch + phaseOffset);
      if (name !== played.name) Object.assign(played, { name, changedAt: now, transition: played.previous });
      // Flight has explicit takeoff/landing joins. Other state changes blend,
      // including an alert or hop interrupting a peck.
      played.previous = bird.action?.kind === 'flight' ? pose
        : mixPartsPose(played.transition, pose, smooth((now - played.changedAt) / 120));
      return played.previous;
    },
  };
}
