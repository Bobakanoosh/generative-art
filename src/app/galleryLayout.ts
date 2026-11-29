import type { CSSProperties } from 'react';

/**
 * Geometry of one gallery group at lg: the primary in a flexible column, its
 * follow-ups stacked in a narrow column beside it, all at the piece's own
 * aspect. Any number of follow-ups: up to STACK_MAX all stand in the stack;
 * with more, two do and the rest hang in full-width rows below.
 *
 * With column/stack gap g, aspect a and n images in the stack, a stack column of
 * F = (W - g(1 + (n - 1)a)) / (n + 1) makes the stack exactly as tall as the
 * primary (nF/a + (n - 1)g = P/a, P = W - g - F) for any aspect: no letterbox,
 * no crop, no ragged bottom edge.
 */

/** Column and stack gap at lg, in px (Tailwind `lg:gap-4`). */
export const GALLERY_GAP_PX = 16;
/**
 * Smallest group width at lg. On a short viewport the height rule alone would
 * shrink a portrait piece to a postage stamp; below this the group scrolls instead.
 */
export const GROUP_MIN_PX = 600;
/** Most follow-ups beside the primary; taller stacks get too narrow to see. */
export const STACK_MAX = 4;
/** Stack size once the rest go in rows below. */
const STACK_WITH_ROWS = 2;
/** Most images in one row below the primary. */
export const ROW_MAX = 5;
/** Vertical room the group leaves around the primary at lg: header, padding, a glimpse of the caption. */
const CHROME_LG = 'var(--header-h) + 168px';

/** How `followUps` images hang: `stack` beside the primary, then `rows` of that many each (as even as possible). */
export function galleryArrangement(followUps: number): { stack: number; rows: number[] } {
  if (followUps <= STACK_MAX) return { stack: followUps, rows: [] };
  const rest = followUps - STACK_WITH_ROWS;
  const count = Math.ceil(rest / ROW_MAX);
  const base = Math.floor(rest / count);
  return {
    stack: STACK_WITH_ROWS,
    rows: Array.from({ length: count }, (_, k) => base + (k < rest % count ? 1 : 0)),
  };
}

/** The lg grid in numbers, for a group `width` px wide with `stack` images beside the primary. */
export function galleryGroupBox(aspect: number, width: number, stack = 2) {
  const g = GALLERY_GAP_PX;
  if (stack === 0) {
    return { primaryWidth: width, primaryHeight: width / aspect, followUpWidth: 0, followUpHeight: 0, stackHeight: 0 };
  }
  const followUpWidth = (width - g * (1 + (stack - 1) * aspect)) / (stack + 1);
  const primaryWidth = width - g - followUpWidth;
  const followUpHeight = followUpWidth / aspect;
  return {
    primaryWidth,
    primaryHeight: primaryWidth / aspect,
    followUpWidth,
    followUpHeight,
    stackHeight: stack * followUpHeight + (stack - 1) * g,
  };
}

/**
 * CSS variables for a group: `--a` (aspect), `--cols` (the lg column template),
 * `--caption-cols` (the caption's: aligned to the images where the stack column
 * is wide enough for it) and `--group-max`, the width at which the primary is as
 * tall as the viewport allows (W = (1 + 1/n)·H·a + g(1 - (n - 1)a/n), or H·a
 * alone), floored at GROUP_MIN_PX.
 */
export function galleryGroupStyle(aspect: number, followUps: number): CSSProperties {
  const g = GALLERY_GAP_PX;
  const n = galleryArrangement(followUps).stack;
  const cols = n === 0 ? 'minmax(0,1fr)' : `minmax(0,1fr) calc((100% - ${g}px * (1 + ${(n - 1) * aspect})) / ${n + 1})`;
  const perHeight = n === 0 ? 1 : 1 + 1 / n;
  const extra = n === 0 ? 0 : g * (1 - ((n - 1) * aspect) / n);
  return {
    '--a': aspect,
    '--cols': cols,
    '--caption-cols': n === 1 || n === 2 ? cols : 'minmax(0,1fr) auto',
    '--group-max': `max(${GROUP_MIN_PX}px, calc((100svh - (${CHROME_LG})) * ${aspect} * ${perHeight} + ${extra}px))`,
  } as CSSProperties;
}
