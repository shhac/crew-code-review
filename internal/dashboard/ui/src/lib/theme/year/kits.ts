import type { Component } from 'svelte';
import type { Kit } from './calendar';
import { KITS, type LiveKit } from './art';
import { once } from './once';

// The kits that move by themselves, each its own download, and the size of
// the stage each is drawn on.
type Live = { width: number; height: number; load: () => Promise<{ default: Component }> };
const LIVE: Record<LiveKit, Live> = {
  cake: { width: 168, height: 72, load: once(() => import('../fete/CakeStall.svelte')) },
  scarecrow: { width: 168, height: 66, load: once(() => import('../harvest/ScarecrowStand.svelte')) },
  pumpkins: { width: 192, height: 83, load: once(() => import('../halloween/Pumpkins.svelte')) },
  bonfire: { width: 168, height: 92, load: once(() => import('../bonfire/Fire.svelte')) },
};
const isLive = (kit: Kit): kit is LiveKit => kit in LIVE;

export const liveOf = (kit: Kit): Live | null => (isLive(kit) ? LIVE[kit] : null);
export const picturesOf = (kit: Kit) => (kit === 'none' || isLive(kit) ? [] : KITS[kit]);
