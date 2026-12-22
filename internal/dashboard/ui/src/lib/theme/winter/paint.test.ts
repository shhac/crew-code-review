import { expect, it } from 'vitest';
import { winterOn } from './calendar';
import { paint } from './paint';

const emptyDataset = (): DOMStringMap => ({});

it('colours the page for the day and leaves nothing behind', () => {
  const set = new Map<string, string | null>();
  const root = {
    dataset: emptyDataset(),
    style: { setProperty: (name: string, value: string | null) => { set.set(name, value); }, removeProperty: (name: string) => { set.delete(name); return ''; } },
  };
  const off = paint(winterOn('2026-02-12'), '2026-02-12', root);
  expect(root.dataset.winter).toBe('2026-02-12');
  expect(set.get('--accent')).toMatch(/^rgba?\(/);
  expect(set.has('--winter-rose')).toBe(true);
  off();
  expect(root.dataset.winter).toBeUndefined();
  expect(set.size).toBe(0);
});
