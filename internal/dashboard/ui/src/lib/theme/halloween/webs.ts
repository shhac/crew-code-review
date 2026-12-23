import { meets, type Box } from '../box';
import { BOTTOM_WEB, WEB, type Frame } from '../spiderwalk';

// The corner webs hang behind the page's controls, so no strand crosses a
// label: they are drawn everywhere but there. The resident stays in while
// there is a control where it hangs.

// The corners' own squares, a little over for the sway, and the furthest the
// resident reaches as it bobs and swings.
const SWAY = 8;
const cornerOf = (width: number, size: number, top: number): Box => ({ left: width - size - SWAY, right: width, top, bottom: top + size + SWAY });
const residentReach = (width: number): Box => ({ left: width - 50, right: width - 2, top: 0, bottom: 118 });

// behind is a CSS clip-path for the webs.
export function hangWebs({ width, height, bottomWeb }: Frame, controls: readonly Box[]): { behind: string; residentOut: boolean } {
  const webs = [cornerOf(width, WEB, 0), ...(bottomWeb ? [cornerOf(width, BOTTOM_WEB, height - BOTTOM_WEB - SWAY)] : [])];
  const under = controls.filter((c) => webs.some((w) => meets(w, c)));
  const holes = under.map((c) => `M${c.left} ${c.top}H${c.right}V${c.bottom}H${c.left}Z`).join('');
  return {
    behind: holes ? `path(evenodd, "M0 0H${width}V${height}H0Z${holes}")` : 'none',
    residentOut: !controls.some((c) => meets(c, residentReach(width))),
  };
}
