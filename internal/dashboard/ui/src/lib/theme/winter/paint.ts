import { type Rgb } from '../aurora/aurora';
import type { Winter } from './calendar';

// Winter's hand on the page's own colours. The accent moves a little every
// day, so it is set here rather than in styles/themes.css, which draws the
// glow behind the page from what this leaves on <html>.

const rgba = ([r, g, b]: Rgb, alpha: number) => `rgba(${r}, ${g}, ${b}, ${Number(alpha.toFixed(3))})`;
const LIGHTS: Rgb = [110, 240, 190];
const ROSE: Rgb = [244, 120, 170];
const GLOW = 0.06;

const colours = (w: Winter): Record<string, string> => ({
  '--accent': rgba(w.accent, 1),
  '--accent-edge': rgba(w.accent, 0.3),
  '--accent-ring': rgba(w.accent, 0.35),
  '--rule': rgba(w.accent, 1),
  '--winter-lights': rgba(LIGHTS, GLOW * w.aurora),
  '--winter-rose': rgba(ROSE, GLOW * w.rose),
});

type Root = { dataset: DOMStringMap; style: Pick<CSSStyleDeclaration, 'setProperty' | 'removeProperty'> };

export function paint(winter: Winter, date: string, root: Root = document.documentElement): () => void {
  const named = Object.entries(colours(winter));
  root.dataset.winter = date;
  named.forEach(([name, value]) => root.style.setProperty(name, value));
  return () => {
    delete root.dataset.winter;
    named.forEach(([name]) => root.style.removeProperty(name));
  };
}
