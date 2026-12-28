import { useEffect, useRef, useState, type PointerEvent } from 'react';
import type { Machine } from '../domain';
import { MachineSummary } from '../screens/Home';
import { GripIcon } from './Icons';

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

function move(ids: readonly string[], from: number, to: number): string[] {
  const next = ids.slice();
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

export function ReorderList({ machines, onReorder }: { machines: Machine[]; onReorder: (ids: string[]) => Promise<boolean> }) {
  const [order, setOrder] = useState(() => machines.map((m) => m.id));
  const [drag, setDrag] = useState<Drag | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const listRef = useRef<HTMLUListElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const frame = useRef(0);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const byId = new Map(machines.map((m) => [m.id, m]));
  const items = order.flatMap((id) => byId.get(id) ?? []);

  const commit = async (from: number, to: number) => {
    if (from === to) return;
    const previous = order;
    const next = move(order, from, to);
    setOrder(next);
    if (!(await onReorder(next))) setOrder(previous);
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
      return { ...d, offset, to };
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
    const rows = Array.from(listRef.current.children, (el) => {
      const rect = el.getBoundingClientRect();
      return { top: rect.top + window.scrollY, height: rect.height };
    });
    gesture.current = { startY: event.clientY + window.scrollY, rows, pointerY: event.clientY };
    setDrag({ id, from, to: from, offset: 0, height: rows[from]?.height ?? 0 });
    frame.current = requestAnimationFrame(autoScroll);
  };

  const finish = (save: boolean) => {
    if (!gesture.current) return;
    gesture.current = null;
    cancelAnimationFrame(frame.current);
    setDrag(null);
    if (save && drag) void commit(drag.from, drag.to);
  };

  const step = (machine: Machine, from: number, to: number) => {
    if (to < 0 || to >= items.length) return;
    void commit(from, to);
    setAnnouncement(`${machine.name}, position ${to + 1} of ${items.length}`);
  };

  const shift = (index: number): number => {
    if (!drag) return 0;
    if (index === drag.from) return drag.offset;
    if (index > drag.from && index <= drag.to) return -drag.height;
    if (index < drag.from && index >= drag.to) return drag.height;
    return 0;
  };

  return (
    <>
      <ul ref={listRef} className={drag ? 'machines machines--dragging' : 'machines'} aria-label="Reorder machines">
        {items.map((machine, index) => (
          <li
            key={machine.id}
            className={drag?.id === machine.id ? 'is-held' : undefined}
            style={drag ? { transform: `translateY(${shift(index)}px)` } : undefined}
          >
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
                  step(machine, index, index + (event.key === 'ArrowUp' ? -1 : 1));
                }}
              >
                <GripIcon />
              </button>
            </div>
          </li>
        ))}
      </ul>
      <p className="visually-hidden" aria-live="assertive">
        {announcement}
      </p>
    </>
  );
}
