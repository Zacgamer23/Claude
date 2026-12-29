import { groupByDay, matchDay, dayNames } from './days';
import {
  historyOf,
  isValidDay,
  isValidName,
  isValidPlateCount,
  isValidWeight,
  newId,
  type Configuration,
  type GymData,
  type HistoryRecord,
  type Machine,
} from './domain';

const DB_NAME = 'gym-log';

export type Migration = (db: IDBDatabase, tx: IDBTransaction) => void;

/**
 * migrations[n] upgrades the schema from version n to n + 1. Append only: never
 * edit or remove an entry that has shipped. A migration that throws aborts the
 * whole upgrade and leaves the existing data as it was.
 */
export const migrations: readonly Migration[] = [
  (db) => {
    db.createObjectStore('machines', { keyPath: 'id' });
    db.createObjectStore('records', { keyPath: 'id' }).createIndex('machineId', 'machineId');
  },
];

export function openDatabase(name = DB_NAME, steps = migrations): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name, steps.length);
    request.onupgradeneeded = (event) => {
      const tx = request.transaction;
      if (!tx) return;
      for (const step of steps.slice(event.oldVersion)) step(request.result, tx);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Could not open the database.'));
    request.onblocked = () => reject(new Error('Gym Log is open in another tab with an older version. Close it and try again.'));
  });
}

let connection: Promise<IDBDatabase> | null = null;

function connect(): Promise<IDBDatabase> {
  if (!connection) {
    const opening = openDatabase().then((db) => {
      const forget = () => {
        if (connection === opening) connection = null;
      };
      // Let a newer version of the app in another tab upgrade the schema.
      db.onversionchange = () => {
        db.close();
        forget();
      };
      db.onclose = forget;
      return db;
    });
    opening.catch(() => {
      if (connection === opening) connection = null;
    });
    connection = opening;
  }
  return connection;
}

export async function closeDatabase(): Promise<void> {
  const open = connection;
  connection = null;
  if (open) (await open).close();
}

async function begin(mode: IDBTransactionMode): Promise<IDBTransaction> {
  const db = await connect();
  try {
    return db.transaction(['machines', 'records'], mode);
  } catch (error) {
    // iOS can drop the connection while the app is in the background. Reopen once.
    if (!(error instanceof DOMException) || error.name !== 'InvalidStateError') throw error;
    connection = null;
    return (await connect()).transaction(['machines', 'records'], mode);
  }
}

function result<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

interface Stores {
  machines: IDBObjectStore;
  records: IDBObjectStore;
}

/** Runs `work` in one transaction: every write in it lands, or none does. */
async function transact<T>(mode: IDBTransactionMode, work: (stores: Stores) => Promise<T>): Promise<T> {
  const tx = await begin(mode);
  const finished = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error('The change was not saved.'));
  });
  finished.catch(() => undefined); // Always observed below; avoids an unhandled rejection meanwhile.
  try {
    const value = await work({ machines: tx.objectStore('machines'), records: tx.objectStore('records') });
    await finished;
    return value;
  } catch (error) {
    try {
      tx.abort();
    } catch {
      // Already finished or aborted.
    }
    throw error;
  }
}

/** Machines saved by earlier versions lack these properties. They read as having none. */
type Later = 'day' | 'startingResistanceKg';
type StoredMachine = Omit<Machine, Later> & Partial<Pick<Machine, Later>>;

const readMachine = (stored: StoredMachine): Machine => ({
  ...stored,
  day: stored.day ?? null,
  startingResistanceKg: stored.startingResistanceKg ?? null,
});

async function getMachines(stores: Stores): Promise<Machine[]> {
  const stored = await result(stores.machines.getAll() as IDBRequest<StoredMachine[]>);
  return stored.map(readMachine);
}

async function getMachine(stores: Stores, id: string): Promise<Machine> {
  const machine = await result(stores.machines.get(id) as IDBRequest<StoredMachine | undefined>);
  if (!machine) throw new Error('This machine no longer exists.');
  return readMachine(machine);
}

async function getRecord(stores: Stores, id: string): Promise<HistoryRecord> {
  const record = await result(stores.records.get(id) as IDBRequest<HistoryRecord | undefined>);
  if (!record) throw new Error('This entry no longer exists.');
  return record;
}

async function getHistory(stores: Stores, machineId: string): Promise<HistoryRecord[]> {
  const records = await result(
    stores.records.index('machineId').getAll(machineId) as IDBRequest<HistoryRecord[]>,
  );
  return historyOf(records, machineId);
}

