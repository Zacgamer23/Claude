import { play } from '../haptics';
import { Button } from '../components/Button';
import { useState } from 'react';
import type { Run } from '../App';
import { DayPicker } from '../components/DayPicker';
import { Dialog } from '../components/Dialog';
import { PlateCounter } from '../components/PlateCounter';
import { WeightInput } from '../components/WeightInput';
import { correctRecord, editMachine } from '../db';
import { MAX_NAME_LENGTH, formatFull, parseWeight, type HistoryRecord, type Machine } from '../domain';

function Actions({ onClose, disabled = false }: { onClose: () => void; disabled?: boolean }) {
  return (
    <div className="dialog__actions">
      <Button className="button button--quiet" onClick={onClose}>
        Cancel
      </Button>
      <Button type="submit" className="button" disabled={disabled}>
        Save
      </Button>
    </div>
  );
}

export function EditMachineDialog({
  machine,
  days,
  run,
  onClose,
}: {
  machine: Machine;
  days: string[];
  run: Run;
  onClose: () => void;
}) {
  const [name, setName] = useState(machine.name);
  const [day, setDay] = useState(machine.day ?? '');
  const [resistance, setResistance] = useState(String(machine.startingResistanceKg ?? ''));
  const [error, setError] = useState<string | null>(null);
  return (
    <Dialog title="Edit machine" onClose={onClose}>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (name.trim() === '') return;
          // Optional: left empty, the machine simply has none.
          const parsed = resistance.trim() === '' ? null : parseWeight(resistance);
          if (parsed && !parsed.ok) {
            setError(parsed.message);
            return;
          }
          void run(() => editMachine(machine.id, { name, day, startingResistanceKg: parsed?.value ?? null })).then((done) => {
            if (!done) return;
            play('success');
            onClose();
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
        <DayPicker days={days} value={day} onChange={setDay} />
        <div className="field">
          <div className="field__label">Starting resistance</div>
          <WeightInput
            id="starting-resistance"
            label="Starting resistance"
            value={resistance}
            invalid={error !== null}
            describedBy={error ? 'resistance-error' : 'resistance-note'}
            onChange={(value) => {
              setResistance(value);
              setError(null);
            }}
          />
        </div>
        {error ? (
          <p id="resistance-error" className="error" role="alert">
            {error}
          </p>
        ) : (
          <p id="resistance-note" className="muted">
            Optional. What the machine weighs with nothing added.
          </p>
        )}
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
              if (!done) return;
              play('success');
              onClose();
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
      <Button className="button button--quiet text-danger dialog__delete" onClick={onDelete}>
        Delete entry
      </Button>
    </Dialog>
  );
}
