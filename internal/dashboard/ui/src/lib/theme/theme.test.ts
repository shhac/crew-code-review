import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

describe('the day and place a scene is drawn at', () => {
  const load = async (search: string) => {
    vi.stubGlobal('location', { search });
    return (await import('./theme')).resolveSeason;
  };
  const sent = { theme: 'christmas', theme_day: '12-24', theme_seed: 7 };

  it("follows the daemon's calendar, and pins a set the config names to its own day", async () => {
    const resolve = await load('');
    expect(resolve(sent)).toMatchObject({ day: '12-24', seed: 7 });
    expect(resolve({ ...sent, theme_day: '' })).toMatchObject({ day: '12-20', seed: 7 });
    expect(resolve({ theme: 'aurora', theme_day: '' }).day).toBe('01-18');
    expect(resolve({ theme: 'valentine', theme_day: '' }).day).toBe('02-12');
    expect(resolve({ theme: 'hares', theme_day: '03-04' }).day).toBe('03-04');
    expect(resolve({ theme: 'none', theme_day: '12-24' })).toMatchObject({ day: '', seed: 0 });
  });

  it('previews a set on its own day, whatever today is', async () => {
    expect((await load('?theme=aurora'))(sent)).toMatchObject({ day: '01-18', seed: 7 });
  });

  it('previews any day and any place, with the scene switched off or not', async () => {
    const resolve = await load('?theme-day=02-03&theme-seed=42');
    expect(resolve(sent)).toMatchObject({ day: '02-03', seed: 42 });
    expect(resolve({ theme: 'none' }).day).toBe('02-03');
  });

  it('lets a day be asked for with a set', async () => {
    expect((await load('?theme=christmas&theme-day=12-31'))(sent)).toMatchObject({ day: '12-31', seed: 7 });
  });

  it('ignores a day or seed that is not one', async () => {
    expect((await load('?theme-day=soon&theme-seed=-1'))(sent)).toMatchObject({ day: '12-24', seed: 7 });
  });

  it('draws nothing when asked to, whatever else is asked for or sent', async () => {
    expect((await load('?theme=none&theme-day=02-03'))(sent).day).toBe('');
  });

  it('draws nothing for a set it does not know, and ignores a preview of one', async () => {
    expect((await load(''))({ theme: 'typo', theme_day: '12-24' }).day).toBe('');
    expect((await load('?theme=typo'))(sent).day).toBe('12-24');
  });

  it('has a day of its own for every set but none', async () => {
    const resolve = await load('');
    const { THEMES } = await import('./theme');
    const days = THEMES.filter((t) => t !== 'none').map((theme) => resolve({ theme }).day);
    expect(days.filter((day) => !/^\d\d-\d\d$/.test(day))).toEqual([]);
    expect(new Set(days).size).toBe(days.length);
  });

  it('draws Easter on Easter Sunday, whenever that is', async () => {
    vi.useFakeTimers();
    const resolve = await load('');
    for (const [year, sunday] of [[2026, '04-05'], [2027, '03-28'], [2038, '04-25']] as const) {
      vi.setSystemTime(new Date(year, 5, 1));
      expect(resolve({ theme: 'easter', theme_day: '' })).toMatchObject({ day: sunday, easter: sunday });
    }
    vi.useRealTimers();
  });
});
