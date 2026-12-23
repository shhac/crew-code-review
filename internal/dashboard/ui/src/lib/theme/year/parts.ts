import type { Component } from 'svelte';
import type { PageMap } from '../floors';
import type { About } from '../layout';
import type { Guest, Species, Year } from './calendar';
import { once } from './once';

// The parts of the year with something of their own on the page's ledges,
// and the animals that go with it: each is there while either is, and is its
// own download, so a day costs the page only what is out on it.

type Props = { amount?: number; animals?: About; view?: (page: PageMap) => PageMap };
type Load = () => Promise<{ default: Component<Props> }>;
type Source = { name: string; amount: (year: Year) => number; species?: Species; guest?: Guest; load: Load };

const SOURCES: readonly Source[] = [
  { name: 'moss', amount: (y) => y.moss, species: 'bees', load: once(() => import('../bluebells/BluebellsLayer.svelte')) },
  { name: 'sand', amount: (y) => y.sand, species: 'gulls', guest: 'gull', load: once(() => import('../seaside/SeasideLayer.svelte')) },
  { name: 'chalk', amount: (y) => y.chalk, species: 'pigeons', guest: 'pigeon', load: once(() => import('../wimbledon/WimbledonLayer.svelte')) },
  { name: 'straw', amount: (y) => y.straw, species: 'crows', guest: 'crow', load: once(() => import('../harvest/HarvestLayer.svelte')) },
  { name: 'embers', amount: (y) => y.embers, species: 'hedgehogs', load: once(() => import('../bonfire/BonfireLayer.svelte')) },
  { name: 'eggs', amount: (y) => (y.eggs ? 1 : 0), species: 'rabbits', guest: 'rabbit', load: once(() => import('../easter/EasterLayer.svelte')) },
  { name: 'bunting', amount: (y) => y.bunting, load: once(() => import('../fete/FeteLayer.svelte')) },
  { name: 'webs', amount: (y) => y.webs, species: 'spiders', load: once(() => import('../halloween/HalloweenLayer.svelte')) },
];

export type Part = { key: string; amount: number; animals: About; load: Load };
export const partsOf = (year: Year): Part[] => SOURCES.flatMap(({ name, amount: of, species, guest, load }) => {
  const amount = of(year);
  const animals: About = species && year.species === species ? 'troupe' : guest && year.guest === guest ? 'alone' : null;
  // Drawn afresh when its animals come or go, and when a season is at its
  // height, which is when there is tennis.
  return amount > 0 || animals ? [{ key: `${name} ${animals} ${amount >= 1}`, amount, animals, load }] : [];
});
