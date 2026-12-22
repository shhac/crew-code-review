import { measurePage, samePage, type PageMap } from './floors';
import { sceneLoop } from './lifecycle';
import { hovering, observePointer, pointerTracker, type Cursor, type Segment } from './pointer';
import type { Rand } from './seed';

// The page as last measured, shared by every scene drawn in the same frame
// and by the once-a-second check, and dropped as soon as anything says the
// layout changed.
let shared: { page: PageMap; frame: number; at: number } | null = null;
const RECENT = 50;
export function measureShared(frame: number): PageMap {
  if (shared?.frame !== frame) shared = { page: measurePage(), frame, at: performance.now() };
  return shared.page;
}
const recentPage = (): PageMap => (shared && performance.now() - shared.at < RECENT ? shared.page : measureShared(NaN));

// Both seasonal scenes invalidate layout on the same dashboard changes.
// Callers decide when to measure; invalidations never read layout themselves.
// Whatever is beside main can be above it instead on a phone, so that
// changing height moves every ledge with nothing in main changing; the whole
// box of each is watched too, padding and border as well as content.
export function observeLayout(onChange: () => void): () => void {
  shared = null;
  const changed = () => { shared = null; onChange(); };
  const observer = new MutationObserver(changed);
  const main = document.querySelector('main');
  if (main) observer.observe(main, { subtree: true, childList: true, attributes: true, characterData: true });
  const resized = new ResizeObserver(changed);
  for (const el of main?.parentElement?.children ?? []) {
    if (el !== main) resized.observe(el, { box: 'border-box' });
  }
  addEventListener('scroll', changed, { capture: true, passive: true });
  addEventListener('resize', changed);
  return () => {
    observer.disconnect();
    resized.disconnect();
    removeEventListener('scroll', changed, true);
    removeEventListener('resize', changed);
  };
}

// observeLayout, plus a once-a-second check for layout that moved with no
// mutation, scroll or resize to say so (a CSS-only change). It invalidates
// only when the page really differs from the scene last measured, so an
// unchanged page never cancels an animation mid-way.
export function watchPage(changed: () => void, last: () => { scene: PageMap; at: number }): () => void {
  const stopObserving = observeLayout(changed);
  const timer = window.setInterval(() => {
    const { scene, at } = last();
    if (document.hidden || performance.now() - at < 1000) return;
    if (!samePage(recentPage(), scene)) changed();
  }, 1000);
  return () => { stopObserving(); clearInterval(timer); };
}

// What a scene on the page's ledges does at each point of the shared cycle.
export type LedgeScene = {
  // Reduced motion switched on (true) or off, before the page is remeasured.
  motion(reduced: boolean): void;
  // A fresh measurement, the one before it, and the frame's time.
  measured(page: PageMap, previous: PageMap, time: number): void;
  // Every frame. While moving, step carries the time since the last frame
  // (at most 100ms, so a stalled tab does not leap) and the cursor.
  frame(time: number, step: { dt: number; cursor: Cursor | null } | null): void;
  // A moving mouse or pen passed along this segment.
  stroke(segment: Segment): void;
};

// The cycle every ledge scene shares: measure when the page has changed, then
// step; follow the passive cursor; and forget it when it leaves, the tab is
// hidden or reduced motion changes. Returns the teardown.
export function ledgeScene(scene: LedgeScene): () => void {
  const pointer = pointerTracker();
  let page: PageMap = { floors: new Map(), obstacles: [], width: 0, height: 0 };
  let cursor: Cursor | null = null;
  let reduced: boolean | null = null, dirty = true, measuredAt = -Infinity, last = performance.now();
  const forget = () => { pointer.reset(); cursor = null; };
  const loop = sceneLoop((time, still) => {
    if (still !== reduced) { reduced = still; scene.motion(still); dirty = true; }
    if (dirty) {
      const previous = page;
      page = measureShared(time);
      dirty = false; measuredAt = performance.now();
      scene.measured(page, previous, time);
    }
    if (still) { scene.frame(time, null); return; }
    const dt = Math.min(100, time - last);
    last = time;
    scene.frame(time, { dt, cursor });
  }, () => { forget(); dirty = true; last = performance.now(); });
  const changed = () => { pointer.reset(); dirty = true; loop.invalidate(); };
  const stopWatching = watchPage(changed, () => ({ scene: page, at: measuredAt }));
  const stopPointer = observePointer((e) => {
    if (reduced || document.hidden || !hovering(e)) { forget(); return; }
    cursor = { x: e.clientX, y: e.clientY, at: performance.now() };
    if (dirty) { pointer.reset(); return; }
    const stroke = pointer.move(e, performance.now());
    if (stroke) scene.stroke(stroke);
  }, forget);
  return () => { loop.stop(); stopPointer(); stopWatching(); };
}

// How a layer's troupe of animals is made, kept and stilled. scene is what
// they are placed against: the page map, or what a layer makes of it.
type TroupeModel<T, S> = {
  create(scene: S, now: number, rand: Rand): T;
  reconcile(group: T, scene: S, now: number, rand: Rand): T;
  resting(scene: S, previous: T | null): T;
  // Entering reduced motion starts afresh too, rather than stilling these
  // ones where they are.
  freshOnEnter?: boolean;
};

// The troupe's part in the ledge scene's cycle, the same for every layer.
export function placeTroupe<T, S>(model: TroupeModel<T, S>, rand: Rand = Math.random) {
  return {
    // Leaving reduced motion brings a fresh troupe; entering it keeps this
    // one, which place then stills where it is.
    motion: (current: T | null, still: boolean): T | null => (!still || model.freshOnEnter ? null : current),
    // Reduced motion draws a still frame only after a measurement, so the
    // resting troupe is placed here with everything else. same: the page is
    // as it was, so the troupe stays as it is.
    place(current: T | null, scene: S, same: boolean, time: number, reduced: boolean): T {
      if (reduced) return model.resting(scene, current);
      if (!current) return model.create(scene, time, rand);
      return same ? current : model.reconcile(current, scene, time, rand);
    },
  };
}
