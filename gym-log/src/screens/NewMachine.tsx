import { useLayoutEffect, useRef, useState } from 'react';
import type { Run } from '../App';
import { CloseIcon } from '../components/Icons';
import { PlateCounter } from '../components/PlateCounter';
import { WeightInput } from '../components/WeightInput';
import { createMachine } from '../db';
import { MAX_NAME_LENGTH, MAX_PLATES, parseWeight } from '../domain';
import { requestPersistentStorage } from '../pwa';

export function NewMachineScreen({ run, onClose }: { run: Run; onClose: () => void }) {
  const [name, setName] = useState('');
  const [weight, setWeight] = useState('');
  const [maxPlates, setMaxPlates] = useState(1);
  const [weightError, setWeightError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const weightRef = useRef<HTMLInputElement>(null);

  useLayoutEffect(() => nameRef.current?.focus(), []);

  const save = async () => {
    if (saving || name.trim() === '') return;
    const parsed = weight.trim() === '' ? null : parseWeight(weight);
    if (parsed && !parsed.ok) {
      setWeightError(parsed.message);
      weightRef.current?.focus();
      return;
    }
    setSaving(true);
    const saved = await run(() =>
      createMachine({ name, mainWeightKg: parsed ? parsed.value : null, maxAdditionalPlates: maxPlates }),
    );
    setSaving(false);
    if (saved) {
      requestPersistentStorage();
      onClose();
    }
  };

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <nav className="navbar navbar--modal">
        <h1>New machine</h1>
        <button type="button" className="icon-button" aria-label="Cancel" onClick={onClose}>
          <CloseIcon />
        </button>
      </nav>
      <input
        ref={nameRef}
        className="name-input"
        type="text"
        aria-label="Name"
        placeholder="Machine name"
        autoComplete="off"
        autoCapitalize="words"
        enterKeyHint="done"
        maxLength={MAX_NAME_LENGTH}
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <div className="field">
        <div className="field__label">
          Main weight
          <small>Optional</small>
        </div>
        <WeightInput
          ref={weightRef}
          id="new-weight"
          value={weight}
          invalid={weightError !== null}
          describedBy={weightError ? 'new-weight-error' : undefined}
          onChange={(value) => {
            setWeight(value);
            setWeightError(null);
          }}
        />
      </div>
      {weightError && (
        <p id="new-weight-error" className="error" role="alert">
          {weightError}
        </p>
      )}
      <div className="field">
        <div className="field__label">
          Maximum plates
          <small>You can change this later</small>
        </div>
        <PlateCounter label="Maximum additional plates" value={maxPlates} max={MAX_PLATES} onChange={setMaxPlates} />
      </div>
      <button type="submit" className="button button--wide" disabled={name.trim() === '' || saving}>
        Add
      </button>
    </form>
  );
}
