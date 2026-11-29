import { describe, expect, it } from 'vitest';
import { createRng } from '@/lib/art/rng';
import { defaultsOf } from '@/lib/piece/schema';
import { callLog } from '@/lib/piece/testing/callLog';
import type { Params, PieceDefinition } from '@/lib/piece/types';
import arrowhead from './index';

interface S { pts: Float64Array; width: Float64Array; shade: Uint8Array; shades: string[]; steps: number }
const piece = arrowhead as unknown as PieceDefinition<S>;
const exact = { rest: 0, fold: 0, warp: 0 };
const build = (p: Partial<Params> = {}, seed = 'arrow') =>
  piece.setup({ ...defaultsOf(piece.schema), ...p } as Params, createRng(seed));
const at = (s: S, k: number) => [s.pts[k * 2], s.pts[k * 2 + 1]];
const lengths = (s: S) => Array.from(s.width, (_, k) => {
  const [ax, ay] = at(s, k);
  const [bx, by] = at(s, k + 1);
  return Math.sqrt((bx - ax) ** 2 + (by - ay) ** 2);
});
const draw = (s: S, upTo = piece.steps(s)) => {
  const log = callLog();
  for (let i = 0; i < upTo; i++) piece.step(log.ctx, s, i, { pointer: null, keys: [] });
  return log;
};

describe('sierpinski-arrowhead v1', () => {
  it('an order n curve has 3^n equal segments, for every order', () => {
    for (let order = 1; order <= 8; order++) {
      const s = build({ ...exact, order });
      expect(s.width.length).toBe(3 ** order);
      for (const l of lengths(s)) expect(l).toBeCloseTo(840 / 2 ** order, 6);
    }
  });

  it('every turn of the exact curve is 60 degrees', () => {
    const s = build({ ...exact, order: 5 });
    const l = 840 / 2 ** 5;
    for (let k = 1; k < s.width.length; k++) {
      const [ax, ay] = at(s, k - 1);
      const [bx, by] = at(s, k);
      const [cx, cy] = at(s, k + 1);
      expect(((bx - ax) * (cx - bx) + (by - ay) * (cy - by)) / (l * l)).toBeCloseTo(0.5, 6);
    }
  });

  it('the exact curve runs base corner to base corner and never revisits a vertex', () => {
    const s = build({ ...exact, order: 6 });
    const n = s.width.length;
    expect(at(s, 0)[0]).toBeCloseTo(80, 6);
    expect(at(s, n)[0]).toBeCloseTo(920, 6);
    expect(at(s, 0)[1]).toBeCloseTo(at(s, n)[1], 6);
    const seen = new Set<string>();
    for (let k = 0; k <= n; k++) seen.add(at(s, k).map((v) => Math.round(v * 100)).join());
    expect(seen.size).toBe(n + 1);
    // Apex up: nothing is below the base.
    for (let k = 0; k <= n; k++) expect(at(s, k)[1]).toBeLessThanOrEqual(at(s, 0)[1] + 1e-6);
  });

  it('a hexagon is six arms closed into one loop', () => {
    const s = build({ ...exact, layout: 'hexagon', order: 4 });
    expect(s.width.length).toBe(6 * 3 ** 4);
    expect(at(s, s.width.length)).toEqual(at(s, 0));
    for (const l of lengths(s)) expect(l).toBeCloseTo(840 / 2 ** 5, 6);
  });

  it('repeat arms makes the hexagon six-fold; off lets the arms differ', () => {
    const arms = (repeatArms: boolean) => {
      const s = build({ layout: 'hexagon', rest: 0.3, repeatArms });
      return s.width;
    };
    const w = arms(true);
    const n = w.length / 6;
    for (let k = n; k < w.length; k++) expect(w[k]).toBe(w[k % n]);
    expect(Array.from(arms(false))).not.toEqual(Array.from(w));
  });

  it('rest shortens the line, but only in the three finest levels', () => {
    const s = build({ rest: 0.6, order: 7 });
    expect(s.width.length).toBeLessThan(3 ** 7);
    expect(s.width.length).toBeGreaterThanOrEqual(3 ** 4);
    expect(Math.max(...lengths(s))).toBeLessThanOrEqual(840 / 2 ** 4 + 1e-6);
  });

  it('rest works at the lowest orders', () => {
    for (let order = 1; order <= 3; order++) expect(build({ rest: 0.6, order }).width.length).toBeGreaterThanOrEqual(3);
  });

  it('fold and warp change the vertices and stay inside the margin', () => {
    const plain = build(exact);
    for (const p of [{ fold: 0.5 }, { warp: 150, warpScale: 8 }, { fold: 0.5, warp: 150, layout: 'hexagon' }]) {
      const s = build({ ...exact, ...p });
      expect(Array.from(s.pts)).not.toEqual(Array.from(plain.pts));
      for (const v of s.pts) {
        expect(v).toBeGreaterThanOrEqual(80 - 1e-6);
        expect(v).toBeLessThanOrEqual(920 + 1e-6);
      }
    }
  });

  it('swell 0 draws one width; more swell thickens only rested segments', () => {
    expect(new Set(build({ rest: 0.3, swell: 0 }).width).size).toBe(1);
    const s = build({ rest: 0.3, swell: 1 });
    expect(Math.max(...s.width)).toBeGreaterThan(Math.min(...s.width));
  });

  it('the seed moves colour even when the geometry is exact', () => {
    const a = build(exact, 'one');
    const b = build(exact, 'two');
    expect(Array.from(a.pts)).toEqual(Array.from(b.pts));
    expect(Array.from(a.shade)).not.toEqual(Array.from(b.shade));
  });

  it('colour and warp do not depend on rest', () => {
    expect(build({ rest: 0 }).shade[0]).toBe(build({ rest: 0.5 }).shade[0]);
  });

  it.each(['path', 'radius', 'noise', 'size'])('color by %s draws valid palette colours', (colorBy) => {
    const s = build({ colorBy, cycles: 12 });
    for (const c of s.shade) expect(s.shades[c]).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('a single-colour palette draws only that colour', () => {
    expect(new Set(build({ palette: ['#e8e4da'] }).shades)).toEqual(new Set(['#e8e4da']));
  });

  it.each([0, 0.5, 1])('rounding %s draws only finite coordinates, in every layout', (rounding) => {
    for (const layout of ['triangle', 'hexagon']) {
      const log = draw(build({ layout, rounding, rest: 0.4, order: 4 }));
      expect(JSON.stringify(log.calls)).not.toMatch(/null|NaN/);
    }
  });

  it('the line grows over at most 480 steps', () => {
    for (const layout of ['triangle', 'hexagon']) {
      const s = build({ ...exact, layout, order: 8 });
      expect(piece.steps(s)).toBeLessThanOrEqual(480);
      expect(piece.steps(s)).toBeGreaterThan(300);
    }
  });

  it('Order, Margin and Background start pinned; Warp randomizes', () => {
    expect(piece.schema.warp.randomize).toBeUndefined();
    for (const key of ['order', 'margin', 'background']) expect(piece.schema[key].randomize, key).toBe(false);
  });
});
