import { describe, expect, it } from 'vitest';
import { groupByDay, moveDay, moveRow, removeDay, renameDay, type DayGroup } from '../src/days';
import type { Machine } from '../src/domain';

const machine = (id: string, day: string | null): Machine => ({
  id, name: id, day, startingResistanceKg: null, mainWeightKg: null, additionalPlateCount: 0, createdAt: 0, updatedAt: 0, displayOrder: 0,
});
const groups: DayGroup[] = [
  { name: null, ids: ['x'] },
  { name: 'Pierna', ids: ['a', 'b'] },
  { name: 'Pecho', ids: ['c'] },
];

describe('days', () => {
  it('groups by first appearance, with undivided machines first', () => {
    const list = [machine('a', 'Pierna'), machine('c', 'Pecho'), machine('x', null), machine('b', 'Pierna')];
    expect(groupByDay(list)).toEqual(groups);
    expect(groupByDay([])).toEqual([{ name: null, ids: [] }]);
  });

  it('gives a moved machine the day above it', () => {
    // Rows: No day, x, Pierna, a, b, Pecho, c
    expect(moveRow(groups, 3, 5)).toEqual([groups[0], { name: 'Pierna', ids: ['b'] }, { name: 'Pecho', ids: ['a', 'c'] }]);
    expect(moveRow(groups, 6, 1)[0]).toEqual({ name: null, ids: ['c', 'x'] });
  });

  it('moves whole days, never above the undivided machines', () => {
    expect(moveDay(groups, 2, -1).map((g) => g.name)).toEqual([null, 'Pecho', 'Pierna']);
    expect(moveDay(groups, 1, -1)).toEqual(groups);
    expect(moveDay(groups, 2, 1)).toEqual(groups);
  });

  it('renames, and joins when the name is taken', () => {
    expect(renameDay(groups, 1, 'pierna')[1]).toEqual({ name: 'pierna', ids: ['a', 'b'] });
    expect(renameDay(groups, 1, ' PECHO ')).toEqual([groups[0], { name: 'Pecho', ids: ['c', 'a', 'b'] }]);
  });

  it('keeps the machines of a removed day', () => {
    expect(removeDay(groups, 1)).toEqual([{ name: null, ids: ['x', 'a', 'b'] }, groups[2]]);
  });
});
