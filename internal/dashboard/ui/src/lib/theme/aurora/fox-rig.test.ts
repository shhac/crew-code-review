import { describe, expect, it } from 'vitest';
import { firstShut, imagesOf, legsOf, lidsOf, pageReach } from '../rig/test-rig';
import { LEAP, POSES, poseOf, type Mode } from './fox';
import { foxRig, type FoxLook, type RigFox } from './fox-rig';

const fox = (mode: Mode, over: Partial<RigFox> = {}): RigFox => ({ mode, walked: 0, seed: 1, since: 0, until: LEAP, ear: 0, look: 0, ...over });
const look = (over: Partial<FoxLook> = {}): FoxLook => ({ now: 0, gaze: 0, still: false, ...over });
const OPEN = 3900;
// Long enough for a whole leap and a whole sway of the tail.
const MOMENTS = Array.from({ length: 230 }, (_, i) => i * 20);
// How far past its footprint's top a breath may take it, in page pixels:
// curled up, its picture breathing about where it stands reaches up to
// about 0.28px over, as the page has always drawn it (measured before its
// skeleton, a breath was not counted at all).
const BREATH = 0.5;

describe('fox rig', () => {
  // Placement and clearance work from POSES, so the drawing must never
  // reach past them, whatever the moment in its stride, leap or sway.
  const modes: Mode[] = ['trot', 'exit', 'enter', 'settle', 'stretch', 'crouch', 'leap', 'dig', 'shake', 'sit', 'asleep'];
  for (const mode of modes) {
    it(`stays inside its footprint while it does ${mode}`, () => {
      for (const now of MOMENTS) {
        for (let walked = 0; walked < 10; walked += 0.5) {
          const f = fox(mode, { walked });
          const { width, height } = POSES[poseOf(f, now)];
          const rig = foxRig(f, look({ now }));
          const reach = pageReach(rig);
          expect(reach.left).toBeLessThanOrEqual(width / 2);
          expect(reach.right).toBeLessThanOrEqual(width / 2);
          expect(reach.top).toBeLessThanOrEqual(height + BREATH);
        }
      }
    });
  }

  it('trots on four legs, the hind foot of each diagonal pair landing just before the fore', () => {
    const at = (walked: number) => legsOf(foxRig(fox('trot', { walked }), look({ now: OPEN })));
    expect(at(1)).not.toEqual(at(0));
    // Far hind with near fore, and far fore with near hind (as listed: far
    // hind, far fore, near hind, near fore). Down means its toes on the
    // ledge and its paw flat.
    const ground = Math.max(...at(0).map((l) => l.foot.y));
    const down = (l: { foot: { y: number }; paw: number }) => l.foot.y >= ground - 1e-6 && l.paw === 0;
    const frames = Array.from({ length: 400 }, (_, i) => at(i * 0.1));
    const landed = (leg: number) => frames.findIndex((f, i) => i > 0 && down(f[leg]) && !down(frames[i - 1][leg]));
    expect(landed(0)).toBeLessThan(landed(3));
    // A tenth of a stride at most (24px on the page, sampled every 0.1px).
    expect(landed(3) - landed(0)).toBeLessThan(25);
  });

  it('is one picture curled up, looking up from there when alert', () => {
    expect(legsOf(foxRig(fox('asleep'), look()))).toHaveLength(0);
    expect(imagesOf(foxRig(fox('asleep'), look()))).toHaveLength(1);
    expect(imagesOf(foxRig(fox('asleep', { look: Infinity }), look()))).not.toEqual(imagesOf(foxRig(fox('asleep'), look())));
  });

  it('blinks while awake, and never under reduced motion', () => {
    const shut = firstShut((now) => foxRig(fox('settle'), look({ now })));
    expect(shut).toBeDefined();
    expect(lidsOf(foxRig(fox('settle'), look({ now: OPEN })))).toHaveLength(0);
    expect(lidsOf(foxRig(fox('settle'), look({ now: shut, still: true })))).toHaveLength(0);
  });

  it('stands square under reduced motion, whatever it was doing', () => {
    const standing = legsOf(foxRig(fox('settle'), look({ still: true })));
    expect(legsOf(foxRig(fox('trot', { walked: 3.3 }), look({ now: 777, still: true })))).toEqual(standing);
  });

  it('noses down and scrabbles while digging', () => {
    const paws = (now: number) => legsOf(foxRig(fox('dig'), look({ now }))).map((l) => l.foot);
    expect(paws(100)).not.toEqual(paws(160));
  });
});
