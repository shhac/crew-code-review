import { expect, it } from 'vitest';
import { hangWebs } from './webs';

const frame = { width: 1440, height: 900, bottomWeb: true };
const box = (left: number, top: number, width = 100, height = 30) => ({ left, right: left + width, top, bottom: top + height });

it('hangs whole webs, and the resident, where no control is behind them', () => {
  expect(hangWebs(frame, [])).toEqual({ behind: 'none', residentOut: true });
  expect(hangWebs(frame, [box(300, 40), box(1000, 850)])).toEqual({ behind: 'none', residentOut: true });
});

it('cuts each control under a web out of it', () => {
  const { behind, residentOut } = hangWebs(frame, [box(1300, 130), box(1330, 860), box(300, 40)]);
  expect(behind).toBe('path(evenodd, "M0 0H1440V900H0ZM1300 130H1400V160H1300ZM1330 860H1430V890H1330Z")');
  expect(residentOut).toBe(true);
});

it('keeps the resident in while there is a control where it hangs', () => {
  expect(hangWebs(frame, [box(1300, 40, 120)]).residentOut).toBe(false);
});

it('leaves alone what is behind a web that is not there', () => {
  expect(hangWebs({ ...frame, bottomWeb: false }, [box(1330, 860)]).behind).toBe('none');
});
