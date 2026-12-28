import { useState } from 'react';
import type { Run } from '../App';
import { Dialog } from '../components/Dialog';
import { PlateCounter } from '../components/PlateCounter';
import { WeightInput } from '../components/WeightInput';
import { correctRecord, renameMachine } from '../db';
import { MAX_NAME_LENGTH, formatFull, parseWeight, type HistoryRecord, type Machine } from '../domain';

function Actions({ onClose, disabled = false }: { onClose: () => void; disabled?: boolean }) {
  return (
    <div className="dialog__actions">
      <button type="button" className="button button--quiet" onClick={onClose}>
        Cancel
      </button>
      <button type="submit" className="button" disabled={disabled}>
        Save
      </button>
    </div>
  );
}

export function RenameDialog({ machine, run, onClose }: { machine: Machine; run: Run; onClose: () => void }) {
  const [name, setName] = useState(machine.name);
  return (
    <Dialog title="Rename machine" onClose={onClose}>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (name.trim() === '') return;
          void run(() => renameMachine(machine.id, name)).then((done) => {
            if (done) onClose();
          });
        }}
      >
        <input
          className="name-input"
          type="text"
          aria-label="Name"
          data-autofocus
          autoComplete="off"
          autoCapitalize="words"
          enterKeyHint="done"
          maxLength={MAX_NAME_LENGTH}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <Actions onClose={onClose} disabled={name.trim() === ''} />
      </form>
    </Dialog>
  );
}

interface CorrectProps {
  record: HistoryRecord;
  run: Run;
  onClose: () => void;
  onDelete: () => void;
}

export function CorrectEntryDialog({ record, run, onClose, onDelete }: CorrectProps) {
  const [weight, setWeight] = useState(String(record.mainWeightKg));
  const [plates, setPlates] = useState(record.additionalPlateCount);
  const [error, setError] = useState<string | null>(null);

  return (
    <Dialog title="Correct entry" onClose={onClose}>
      <p className="muted">{formatFull(record.timestamp)}</p>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          const parsed = parseWeight(weight);
          if (!parsed.ok) {
            setError(parsed.message);
            return;
          }
          void run(() => correctRecord(record.id, { mainWeightKg: parsed.value, additionalPlateCount: plates })).then(
            (done) => {
              if (done) onClose();
            },
          );
        }}
      >
        <div className="field">
          <div className="field__label">Main weight</div>
          <WeightInput
            id="entry-weight"
            value={weight}
            invalid={error !== null}
            describedBy={error ? 'entry-error' : undefined}
            onChange={(value) => {
              setWeight(value);
              setError(null);
            }}
          />
        </div>
        {error && (
          <p id="entry-error" className="error" role="alert">
            {error}
          </p>
        )}
        <div className="field">
          <div className="field__label">Additional plates</div>
          <PlateCounter value={plates} onChange={setPlates} />
        </div>
        <p className="muted">This fixes the entry itself. Its date stays the same.</p>
        <Actions onClose={onClose} />
      </form>
      <button type="button" className="button button--quiet text-danger dialog__delete" onClick={onDelete}>
        Delete entry
      </button>
    </Dialog>
  );
}
