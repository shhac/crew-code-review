// At most this many draws a second, however fast the screen: the scenes move
// slowly, and a 120Hz display would otherwise pay twice for the same picture.
const FRAME = 1000 / 60;
// A frame this little early still counts as due, so a 60Hz screen's jitter
// never costs it one.
const EARLY = 2;
const gate = { last: -Infinity, due: -Infinity };

// Whether a frame at now is one to draw. One gate for the whole page, so
// every loop draws the same frames and they can share what they measured.
// After a late one the next is due a frame after it should have come, which
// keeps screens of any rate at about 60 on average.
export function frameDue(now: number): boolean {
  if (now === gate.last) return true;
  const back = now < gate.last;
  if (!back && now < gate.due - EARLY) return false;
  gate.due = (back || now - gate.due > FRAME ? now : Math.min(now, gate.due)) + FRAME;
  gate.last = now;
  return true;
}

// Exactly one pending frame, including rapid preference/visibility changes.
// Still scenes get invalidation frames but never an animation loop.
export function sceneLoop(draw: (now: number, reduced: boolean) => void, reset: () => void): { invalidate: () => void; stop: () => void } {
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  let frame = 0, active = true, fresh = true;
  const tick = (now: number) => {
    frame = 0;
    if (!active || document.hidden) return;
    // A still scene's one draw, and the first after a change, never wait:
    // for a frame the page would have moved and its decorations not.
    if (!frameDue(now) && !media.matches && !fresh) { schedule(); return; }
    fresh = false;
    draw(now, media.matches);
    if (!media.matches) schedule();
  };
  const schedule = () => { if (active && !document.hidden && !frame) frame = requestAnimationFrame(tick); };
  const changed = () => { cancelAnimationFrame(frame); frame = 0; fresh = true; reset(); schedule(); };
  media.addEventListener('change', changed);
  document.addEventListener('visibilitychange', changed);
  schedule();
  return {
    invalidate() { fresh = true; schedule(); },
    stop() { active = false; cancelAnimationFrame(frame); frame = 0; media.removeEventListener('change', changed); document.removeEventListener('visibilitychange', changed); },
  };
}
