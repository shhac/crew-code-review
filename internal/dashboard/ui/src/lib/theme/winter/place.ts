import type { Ledge, PageMap } from '../floors';
import { hash } from '../seed';

// Where this is: one installation's page. A ledge's own id is only good for
// as long as its element, so scenery is seeded instead from the
// installation, the route, and which ledge of the page it is. Leaving a page
// and coming back, today or next week, finds it as it was.

const lettersOf = (route: string) => [...route].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 99_991, 7);
// What belongs to the installation as a whole, and to one page of it.
export const homeOf = (seed: number): number => seed % 99_991;
export const seedOf = (seed: number, route: string): number => Math.floor(hash(homeOf(seed) + lettersOf(route)) * 9000);

type Scenery = {
  // The page's ledges under ids that stay the same from visit to visit.
  floors: ReadonlyMap<number, Ledge>;
  // From a ledge's own id to that one.
  ids: ReadonlyMap<number, number>;
};

export function sceneryOf(page: PageMap, place: number): Scenery {
  const ids = new Map([...page.floors.keys()].map((id, i) => [id, place + i * 101]));
  return { ids, floors: new Map([...page.floors].map(([id, f]) => [ids.get(id) ?? id, f])) };
}
