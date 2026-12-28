import { MinusIcon, PlusIcon } from './Icons';

interface Props {
  label: string;
  value: number;
  min?: number;
  max: number;
  onChange: (value: number) => void;
}

export function Stepper({ label, value, min = 0, max, onChange }: Props) {
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button type="button" aria-label="Remove one plate" disabled={value <= min} onClick={() => onChange(value - 1)}>
        <MinusIcon />
      </button>
      <output aria-live="polite">{value}</output>
      <button type="button" aria-label="Add one plate" disabled={value >= max} onClick={() => onChange(value + 1)}>
        <PlusIcon />
      </button>
    </div>
  );
}
