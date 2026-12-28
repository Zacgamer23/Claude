import { useState } from 'react';
import { MAX_DAY_LENGTH } from '../domain';
import { PlusIcon } from './Icons';

interface Props {
  days: string[];
  /** Empty when no day is chosen. */
  value: string;
  onChange: (value: string) => void;
}

export function DayPicker({ days, value, onChange }: Props) {
  const [creating, setCreating] = useState(false);
  return (
    <fieldset className="days">
      <legend>
        Day <small>Optional</small>
      </legend>
      <div className="days__options">
        {days.map((day) => {
          const selected = !creating && day === value;
          return (
            <button
              key={day}
              type="button"
              className="option"
              aria-pressed={selected}
              onClick={() => {
                setCreating(false);
                onChange(selected ? '' : day);
              }}
            >
              {day}
            </button>
          );
        })}
        <button
          type="button"
          className="option"
          aria-pressed={creating}
          onClick={() => {
            setCreating(!creating);
            onChange('');
          }}
        >
          <PlusIcon />
          New day
        </button>
      </div>
      {creating && (
        <input
          className="name-input"
          type="text"
          aria-label="Day name"
          placeholder="Day name, such as Legs"
          autoFocus
          autoComplete="off"
          autoCapitalize="sentences"
          enterKeyHint="done"
          maxLength={MAX_DAY_LENGTH}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </fieldset>
  );
}
