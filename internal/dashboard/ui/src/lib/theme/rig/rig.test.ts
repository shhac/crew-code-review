import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import Rig from './Rig.svelte';
import { bone, transformOf, turnAbout, turned, type RigPose } from './rig';
import { NO_BONES, rigBounds } from './test-rig';

describe('turned', () => {
  // SVG's rotate turns clockwise on screen (y down): (1, 0) goes to (0, 1).
  it('turns a point the way SVG rotate draws it, then moves it', () => {
    const p = turned(turnAbout(90, { x: 0, y: 0 }, 5, -2), { x: 1, y: 0 });
    expect(p.x).toBeCloseTo(5);
    expect(p.y).toBeCloseTo(-1);
    expect(transformOf(turnAbout(90, { x: 0, y: 0 }, 5, -2))).toBe('translate(5 -2) rotate(90 0 0)');
  });

  it('turns about its pivot', () => {
    const p = turned(turnAbout(180, { x: 10, y: 10 }), { x: 12, y: 10 });
    expect(p.x).toBeCloseTo(8);
    expect(p.y).toBeCloseTo(10);
  });
});

describe('rigBounds', () => {
  it('bounds an image turned inside a group', () => {
    const pose: RigPose = {
      width: 20, height: 20, anchor: { x: 10, y: 20 }, scale: 1, skeleton: NO_BONES,
      layers: [{ kind: 'group', turn: turnAbout(90, { x: 0, y: 0 }), layers: [{ kind: 'image', name: 'box', src: '', x: 0, y: 0, width: 4, height: 2 }] }],
    };
    const b = rigBounds(pose);
    expect([b.left, b.right, b.top, b.bottom].map((n) => Math.round(n * 1000) / 1000)).toEqual([-2, 0, 0, 4]);
  });

  it('counts a foreshortened group, flipped or not, and leaves out a picture drawn unseen', () => {
    const box = { kind: 'image', name: 'wing', src: '', x: 0, y: -10, width: 2, height: 10 } as const;
    const flipped = (foreshorten: number): RigPose => ({
      width: 20, height: 20, anchor: { x: 10, y: 20 }, scale: 1, skeleton: NO_BONES,
      layers: [{ kind: 'group', turn: turnAbout(0, { x: 0, y: 0 }, 5, 5), foreshorten, layers: [box, { ...box, x: 50, hidden: true }] }],
    });
    const b = rigBounds(flipped(-0.5));
    expect([b.left, b.right, b.top, b.bottom]).toEqual([5, 7, 5, 10]);
    expect(rigBounds(flipped(0.5)).top).toBe(0);
  });
});

describe('bone', () => {
  it('runs a piece half its thickness past each joint, or from its first joint exactly where it is flush', () => {
    expect(bone({ x: 0, y: 0 }, { x: 0, y: 4 }, 2)).toEqual({ x: -1, y: -1, width: 6, height: 2 });
    const flush = bone({ x: 0, y: 0 }, { x: 0, y: 4 }, 2, true);
    expect(flush.x).toBeCloseTo(0);
    expect([flush.y, flush.width, flush.height]).toEqual([-1, 5, 2]);
  });

  it('places a registered piece\'s joint centres on the two joints, flush or not, its narrow tip barely past the second', () => {
    const [outline, fur] = [false, true].map((flush) => bone({ x: 7, y: 9 }, { x: 7, y: 13.2 }, 3.8, flush, { start: 0.25, end: 0.92 }));
    expect(fur).toEqual(outline);
    expect(outline.x + 0.25 * outline.width).toBeCloseTo(0, 6);
    expect(outline.x + 0.92 * outline.width).toBeCloseTo(4.2, 6);
    expect(outline.y + outline.height / 2).toBe(0);
    // Not another half its thickness (1.9 units) past it.
    expect(outline.x + outline.width - 4.2).toBeLessThan(0.6);
    // A cap reaching back behind the first joint.
    expect(bone({ x: 0, y: 0 }, { x: 4, y: 0 }, 2, false, { start: 0.5, end: 1 }).x).toBe(-4);
  });
});

describe('a group drawn see-through', () => {
  const pose = (opacity?: number): RigPose => ({
    width: 4, height: 4, anchor: { x: 2, y: 4 }, scale: 1, skeleton: NO_BONES,
    layers: [{ kind: 'group', turn: turnAbout(0, { x: 0, y: 0 }), opacity, layers: [{ kind: 'image', name: 'wing', src: 'wing.webp', x: 0, y: 0, width: 4, height: 2 }] }],
  });
  const drawn = (p: RigPose) => render(Rig, { props: { pose: p, x: 0, y: 0 } }).body;

  it('carries its opacity, and a group without one draws as it always has', () => {
    expect(drawn(pose(0.3))).toMatch(/<g transform="[^"]*" opacity="0.3">/);
    expect(drawn(pose())).not.toContain('opacity="');
  });
});
