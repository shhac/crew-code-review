import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

it('accepts Christmas and honors query preview and opt-out', async () => {
  vi.stubGlobal('location', { search: '?theme=christmas' });
  const theme = await import('./theme');
  expect(theme.resolveTheme('none')).toBe('christmas');
  expect(theme.THEMES).toContain('christmas');
  const root = { dataset: {} };
  vi.stubGlobal('document', { documentElement: root });
  theme.markTheme('christmas');
  expect(root.dataset).toEqual({ theme: 'christmas' });
  theme.markTheme('none');
  expect(root.dataset).toEqual({});
});

it('uses configured names and ignores invalid previews', async () => {
  vi.stubGlobal('location', { search: '?theme=typo' });
  const { resolveTheme } = await import('./theme');
  expect(resolveTheme('christmas')).toBe('christmas');
  expect(resolveTheme('none')).toBe('none');
  expect(resolveTheme('typo')).toBe('none');
});

describe('the day and place a scene is drawn at', () => {
  const load = async (search: string) => {
    vi.stubGlobal('location', { search });
    return (await import('./theme')).resolveSeason;
  };
  const sent = { theme: 'christmas', theme_day: '12-24', theme_seed: 7 };

  it("follows the daemon's calendar, and pins a set the config names to its own day", async () => {
    const resolve = await load('');
    expect(resolve(sent)).toEqual({ theme: 'christmas', day: '12-24', seed: 7 });
    expect(resolve({ ...sent, theme_day: '' })).toEqual({ theme: 'christmas', day: '12-20', seed: 7 });
    expect(resolve({ theme: 'aurora', theme_day: '' }).day).toBe('01-18');
    expect(resolve({ theme: 'valentine', theme_day: '' }).day).toBe('02-12');
    // Sets that do not change by day have none.
    expect(resolve({ theme: 'hares', theme_day: '03-04' }).day).toBe('');
    expect(resolve({ theme: 'none', theme_day: '12-24' })).toEqual({ theme: 'none', day: '', seed: 0 });
  });

  it('previews a set on its own day, whatever today is', async () => {
    expect((await load('?theme=aurora'))(sent)).toEqual({ theme: 'aurora', day: '01-18', seed: 7 });
  });

  it('previews any day and any place, the day picking the set', async () => {
    expect((await load('?theme-day=02-03&theme-seed=42'))(sent)).toEqual({ theme: 'valentine', day: '02-03', seed: 42 });
  });

  it('lets a day be asked for with a set', async () => {
    expect((await load('?theme=christmas&theme-day=12-31'))(sent)).toEqual({ theme: 'christmas', day: '12-31', seed: 7 });
  });

  it('ignores a day or seed that is not one', async () => {
    expect((await load('?theme-day=soon&theme-seed=-1'))(sent)).toEqual({ theme: 'christmas', day: '12-24', seed: 7 });
  });
});
