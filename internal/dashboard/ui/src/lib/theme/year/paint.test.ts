import { expect, it } from 'vitest';
import { yearOn } from './calendar';
import { daylightAt } from './daylight';
import { paint } from './paint';

const emptyDataset = (): DOMStringMap => ({});

it('colours the page for the day and leaves nothing behind', () => {
  const set = new Map<string, string | null>();
  const root = {
    dataset: emptyDataset(),
    style: { setProperty: (name: string, value: string | null) => { set.set(name, value); }, removeProperty: (name: string) => { set.delete(name); return ''; } },
  };
  const off = paint(yearOn('2026-02-12'), daylightAt(73, 12), '2026-02-12', root);
  expect(root.dataset.day).toBe('2026-02-12');
  expect(set.get('--accent')).toMatch(/^rgba?\(/);
  expect(set.has('--year-rose')).toBe(true);
  off();
  expect(root.dataset.day).toBeUndefined();
  expect(set.size).toBe(0);
});
