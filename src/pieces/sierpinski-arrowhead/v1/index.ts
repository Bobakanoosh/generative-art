/**
 * sierpinski-arrowhead v1 - the Sierpinski arrowhead curve.
 *
 * Every segment is replaced by three half-length segments, turning 60 degrees
 * to one side and back, with the side alternating. One unbroken line traces
 * the triangle gasket. Six of them joined rim to rim make a closed hexagon.
 * The seed decides which branches stop early (Rest), which fold to the wrong
 * side (Fold), how the plane is bent (Warp) and where the colours start. With
 * Rest, Fold and Warp at 0 the vertices are the exact curve's.
 *
 * FROZEN once deployed: changing behaviour here changes every share code.
 */
import { PI, clamp, cos, sin } from '@/lib/art/math';
import { createNoise2D } from '@/lib/art/noise';
import type { Rng } from '@/lib/art/rng';
import { mixHex } from '@/lib/art/color';
import { defineSchema, type ParamsOf, type PieceDefinition } from '@/lib/piece/types';

const ASPECT = 1;
const W = 1000;
const H = W / ASPECT;
const TARGET_STEPS = 480;
const SHADES = 256;
/** Only the finest levels may rest, so the gasket always stays readable. */
const REST_LEVELS = 3;
/** Pieces a corner is cut into when its width changes along the way. */
const TAPER_CUTS = 8;
const SIN60 = Math.sqrt(3) / 2;

const PALETTES: string[][] = [
  ['#f5553e', '#f4a261', '#f2e8cf', '#688a94'],
  ['#17d297', '#2a6f97', '#dcdcdc'],
  ['#f72585', '#7209b7', '#4361ee', '#4cc9f0'],
  ['#e9c46a', '#e76f51', '#264653'],
  ['#e8e4da'],
];

const schema = defineSchema({
  layout: {
    kind: 'select', default: 'triangle', options: ['triangle', 'hexagon'],
    label: 'Layout', description: 'One arrowhead, or six joined into a closed loop.', group: 'Curve',
  },
  order: {
    kind: 'integer', default: 7, min: 1, max: 8,
    label: 'Order', description: 'Times each segment is subdivided.', group: 'Curve', randomize: false,
  },
  rounding: {
    kind: 'number', default: 1, min: 0, max: 1, step: 0.05,
    label: 'Rounding', description: '0 keeps sharp corners; 1 turns the line into one smooth curve.', group: 'Curve',
  },
  rest: {
    kind: 'number', default: 0.12, min: 0, max: 0.6, step: 0.01,
    label: 'Rest', description: 'Chance that a branch stops subdividing early.', group: 'Variation',
  },
  fold: {
    kind: 'number', default: 0, min: 0, max: 0.5, step: 0.01,
    label: 'Fold', description: 'Chance that a branch folds to the wrong side.', group: 'Variation',
  },
  warp: {
    kind: 'number', default: 0, min: 0, max: 150, step: 1,
    label: 'Warp', description: 'How far noise bends the plane.', group: 'Variation',
  },
  warpScale: {
    kind: 'number', default: 2, min: 0.5, max: 8, step: 0.1,
    label: 'Warp scale', group: 'Variation',
  },
  repeatArms: {
    kind: 'boolean', default: true,
    label: 'Repeat arms', description: 'Hexagon: all six arms share the same rests and folds.', group: 'Variation',
  },
  weight: {
    kind: 'number', default: 0.5, min: 0.1, max: 1, step: 0.05,
    label: 'Weight', description: 'Line width relative to the shortest segment.', group: 'Style',
  },
  swell: {
    kind: 'number', default: 0.5, min: 0, max: 1, step: 0.05,
    label: 'Swell', description: 'How much thicker longer segments are drawn.', group: 'Style',
  },
  margin: {
    kind: 'integer', default: 80, min: 20, max: 250,
    label: 'Margin', group: 'Style', randomize: false,
  },
  colorBy: {
    kind: 'select', default: 'path', options: ['path', 'radius', 'noise', 'size'],
    label: 'Color by', description: 'Along the line, from the centre out, by noise, or by segment size.', group: 'Color',
  },
  cycles: {
    kind: 'number', default: 1, min: 0.5, max: 12, step: 0.5,
    label: 'Color cycles', group: 'Color',
  },
  palette: {
    kind: 'palette', default: PALETTES[0], minColors: 1, maxColors: 8, presets: PALETTES,
    label: 'Palette', group: 'Color',
  },
  background: { kind: 'color', default: '#141216', label: 'Background', group: 'Color', randomize: false },
});
type P = ParamsOf<typeof schema>;

