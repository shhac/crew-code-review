import { clamp01, smooth } from '../math';
import { DAYS, dayIndex } from './calendar';

// Day and night. The scene has an hour of its own that goes round far faster
// than a clock's, so someone looking in for a minute or two at a time sees
// mornings, afternoons and nights by turns. Pure functions of the time and
// of the day of the year, whose light is long in June and short in December.

// Minutes to a whole day and night. Prime, and not near a share of an hour,
// so whoever always looks in on the hour sees every part of it in turn: at
// 40 it would only ever be one of three.
const CYCLE = 43 * 60_000;
const HOURS = 24;

export const hourAt = (now: number): number => (HOURS * (now % CYCLE)) / CYCLE;

// "18:30" as an hour; null for what is not a time.
export function hourOf(time: string | null): number | null {
  const [, hours, minutes] = /^(\d\d):(\d\d)$/.exec(time ?? '') ?? [];
  const hour = Number(hours) + Number(minutes) / 60;
  return hour < HOURS && Number(minutes) < 60 ? hour : null;
}

const NOON = 12;
// The shortest day of the year, and how long that and the longest one are.
const SHORTEST = dayIndex('12-21') ?? 0;
const DAY = { least: 8, most: 16.5 };
const lengthOf = (day: number) => DAY.least + ((DAY.most - DAY.least) * (1 - Math.cos((2 * Math.PI * (day - SHORTEST)) / DAYS))) / 2;

// How long before or after the sun is on the horizon it is still getting
// light or dark, and how far either side of that the sky is coloured by it.
const TWILIGHT = 1.4;
const GLOWS = 2.2;

export type Daylight = {
  // 0 in the dead of night to 1 in full day; night is what is left.
  light: number;
  night: number;
  // The colour in the sky about sunrise and sunset, 0 to 1.
  dawn: number;
  dusk: number;
  // How far each is across the sky, 0 rising to 1 setting; null while down.
  sun: number | null;
  moon: number | null;
};

const across = (hour: number, rises: number, up: number): number | null => {
  const share = ((hour - rises + HOURS) % HOURS) / up;
  return share <= 1 ? share : null;
};

export function daylightAt(day: number, hour: number): Daylight {
  const length = lengthOf(day);
  const rise = NOON - length / 2, set = NOON + length / 2;
  const light = smooth((length / 2 + TWILIGHT - Math.abs(hour - NOON)) / (2 * TWILIGHT));
  const glow = (at: number) => smooth(clamp01(1 - Math.abs(hour - at) / GLOWS));
  return { light, night: 1 - light, dawn: glow(rise), dusk: glow(set), sun: across(hour, rise, length), moon: across(hour, set, HOURS - length) };
}
