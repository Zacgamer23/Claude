import type { Ref } from 'react';

interface Props {
  id: string;
  value: string;
  onChange: (value: string) => void;
  label?: string;
  size?: 'large' | 'regular';
  invalid?: boolean;
  describedBy?: string | undefined;
  ref?: Ref<HTMLInputElement>;
}

/** A number that grows with its content, so "kg" always sits right beside it. */
export function WeightInput({
  id,
  value,
  onChange,
  label = 'Main weight',
  size = 'regular',
  invalid = false,
  describedBy,
  ref,
}: Props) {
  return (
    <label className={`weight weight--${size}`} data-length={value.length} htmlFor={id}>
      <span className="weight__field">
        <span className="weight__sizer" aria-hidden="true">
          {value || '–'}
        </span>
        <input
          ref={ref}
          id={id}
          type="text"
          inputMode="decimal"
          enterKeyHint="done"
          autoComplete="off"
          size={1}
          maxLength={6}
          placeholder="–"
          aria-label={`${label} in kg`}
          aria-invalid={invalid}
          aria-describedby={describedBy}
          value={value}
          onChange={(event) => onChange(event.target.value.replace(/[^\d.,]/g, ''))}
          onFocus={(event) => {
            const input = event.currentTarget;
            // After the tap finishes, or iOS clears the selection again.
            requestAnimationFrame(() => input.select());
          }}
        />
      </span>
      <span className="weight__unit">kg</span>
    </label>
  );
}
