/**
 * Main weight and additional plates are two independent values. Nothing in this
 * codebase gives a plate a weight or combines the two into a total.
 */
export interface Configuration {
  mainWeightKg: number;
  additionalPlateCount: number;
}

export interface Machine {
  id: string;
  name: string;
  /** The division of the list it belongs to, such as "Legs", or null. */
  day: string | null;
  /**
   * What the machine itself weighs before anything is added, if known. A fact about the
   * machine, like its name: it has no history and is never added to the main weight.
   */
  startingResistanceKg: number | null;
  /** null until the first weight is saved. Otherwise always equal to the newest record. */
  mainWeightKg: number | null;
  additionalPlateCount: number;
  createdAt: number;
  /** When the current configuration was set. Renaming or reordering does not change it. */
  updatedAt: number;
  displayOrder: number;
}

export interface HistoryRecord extends Configuration {
  id: string;
  machineId: string;
  timestamp: number;
}

export interface GymData {
  /** In display order. */
  machines: Machine[];
  records: HistoryRecord[];
}

export const MAX_NAME_LENGTH = 60;
export const MAX_DAY_LENGTH = 40;
export const MAX_WEIGHT_KG = 999;
/** Only a sanity limit for the counter and imported files, not something to configure. */
export const MAX_PLATES = 20;

export function isValidName(value: unknown): value is string {
  return typeof value === 'string' && value.trim() === value && value.length > 0 && value.length <= MAX_NAME_LENGTH;
}

export function isValidDay(value: unknown): value is string | null {
  return value === null || (isValidName(value) && value.length <= MAX_DAY_LENGTH);
}

export function isValidWeight(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    value >= 0 &&
    value <= MAX_WEIGHT_KG &&
    Math.abs(value * 100 - Math.round(value * 100)) < 1e-6
  );
}

export function isValidPlateCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= MAX_PLATES;
}

export type ParsedWeight = { ok: true; value: number } | { ok: false; message: string };

/** Accepts both decimal separators: the iPhone keypad shows whichever the region uses. */
export function parseWeight(text: string): ParsedWeight {
  const trimmed = text.trim();
  if (trimmed === '') return { ok: false, message: 'Enter a weight in kg.' };
  if (!/^(\d+([.,]\d*)?|[.,]\d+)$/.test(trimmed)) return { ok: false, message: 'Enter a number, such as 27 or 52.5.' };
  const value = Number(trimmed.replace(',', '.'));
  if (value > MAX_WEIGHT_KG) return { ok: false, message: `Enter a weight up to ${MAX_WEIGHT_KG} kg.` };
  if (!isValidWeight(value)) return { ok: false, message: 'Use at most two decimal places.' };
  return { ok: true, value };
}

export function formatPlates(count: number): string {
  return `${count} ${count === 1 ? 'plate' : 'plates'}`;
}

export function formatConfiguration({ mainWeightKg, additionalPlateCount }: Configuration): string {
  const weight = `${mainWeightKg} kg`;
  return additionalPlateCount > 0 ? `${weight} + ${formatPlates(additionalPlateCount)}` : weight;
}

/** Newest first. */
export function historyOf(records: readonly HistoryRecord[], machineId: string): HistoryRecord[] {
  return records.filter((r) => r.machineId === machineId).sort((a, b) => b.timestamp - a.timestamp);
}

const dayMonth = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' });
const dayMonthYear = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });

/** Whole calendar days between two moments, unaffected by daylight saving changes. */
function daysBetween(earlier: Date, later: Date): number {
  const day = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.round((day(later) - day(earlier)) / 86_400_000);
}

export function formatDay(timestamp: number, now = Date.now()): string {
  const date = new Date(timestamp);
  const today = new Date(now);
  const days = daysBetween(date, today);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return (date.getFullYear() === today.getFullYear() ? dayMonth : dayMonthYear).format(date);
}

/** Adds the time only for recent entries, where several may share a day. */
export function formatWhen(timestamp: number, now = Date.now()): string {
  const day = formatDay(timestamp, now);
  return day === 'Today' || day === 'Yesterday' ? `${day}, ${clock.format(timestamp)}` : day;
}

export function formatFull(timestamp: number): string {
  return `${dayMonthYear.format(timestamp)}, ${clock.format(timestamp)}`;
}

/** Unlike crypto.randomUUID, this also works when testing over plain http on a local network. */
export function newId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
}
