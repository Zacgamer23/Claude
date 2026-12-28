import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import * as db from '../src/db';
import { historyOf, type Configuration } from '../src/domain';

const at = (mainWeightKg: number, additionalPlateCount = 0): Configuration => ({ mainWeightKg, additionalPlateCount });
const add = (name: string, mainWeightKg: number | null = null, maxAdditionalPlates = 1, now = 1000) =>
  db.createMachine({ name, mainWeightKg, maxAdditionalPlates }, now);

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
  it('creates with zero plates, trims the name and records the first weight', async () => {
    const { id } = await add('  Chest Press ', 45, 2);
    const { machine, history } = await read(id);
    expect(machine).toMatchObject({ name: 'Chest Press', mainWeightKg: 45, additionalPlateCount: 0, maxAdditionalPlates: 2 });
    expect(history).toHaveLength(1);
  });

  it('can be created without a weight, leaving history empty', async () => {
    const { id } = await add('Leg Press');
    expect((await read(id)).machine.mainWeightKg).toBeNull();
    expect((await read(id)).history).toEqual([]);
  });

  it('rejects invalid input without writing anything', async () => {
    await expect(add('   ')).rejects.toThrow();
    await expect(add('A', -1)).rejects.toThrow();
    await expect(add('A', Number.NaN)).rejects.toThrow();
    await expect(add('A', 10, 1.5)).rejects.toThrow();
    expect((await db.loadAll()).machines).toEqual([]);
  });

  it('renames without touching history or the date', async () => {
    const { id } = await add('Bicep', 20);
    const before = await read(id);
    await db.renameMachine(id, 'Biceps Curl');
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
    await db.reorderMachines([c.id, a.id, b.id]);
    await add('D');
    expect((await db.loadAll()).machines.map((m) => m.name)).toEqual(['C', 'A', 'B', 'D']);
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
      'additionalPlateCount', 'createdAt', 'displayOrder', 'id', 'mainWeightKg', 'maxAdditionalPlates', 'name', 'updatedAt',
    ]);
  });

  it('does nothing when the values are the same', async () => {
    const { id } = await add('A', 20);
    expect(await db.saveConfiguration(id, at(20))).toBeNull();
    expect((await read(id)).history).toHaveLength(1);
  });

  it('keeps the newest entry on top if the clock goes backwards', async () => {
    const { id } = await add('A', 20, 1, 5000);
    await db.saveConfiguration(id, at(25), 1000);
    expect((await read(id)).history.map((r) => r.mainWeightKg)).toEqual([25, 20]);
  });

  it.each([at(20, 2), at(20, -1), at(20, 0.5), at(-1), at(1000), at(Number.NaN)])('rejects %j', async (bad) => {
    const { id } = await add('A', 20, 1);
    await expect(db.saveConfiguration(id, bad)).rejects.toThrow();
    expect((await read(id)).history).toHaveLength(1);
  });
});

describe('maximum plates', () => {
  it('is independent per machine and changes nothing else', async () => {
    const a = await add('A', 20, 1);
    const b = await add('B', 20, 2);
    const before = await read(a.id);
    await db.setMaxPlates(a.id, 3);
    const after = await read(a.id);
    expect(after).toEqual({ ...before, machine: { ...before.machine, maxAdditionalPlates: 3 } });
    expect((await read(b.id)).machine.maxAdditionalPlates).toBe(2);
  });

  it('cannot drop below the plates in use', async () => {
    const { id } = await add('A', 20, 3);
    await db.saveConfiguration(id, at(20, 2));
    await expect(db.setMaxPlates(id, 1)).rejects.toThrow('Lower the number');
    expect((await read(id)).machine).toMatchObject({ maxAdditionalPlates: 3, additionalPlateCount: 2 });
  });
});

describe('correcting mistakes', () => {
  async function withHistory() {
    const { id } = await add('A', 20, 1, 1000);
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

  it('never leaves the count above the maximum', async () => {
    const { id } = await add('A', 20, 2);
    await db.saveConfiguration(id, at(20, 2), 2000);
    const latest = await db.saveConfiguration(id, at(20, 0), 3000);
    await db.setMaxPlates(id, 0);
    await db.deleteRecord(latest!.id);
    expect((await read(id)).machine).toMatchObject({ additionalPlateCount: 2, maxAdditionalPlates: 2 });
  });

  it('has no weight after the only entry is deleted', async () => {
    const { id } = await add('A', 20);
    await db.deleteRecord((await read(id)).history[0]!.id);
    expect((await read(id)).machine).toMatchObject({ mainWeightKg: null, additionalPlateCount: 0 });
  });
});

describe('integrity', () => {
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
