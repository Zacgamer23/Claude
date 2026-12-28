import { play } from '../haptics';
import { Button } from '../components/Button';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import type { Run } from '../App';
import { Dialog } from '../components/Dialog';
import { DownIcon, GripIcon, PencilIcon, PlusIcon, UpIcon } from '../components/Icons';
import { MachineSummary } from '../components/MachineSummary';
import { dayNames, groupByDay, matchDay, moveDay, moveRow, removeDay, renameDay, toRows, type DayGroup } from '../days';
import { arrangeMachines } from '../db';
import { MAX_DAY_LENGTH, type Machine } from '../domain';

interface Drag {
  id: string;
  from: number;
  to: number;
  offset: number;
  height: number;
}

interface Gesture {
  startY: number;
  /** Top and height of every row in document coordinates, measured once at the start. */
  rows: { top: number; height: number }[];
  pointerY: number;
}

const EDGE = 90;

export function Organize({ machines, run, onDone }: { machines: Machine[]; run: Run; onDone: () => void }) {
  // Kept here rather than derived, so a new day can stay empty until something is dragged into it.
  const [groups, setGroups] = useState(() => groupByDay(machines));
  const [drag, setDrag] = useState<Drag | null>(null);
  const [announcement, setAnnouncement] = useState('');
  /** The day being named: its position, or 'new'. */
  const [naming, setNaming] = useState<number | 'new' | null>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const frame = useRef(0);
  const slot = drag?.to;
  const lastSlot = useRef(slot);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  // One tick each time the held machine passes another row.
  useEffect(() => {
    if (slot !== undefined && lastSlot.current !== undefined && slot !== lastSlot.current) play('slot');
    lastSlot.current = slot;
  }, [slot]);

  const byId = new Map(machines.map((m) => [m.id, m]));
  const rows = toRows(groups);
  const hasDays = groups.length > 1;

  const apply = async (next: DayGroup[]) => {
    const previous = groups;
    setGroups(next);
    const arrangement = next.flatMap((group) => group.ids.map((id) => ({ id, day: group.name })));
    if (!(await run(() => arrangeMachines(arrangement)))) setGroups(previous);
  };

  const update = () => {
    const g = gesture.current;
    if (!g) return;
    setDrag((d) => {
      const row = d && g.rows[d.from];
      if (!d || !row) return d;
      const offset = g.pointerY + window.scrollY - g.startY;
      const center = row.top + offset + row.height / 2;
      const to = g.rows.filter((r, i) => i !== d.from && r.top + r.height / 2 < center).length;
      // Row 0 is the heading of the machines without a day. Nothing goes above it.
      return { ...d, offset, to: Math.max(1, to) };
    });
  };

  /** Keeps the list moving while a row is held near the top or bottom of the screen. */
  const autoScroll = () => {
    const g = gesture.current;
    if (!g) return;
    const past = Math.min(0, g.pointerY - EDGE) + Math.max(0, g.pointerY - (window.innerHeight - EDGE));
    if (past !== 0) {
      window.scrollBy(0, past / 8);
      update();
    }
    frame.current = requestAnimationFrame(autoScroll);
  };

  const start = (event: PointerEvent<HTMLButtonElement>, id: string, from: number) => {
    if (gesture.current || event.button !== 0 || !listRef.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    play('lift');
    const measured = Array.from(listRef.current.children, (el) => {
      const rect = el.getBoundingClientRect();
      return { top: rect.top + window.scrollY, height: rect.height };
    });
    gesture.current = { startY: event.clientY + window.scrollY, rows: measured, pointerY: event.clientY };
    setDrag({ id, from, to: from, offset: 0, height: measured[from]?.height ?? 0 });
    frame.current = requestAnimationFrame(autoScroll);
  };

  const finish = (save: boolean) => {
    if (!gesture.current) return;
    gesture.current = null;
    cancelAnimationFrame(frame.current);
    setDrag(null);
    if (save) play('drop');
    if (save && drag && drag.from !== drag.to) void apply(moveRow(groups, drag.from, drag.to));
  };

  const step = (machine: Machine, from: number, by: -1 | 1) => {
    const to = from + by;
    if (to < 1 || to >= rows.length) return;
    const next = moveRow(groups, from, to);
    void apply(next);
    const day = next.find((group) => group.ids.includes(machine.id));
    if (day) {
      const place = `position ${day.ids.indexOf(machine.id) + 1} of ${day.ids.length}`;
      setAnnouncement(`${machine.name}, ${hasDays ? `${day.name ?? 'No day'}, ` : ''}${place}`);
    }
  };

  const shift = (index: number): number => {
    if (!drag) return 0;
    if (index === drag.from) return drag.offset;
    if (index > drag.from && index <= drag.to) return -drag.height;
    if (index < drag.from && index >= drag.to) return drag.height;
    return 0;
  };

  let day = -1;
  return (
    <>
      <ul ref={listRef} className={drag ? 'machines machines--dragging' : 'machines'} aria-label="Organize machines">
        {rows.map((row, index) => {
          const style = drag ? { transform: `translateY(${shift(index)}px)` } : undefined;
          if (row.kind === 'day') {
            day += 1;
            const position = day;
            return (
              <li key={`day:${row.name ?? ''}`} style={style} hidden={!hasDays} className="day">
                <h2 className={row.name === null ? 'day__name day__name--none' : 'day__name'}>
                  {row.name ?? 'No day'}
                </h2>
                {row.name !== null && (
                  <span className="day__tools">
                    <Button
                      className="icon-button"
                      aria-label={`Move ${row.name} up`}
                      disabled={position <= 1}
                      onClick={() => void apply(moveDay(groups, position, -1))}
                    >
                      <UpIcon />
                    </Button>
                    <Button
                      className="icon-button"
                      aria-label={`Move ${row.name} down`}
                      disabled={position >= groups.length - 1}
                      onClick={() => void apply(moveDay(groups, position, 1))}
                    >
                      <DownIcon />
                    </Button>
                    <Button className="icon-button" aria-label={`Edit ${row.name}`} onClick={() => setNaming(position)}>
                      <PencilIcon />
                    </Button>
                  </span>
                )}
              </li>
            );
          }
          const machine = byId.get(row.id);
          if (!machine) return null;
          return (
            <li key={machine.id} style={style} className={drag?.id === machine.id ? 'is-held' : undefined}>
              <div className="machine">
                <MachineSummary machine={machine} />
                <button
                  type="button"
                  className="grip"
                  aria-label={`Move ${machine.name}. Use the up and down arrow keys.`}
                  onPointerDown={(event) => start(event, machine.id, index)}
                  onPointerMove={(event) => {
                    if (!gesture.current) return;
                    gesture.current.pointerY = event.clientY;
                    update();
                  }}
                  onPointerUp={() => finish(true)}
                  onPointerCancel={() => finish(false)}
                  onKeyDown={(event) => {
                    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
                    event.preventDefault();
                    step(machine, index, event.key === 'ArrowUp' ? -1 : 1);
                  }}
                >
                  <GripIcon />
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="visually-hidden" aria-live="assertive">
        {announcement}
      </p>

      <footer className="toolbar toolbar--pair">
        <Button className="button button--quiet" onClick={() => setNaming('new')}>
          <PlusIcon />
          New day
        </Button>
        <Button className="button" onClick={onDone}>
          Done
        </Button>
      </footer>

      {naming !== null && (
        <DayDialog
          name={naming === 'new' ? null : (groups[naming]?.name ?? '')}
          onClose={() => setNaming(null)}
          onSave={(name) => {
            setNaming(null);
            if (naming !== 'new') {
              void apply(renameDay(groups, naming, name));
            } else if (!dayNames(groups).includes(matchDay(name, dayNames(groups)))) {
              // Nothing to store yet: a day exists once it has a machine.
              setGroups([...groups, { name: name.trim(), ids: [] }]);
            }
          }}
          onRemove={() => {
            setNaming(null);
            if (naming !== 'new') void apply(removeDay(groups, naming));
          }}
        />
      )}
    </>
  );
}

interface DayDialogProps {
  /** null when creating a day. */
  name: string | null;
  onClose: () => void;
  onSave: (name: string) => void;
  onRemove: () => void;
}

function DayDialog({ name: initial, onClose, onSave, onRemove }: DayDialogProps) {
  const [name, setName] = useState(initial ?? '');
  return (
    <Dialog title={initial === null ? 'New day' : 'Edit day'} onClose={onClose}>
      {initial === null && <p className="muted">Then drag machines below it. A day without machines isn’t kept.</p>}
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (name.trim() !== '') onSave(name);
        }}
      >
        <input
          className="name-input"
          type="text"
          aria-label="Day name"
          placeholder="Such as Legs"
          data-autofocus
          autoComplete="off"
          autoCapitalize="sentences"
          enterKeyHint="done"
          maxLength={MAX_DAY_LENGTH}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <div className="dialog__actions">
          <Button className="button button--quiet" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" className="button" disabled={name.trim() === ''}>
            {initial === null ? 'Create' : 'Save'}
          </Button>
        </div>
      </form>
      {initial !== null && (
        <>
          <Button className="button button--quiet text-danger dialog__delete" onClick={onRemove}>
            Remove day
          </Button>
          <p className="muted dialog__note">Its machines stay in the list.</p>
        </>
      )}
    </Dialog>
  );
}
