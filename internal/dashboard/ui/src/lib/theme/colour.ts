// A colour as its three channels, 0 to 255, so it can be mixed.
export type Rgb = readonly [number, number, number];

// k of the way from a to b, channel by channel.
export function mixRgb(a: Rgb, b: Rgb, k: number): Rgb {
  const mix = (c: 0 | 1 | 2) => Math.round(a[c] + (b[c] - a[c]) * k);
  return [mix(0), mix(1), mix(2)];
}

export const rgb = ([r, g, b]: Rgb) => `rgb(${r}, ${g}, ${b})`;
