/**
 * Pinned params: the settings Randomize leaves alone. A viewer preference per
 * piece, remembered across visits; never part of the share code. Only choices
 * that differ from the piece's own (`randomize: false` starts pinned) are kept.
 */
import type { ParamSchema } from './types';
import { browserStorage } from '@/lib/playback/speedPreference';

export type PinOverrides = Readonly<Record<string, boolean>>;

const NONE: PinOverrides = Object.freeze({});
const KEY_PREFIX = 'generative-art:pins:';
export const pinStorageKey = (slug: string) => KEY_PREFIX + slug;

export function pinnedKeys(schema: ParamSchema, overrides: PinOverrides): ReadonlySet<string> {
  const out = new Set<string>();
  for (const [key, spec] of Object.entries(schema)) {
    const chosen = Object.prototype.hasOwnProperty.call(overrides, key) ? overrides[key] : spec.randomize === false;
    if (chosen) out.add(key);
  }
  return out;
}

export function parsePins(raw: string | null): PinOverrides {
  if (raw === null) return NONE;
  try {
    const data: unknown = JSON.parse(raw);
    if (typeof data !== 'object' || data === null || Array.isArray(data)) return NONE;
    return Object.fromEntries(Object.entries(data).filter(([, v]) => typeof v === 'boolean')) as PinOverrides;
  } catch {
    return NONE;
  }
}

export interface PinStore {
  get(slug: string): PinOverrides;
  toggle(slug: string, schema: ParamSchema, key: string): void;
  subscribe(listener: () => void): () => void;
}

/**
 * Storage can be missing or throw; pins then last as long as the page. `get`
 * returns the same object until that piece's pins change (useSyncExternalStore).
 */
export function createPinStore(storage: () => Storage | undefined): PinStore {
  const cache = new Map<string, PinOverrides>();
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((l) => l());

  const get = (slug: string): PinOverrides => {
    let pins = cache.get(slug);
    if (!pins) {
      let raw: string | null = null;
      try {
        raw = storage()?.getItem(pinStorageKey(slug)) ?? null;
      } catch {
        // Unreadable: start from the piece's own pins.
      }
      pins = parsePins(raw);
      cache.set(slug, pins);
    }
    return pins;
  };

  // Another tab changed a piece's pins (key null: all storage was cleared).
  const onStorage = (e: StorageEvent) => {
    if (e.key === null) cache.clear();
    else if (e.key.startsWith(KEY_PREFIX)) cache.delete(e.key.slice(KEY_PREFIX.length));
    else return;
    notify();
  };

  return {
    get,
    toggle(slug, schema, key) {
      const next = { ...get(slug), [key]: !pinnedKeys(schema, get(slug)).has(key) };
      if (next[key] === (schema[key]?.randomize === false)) delete next[key];
      cache.set(slug, next);
      try {
        storage()?.setItem(pinStorageKey(slug), JSON.stringify(next));
      } catch {
        // Not remembered; still applies to this page.
      }
      notify();
    },
    subscribe(listener) {
      if (listeners.size === 0 && typeof window !== 'undefined') window.addEventListener('storage', onStorage);
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && typeof window !== 'undefined') {
          window.removeEventListener('storage', onStorage);
        }
      };
    },
  };
}

export const pinStore = createPinStore(browserStorage);
export const noPins = (): PinOverrides => NONE;
