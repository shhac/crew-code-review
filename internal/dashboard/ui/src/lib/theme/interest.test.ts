import { afterEach, expect, it, vi } from 'vitest';
import { onInterest, pointOfInterest } from './interest';

afterEach(() => vi.unstubAllGlobals());

const element = (box: Partial<DOMRect>) => {
  const el: Pick<Element, 'getBoundingClientRect'> = { getBoundingClientRect: () => ({ left: 100, top: 200, width: 60, height: 20, right: 160, bottom: 220, x: 100, y: 200, toJSON: () => '', ...box }) };
  return el;
};

it('tells whoever listens where to look, and nobody once they stop', () => {
  vi.stubGlobal('innerHeight', 800);
  const heard = vi.fn();
  const stop = onInterest(heard);
  pointOfInterest(element({}));
  expect(heard).toHaveBeenCalledExactlyOnceWith({ x: 130, y: 200 });
  stop();
  pointOfInterest(element({}));
  expect(heard).toHaveBeenCalledTimes(1);
});

it('says nothing of an element that is missing, hidden or off the screen', () => {
  vi.stubGlobal('innerHeight', 800);
  const heard = vi.fn();
  const stop = onInterest(heard);
  for (const el of [null, undefined, element({ width: 0 }), element({ top: 900, bottom: 920 }), element({ top: -40, bottom: -20 })]) pointOfInterest(el);
  expect(heard).not.toHaveBeenCalled();
  stop();
});
