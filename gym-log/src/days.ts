import type { Machine } from './domain';

/** One division of the list. The group without a name holds machines not assigned to a day. */
export interface DayGroup {
  name: string | null;
  ids: string[];
}

export type Row = { kind: 'day'; name: string | null } | { kind: 'machine'; id: string };

const same = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'base' }) === 0;

/** The existing spelling if this day already exists, so "pierna" joins "Pierna". */
export function matchDay(name: string, days: readonly string[]): string {
  const trimmed = name.trim();
  return days.find((day) => same(day, trimmed)) ?? trimmed;
}

/** Days follow the order of their first machine. Machines without a day always come first. */
export function groupByDay(machines: readonly Machine[]): DayGroup[] {
  const loose: DayGroup = { name: null, ids: [] };
  const groups = new Map<string, DayGroup>();
  for (const machine of machines) {
    if (machine.day === null) {
      loose.ids.push(machine.id);
      continue;
    }
    const group = groups.get(machine.day) ?? { name: machine.day, ids: [] };
    group.ids.push(machine.id);
    groups.set(machine.day, group);
  }
  return [loose, ...groups.values()];
}

export function dayNames(groups: readonly DayGroup[]): string[] {
  return groups.flatMap((group) => group.name ?? []);
}

export function toRows(groups: readonly DayGroup[]): Row[] {
  return groups.flatMap((group): Row[] => [
    { kind: 'day', name: group.name },
    ...group.ids.map((id): Row => ({ kind: 'machine', id })),
  ]);
}

/** A machine belongs to the closest day above it. */
export function fromRows(rows: readonly Row[]): DayGroup[] {
  const groups: DayGroup[] = [];
  for (const row of rows) {
    if (row.kind === 'day') groups.push({ name: row.name, ids: [] });
    else groups.at(-1)?.ids.push(row.id);
  }
  return groups;
}

export function moveRow(groups: readonly DayGroup[], from: number, to: number): DayGroup[] {
  const rows = toRows(groups);
  rows.splice(to, 0, ...rows.splice(from, 1));
  return fromRows(rows);
}

/** Moves a whole day, with its machines. The unnamed group stays first. */
export function moveDay(groups: readonly DayGroup[], index: number, by: -1 | 1): DayGroup[] {
  const to = index + by;
  if (index < 1 || to < 1 || to >= groups.length) return groups.slice();
  const next = groups.slice();
  next.splice(to, 0, ...next.splice(index, 1));
  return next;
}

/** Renaming a day to one that already exists joins the two. */
export function renameDay(groups: readonly DayGroup[], index: number, newName: string): DayGroup[] {
  const group = groups[index];
  if (!group) return groups.slice();
  const others = groups.filter((_, i) => i !== index);
  const name = matchDay(newName, dayNames(others));
  if (others.some((other) => other.name === name)) {
    return others.map((other) => (other.name === name ? { ...other, ids: [...other.ids, ...group.ids] } : other));
  }
  return groups.map((other, i) => (i === index ? { ...other, name } : other));
}

/** Removes only the division. Its machines stay, without a day. */
export function removeDay(groups: readonly DayGroup[], index: number): DayGroup[] {
  const removed = groups[index]?.ids ?? [];
  return groups
    .filter((_, i) => i !== index)
    .map((group) => (group.name === null ? { ...group, ids: [...group.ids, ...removed] } : group));
}
