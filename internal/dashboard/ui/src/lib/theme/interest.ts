import type { Point } from './pointer';

// How the page tells a scene that something is worth a look, without saying
// what: a place on the page, and nothing else. A scene makes of it what it
// likes; with none drawn, nobody is listening.

const listeners = new Set<(at: Point) => void>();

export function onInterest(heard: (at: Point) => void): () => void {
  listeners.add(heard);
  return () => { listeners.delete(heard); };
}

// Nothing is said about an element that is not there, or off the screen.
export function pointOfInterest(el: Pick<Element, 'getBoundingClientRect'> | null | undefined) {
  const box = el?.getBoundingClientRect();
  if (!box || !box.width || box.bottom < 0 || box.top > innerHeight) return;
  listeners.forEach((heard) => heard({ x: box.left + box.width / 2, y: box.top }));
}
