// The rail's air: all the shelf has between the nav and whatever is at the
// rail's foot, for things that fly there without ever covering the page. One
// measurement for every theme, in viewport coordinates.
export type Sky = { left: number; top: number; width: number; height: number };
// What a sky effect draws in: the sky's own coordinates, so only its size.
export type SkySize = Pick<Sky, 'width' | 'height'>;

// Kept clear of the nav's last link.
const GAP = 16;

type Rect = { left: number; top: number; bottom: number };
// What measuring needs from the shelf: the element, or a fake one in tests.
type Shelf = { offsetParent: unknown; clientWidth: number; getBoundingClientRect(): Rect; previousElementSibling: { getBoundingClientRect(): Rect } | null };

// None when the shelf is hidden (phones, short windows) or has no nav above.
export function measureRailAir(shelf: Shelf | null): Sky | null {
  const nav = shelf?.previousElementSibling;
  if (!shelf || !nav || shelf.offsetParent === null) return null;
  const box = shelf.getBoundingClientRect();
  const top = Math.max(box.top, nav.getBoundingClientRect().bottom + GAP);
  return { left: box.left, top, width: shelf.clientWidth, height: Math.max(0, box.bottom - top) };
}

// Calls changed whenever that may have moved. In a full-height rail, the
// brand settling or the nav gaining a link moves its top edge without
// resizing the rail, so everything in the rail is watched.
export function watchRailSky(shelf: HTMLElement, changed: () => void): () => void {
  const observer = new ResizeObserver(changed);
  const rail = shelf.parentElement;
  [rail, ...(rail?.children ?? [])].forEach((el) => el && observer.observe(el));
  addEventListener('resize', changed);
  return () => { observer.disconnect(); removeEventListener('resize', changed); };
}
