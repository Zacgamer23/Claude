import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import * as db from '../src/db';
import { historyOf, type Configuration, type Machine } from '../src/domain';

const at = (mainWeightKg: number, additionalPlateCount = 0): Configuration => ({ mainWeightKg, additionalPlateCount });
async function add(name: string, mainWeightKg: number | null = null, now = 1000) {
  const machine = await db.createMachine(name, '', now);
  if (mainWeightKg !== null) await db.saveConfiguration(machine.id, at(mainWeightKg), now);
  return machine;
}

async function read(id: string) {
  const { machines, records } = await db.loadAll();
  const machine = machines.find((m) => m.id === id);
  if (!machine) throw new Error('missing machine');
  return { machine, history: historyOf(records, id) };
}

beforeEach(async () => {
  await db.closeDatabase();
  globalThis.indexedDB = new IDBFactory();
});

describe('machines', () => {
  it('needs only a name, and starts with no weight, plates or history', async () => {
    const { id } = await add('  Chest Press ');
    const { machine, history } = await read(id);
    expect(machine).toMatchObject({ name: 'Chest Press', mainWeightKg: null, additionalPlateCount: 0 });
    expect(history).toEqual([]);
  });

  it('rejects an invalid name without writing anything', async () => {
    await expect(add('   ')).rejects.toThrow();
    await expect(add('x'.repeat(61))).rejects.toThrow();
    expect((await db.loadAll()).machines).toEqual([]);
  });

  it('sets the first weight and plates together, as one record', async () => {
    const { id } = await add('Biceps Curl');
    await db.saveConfiguration(id, at(27, 3));
    const { machine, history } = await read(id);
    expect(machine).toMatchObject({ mainWeightKg: 27, additionalPlateCount: 3 });
    expect(history).toHaveLength(1);
  });

  it('renames without touching history or the date', async () => {
    const { id } = await add('Bicep', 20);
    const before = await read(id);
    await db.editMachine(id, { name: 'Biceps Curl', day: '', startingResistanceKg: null });
    const after = await read(id);
    expect(after.machine).toEqual({ ...before.machine, name: 'Biceps Curl' });
    expect(after.history).toEqual(before.history);
  });

  it('deletes only its own history', async () => {
    const a = await add('A', 10);
    const b = await add('B', 20);
    await db.deleteMachine(a.id);
    const { machines, records } = await db.loadAll();
    expect(machines.map((m) => m.id)).toEqual([b.id]);
    expect(records.map((r) => r.machineId)).toEqual([b.id]);
  });

  it('reorders, and adds new machines at the end', async () => {
    const [a, b, c] = [await add('A'), await add('B'), await add('C')];
    await db.arrangeMachines([c, a, b]);
    await add('D');
    expect((await db.loadAll()).machines.map((m) => m.name)).toEqual(['C', 'A', 'B', 'D']);
  });
});

describe('days', () => {
  it('joins an existing day whatever the capitals, accents or spaces', async () => {
    await db.createMachine('Press', 'Tríceps');
    const { day } = await db.createMachine('Fondos', ' triceps ');
    expect(day).toBe('Tríceps');
    expect((await db.createMachine('Curl')).day).toBeNull();
  });

  it('moves a machine to another day without touching its weight or history', async () => {
    const { id } = await add('Press', 45);
    const before = await read(id);
    await db.editMachine(id, { name: 'Press', day: 'Pecho', startingResistanceKg: null });
    const after = await read(id);
    expect(after).toEqual({ ...before, machine: { ...before.machine, day: 'Pecho' } });
  });

  it('sets, changes and clears the starting resistance without touching weight or history', async () => {
    const { id } = await add('Press', 45);
    const before = await read(id);
    expect(before.machine?.startingResistanceKg).toBeNull();
    for (const startingResistanceKg of [12.5, 20, 0, null]) {
      await db.editMachine(id, { name: 'Press', day: '', startingResistanceKg });
      expect(await read(id)).toEqual({ ...before, machine: { ...before.machine, startingResistanceKg } });
    }
    await expect(db.editMachine(id, { name: 'Press', day: '', startingResistanceKg: -1 })).rejects.toThrow();
  });

  it('keeps the starting resistance when the weight changes or entries are deleted', async () => {
    const { id } = await add('Press');
    await db.editMachine(id, { name: 'Press', day: '', startingResistanceKg: 20 });
    const record = await db.saveConfiguration(id, { mainWeightKg: 50, additionalPlateCount: 1 });
    expect((await read(id)).machine).toMatchObject({ mainWeightKg: 50, startingResistanceKg: 20 });
    if (record) await db.deleteRecord(record.id);
    await db.arrangeMachines([{ id, day: 'Pecho' }]);
    expect((await read(id)).machine).toMatchObject({ mainWeightKg: null, startingResistanceKg: 20 });
  });

  it('rejects a name that is too long', async () => {
    await expect(db.createMachine('Press', 'x'.repeat(41))).rejects.toThrow();
    const { id } = await add('A');
    await expect(db.arrangeMachines([{ id, day: 'x'.repeat(41) }])).rejects.toThrow();
  });
});

