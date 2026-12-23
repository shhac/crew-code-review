import { clearRuns, inView, type Ledge, type PageMap } from '../floors';

// Between one month's animals and the next, one of the others is about: the
// first fox while the robins are still here. It gets a ledge to itself, and
// that ledge and the air over it are closed to everyone else, so two kinds
// that know nothing of each other never meet.

// Long enough to be worth having, and room to stand.
const LONG = 150;
const TALL = 27;
const REACH = 6;
// How far over its ledge the others keep out.
const AIR = 46;
// The others need at least this many ledges left to live on.
const LEFT = 2;

const suits = (f: Ledge, page: PageMap) => inView(f, page) && f.kind === 'card'
  && clearRuns(f, page.obstacles, TALL, { reach: REACH }).some((r) => r.hi - r.lo >= LONG);

export type Split = { host: PageMap; guest: PageMap | null; ledge: number | null };

// The lowest ledge that suits, kept while it still does, so a scroll or a
// new row in the queue does not send the guest off.
export function splitPage(page: PageMap, kept: number | null): Split {
  const fits = [...page.floors].filter(([, f]) => suits(f, page));
  if (fits.length <= LEFT) return { host: page, guest: null, ledge: null };
  const [id, f] = fits.find(([i]) => i === kept) ?? fits.reduce((low, next) => (next[1].y > low[1].y ? next : low));
  const others = new Map([...page.floors].filter(([i]) => i !== id));
  const air = { left: f.left, right: f.right, top: f.y - AIR, bottom: f.y + 1 };
  return { host: { ...page, floors: others, obstacles: [...page.obstacles, air] }, guest: { ...page, floors: new Map([[id, f]]) }, ledge: id };
}
