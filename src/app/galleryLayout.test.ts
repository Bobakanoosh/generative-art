import { describe, expect, it } from 'vitest';
import { GALLERY_GAP_PX, GROUP_MIN_PX, ROW_MAX, STACK_MAX, galleryArrangement, galleryGroupBox, galleryGroupStyle } from './galleryLayout';

describe('galleryGroupBox (the lg grid in numbers)', () => {
  it.each([
    ['4:5 portrait (flow-ribbons)', 0.8],
    ['1:1 square (murmuration)', 1],
    ['3:2 landscape', 1.5],
  ])('%s: the two follow-ups stack exactly as tall as the primary, at the piece aspect (no letterbox, no crop)', (_n, aspect) => {
    for (const width of [640, 819, 1120]) {
      const b = galleryGroupBox(aspect, width);
      expect(b.primaryWidth + GALLERY_GAP_PX + b.followUpWidth).toBeCloseTo(width);
      expect(b.stackHeight).toBeCloseTo(b.primaryHeight);
      expect(b.followUpHeight).toBeCloseTo(b.followUpWidth / aspect);
    }
  });

  it('the follow-ups are smaller than the primary', () => {
    const b = galleryGroupBox(0.8, 819);
    expect(b.followUpWidth).toBeLessThan(b.primaryWidth / 2);
  });
});

describe('galleryGroupBox with other stacks', () => {
  it.each([1, 2, 3, 4])('a stack of %s is exactly as tall as the primary', (stack) => {
    for (const aspect of [0.8, 1, 1.5]) {
      const b = galleryGroupBox(aspect, 900, stack);
      expect(b.primaryWidth + GALLERY_GAP_PX + b.followUpWidth).toBeCloseTo(900);
      expect(b.stackHeight).toBeCloseTo(b.primaryHeight);
    }
  });
  it('a lone primary fills the group', () => {
    expect(galleryGroupBox(1, 900, 0).primaryWidth).toBe(900);
  });
});

describe('galleryArrangement', () => {
  it('places every follow-up, whatever their number', () => {
    for (let n = 0; n <= 60; n++) {
      const { stack, rows } = galleryArrangement(n);
      expect(stack + rows.reduce((a, b) => a + b, 0)).toBe(n);
    }
  });
  it('keeps up to four beside the primary; more hang two beside it and the rest in rows', () => {
    for (let n = 0; n <= STACK_MAX; n++) expect(galleryArrangement(n)).toEqual({ stack: n, rows: [] });
    expect(galleryArrangement(5)).toEqual({ stack: 2, rows: [3] });
    expect(galleryArrangement(7)).toEqual({ stack: 2, rows: [5] });
    expect(galleryArrangement(8)).toEqual({ stack: 2, rows: [3, 3] });
    expect(galleryArrangement(9)).toEqual({ stack: 2, rows: [4, 3] });
  });
  it('rows hold three to five images and differ by at most one', () => {
    for (let n = STACK_MAX + 1; n <= 60; n++) {
      const { rows } = galleryArrangement(n);
      for (const r of rows) {
        expect(r).toBeGreaterThanOrEqual(3);
        expect(r).toBeLessThanOrEqual(ROW_MAX);
      }
      expect(Math.max(...rows) - Math.min(...rows)).toBeLessThanOrEqual(1);
    }
  });
});

describe('galleryGroupStyle', () => {
  it('sets the column template from the aspect and centres a group sized so the primary fits the viewport', () => {
    const s = galleryGroupStyle(0.8, 2) as Record<string, string | number>;
    expect(s['--a']).toBe(0.8);
    expect(s['--cols']).toBe(`minmax(0,1fr) calc((100% - ${GALLERY_GAP_PX}px * (1 + 0.8)) / 3)`);
    // Floor: a short viewport never shrinks the group below GROUP_MIN_PX.
    expect(s['--group-max']).toMatch(new RegExp(`^max\\(${GROUP_MIN_PX}px, calc\\(`));
  });

  it('a lone primary has one column; a narrow stack frees the caption from its column', () => {
    const style = (n: number) => galleryGroupStyle(1, n) as Record<string, string>;
    expect(style(0)['--cols']).toBe('minmax(0,1fr)');
    expect(style(2)['--caption-cols']).toBe(style(2)['--cols']);
    for (const n of [0, 3, 4]) expect(style(n)['--caption-cols']).toBe('minmax(0,1fr) auto');
    expect(style(9)['--cols']).toBe(style(2)['--cols']);
  });

  it('the CSS group width puts the primary at the available height (1440×900, 4:5)', () => {
    // available height H = 900 - 56 header - 168 chrome = 676; primary = H * a.
    const H = 676;
    const a = 0.8;
    const groupWidth = 1.5 * H * a + GALLERY_GAP_PX * (1 - a / 2);
    expect(galleryGroupBox(a, groupWidth).primaryHeight).toBeCloseTo(H);
  });
});
