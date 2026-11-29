import type { Rng } from '@/lib/art/rng';

export type ParamSpec =
  | { kind: 'number'; default: number; min: number; max: number; step?: number }
  | { kind: 'integer'; default: number; min: number; max: number }
  | { kind: 'boolean'; default: boolean }
  | { kind: 'color'; default: string } // '#rrggbb'
  | { kind: 'palette'; default: string[]; minColors?: number; maxColors?: number; presets?: string[][] }
  | { kind: 'select'; default: string; options: readonly string[] }
  | { kind: 'multiselect'; default: string[]; options: readonly string[]; minSelected?: number };

/** `randomize` defaults to true; `false` starts the param pinned (the viewer can unpin it). */
export type ParamMeta = { label: string; description?: string; group?: string; randomize?: boolean };

export type ParamSchema = Record<string, ParamSpec & ParamMeta>;
export type Params = Record<string, unknown>;

/** The value type of one param spec: `select` narrows to its options when they are literal. */
export type ParamValue<P extends ParamSpec> = P extends { kind: 'number' | 'integer' }
  ? number
  : P extends { kind: 'boolean' }
    ? boolean
    : P extends { kind: 'color' }
      ? string
      : P extends { kind: 'select'; options: readonly (infer O extends string)[] }
        ? O
        : P extends { kind: 'multiselect'; options: readonly (infer O extends string)[] }
          ? O[]
          : P extends { kind: 'palette' }
            ? string[]
            : never;

/**
 * Validated params of a schema, typed per key. A wide `ParamSchema` (any
 * string key) gives plain `Params`, so generic code (runner, registry) is
 * unaffected.
 */
export type ParamsOf<S extends ParamSchema> = string extends keyof S
  ? Params
  : { readonly [K in keyof S]: ParamValue<S[K]> };

/**
 * Declare a piece's schema with its literal types kept, so `ParamsOf<typeof
 * schema>` knows each key's type (and each `select`'s options):
 * `const schema = defineSchema({ ... })`. Returns its argument unchanged.
 */
export function defineSchema<const S extends ParamSchema>(schema: S): S {
  return schema;
}

/** Pointer/keys in logical drawing coordinates. */
export interface InputFrame {
  pointer: { x: number; y: number; down: boolean } | null;
  keys: string[];
}

export interface Generation {
  v: number;
  s: string;
  p: Params;
  n?: number;
}

/**
 * `S` is the piece's state; `P` the params `setup` and `fastForward` receive,
 * usually `ParamsOf<typeof schema>` for a schema made with `defineSchema`.
 */
export interface PieceDefinition<S = unknown, P = Params> {
  slug: string;
  version: number;
  title: string;
  description?: string;
  aspect: number;
  schema: ParamSchema;
  interactive?: boolean;
  accumulates?: boolean;
  loopSteps?: number;
  phases?: { at: number; label: string }[];
  /** Share codes. */
  featured: string[];
  /**
   * Extra share codes that are only snapshot-tested, never shown: use them to
   * pin down params/modes the featured codes don't exercise. tests/snapshots.test.ts
   * hashes featured ∪ snapshotCodes.
   */
  snapshotCodes?: string[];
  /** Excluded from production. */
  local?: boolean;
  /**
   * Optional shortcut for single-image renders (downloads, prints, previews)
   * of pieces whose old drawing fades away completely, e.g. veil trails that
   * reach the background exactly. `keep(params)` is how many final steps
   * still show in the image (undefined: no shortcut for these params);
   * `prime(ctx, params)` paints the canvas as step 0 would, in pixel space.
   * Earlier steps still run (the simulation needs them) with drawing
   * switched off. Must give byte-identical images; see src/lib/render/fastForward.ts.
   */
  fastForward?: {
    keep(params: P): number | undefined;
    prime(ctx: CanvasRenderingContext2D, params: P): void;
  };
  setup(params: P, rng: Rng): S;
  step(ctx: CanvasRenderingContext2D, state: S, i: number, input: InputFrame): void;
  steps(state: S): number;
}

export const EMPTY_INPUT: InputFrame = { pointer: null, keys: [] };
