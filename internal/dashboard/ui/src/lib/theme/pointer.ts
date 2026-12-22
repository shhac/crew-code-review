// Passive decoration input never captures a gesture.
export type Point = { x: number; y: number };
export type Segment = { from: Point; to: Point; at: number };
// The last place the cursor moved to, and when.
export type Cursor = Point & { at: number };
// How near p comes to the stroke from a to b.
export function distance(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x, dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}
// How fast a stroke went (px/s), the one before it having ended at `since`:
// strokes come one per pointermove, so their gaps are the cursor's pace.
export const strokeSpeed = (s: Segment, since: number) => (Math.hypot(s.to.x - s.from.x, s.to.y - s.from.y) * 1000) / Math.max(1, s.at - since);
// How near the stroke from a to b comes to the one from c to d: none apart
// where each straddles the other's line.
export function segmentsApart(a: Point, b: Point, c: Point, d: Point): number {
  const cross = (p: Point, q: Point, r: Point) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  if (cross(c, d, a) * cross(c, d, b) < 0 && cross(a, b, c) * cross(a, b, d) < 0) return 0;
  return Math.min(distance(a, c, d), distance(b, c, d), distance(c, a, b), distance(d, a, b));
}
type Input = { pointerId: number; pointerType: string; buttons: number; pressure: number; clientX: number; clientY: number };
// The themes' cursor is a mouse or pen hovering: never a finger, a press or a
// drag, which would leave a cursor resting where the finger lifted.
export const hovering = (e: Input) => ['mouse', 'pen'].includes(e.pointerType) && e.buttons === 0 && e.pressure === 0 && Number.isFinite(e.clientX + e.clientY);
export function pointerTracker() {
  let origin: (Point & { id: number; type: string }) | null = null;
  return {
    reset() { origin = null; },
    move(e: Input, at: number): Segment | null {
      if (!hovering(e)) { origin = null; return null; }
      const previous = origin;
      origin = { x: e.clientX, y: e.clientY, id: e.pointerId, type: e.pointerType };
      if (!previous || previous.id !== e.pointerId || previous.type !== e.pointerType || (previous.x === origin.x && previous.y === origin.y)) return null;
      return { from: previous, to: origin, at };
    },
  };
}
// Nothing plays with the cursor this long after a keystroke: someone filling
// in a field is not to be distracted by it.
const TYPING = 3000;
export function observePointer(move: (e: PointerEvent) => void, reset: () => void): () => void {
  let typed = -Infinity;
  const moved = (e: PointerEvent) => { if (performance.now() - typed >= TYPING) move(e); };
  const typing = () => { typed = performance.now(); reset(); };
  addEventListener('pointermove', moved, { passive: true });
  addEventListener('input', typing);
  const events = ['pointerdown', 'pointercancel', 'blur', 'pointerleave'] as const;
  events.forEach((name) => addEventListener(name, reset));
  const exit = (e: PointerEvent) => { if (!e.relatedTarget) reset(); };
  addEventListener('pointerout', exit);
  return () => {
    removeEventListener('pointermove', moved);
    removeEventListener('input', typing);
    events.forEach((name) => removeEventListener(name, reset));
    removeEventListener('pointerout', exit);
  };
}