describe('changing the configuration', () => {
  it('adds one record per save and leaves earlier ones untouched', async () => {
    const { id } = await add('Biceps Curl', 20);
    await db.saveConfiguration(id, at(22, 1), 2000);
    await db.saveConfiguration(id, at(27.5, 1), 3000);
    const { machine, history } = await read(id);
    expect(history.map((r) => [r.mainWeightKg, r.additionalPlateCount, r.timestamp])).toEqual([
      [27.5, 1, 3000],
      [22, 1, 2000],
      [20, 0, 1000],
    ]);
    expect(machine).toMatchObject({ mainWeightKg: 27.5, additionalPlateCount: 1, updatedAt: 3000 });
  });

  it('stores only the documented fields', async () => {
    const { id } = await add('A', 20);
    await db.saveConfiguration(id, at(20, 1));
    const { machine, history } = await read(id);
    expect(Object.keys(history[0] ?? {}).sort()).toEqual(['additionalPlateCount', 'id', 'machineId', 'mainWeightKg', 'timestamp']);
    expect(Object.keys(machine).sort()).toEqual([
      'additionalPlateCount', 'createdAt', 'day', 'displayOrder', 'id', 'mainWeightKg', 'name', 'startingResistanceKg', 'updatedAt',
    ]);
  });

  it('does nothing when the values are the same', async () => {
    const { id } = await add('A', 20);
    expect(await db.saveConfiguration(id, at(20))).toBeNull();
    expect((await read(id)).history).toHaveLength(1);
  });

  it('keeps the newest entry on top if the clock goes backwards', async () => {
    const { id } = await add('A', 20, 5000);
    await db.saveConfiguration(id, at(25), 1000);
    expect((await read(id)).history.map((r) => r.mainWeightKg)).toEqual([25, 20]);
  });

  it.each([at(20, 21), at(20, -1), at(20, 0.5), at(-1), at(1000), at(Number.NaN)])('rejects %j', async (bad) => {
    const { id } = await add('A', 20);
    await expect(db.saveConfiguration(id, bad)).rejects.toThrow();
    expect((await read(id)).history).toHaveLength(1);
  });
});

describe('correcting mistakes', () => {
  async function withHistory() {
    const { id } = await add('A', 20, 1000);
    await db.saveConfiguration(id, at(22, 1), 2000);
    await db.saveConfiguration(id, at(72, 1), 3000);
    return { id, history: (await read(id)).history };
  }

  it('fixes the current entry in place', async () => {
    const { id, history } = await withHistory();
    await db.correctRecord(history[0]!.id, at(27, 1));
    const after = await read(id);
    expect(after.history.map((r) => r.mainWeightKg)).toEqual([27, 22, 20]);
    expect(after.history[0]?.timestamp).toBe(3000);
    expect(after.machine).toMatchObject({ mainWeightKg: 27, updatedAt: 3000 });
  });

  it('fixes an old entry without changing the current weight', async () => {
    const { id, history } = await withHistory();
    const before = (await read(id)).machine;
    await db.correctRecord(history[2]!.id, at(18));
    expect((await read(id)).machine).toEqual(before);
    expect((await read(id)).history.map((r) => r.mainWeightKg)).toEqual([72, 22, 18]);
  });

  it('goes back to the previous entry when the newest is deleted', async () => {
    const { id, history } = await withHistory();
    await db.deleteRecord(history[0]!.id);
    expect((await read(id)).machine).toMatchObject({ mainWeightKg: 22, additionalPlateCount: 1, updatedAt: 2000 });
  });

  it('has no weight after the only entry is deleted', async () => {
    const { id } = await add('A', 20);
    await db.deleteRecord((await read(id)).history[0]!.id);
    expect((await read(id)).machine).toMatchObject({ mainWeightKg: null, additionalPlateCount: 0 });
  });
});

describe('integrity', () => {
  it('keeps working with machines saved by the first versions, which had a maximum', async () => {
    const old = { id: 'a', name: 'Curl', mainWeightKg: 20, additionalPlateCount: 1, maxAdditionalPlates: 1, createdAt: 1, updatedAt: 1, displayOrder: 0 };
    await db.replaceAll({ machines: [old as unknown as Machine], records: [{ id: 'r', machineId: 'a', timestamp: 1, ...at(20, 1) }] });
    await db.saveConfiguration('a', at(20, 4), 2);
    const { machine, history } = await read('a');
    expect(machine.day).toBeNull();
    expect(machine.additionalPlateCount).toBe(4);
    expect(history.map((r) => r.additionalPlateCount)).toEqual([4, 1]);
  });

  it('survives closing and reopening', async () => {
    const { id } = await add('A', 20);
    const before = await read(id);
    await db.closeDatabase();
    expect(await read(id)).toEqual(before);
  });

  it('keeps existing data when a replacement fails halfway', async () => {
    await add('A', 20);
    const before = await db.loadAll();
    const duplicate = before.machines[0]!;
    await expect(db.replaceAll({ machines: [duplicate, duplicate], records: [] })).rejects.toThrow();
    expect(await db.loadAll()).toEqual(before);
  });

  it('keeps data through a migration, and rolls back one that fails', async () => {
    await add('A', 20);
    const before = await db.loadAll();
    await db.closeDatabase();
    const broken = [...db.migrations, () => { throw new Error('boom'); }];
    await expect(db.openDatabase('gym-log', broken)).rejects.toThrow();
    expect(await db.loadAll()).toEqual(before);
    await db.closeDatabase();

    const next: db.Migration = (database) => void database.createObjectStore('extra');
    const upgraded = await db.openDatabase('gym-log', [...db.migrations, next]);
    expect(upgraded.version).toBe(db.migrations.length + 1);
    const machines = await new Promise((resolve) => {
      const request = upgraded.transaction('machines').objectStore('machines').getAll();
      request.onsuccess = () => resolve(request.result);
    });
    expect(machines).toEqual(before.machines);
    upgraded.close();
  });
});
