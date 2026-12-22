import { afterEach, expect, it, vi } from 'vitest';
import type { Scene } from './scenes';

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

const load = async () => {
  vi.stubGlobal('location', { search: '' });
  const { THEMES } = await import('./theme');
  const { scenes, sceneLoader, NO_SCENE } = await import('./scenes');
  return { THEMES, scenes, sceneLoader, NO_SCENE };
};

it('has a scene for every theme name and nothing else', async () => {
  const { THEMES, scenes } = await load();
  expect(Object.keys(scenes).sort()).toEqual([...THEMES].sort());
}, 20_000);

it('draws nothing for none and keeps every other set whole', async () => {
  const { THEMES, scenes } = await load();
  expect((await scenes.none()).default).toEqual({});
  for (const name of THEMES.filter((t) => t !== 'none')) {
    const scene: Scene = (await scenes[name]()).default;
    expect(scene.Shelf, name).toBeTypeOf('function');
    expect(scene.Layer, name).toBeTypeOf('function');
  }
  // The first import of each compiles its components: slow on a busy machine.
}, 60_000);

it('draws all of winter with one scene', async () => {
  const { scenes } = await load();
  const [december, january, february] = await Promise.all([scenes.christmas(), scenes.aurora(), scenes.valentine()]);
  expect(january.default).toBe(december.default);
  expect(february.default).toBe(december.default);
}, 60_000);

it('shows the last set asked for, however late an earlier one arrives', async () => {
  const { scenes, sceneLoader } = await load();
  const arrives: { hares?: () => void } = {};
  const hares = await scenes.hares();
  vi.spyOn(scenes, 'hares').mockReturnValue(new Promise((resolve) => { arrives.hares = () => resolve(hares); }));
  const shown: Scene[] = [];
  const ask = sceneLoader((scene) => shown.push(scene));
  const first = ask('hares');
  await ask('none');
  arrives.hares?.();
  await first;
  expect(shown).toEqual([{}]);
}, 60_000);

it('draws nothing for a set that cannot be fetched', async () => {
  const { scenes, sceneLoader, NO_SCENE } = await load();
  vi.spyOn(scenes, 'hares').mockRejectedValue(new Error('gone'));
  const shown: Scene[] = [];
  await sceneLoader((scene) => shown.push(scene))('hares');
  expect(shown).toEqual([NO_SCENE]);
});
