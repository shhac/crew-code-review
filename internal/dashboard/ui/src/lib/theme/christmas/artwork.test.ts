import { expect, it } from 'vitest';
import { render } from 'svelte/server';
import RobinArt from './RobinArt.svelte';
import { readFileSync } from 'node:fs';
import { ROBIN } from './perch';
import { partsPose } from './parts-pose';

// Every drawing is mounted; only those drawn go without visibility="hidden".
const shown = (body: string) => [...body.matchAll(/<image [^>]*>/g)]
  .filter(([tag]) => !tag.includes('visibility="hidden"'))
  .map(([tag]) => tag.match(/data-part="([^"]+)"/)?.[1]);

it.each(['perch', 'alert', 'flight'] as const)('renders the %s pose using layered component artwork', pose => {
  const { body } = render(RobinArt, { props: { pose } });
  expect(body).toContain('data-robin-art="layered"');
  expect(body).toContain('viewBox="0 0 128 112"');
  expect(shown(body)).toContain('body');
  expect(shown(body)).toContain('tail');
  expect(shown(body)).toContain('head');
  expect(body).not.toMatch(/blob:|atlas-sheet|raised-wing/);
  if (pose === 'flight') {
    expect(shown(body)).toContain('wing-up');
    expect(shown(body)).toContain('leg-near-tucked');
    expect(shown(body)).not.toContain('leg-near-toes');
  } else expect(shown(body)).toContain('leg-near-toes');
});

it('holds the standing geometry under reduced motion, even with stale flight articulation', () => {
  const { body } = render(RobinArt, { props: { pose: 'flight', articulation: partsPose(300, 'flight'), reduced: true } });
  expect(body).toContain('data-flight-weight="0"');
  expect(body).toContain('data-head-angle="0"');
  expect(shown(body)).toContain('leg-near-toes');
  expect(shown(body)).not.toContain('wing-down');
});

it('uses a single shared renderer at the dashboard foot anchor', () => {
  const troupe = readFileSync(new URL('./Robins.svelte', import.meta.url), 'utf8');
  expect(troupe).toContain('<RobinArt pose={drawing.pose} {articulation} {reduced} />');
  expect(troupe).not.toMatch(/atlas|flightFrame|--wing/);
  expect(ROBIN.width).toBeCloseTo(44.8);
  expect(ROBIN.height).toBeCloseTo(39.2);
  expect(ROBIN.anchorX).toBeCloseTo(22.4);
  expect(ROBIN.anchorY).toBeCloseTo(35.735);
});

it('retains the shared desktop rail visibility boundaries', () => {
  const shell = readFileSync(new URL('../../../styles/shell.css', import.meta.url), 'utf8');
  expect(shell).toMatch(/@media\s*\(max-height:\s*640px\),\s*\(max-width:\s*760px\)\s*\{\s*\.shell \.rail \.theme-shelf\s*\{\s*display:\s*none/);
});
