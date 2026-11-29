// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPinStore, parsePins, pinnedKeys, pinStorageKey } from './pins';
import type { ParamSchema } from './types';

const schema: ParamSchema = {
  a: { kind: 'boolean', default: true, label: 'A' },
  fixed: { kind: 'boolean', default: true, label: 'Fixed', randomize: false },
};
afterEach(() => localStorage.clear());
const store = () => createPinStore(() => localStorage);

describe('pinnedKeys', () => {
  it('starts with the params the piece keeps out of Randomize', () => {
    expect([...pinnedKeys(schema, {})]).toEqual(['fixed']);
  });
  it('overrides win both ways; unknown keys are ignored', () => {
    expect([...pinnedKeys(schema, { a: true, fixed: false, gone: true })]).toEqual(['a']);
  });
});

describe('parsePins', () => {
  it.each([null, '', 'x', 'null', '[]', '3'])('ignores garbage: %s', (raw) => expect(parsePins(raw)).toEqual({}));
  it('keeps only booleans', () => expect(parsePins('{"a":true,"b":1}')).toEqual({ a: true }));
});

describe('pin store', () => {
  it('toggles, remembers per piece, and stores only what differs from the piece', () => {
    const s = store();
    s.toggle('one', schema, 'a');
    s.toggle('one', schema, 'fixed');
    expect(store().get('one')).toEqual({ a: true, fixed: false });
    expect(store().get('two')).toEqual({});
    s.toggle('one', schema, 'a');
    s.toggle('one', schema, 'fixed');
    expect(localStorage.getItem(pinStorageKey('one'))).toBe('{}');
  });
  it('get is stable until a change, which notifies', () => {
    const s = store();
    const listener = vi.fn();
    const off = s.subscribe(listener);
    const before = s.get('one');
    expect(s.get('one')).toBe(before);
    s.toggle('one', schema, 'a');
    expect(s.get('one')).not.toBe(before);
    expect(listener).toHaveBeenCalledTimes(1);
    off();
    s.toggle('one', schema, 'a');
    expect(listener).toHaveBeenCalledTimes(1);
  });
  it('follows another tab', () => {
    const s = store();
    const off = s.subscribe(() => {});
    expect(s.get('one')).toEqual({});
    localStorage.setItem(pinStorageKey('one'), '{"a":true}');
    window.dispatchEvent(new StorageEvent('storage', { key: pinStorageKey('one') }));
    expect(s.get('one')).toEqual({ a: true });
    off();
  });
  it('works for the page when storage is missing or throws', () => {
    const boom = () => { throw new Error('SecurityError'); };
    for (const st of [undefined, { getItem: boom, setItem: boom } as unknown as Storage]) {
      const s = createPinStore(() => st);
      s.toggle('one', schema, 'a');
      expect(s.get('one')).toEqual({ a: true });
    }
  });
});
