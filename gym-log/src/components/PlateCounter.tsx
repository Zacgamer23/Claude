import { Button } from './Button';
import { MAX_PLATES } from '../domain';
import { MinusIcon, PlusIcon } from './Icons';

export function PlateCounter({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  return (
    <div className="counter" role="group" aria-label="Additional plates">
      <Button aria-label="Remove one plate" feel="less" disabled={value <= 0} onClick={() => onChange(value - 1)}>
        <MinusIcon />
      </Button>
      <output aria-live="polite">
        {/* A new key restarts the bump each time the number changes. */}
        <span key={value}>{value}</span>
      </output>
      <Button aria-label="Add one plate" feel="more" disabled={value >= MAX_PLATES} onClick={() => onChange(value + 1)}>
        <PlusIcon />
      </Button>
    </div>
  );
}
