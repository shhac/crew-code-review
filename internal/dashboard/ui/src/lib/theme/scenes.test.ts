import { afterEach, expect, it, vi } from 'vitest';
import type { Scene } from './scenes';

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

const load = async () => {
  vi.stubGlobal('location', { search: '' });
  const { THEMES } = await import('./theme');
  const { scenes, sceneLoader, NO_SCENE } = await import('./scenes');
  return { THEMES, scenes, sceneLoader, NO_SCENE };
};

it('draws nothing for none, and every other set with the scene of the year', async () => {
  const { THEMES, sceneLoader } = await load();
  const shown: Scene[] = [];
  const ask = sceneLoader((scene) => shown.push(scene));
  for (const name of THEMES) await ask(name);
  expect(shown[THEMES.indexOf('none')]).toEqual({});
  const drawn = new Set(shown.filter((_, i) => THEMES[i] !== 'none'));
  expect(drawn.size).toBe(1);
  const [year] = drawn;
  expect(year.Shelf).toBeTypeOf('function');
  expect(year.Layer).toBeTypeOf('function');
  // The first import of the scene compiles it: slow on a busy machine.
}, 60_000);

it('shows the last set asked for, however late an earlier one arrives', async () => {
  const { scenes, sceneLoader } = await load();
  const arrives: { year?: () => void } = {};
  const year = await scenes.year();
  vi.spyOn(scenes, 'year').mockReturnValue(new Promise((resolve) => { arrives.year = () => resolve(year); }));
  const shown: Scene[] = [];
  const ask = sceneLoader((scene) => shown.push(scene));
  const first = ask('hares');
  await ask('none');
  arrives.year?.();
  await first;
  expect(shown).toEqual([{}]);
}, 60_000);

it('draws nothing for a set that cannot be fetched', async () => {
  const { scenes, sceneLoader, NO_SCENE } = await load();
  vi.spyOn(scenes, 'year').mockRejectedValue(new Error('gone'));
  const shown: Scene[] = [];
  await sceneLoader((scene) => shown.push(scene))('hares');
  expect(shown).toEqual([NO_SCENE]);
});
