'use client';

import { createContext, useContext } from 'react';
import { Icon } from '@/components/ui/Icon';

/** Pin state of the parameter a Field shows; null where parameters can't be pinned. */
export const PinContext = createContext<{ pinned: boolean; toggle(): void } | null>(null);

/** Toggles whether Randomize may change this parameter. Renders nothing outside a PinContext. */
export function PinButton({ label }: { label: string }) {
  const pin = useContext(PinContext);
  if (!pin) return null;
  return (
    <button
      type="button"
      aria-label={`Pin ${label}`}
      aria-pressed={pin.pinned}
      title={pin.pinned ? 'Pinned: Randomize keeps this value' : 'Pin: keep this value when randomizing'}
      onClick={pin.toggle}
      className={
        'inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-xs text-faint ' +
        'transition-colors duration-150 ease-out hover:bg-fg/5 hover:text-fg ' +
        'aria-pressed:bg-fg/10 aria-pressed:text-fg'
      }
    >
      <Icon name="pin" size={14} />
    </button>
  );
}
