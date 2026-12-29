import {
  historyOf,
  isValidDay,
  isValidName,
  isValidPlateCount,
  isValidWeight,
  type GymData,
  type HistoryRecord,
  type Machine,
} from './domain';

const FORMAT_VERSION = 1;
const MAX_FILE_BYTES = 20_000_000;

export interface Backup {
  exportedAt: number;
  data: GymData;
}

export class BackupError extends Error {}

export function serializeBackup(data: GymData, now = Date.now()): string {
  return JSON.stringify(
    {
      app: 'gym-log',
      formatVersion: FORMAT_VERSION,
      exportedAt: now,
      machines: data.machines,
      records: data.records,
    },
    null,
    2,
  );
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isId(value: unknown): value is string {
  return typeof value === 'string' && /^[\w-]{1,64}$/.test(value);
}

function isTimestamp(value: unknown): value is number {
  // The upper bound is the largest moment a Date can hold.
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 8.64e15;
}

function readMachine(value: unknown, index: number): Machine {
  const fail = () => new BackupError(`Machine ${index + 1} in this file is damaged.`);
  if (!isObject(value)) throw fail();
  const { id, name, mainWeightKg, additionalPlateCount, createdAt, updatedAt, displayOrder } = value;
  // Missing in backups made before these existed.
  const day = value.day ?? null;
  const startingResistanceKg = value.startingResistanceKg ?? null;
  if (
    !isId(id) ||
    !isValidName(name) ||
    !isValidDay(day) ||
    !(startingResistanceKg === null || isValidWeight(startingResistanceKg)) ||
    !(mainWeightKg === null || isValidWeight(mainWeightKg)) ||
    !isValidPlateCount(additionalPlateCount) ||
    !isTimestamp(createdAt) ||
    !isTimestamp(updatedAt) ||
    typeof displayOrder !== 'number' ||
    !Number.isInteger(displayOrder)
  ) {
    throw fail();
  }
  // Built field by field, so unknown properties never reach the database. That includes
  // maxAdditionalPlates, which backups from the first versions still contain.
  return {
    id,
    name,
    day,
    startingResistanceKg,
    mainWeightKg,
    additionalPlateCount,
    createdAt,
    updatedAt,
    displayOrder,
  };
}

function readRecord(value: unknown, index: number): HistoryRecord {
  const fail = () => new BackupError(`History entry ${index + 1} in this file is damaged.`);
  if (!isObject(value)) throw fail();
  const { id, machineId, timestamp, mainWeightKg, additionalPlateCount } = value;
  if (
    !isId(id) ||
    !isId(machineId) ||
    !isTimestamp(timestamp) ||
    !isValidWeight(mainWeightKg) ||
    !isValidPlateCount(additionalPlateCount)
  ) {
    throw fail();
  }
  return { id, machineId, timestamp, mainWeightKg, additionalPlateCount };
}

export function parseBackup(text: string): Backup {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new BackupError('This file isn’t a Gym Log backup.');
  }
  if (!isObject(raw) || raw.app !== 'gym-log') throw new BackupError('This file isn’t a Gym Log backup.');
  if (typeof raw.formatVersion === 'number' && raw.formatVersion > FORMAT_VERSION) {
    throw new BackupError('This backup was made by a newer version of Gym Log. Update the app and try again.');
  }
  if (
    raw.formatVersion !== FORMAT_VERSION ||
    !isTimestamp(raw.exportedAt) ||
    !Array.isArray(raw.machines) ||
    !Array.isArray(raw.records)
  ) {
    throw new BackupError('This backup is incomplete.');
  }

  const machines = raw.machines
    .map(readMachine)
    .sort((a, b) => a.displayOrder - b.displayOrder)
    .map((machine, displayOrder) => ({ ...machine, displayOrder }));
  const records = raw.records.map(readRecord);

  const machineIds = new Set(machines.map((m) => m.id));
  if (machineIds.size !== machines.length || new Set(records.map((r) => r.id)).size !== records.length) {
    throw new BackupError('This backup contains duplicate items.');
  }
  if (records.some((r) => !machineIds.has(r.machineId))) {
    throw new BackupError('This backup has history for a machine it doesn’t include.');
  }
  for (const machine of machines) {
    const latest = historyOf(records, machine.id)[0];
    if (
      machine.mainWeightKg !== (latest?.mainWeightKg ?? null) ||
      machine.additionalPlateCount !== (latest?.additionalPlateCount ?? 0)
    ) {
      throw new BackupError(`The history of “${machine.name}” doesn’t match its current weight.`);
    }
  }
  return { exportedAt: raw.exportedAt, data: { machines, records } };
}

export async function readBackupFile(file: File): Promise<Backup> {
  if (file.size > MAX_FILE_BYTES) throw new BackupError('This file is too large to be a Gym Log backup.');
  let text: string;
  try {
    text = await file.text();
  } catch {
    throw new BackupError('This file couldn’t be read.');
  }
  return parseBackup(text);
}

export function backupFileName(now = new Date()): string {
  const part = (n: number) => String(n).padStart(2, '0');
  return `gym-log-backup-${now.getFullYear()}-${part(now.getMonth() + 1)}-${part(now.getDate())}.json`;
}

/**
 * On touch devices this opens the share sheet (Save to Files, AirDrop and so on);
 * elsewhere it downloads. Returns false if the person dismissed the share sheet.
 */
export async function saveBackupFile(data: GymData): Promise<boolean> {
  const file = new File([serializeBackup(data)], backupFileName(), { type: 'application/json' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return true;
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return false;
      // Sharing was refused, so fall back to a download.
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return true;
}
