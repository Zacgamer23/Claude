import { MAX_PLATES } from '../domain';
import { MinusIcon, PlusIcon } from './Icons';

export function PlateCounter({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  return (
    <div className="counter" role="group" aria-label="Additional plates">
      <button type="button" aria-label="Remove one plate" disabled={value <= 0} onClick={() => onChange(value - 1)}>
        <MinusIcon />
      </button>
      <output aria-live="polite">{value}</output>
      <button
        type="button"
        aria-label="Add one plate"
        disabled={value >= MAX_PLATES}
        onClick={() => onChange(value + 1)}
      >
        <PlusIcon />
      </button>
    </div>
  );
}
