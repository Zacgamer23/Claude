import { MinusIcon, PlusIcon } from './Icons';

interface Props {
  label: string;
  value: number;
  min?: number;
  max: number;
  onChange: (value: number) => void;
  /** Draws one slot per plate the machine can take, filled up to the current count. */
  slots?: boolean;
}

/** More slots than this stop being countable at a glance. */
const MAX_SLOTS = 8;

export function PlateCounter({ label, value, min = 0, max, onChange, slots = false }: Props) {
  return (
    <div className="counter" role="group" aria-label={label}>
      <button type="button" aria-label="Remove one plate" disabled={value <= min} onClick={() => onChange(value - 1)}>
        <MinusIcon />
      </button>
      <div className="counter__value">
        <output aria-live="polite">{value}</output>
        {slots && max > 0 && max <= MAX_SLOTS && (
          <span className="slots" aria-hidden="true">
            {Array.from({ length: max }, (_, i) => (
              <i key={i} className={i < value ? 'is-on' : undefined} />
            ))}
          </span>
        )}
      </div>
      <button type="button" aria-label="Add one plate" disabled={value >= max} onClick={() => onChange(value + 1)}>
        <PlusIcon />
      </button>
    </div>
  );
}