interface State {
  /** Vertices, x y interleaved: segment k joins vertex k and k + 1. */
  pts: Float64Array;
  width: Float64Array;
  shade: Uint8Array;
  shades: string[];
  rounding: number;
  closed: boolean;
  perStep: number;
  steps: number;
  background: string;
}

interface Arm { xy: number[]; depth: number[] }

/** The curve from (0, 0) to (1, 0), its triangle on the +y side. The end point is left out. */
function growArm(order: number, rest: number, fold: number, rng: Rng): Arm {
  const xy: number[] = [];
  const depth: number[] = [];
  const minRest = Math.max(1, order - REST_LEVELS);
  const grow = (ax: number, ay: number, bx: number, by: number, side: number, d: number): void => {
    if (d === order || (d >= minRest && rest > 0 && rng.bool(rest))) {
      xy.push(ax, ay);
      depth.push(d);
      return;
    }
    const s = d > 0 && fold > 0 && rng.bool(fold) ? -side : side;
    const hx = (bx - ax) / 2;
    const hy = (by - ay) / 2;
    const px = ax + hx * 0.5 - hy * SIN60 * s;
    const py = ay + hy * 0.5 + hx * SIN60 * s;
    const qx = px + hx;
    const qy = py + hy;
    grow(ax, ay, px, py, -s, d + 1);
    grow(px, py, qx, qy, s, d + 1);
    grow(qx, qy, bx, by, -s, d + 1);
  };
  grow(0, 0, 1, 0, 1, 0);
  return { xy, depth };
}

function setup(params: P, rng: Rng): State {
  // Fixed draws first, so colour and warp don't shift with Rest and Fold.
  const phase = rng.next();
  const warpX = createNoise2D(rng);
  const warpY = createNoise2D(rng);
  const tint = createNoise2D(rng);

  const closed = params.layout === 'hexagon';
  const arms = closed ? 6 : 1;
  const xs: number[] = [];
  const ys: number[] = [];
  const depths: number[] = [];
  const corner = (c: number): [number, number] => [cos((c * PI) / 3), sin((c * PI) / 3)];
  let arm: Arm | null = null;
  for (let k = 0; k < arms; k++) {
    if (arm === null || !params.repeatArms) arm = growArm(params.order, params.rest, params.fold, rng);
    // Hexagon: rim corner k to k + 1, apex at the centre. Triangle: apex up (y points down).
    const [ox, oy] = closed ? corner(k) : [0, 0];
    const [ex, ey] = closed ? corner((k + 1) % 6) : [1, 0];
    const ux = ex - ox;
    const uy = ey - oy;
    const flip = closed ? 1 : -1;
    for (let j = 0; j < arm.depth.length; j++) {
      const x = arm.xy[j * 2];
      const y = arm.xy[j * 2 + 1] * flip;
      xs.push(ox + x * ux - y * uy);
      ys.push(oy + x * uy + y * ux);
      depths.push(arm.depth[j]);
    }
  }
  xs.push(closed ? xs[0] : 1);
  ys.push(closed ? ys[0] : 0);

  // Scale and centre to the frame, warp, then fit again so nothing is cut off.
  const fit = (): number => {
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    for (let j = 0; j < xs.length; j++) {
      x0 = Math.min(x0, xs[j]);
      x1 = Math.max(x1, xs[j]);
      y0 = Math.min(y0, ys[j]);
      y1 = Math.max(y1, ys[j]);
    }
    const k = Math.min((W - 2 * params.margin) / (x1 - x0), (H - 2 * params.margin) / (y1 - y0));
    for (let j = 0; j < xs.length; j++) {
      xs[j] = W / 2 + (xs[j] - (x0 + x1) / 2) * k;
      ys[j] = H / 2 + (ys[j] - (y0 + y1) / 2) * k;
    }
    return k;
  };
  let scale = fit();
  if (params.warp > 0) {
    const f = params.warpScale / W;
    for (let j = 0; j < xs.length; j++) {
      const dx = warpX(xs[j] * f, ys[j] * f) * params.warp;
      const dy = warpY(xs[j] * f, ys[j] * f) * params.warp;
      xs[j] += dx;
      ys[j] += dy;
    }
    scale *= fit();
  }

  const n = depths.length;
  const pts = new Float64Array((n + 1) * 2);
  for (let j = 0; j <= n; j++) {
    pts[j * 2] = xs[j];
    pts[j * 2 + 1] = ys[j];
  }

  const unit = scale / (1 << params.order);
  const width = new Float64Array(n);
  const shade = new Uint8Array(n);
  for (let j = 0; j < n; j++) {
    const longer = (1 << (params.order - depths[j])) - 1;
    width[j] = unit * params.weight * (1 + longer * params.swell);
    const mx = (xs[j] + xs[j + 1]) / 2;
    const my = (ys[j] + ys[j + 1]) / 2;
    let t: number;
    if (params.colorBy === 'path') t = j / n;
    else if (params.colorBy === 'radius') t = Math.sqrt((mx - W / 2) * (mx - W / 2) + (my - H / 2) * (my - H / 2)) / (W / 2);
    else if (params.colorBy === 'noise') t = (tint(mx * 0.002, my * 0.002) + 1) / 2;
    else t = depths[j] / (params.order + 1);
    const c = phase + t * params.cycles;
    shade[j] = clamp(Math.floor((c - Math.floor(c)) * SHADES), 0, SHADES - 1);
  }

  // The palette as a loop, so whole cycles have no seam.
  const shades: string[] = [];
  for (let k = 0; k < SHADES; k++) {
    const p = (k / SHADES) * params.palette.length;
    const a = Math.floor(p);
    shades.push(mixHex(params.palette[a], params.palette[(a + 1) % params.palette.length], p - a));
  }

  const perStep = Math.max(1, Math.ceil(n / TARGET_STEPS));
  return {
    pts, width, shade, shades,
    rounding: params.rounding,
    closed,
    perStep,
    steps: Math.ceil(n / perStep),
    background: params.background,
  };
}

