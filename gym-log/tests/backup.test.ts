import { describe, expect, it } from 'vitest';
import { parseBackup, serializeBackup } from '../src/backup';
import type { GymData } from '../src/domain';

const sample = (): GymData => ({
  machines: [
    { id: 'a', name: 'Chest Press', day: 'Pecho, hombro y tríceps', startingResistanceKg: 12.5, mainWeightKg: 52.5, additionalPlateCount: 0, createdAt: 1, updatedAt: 9, displayOrder: 0 },
    { id: 'b', name: '<b>Curl</b>', day: null, startingResistanceKg: null, mainWeightKg: null, additionalPlateCount: 0, createdAt: 2, updatedAt: 2, displayOrder: 1 },
  ],
  records: [
    { id: 'r1', machineId: 'a', timestamp: 5, mainWeightKg: 45, additionalPlateCount: 2 },
    { id: 'r2', machineId: 'a', timestamp: 9, mainWeightKg: 52.5, additionalPlateCount: 0 },
  ],
});

/** A valid backup with one thing changed. */
function altered(change: (file: Record<string, any>) => void): string {
  // `any` is deliberate: these tests exist to build files that break the types.
  const file = JSON.parse(serializeBackup(sample(), 100)) as Record<string, any>;
  change(file);
  return JSON.stringify(file);
}

describe('backups', () => {
  it('round-trips everything', () => {
    expect(parseBackup(serializeBackup(sample(), 100))).toEqual({ exportedAt: 100, data: sample() });
  });

  it('still reads backups from the first versions, which had a maximum', () => {
    const old = altered((f) => f.machines.forEach((m: Record<string, unknown>) => (m.maxAdditionalPlates = 1)));
    expect(parseBackup(old).data).toEqual(sample());
  });

  it('reads machines from before days existed as having none', () => {
    const old = altered((f) => f.machines.forEach((m: Record<string, unknown>) => delete m.day));
    expect(parseBackup(old).data.machines.map((m) => m.day)).toEqual([null, null]);
  });

  it('reads machines from before the starting resistance existed as having none', () => {
    const old = altered((f) => f.machines.forEach((m: Record<string, unknown>) => delete m.startingResistanceKg));
    expect(parseBackup(old).data.machines.map((m) => m.startingResistanceKg)).toEqual([null, null]);
  });

  it('drops unknown properties', () => {
    expect(parseBackup(altered((f) => (f.machines[0].extra = 1))).data).toEqual(sample());
  });

  it.each<[string, string]>([
    ['text that isn’t JSON', 'hello'],
    ['an empty file', ''],
    ['other JSON', '{"a":1}'],
    ['null', 'null'],
    ['a newer format', altered((f) => (f.formatVersion = 2))],
    ['missing records', altered((f) => delete f.records)],
    ['a weight stored as text', altered((f) => (f.machines[0].mainWeightKg = '52.5'))],
    ['a negative weight', altered((f) => (f.records[0].mainWeightKg = -1))],
    ['a fractional plate count', altered((f) => (f.records[0].additionalPlateCount = 1.5))],
    ['an absurd plate count', altered((f) => (f.records[0].additionalPlateCount = 500))],
    ['an empty name', altered((f) => (f.machines[0].name = ''))],
    ['a negative starting resistance', altered((f) => (f.machines[0].startingResistanceKg = -1))],
    ['an empty day', altered((f) => (f.machines[0].day = ''))],
    ['a day that isn’t text', altered((f) => (f.machines[0].day = 3))],
    ['a bad timestamp', altered((f) => (f.records[0].timestamp = 'yesterday'))],
    ['duplicate ids', altered((f) => (f.machines[1].id = 'a'))],
    ['orphaned history', altered((f) => (f.records[0].machineId = 'zzz'))],
    ['a current weight that contradicts history', altered((f) => (f.machines[0].mainWeightKg = 60))],
  ])('rejects %s', (_, text) => expect(() => parseBackup(text)).toThrow());
});
