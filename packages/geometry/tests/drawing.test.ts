import { describe, expect, it } from 'vitest';
import { partDrawing } from '@dm/geometry';
import { partOf } from './helpers.js';
import type { PartInstance } from '@dm/core';

function shelfWithHoles(): PartInstance {
  return partOf(
    {
      kind: 'board',
      length: 800,
      width: 200,
      thickness: 19,
      features: [
        { kind: 'hole', face: 'top', u: 100, v: 100, diameter: 8 }, // through
        { kind: 'hole', face: 'bottom', u: 400, v: 100, diameter: 5, depth: 10 }, // blind, far side
      ],
    },
    { name: 'Shelf' },
  );
}

describe('partDrawing — content', () => {
  it('is a self-contained SVG using currentColor', () => {
    const svg = partDrawing(shelfWithHoles(), { view: 'top' });
    expect(svg.startsWith('<svg ')).toBe(true);
    expect(svg.endsWith('</svg>')).toBe(true);
    expect(svg).toContain('currentColor');
    expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
    // No external references: no hrefs, images, scripts or hardcoded colors.
    expect(svg).not.toContain('href');
    expect(svg).not.toContain('<image');
    expect(svg).not.toContain('<script');
  });

  it('carries overall dimension labels in mm', () => {
    const svg = partDrawing(shelfWithHoles(), { view: 'top' });
    expect(svg).toContain('800 mm');
    expect(svg).toContain('200 mm');
  });

  it('labels hole diameters', () => {
    const svg = partDrawing(shelfWithHoles(), { view: 'top' });
    expect(svg).toContain('⌀8');
  });

  it('draws a visible through-hole as a solid circle', () => {
    const svg = partDrawing(shelfWithHoles(), { view: 'top' });
    expect(svg).toMatch(/<circle(?![^>]*stroke-dasharray)[^>]*\/>/);
  });

  it('draws a blind far-face hole as a dashed (hidden-detail) circle', () => {
    const svg = partDrawing(shelfWithHoles(), { view: 'top' });
    expect(svg).toMatch(/<circle[^>]*stroke-dasharray/);
  });

  it('shows a dado as hidden detail in the edge-on view', () => {
    const board = partOf({
      kind: 'board',
      length: 800,
      width: 200,
      thickness: 19,
      features: [{ kind: 'dado', face: 'top', alongU: false, at: 300, width: 19, depth: 6 }],
    });
    const svg = partDrawing(board, { view: 'front' });
    expect(svg).toContain('stroke-dasharray');
  });

  it('shows the tube bore as dashed wall lines in the front view', () => {
    const tube = partOf({ kind: 'tube', outerDiameter: 30, wallThickness: 3, length: 100 });
    const svg = partDrawing(tube, { view: 'front' });
    expect(svg).toMatch(/<line[^>]*stroke-dasharray/);
  });

  it('includes a scale note', () => {
    const svg = partDrawing(shelfWithHoles(), { view: 'top' });
    expect(svg).toContain('Scale 1:');
  });

  it('honours an explicit scale', () => {
    const small = partOf({ kind: 'board', length: 100, width: 50, thickness: 10 });
    const svg = partDrawing(small, { view: 'top', scale: 1 });
    expect(svg).toContain('Scale 1:1');
  });

  it('suppresses dimension labels when dims are off', () => {
    const svg = partDrawing(shelfWithHoles(), { view: 'top', dims: false });
    expect(svg).not.toContain('mm</text>');
    expect(svg).not.toContain('⌀8');
  });

  it('lists non-projectable features (miter/roundover) as notes', () => {
    const board = partOf({
      kind: 'board',
      length: 800,
      width: 200,
      thickness: 19,
      features: [
        { kind: 'miter', edge: 'u1', angleDeg: 45 },
        { kind: 'roundover', radius: 3 },
      ],
    });
    const svg = partDrawing(board, { view: 'front' });
    expect(svg).toContain('miter 45');
    expect(svg).toContain('roundover r3');
  });

  it('renders the true cross-section for profiles in the side view', () => {
    const tube = partOf({ kind: 'profile', profile: 'square-tube', a: 25, b: 25, wallThickness: 2, length: 400 });
    const svg = partDrawing(tube, { view: 'side' });
    // Outer and inner contours → at least two closed paths.
    const paths = svg.match(/<path /g) ?? [];
    expect(paths.length).toBeGreaterThanOrEqual(2);
  });

  it('renders turned silhouettes with dashed bore lines', () => {
    const stem = partOf({
      kind: 'turned',
      length: 300,
      profile: [
        { y: 0, radius: 20 },
        { y: 150, radius: 28 },
        { y: 300, radius: 14 },
      ],
      boreDiameter: 10,
    });
    const svg = partDrawing(stem, { view: 'front' });
    expect(svg).toContain('<path');
    expect(svg).toMatch(/<line[^>]*stroke-dasharray/);
    expect(svg).toContain('300 mm');
  });

  it('escapes markup-significant characters in part names', () => {
    const board = partOf({ kind: 'board', length: 100, width: 50, thickness: 10 }, { name: 'A & B <left>' });
    const svg = partDrawing(board, { view: 'top' });
    expect(svg).toContain('A &amp; B &lt;left&gt;');
    expect(svg).not.toContain('<left>');
  });
});

describe('partDrawing — determinism', () => {
  it('two identical calls yield identical strings', () => {
    const a = partDrawing(shelfWithHoles(), { view: 'top' });
    const b = partDrawing(shelfWithHoles(), { view: 'top' });
    expect(a).toBe(b);
  });

  it('holds across every view and solid flavour', () => {
    const stem = partOf({
      kind: 'turned',
      length: 300,
      profile: [
        { y: 0, radius: 20 },
        { y: 300, radius: 14 },
      ],
      boreDiameter: 8,
    });
    for (const view of ['front', 'top', 'side'] as const) {
      expect(partDrawing(stem, { view })).toBe(partDrawing(stem, { view }));
    }
  });
});