/** Piece k runs from segment k's midpoint, around the shared vertex, to the next midpoint. */
function step(ctx: CanvasRenderingContext2D, s: State, i: number): void {
  const { pts } = s;
  const n = s.width.length;
  if (i === 0) {
    ctx.fillStyle = s.background;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const end = Math.min(n, (i + 1) * s.perStep);
  for (let k = i * s.perStep; k < end; k++) {
    const x0 = pts[k * 2];
    const y0 = pts[k * 2 + 1];
    const vx = pts[k * 2 + 2];
    const vy = pts[k * 2 + 3];
    const ax = (x0 + vx) / 2;
    const ay = (y0 + vy) / 2;
    const m = (k + 1) % n;
    const tail = k === n - 1 && !s.closed;
    const bx = tail ? vx : (vx + pts[m * 2 + 2]) / 2;
    const by = tail ? vy : (vy + pts[m * 2 + 3]) / 2;
    const w0 = s.width[k];
    const w1 = tail ? w0 : s.width[m];
    const r = s.rounding;
    ctx.strokeStyle = s.shades[s.shade[k]];
    ctx.lineWidth = w0;
    ctx.beginPath();
    // An open curve's two end half-segments have no neighbour to round into.
    if (k === 0 && !s.closed) {
      ctx.moveTo(x0, y0);
      ctx.lineTo(ax, ay);
    } else {
      ctx.moveTo(ax, ay);
    }
    if (tail) {
      ctx.lineTo(vx, vy);
      ctx.stroke();
      continue;
    }
    const px = vx + (ax - vx) * r;
    const py = vy + (ay - vy) * r;
    const qx = vx + (bx - vx) * r;
    const qy = vy + (by - vy) * r;
    if (w0 === w1) {
      ctx.lineTo(px, py);
      ctx.quadraticCurveTo(vx, vy, qx, qy);
      ctx.lineTo(bx, by);
      ctx.stroke();
      continue;
    }
    if (k === 0 && !s.closed) ctx.stroke();
    // Taper: short straight cuts through the straight run, the corner and the run out.
    const cut = (x: number, y: number, t: number): void => {
      ctx.lineWidth = w0 + (w1 - w0) * t;
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(x, y);
      ctx.stroke();
      lx = x;
      ly = y;
    };
    let lx = ax;
    let ly = ay;
    const run = (1 - r) / 2;
    for (let c = 1; c <= TAPER_CUTS; c++) {
      const t = c / TAPER_CUTS;
      if (run > 0) cut(ax + (px - ax) * t, ay + (py - ay) * t, t * run);
    }
    for (let c = 1; c <= TAPER_CUTS; c++) {
      const t = c / TAPER_CUTS;
      const u = 1 - t;
      if (r > 0) cut(u * u * px + 2 * u * t * vx + t * t * qx, u * u * py + 2 * u * t * vy + t * t * qy, run + t * r);
    }
    for (let c = 1; c <= TAPER_CUTS; c++) {
      const t = c / TAPER_CUTS;
      if (run > 0) cut(qx + (bx - qx) * t, qy + (by - qy) * t, run + r + t * run);
    }
  }
}

const piece: PieceDefinition<State, P> = {
  slug: 'sierpinski-arrowhead',
  version: 1,
  title: 'Sierpinski Arrowhead',
  description: 'One unbroken line folding into a triangle of triangles.',
  aspect: ASPECT,
  schema,
  featured: [
    // Artist's pick (main preview): warped hexagon, thin order-4 line, swelling, 12 colour cycles, seed e7f3demw4b.
    'eyJ2IjoxLCJzIjoiZTdmM2RlbXc0YiIsInAiOnsibGF5b3V0IjoiaGV4YWdvbiIsIm9yZGVyIjo0LCJyb3VuZGluZyI6MC45LCJyZXN0IjowLCJmb2xkIjowLjA2LCJ3YXJwIjoxNTAsIndhcnBTY2FsZSI6MS40LCJyZXBlYXRBcm1zIjpmYWxzZSwid2VpZ2h0IjowLjIsInN3ZWxsIjoxLCJtYXJnaW4iOjIwLCJjb2xvckJ5IjoicGF0aCIsImN5Y2xlcyI6MTIsInBhbGV0dGUiOlsiI2Y1NTUzZSIsIiNmNGEyNjEiLCIjZjJlOGNmIiwiIzY4OGE5NCJdLCJiYWNrZ3JvdW5kIjoiIzE0MTIxNiJ9fQ',
    // Artist's pick: six-fold folds, coloured by size, seed 5idwelelum.
    'eyJ2IjoxLCJzIjoiNWlkd2VsZWx1bSIsInAiOnsibGF5b3V0IjoiaGV4YWdvbiIsIm9yZGVyIjo3LCJyb3VuZGluZyI6MC41LCJyZXN0IjowLjI1LCJmb2xkIjowLjI1LCJ3YXJwIjowLCJ3YXJwU2NhbGUiOjUuOSwicmVwZWF0QXJtcyI6dHJ1ZSwid2VpZ2h0IjowLjYsInN3ZWxsIjowLjI1LCJtYXJnaW4iOjgwLCJjb2xvckJ5Ijoic2l6ZSIsImN5Y2xlcyI6NC41LCJwYWxldHRlIjpbIiNmNTU1M2UiLCIjZjRhMjYxIiwiI2YyZThjZiIsIiM2ODhhOTQiXSwiYmFja2dyb3VuZCI6IiMxNDEyMTYifX0',
    // Artist's pick: heavy folds in magenta, violet and cyan rings, seed aoquym4qs3.
    'eyJ2IjoxLCJzIjoiYW9xdXltNHFzMyIsInAiOnsibGF5b3V0IjoiaGV4YWdvbiIsIm9yZGVyIjo3LCJyb3VuZGluZyI6MC41LCJyZXN0IjowLjQyLCJmb2xkIjowLjQ4LCJ3YXJwIjowLCJ3YXJwU2NhbGUiOjMsInJlcGVhdEFybXMiOnRydWUsIndlaWdodCI6MC45LCJzd2VsbCI6MC41LCJtYXJnaW4iOjgwLCJjb2xvckJ5IjoicmFkaXVzIiwiY3ljbGVzIjo5LjUsInBhbGV0dGUiOlsiI2Y3MjU4NSIsIiM3MjA5YjciLCIjNDM2MWVlIiwiIzRjYzlmMCJdLCJiYWNrZ3JvdW5kIjoiIzE0MTIxNiJ9fQ',
    // Artist's pick: light folds in mint, blue and grey along the line, seed tqbnma6ipm.
    'eyJ2IjoxLCJzIjoidHFibm1hNmlwbSIsInAiOnsibGF5b3V0IjoiaGV4YWdvbiIsIm9yZGVyIjo3LCJyb3VuZGluZyI6MC44NTAwMDAwMDAwMDAwMDAxLCJyZXN0IjowLjE1LCJmb2xkIjowLjA5LCJ3YXJwIjowLCJ3YXJwU2NhbGUiOjQsInJlcGVhdEFybXMiOnRydWUsIndlaWdodCI6MC41NSwic3dlbGwiOjAuOCwibWFyZ2luIjo4MCwiY29sb3JCeSI6InBhdGgiLCJjeWNsZXMiOjEyLCJwYWxldHRlIjpbIiMxN2QyOTciLCIjMmE2Zjk3IiwiI2RjZGNkYyJdLCJiYWNrZ3JvdW5kIjoiIzE0MTIxNiJ9fQ',
  ],
  snapshotCodes: [
    // The exact curve, sharp corners, one colour.
    'eyJ2IjoxLCJzIjoiZXhhY3QiLCJwIjp7ImxheW91dCI6InRyaWFuZ2xlIiwib3JkZXIiOjYsInJvdW5kaW5nIjowLCJyZXN0IjowLCJmb2xkIjowLCJ3YXJwIjowLCJ3YXJwU2NhbGUiOjIsInJlcGVhdEFybXMiOnRydWUsIndlaWdodCI6MC4zNSwic3dlbGwiOjAuNSwibWFyZ2luIjo4MCwiY29sb3JCeSI6InBhdGgiLCJjeWNsZXMiOjEsInBhbGV0dGUiOlsiI2U4ZTRkYSJdLCJiYWNrZ3JvdW5kIjoiIzE0MTIxNiJ9fQ',
    // Warped hexagon, independent arms, noise colour, partly rounded.
    'eyJ2IjoxLCJzIjoid2FycCIsInAiOnsibGF5b3V0IjoiaGV4YWdvbiIsIm9yZGVyIjo1LCJyb3VuZGluZyI6MC41LCJyZXN0IjowLjI1LCJmb2xkIjowLCJ3YXJwIjo5MCwid2FycFNjYWxlIjoyLCJyZXBlYXRBcm1zIjpmYWxzZSwid2VpZ2h0IjowLjUsInN3ZWxsIjowLjUsIm1hcmdpbiI6ODAsImNvbG9yQnkiOiJub2lzZSIsImN5Y2xlcyI6MiwicGFsZXR0ZSI6WyIjZjU1NTNlIiwiI2Y0YTI2MSIsIiNmMmU4Y2YiLCIjNjg4YTk0Il0sImJhY2tncm91bmQiOiIjMTQxMjE2In19',
    // Mid-build stop step n=100.
    'eyJ2IjoxLCJzIjoic25hcG1pZCIsInAiOnsibGF5b3V0IjoidHJpYW5nbGUiLCJvcmRlciI6Nywicm91bmRpbmciOjEsInJlc3QiOjAuMTIsImZvbGQiOjAsIndhcnAiOjAsIndhcnBTY2FsZSI6MiwicmVwZWF0QXJtcyI6dHJ1ZSwid2VpZ2h0IjowLjUsInN3ZWxsIjowLjUsIm1hcmdpbiI6ODAsImNvbG9yQnkiOiJwYXRoIiwiY3ljbGVzIjoxLCJwYWxldHRlIjpbIiNmNTU1M2UiLCIjZjRhMjYxIiwiI2YyZThjZiIsIiM2ODhhOTQiXSwiYmFja2dyb3VuZCI6IiMxNDEyMTYifSwibiI6MTAwfQ',
  ],
  local: true,
  accumulates: true,
  setup,
  step: (ctx, state, i) => step(ctx, state, i),
  steps: (state) => state.steps,
};

export default piece;
