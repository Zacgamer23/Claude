import { useCallback, useEffect, useRef, useState } from 'react';
import type { Run } from '../App';
import { Confirm } from '../components/Dialog';
import { PencilIcon } from '../components/Icons';
import { NavBar } from '../components/NavBar';
import { Stepper } from '../components/Stepper';
import { WeightInput } from '../components/WeightInput';
import { deleteMachine, deleteRecord, saveConfiguration } from '../db';
import {
  formatConfiguration,
  formatWhen,
  historyOf,
  parseWeight,
  type HistoryRecord,
  type Machine,
} from '../domain';
import type { Router } from '../router';
import { CorrectEntryDialog, MaxPlatesDialog, RenameDialog } from './MachineDialogs';

type OpenDialog =
  | { name: 'rename' | 'max' | 'delete' | 'leave' }
  | { name: 'correct' | 'delete-entry'; record: HistoryRecord };

interface Draft {
  weight: string;
  plates: number;
}

interface Props {
  machine: Machine;
  records: HistoryRecord[];
  run: Run;
  router: Router;
}

export function MachineScreen({ machine, records, run, router }: Props) {
  const history = historyOf(records, machine.id);
  const saved: Draft = {
    weight: machine.mainWeightKg === null ? '' : String(machine.mainWeightKg),
    plates: machine.additionalPlateCount,
  };
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  /** The entry just added, while it can still be undone. */
  const [justSaved, setJustSaved] = useState<string | null>(null);
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const weightRef = useRef<HTMLInputElement>(null);
  const { back, setGuard } = router;

  const { weight, plates } = draft ?? saved;
  const parsed = parseWeight(weight);
  const changed =
    plates !== machine.additionalPlateCount ||
    (parsed.ok ? parsed.value !== machine.mainWeightKg : weight !== saved.weight);

  const close = useCallback(() => setDialog(null), []);

  useEffect(() => {
    setGuard(changed ? () => setDialog({ name: 'leave' }) : null);
    return () => setGuard(null);
  }, [changed, setGuard]);

  const edit = (change: Partial<Draft>) => {
    setDraft({ weight, plates, ...change });
    setError(null);
    setJustSaved(null);
  };

  const discard = () => {
    setDraft(null);
    setError(null);
  };

  const save = async (): Promise<boolean> => {
    if (saving) return false;
    if (!parsed.ok) {
      setError(parsed.message);
      weightRef.current?.focus();
      return false;
    }
    if (!changed) {
      discard();
      return true;
    }
    setSaving(true);
    let addedId: string | null = null;
    const done = await run(async () => {
      const added = await saveConfiguration(machine.id, { mainWeightKg: parsed.value, additionalPlateCount: plates });
      addedId = added?.id ?? null;
    });
    setSaving(false);
    if (done) {
      // Only now, once the new values are on screen, so the old ones never flash.
      setDraft(null);
      setJustSaved(addedId);
      weightRef.current?.blur();
    }
    return done;
  };

  const leave = () => {
    setGuard(null);
    back();
  };

  return (
    <>
      <NavBar onBack={back}>
        <button type="button" className="text-button" onClick={() => setDialog({ name: 'rename' })}>
          Rename
        </button>
      </NavBar>
      <h1 className="title">{machine.name}</h1>

      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <section className="current-weight" aria-label="Main weight">
          <div className="section-label">
            Main weight
            <button type="button" className="text-button" onClick={() => weightRef.current?.focus()}>
              Edit
            </button>
          </div>
          <WeightInput
            ref={weightRef}
            id="weight"
            size="large"
            value={weight}
            invalid={error !== null}
            describedBy={error ? 'weight-error' : undefined}
            onChange={(value) => edit({ weight: value })}
          />
        </section>

        <div className="field field--plates">
          <div className="field__label">
            Additional plates
            <button
              type="button"
              className="text-button max-button"
              aria-label={`Maximum ${machine.maxAdditionalPlates}. Edit maximum additional plates`}
              onClick={() => setDialog({ name: 'max' })}
            >
              Maximum {machine.maxAdditionalPlates}
              <PencilIcon />
            </button>
          </div>
          <Stepper
            label="Additional plates"
            value={plates}
            max={machine.maxAdditionalPlates}
            onChange={(value) => edit({ plates: value })}
          />
        </div>

        {/* One fixed-height row, so nothing below moves when a change begins. */}
        <div className="status">
          {changed ? (
            <>
              <button type="button" className="button button--quiet" onClick={discard}>
                Cancel
              </button>
              <button type="submit" className="button" disabled={saving}>
                Save
              </button>
            </>
          ) : justSaved ? (
            <p role="status">
              Saved
              <button
                type="button"
                className="text-button"
                onClick={() => {
                  setJustSaved(null);
                  void run(() => deleteRecord(justSaved));
                }}
              >
                Undo
              </button>
            </p>
          ) : null}
        </div>
        {error && (
          <p id="weight-error" className="error" role="alert">
            {error}
          </p>
        )}
      </form>

      <section className="history" aria-labelledby="history-title">
        <h2 id="history-title">History</h2>
        {history.length === 0 ? (
          <p className="muted">Each weight you save will be listed here.</p>
        ) : (
          <ol>
            {history.map((record, index) => (
              <li key={record.id}>
                <button
                  type="button"
                  className={index === 0 ? 'entry entry--current' : 'entry'}
                  onClick={() => setDialog({ name: 'correct', record })}
                >
                  <span className="entry__value">{formatConfiguration(record)}</span>
                  <span className="entry__date">
                    {index === 0 && <strong>Current</strong>}
                    <time dateTime={new Date(record.timestamp).toISOString()}>{formatWhen(record.timestamp)}</time>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        )}
      </section>

      <button type="button" className="text-button text-danger delete" onClick={() => setDialog({ name: 'delete' })}>
        Delete machine
      </button>

      {dialog?.name === 'rename' && <RenameDialog machine={machine} run={run} onClose={close} />}
      {dialog?.name === 'max' && (
        <MaxPlatesDialog machine={machine} inUse={Math.max(plates, machine.additionalPlateCount)} run={run} onClose={close} />
      )}
      {dialog?.name === 'correct' && (
        <CorrectEntryDialog
          record={dialog.record}
          maxPlates={machine.maxAdditionalPlates}
          run={run}
          onClose={close}
          onDelete={() => setDialog({ name: 'delete-entry', record: dialog.record })}
        />
      )}
      {dialog?.name === 'delete-entry' && (
        <Confirm
          title="Delete this entry?"
          action="Delete entry"
          destructive
          onClose={close}
          onConfirm={() => {
            close();
            setJustSaved(null);
            void run(() => deleteRecord(dialog.record.id));
          }}
        >
          {describeEntryRemoval(dialog.record, history)}
        </Confirm>
      )}
      {dialog?.name === 'delete' && (
        <Confirm
          title={`Delete ${machine.name}?`}
          action="Delete machine"
          destructive
          onClose={close}
          onConfirm={() => {
            close();
            setGuard(null);
            void run(() => deleteMachine(machine.id)).then((done) => {
              if (done) back();
            });
          }}
        >
          Its weight and whole history will be removed. This can’t be undone.
        </Confirm>
      )}
      {dialog?.name === 'leave' && (
        <Confirm
          title={parsed.ok ? 'Save this change?' : 'Discard this change?'}
          action={parsed.ok ? 'Save' : 'Discard'}
          destructive={!parsed.ok}
          cancel="Keep editing"
          secondary={parsed.ok ? { label: 'Don’t save', onSelect: leave } : undefined}
          onClose={close}
          onConfirm={() => {
            if (!parsed.ok) {
              leave();
              return;
            }
            close();
            void save().then((done) => {
              if (done) leave();
            });
          }}
        >
          {parsed.ok
            ? `${machine.name} is set to ${formatConfiguration({ mainWeightKg: parsed.value, additionalPlateCount: plates })}, but that hasn’t been saved.`
            : 'The weight isn’t complete, so it can’t be saved.'}
        </Confirm>
      )}
    </>
  );
}

function describeEntryRemoval(record: HistoryRecord, history: HistoryRecord[]): string {
  const [latest, previous] = history;
  const removed = `${formatConfiguration(record)}, ${formatWhen(record.timestamp)}.`;
  if (record.id !== latest?.id) return `${removed} The current weight stays the same.`;
  if (!previous) return `${removed} The machine will have no weight until you save a new one.`;
  return `${removed} The current weight goes back to ${formatConfiguration(previous)}.`;
}
