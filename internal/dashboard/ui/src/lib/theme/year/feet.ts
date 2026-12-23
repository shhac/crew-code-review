import { writable } from 'svelte/store';

// Where on each ledge birds are standing (by the ledge's own id, in
// ledge-local x), so the snow they land in lies clear of their feet.
export type Feet = ReadonlyMap<number, readonly number[]>;
export const feet = writable<Feet>(new Map());

export const sameFeet = (a: Feet, b: Feet) => a.size === b.size
  && [...a].every(([id, xs]) => { const other = b.get(id); return other?.length === xs.length && xs.every((x, i) => x === other[i]); });
