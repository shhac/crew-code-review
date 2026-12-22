import { grow } from '../box';
import type { PageMap } from '../floors';
import type { Winter } from './calendar';
import { splitPage, type Split } from './guest';
import { over, placeLandmark, type Landmark } from './landmark';

// Who and what goes where on the page: the landmark on its corner, and what
// is left to the animals. Worked out once for each measurement, which
// everyone who draws a part of the scene shares.

export type Setting = { landmark: Landmark | null } & Split;
export type SettingOf = (page: PageMap) => Setting;

// The least of it worth drawing.
const SHOWS = 0.15;

export function settingFor(winter: Pick<Winter, 'landmark' | 'guest'>, home: number): SettingOf {
  let last: { page: PageMap; setting: Setting } | null = null;
  return (page) => {
    if (last?.page === page) return last.setting;
    const landmark = winter.landmark > SHOWS ? placeLandmark(page, home) : null;
    // Nobody walks through the drift.
    const open = landmark ? { ...page, obstacles: [...page.obstacles, grow(over(landmark, landmark.scale * winter.landmark), 2)] } : page;
    const split = winter.guest ? splitPage(open, last?.setting.ledge ?? null) : { host: open, guest: null, ledge: null };
    last = { page, setting: { landmark, ...split } };
    return last.setting;
  };
}