function check(condition: boolean, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

/** The machine with its current values taken from its newest record. */
function withCurrent(machine: Machine, latest: HistoryRecord | undefined): Machine {
  if (!latest) return { ...machine, mainWeightKg: null, additionalPlateCount: 0, updatedAt: machine.createdAt };
  return {
    ...machine,
    mainWeightKg: latest.mainWeightKg,
    additionalPlateCount: latest.additionalPlateCount,
    updatedAt: latest.timestamp,
  };
}

export function loadAll(): Promise<GymData> {
  return transact('readonly', async (stores) => {
    const [machines, records] = await Promise.all([
      getMachines(stores),
      result(stores.records.getAll() as IDBRequest<HistoryRecord[]>),
    ]);
    machines.sort((a, b) => a.displayOrder - b.displayOrder || a.createdAt - b.createdAt);
    return { machines, records };
  });
}

/** A typed day name, cleaned up and matched to an existing day. Empty means no day. */
function resolveDay(text: string, machines: readonly Machine[]): string | null {
  const day = matchDay(text, dayNames(groupByDay(machines))) || null;
  check(isValidDay(day), 'Choose a shorter name for the day.');
  return day;
}

export function createMachine(newName: string, day = '', now = Date.now()): Promise<Machine> {
  return transact('readwrite', async (stores) => {
    const name = newName.trim();
    check(isValidName(name), 'Enter a name.');
    const existing = await getMachines(stores);
    const machine: Machine = {
      id: newId(),
      name,
      day: resolveDay(day, existing),
      startingResistanceKg: null,
      mainWeightKg: null,
      additionalPlateCount: 0,
      createdAt: now,
      updatedAt: now,
      displayOrder: existing.reduce((next, m) => Math.max(next, m.displayOrder + 1), 0),
    };
    stores.machines.add(machine);
    return machine;
  });
}

export interface MachineDetails {
  name: string;
  day: string;
  startingResistanceKg: number | null;
}

export function editMachine(id: string, details: MachineDetails): Promise<void> {
  return transact('readwrite', async (stores) => {
    const { startingResistanceKg } = details;
    const name = details.name.trim();
    check(isValidName(name), 'Enter a name.');
    check(startingResistanceKg === null || isValidWeight(startingResistanceKg), 'Enter a valid starting resistance.');
    const machines = await getMachines(stores);
    const machine = await getMachine(stores, id);
    stores.machines.put({ ...machine, name, day: resolveDay(details.day, machines), startingResistanceKg });
  });
}

/** Records a change. Returns the new record, or null when nothing differs. */
export function saveConfiguration(id: string, next: Configuration, now = Date.now()): Promise<HistoryRecord | null> {
  return transact('readwrite', async (stores) => {
    const machine = await getMachine(stores, id);
    check(isValidWeight(next.mainWeightKg), 'Enter a valid weight.');
    check(isValidPlateCount(next.additionalPlateCount), 'Choose a valid number of plates.');
    if (next.mainWeightKg === machine.mainWeightKg && next.additionalPlateCount === machine.additionalPlateCount) {
      return null;
    }
    const [latest] = await getHistory(stores, id);
    const record: HistoryRecord = {
      id: newId(),
      machineId: id,
      // Stays newest even if the device clock has been moved back.
      timestamp: latest ? Math.max(now, latest.timestamp + 1) : now,
      mainWeightKg: next.mainWeightKg,
      additionalPlateCount: next.additionalPlateCount,
    };
    stores.records.add(record);
    stores.machines.put(withCurrent(machine, record));
    return record;
  });
}

/** Fixes a mistake in place: same entry, same timestamp, no new record. */
export function correctRecord(recordId: string, fixed: Configuration): Promise<void> {
  return transact('readwrite', async (stores) => {
    check(isValidWeight(fixed.mainWeightKg), 'Enter a valid weight.');
    check(isValidPlateCount(fixed.additionalPlateCount), 'Choose a valid number of plates.');
    const record = await getRecord(stores, recordId);
    const machine = await getMachine(stores, record.machineId);
    const corrected: HistoryRecord = {
      ...record,
      mainWeightKg: fixed.mainWeightKg,
      additionalPlateCount: fixed.additionalPlateCount,
    };
    const [latest] = await getHistory(stores, machine.id);
    stores.records.put(corrected);
    if (latest?.id === recordId) stores.machines.put(withCurrent(machine, corrected));
  });
}

/** Removes an entry. If it was the newest, the one before it becomes current again. */
export function deleteRecord(recordId: string): Promise<void> {
  return transact('readwrite', async (stores) => {
    const record = await getRecord(stores, recordId);
    const machine = await getMachine(stores, record.machineId);
    const [latest, previous] = await getHistory(stores, machine.id);
    stores.records.delete(recordId);
    if (latest?.id === recordId) stores.machines.put(withCurrent(machine, previous));
  });
}

export function deleteMachine(id: string): Promise<void> {
  return transact('readwrite', async (stores) => {
    for (const record of await getHistory(stores, id)) stores.records.delete(record.id);
    stores.machines.delete(id);
  });
}

/** Stores the order of the whole list, and which day each machine is in. */
export function arrangeMachines(arrangement: readonly { id: string; day: string | null }[]): Promise<void> {
  return transact('readwrite', async (stores) => {
    check(
      arrangement.every(({ day }) => isValidDay(day)),
      'Choose a shorter name for the day.',
    );
    const machines = await getMachines(stores);
    const places = new Map(arrangement.map(({ id, day }, index) => [id, { index, day }]));
    machines
      // Anything not listed (added in another tab, say) keeps its order at the end.
      .sort(
        (a, b) =>
          (places.get(a.id)?.index ?? Infinity) - (places.get(b.id)?.index ?? Infinity) ||
          a.displayOrder - b.displayOrder,
      )
      .forEach((machine, displayOrder) => {
        const place = places.get(machine.id);
        stores.machines.put({ ...machine, displayOrder, day: place ? place.day : machine.day });
      });
  });
}

/** Replaces everything with a validated backup, or changes nothing at all. */
export function replaceAll(data: GymData): Promise<void> {
  return transact('readwrite', async (stores) => {
    stores.records.clear();
    stores.machines.clear();
    for (const machine of data.machines) stores.machines.add(machine);
    for (const record of data.records) stores.records.add(record);
  });
}
