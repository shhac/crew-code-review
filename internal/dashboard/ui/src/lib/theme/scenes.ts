// What a scene draws: its art on the rail's shelf and its layer over the
// page, either one optional. Every set is the one scene of the year, on the
// day that set stands for, and is fetched only once there is one to draw: it
// is far more than the page itself.
import type { Component } from 'svelte';
import type { ThemeName } from './theme';

export type Scene = { Shelf?: Component; Layer?: Component };
type Loader = () => Promise<{ default: Scene }>;

export const NO_SCENE: Scene = {};
export const scenes = {
  none: async () => ({ default: NO_SCENE }),
  year: () => import('./year/scene'),
} satisfies Record<string, Loader>;

// Shows the last set asked for, whichever order they arrive in. One that
// cannot be fetched (the daemon was upgraded under an open page, say) is
// simply not drawn: it is decoration.
export function sceneLoader(show: (scene: Scene) => void): (name: ThemeName) => Promise<void> {
  let asked = 0;
  return async (name) => {
    const ask = ++asked;
    const scene = await scenes[name === 'none' ? 'none' : 'year']().then((m) => m.default, () => NO_SCENE);
    if (ask === asked) show(scene);
  };
}
