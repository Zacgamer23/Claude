import { useState } from 'react';
import type { Run } from '../App';
import { Dialog } from '../components/Dialog';
import { PlateCounter } from '../components/PlateCounter';
import { WeightInput } from '../components/WeightInput';
import { correctRecord, renameMachine, setMaxPlates } from '../db';
import {
  MAX_NAME_LENGTH,
  MAX_PLATES,
  formatFull,
  formatPlates,
  parseWeight,
  type HistoryRecord,
  type Machine,
} from '../domain';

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

interface MaxProps {
  machine: Machine;
  /** Plates on the machine now, or in an unsaved change. The maximum can't go below it. */
  inUse: number;
  run: Run;
  onClose: () => void;
}

export function MaxPlatesDialog({ machine, inUse, run, onClose }: MaxProps) {
  const [max, setMax] = useState(machine.maxAdditionalPlates);
  return (
    <Dialog title="Maximum additional plates" onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void run(() => setMaxPlates(machine.id, max)).then((done) => {
            if (done) onClose();
          });
        }}
      >
        <div className="field">
          <div className="field__label">{machine.name}</div>
          <PlateCounter label="Maximum additional plates" value={max} min={inUse} max={MAX_PLATES} onChange={setMax} />
        </div>
        {inUse > 0 && max === inUse && (
          <p className="muted">
            {formatPlates(inUse)} in use. To set a lower maximum, take plates off the machine first.
          </p>
        )}
        <Actions onClose={onClose} />
      </form>
    </Dialog>
  );
}

interface CorrectProps {
  record: HistoryRecord;
  maxPlates: number;
  run: Run;
  onClose: () => void;
  onDelete: () => void;
}

export function CorrectEntryDialog({ record, maxPlates, run, onClose, onDelete }: CorrectProps) {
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
          <PlateCounter
            label="Additional plates"
            value={plates}
            // An old entry may have been made when the maximum was higher.
            max={Math.max(maxPlates, record.additionalPlateCount)}
            onChange={setPlates}
          />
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
