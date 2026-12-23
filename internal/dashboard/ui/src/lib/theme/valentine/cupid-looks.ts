import type { Fur, LimbArt } from '../rig/rig';
import { CUPID_ARM, CUPID_FOOT, CUPID_HAND, CUPID_HAND_OPEN, CUPID_SHIN, CUPID_THIGH } from './outlines';

// The cupid's looks: the same child's pieces in other hair, skin and tunic
// (design-docs/valentine/export.py's LOOKS), so each cupid on the page is
// somebody. Every look has the pieces of the first, cut the same.
const LOOKS = ['gold', 'chestnut', 'copper'] as const;
export type Look = (typeof LOOKS)[number];
export const lookOf = (id: number): Look => LOOKS[id % LOOKS.length];

const PICTURES = import.meta.glob<string>('./cupid-*.webp', { eager: true, query: '?url', import: 'default' });
const pictureOf = (look: Look, name: string) => PICTURES[`./cupid-${name}${look === 'gold' ? '' : `-${look}`}.webp`];

const SKIN: Record<Look, string> = { gold: '#f9d3b4', chestnut: '#aa744e', copper: '#eeb488' };

// An arm's and a leg's art: two pieces each along posed bones, a fist or a
// foot at the end, each piece outlined and then as fur alone. The open hand
// is the near one's as it dodges, a second picture a rig shows in place of
// the fist (the slot a bird's curled toes take), its wrist as far into it as
// the fist's.
export type Dress = { head: string; body: string; skin: Fur; arm: LimbArt; openHand: NonNullable<LimbArt['curled']>; leg: LimbArt };

export const FOOT = { width: 3.17, height: 2.5, heel: { x: 1.2, y: 0.55 } };

export function dress(look: Look): Dress {
  const art = (name: string) => ({ src: pictureOf(look, name), fur: pictureOf(look, `${name}-fur`) });
  const arm = art('arm');
  const shin = art('shin');
  return {
    head: pictureOf(look, 'head'),
    body: pictureOf(look, 'body'),
    skin: { fill: SKIN[look], outline: '#1d0f0b' },
    arm: { bone: arm.src, boneFur: arm.fur, boneOutline: CUPID_ARM, thigh: { ...arm, outline: CUPID_ARM }, knee: true, foot: { ...art('hand'), width: 2.42, height: 2.08, heel: { x: 0.35, y: 1.04 }, outline: CUPID_HAND } },
    openHand: { ...art('hand-open'), width: 3.08, height: 3, heel: { x: 0.35, y: 1.72 }, outline: CUPID_HAND_OPEN },
    leg: { bone: shin.src, boneFur: shin.fur, boneOutline: CUPID_SHIN, thigh: { ...art('thigh'), outline: CUPID_THIGH }, knee: true, foot: { ...art('foot'), ...FOOT, outline: CUPID_FOOT } },
  };
}
