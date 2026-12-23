import { writable } from 'svelte/store';
import { hourAt, hourOf } from './daylight';

// The hour it is in the scene, moved on this often: about a pixel of the
// sun's way across the rail. A still scene keeps the hour it was opened at.
const STEP = 4000;

// `?theme-time=18:30` holds the scene at an hour. Read once at load.
const asked = hourOf(new URLSearchParams(location.search).get('theme-time'));
const held = { is: asked !== null };

export const hour = writable(asked ?? hourAt(Date.now()), (set) => {
  const timer = setInterval(() => {
    if (held.is || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    set(hourAt(Date.now()));
  }, STEP);
  return () => clearInterval(timer);
});

// Stops it there, for the tour.
export function holdHour(at: number): void {
  held.is = true;
  hour.set(at);
}
