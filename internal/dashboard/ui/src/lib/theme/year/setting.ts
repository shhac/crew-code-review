import { grow } from '../box';
import type { PageMap } from '../floors';
import type { Year } from './calendar';
import { splitPage, type Split } from './guest';
import { over, placeLandmark, type Landmark } from './landmark';

// Who and what goes where on the page: the landmark on its corner, and what
// is left to the animals. Worked out once for each measurement, which
// everyone who draws a part of the scene shares.

export type Setting = { landmark: Landmark | null } & Split;
export type SettingOf = (page: PageMap) => Setting;

export function settingFor(year: Pick<Year, 'guest'>, home: number): SettingOf {
  const held: { last?: { page: PageMap; setting: Setting } } = {};
  return (page) => {
    const { last } = held;
    if (last?.page === page) return last.setting;
    const landmark = placeLandmark(page, home);
    // Nobody walks through it.
    const open = landmark ? { ...page, obstacles: [...page.obstacles, { ...grow(over(landmark, landmark.scale), 2), scenery: true }] } : page;
    const split = year.guest ? splitPage(open, last?.setting.ledge ?? null) : { host: open, guest: null, ledge: null };
    const setting = { landmark, ...split };
    held.last = { page, setting };
    return setting;
  };
}
