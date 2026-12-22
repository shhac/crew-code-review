// What each seasonal set draws: its art on the rail's shelf and its layer
// over the page, either one optional. A set's parts are named in its own
// scene.ts, so a new month shows under ?theme= without touching the page.
// Each is fetched only when it is the one to draw: twelve sets of artwork are
// far more than the page itself.
import type { Component } from 'svelte';
import type { ThemeName } from './theme';

export type Scene = { Shelf?: Component; Layer?: Component };
type Loader = () => Promise<{ default: Scene }>;

const winter: Loader = () => import('./winter/scene');

export const scenes = {
  none: async () => ({ default: {} }),
  halloween: () => import('./halloween/scene'),
  bonfire: () => import('./bonfire/scene'),
  christmas: winter,
  aurora: winter,
  valentine: winter,
  hares: () => import('./hares/scene'),
  easter: () => import('./easter/scene'),
  bluebells: () => import('./bluebells/scene'),
  fete: () => import('./fete/scene'),
  wimbledon: () => import('./wimbledon/scene'),
  seaside: () => import('./seaside/scene'),
  harvest: () => import('./harvest/scene'),
} satisfies Record<ThemeName, Loader>;

export const NO_SCENE: Scene = {};

// Shows the last set asked for, whichever order they arrive in. One that
// cannot be fetched (the daemon was upgraded under an open page, say) is
// simply not drawn: it is decoration.
export function sceneLoader(show: (scene: Scene) => void): (name: ThemeName) => Promise<void> {
  let asked = 0;
  return async (name) => {
    const ask = ++asked;
    const scene = await scenes[name]().then((m) => m.default, () => NO_SCENE);
    if (ask === asked) show(scene);
  };
}
