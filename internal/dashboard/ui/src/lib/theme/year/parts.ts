import type { Component } from 'svelte';
import type { PageMap } from '../floors';
import type { About } from '../layout';
import type { Guest, Species, Year } from './calendar';
import { once } from './once';

// The parts of the year with something of their own on the page's ledges,
// the animals that go with it, or both: each is there while either is, and
// is its own download, so a day costs the page only what is out on it.

// The clock, chance and quiet are the lab's to give; only the robins ask.
export type Lab = { clock: () => number; random: () => number; lively: boolean };
type Props = { amount?: number; animals?: About; view?: (page: PageMap) => PageMap } & Partial<Lab>;
type Load = () => Promise<{ default: Component<Props> }>;
type Source = { name: string; amount?: (year: Year) => number; species?: Species; guest?: Guest; load: Load };

const UNDER: readonly Source[] = [
  { name: 'moss', amount: (y) => y.moss, species: 'bees', load: once(() => import('../bluebells/BluebellsLayer.svelte')) },
  { name: 'sand', amount: (y) => y.sand, species: 'gulls', guest: 'gull', load: once(() => import('../seaside/SeasideLayer.svelte')) },
  { name: 'chalk', amount: (y) => y.chalk, species: 'pigeons', guest: 'pigeon', load: once(() => import('../wimbledon/WimbledonLayer.svelte')) },
  { name: 'straw', amount: (y) => y.straw, species: 'crows', guest: 'crow', load: once(() => import('../harvest/HarvestLayer.svelte')) },
  { name: 'embers', amount: (y) => y.embers, species: 'hedgehogs', load: once(() => import('../bonfire/BonfireLayer.svelte')) },
  { name: 'eggs', amount: (y) => (y.eggs ? 1 : 0), species: 'rabbits', guest: 'rabbit', load: once(() => import('../easter/EasterLayer.svelte')) },
  { name: 'bunting', amount: (y) => y.bunting, load: once(() => import('../fete/FeteLayer.svelte')) },
  { name: 'webs', amount: (y) => y.webs, species: 'spiders', load: once(() => import('../halloween/HalloweenLayer.svelte')) },
];

// Those that bring nothing but themselves stand on the year's own ground, in
// front of what grows and lies there.
const OVER: readonly Source[] = [
  { name: 'robins', species: 'robins', load: once(() => import('../christmas/Robins.svelte')) },
  { name: 'foxes', species: 'foxes', guest: 'fox', load: once(() => import('../aurora/Foxes.svelte')) },
  { name: 'cupids', species: 'cupids', load: once(() => import('../valentine/Cupids.svelte')) },
  { name: 'hares', species: 'hares', guest: 'hare', load: once(() => import('../hares/HareTroupe.svelte')) },
];

export type Part = { key: string; amount: number; animals: About; load: Load };
const outOn = (year: Year, sources: readonly Source[]): Part[] => sources.flatMap(({ name, amount: of, species, guest, load }) => {
  const amount = of?.(year) ?? 0;
  const animals: About = species && year.species === species ? 'troupe' : guest && year.guest === guest ? 'alone' : null;
  // Drawn afresh when its animals come or go, and when a season is at its
  // height, which is when there is tennis.
  return amount > 0 || animals ? [{ key: `${name} ${animals} ${amount >= 1}`, amount, animals, load }] : [];
});
export const partsOf = (year: Year) => ({ under: outOn(year, UNDER), over: outOn(year, OVER) });
