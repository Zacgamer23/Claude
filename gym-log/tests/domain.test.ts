import { describe, expect, it } from 'vitest';
import { formatConfiguration, formatDay, formatWhen, parseWeight } from '../src/domain';

describe('parseWeight', () => {
  it.each([['27', 27], ['52.5', 52.5], ['52,5', 52.5], [' 20 ', 20], ['0', 0], ['.5', 0.5], ['45.', 45], ['67.25', 67.25], ['999', 999]])(
    'accepts %j',
    (text, value) => expect(parseWeight(text)).toEqual({ ok: true, value }),
  );
  it.each(['', ' ', 'abc', '-5', '1.2.3', '1e3', '.', '27kg', '1000', '1,255', 'NaN', 'Infinity'])('rejects %j', (text) =>
    expect(parseWeight(text).ok).toBe(false),
  );
});

describe('formatConfiguration', () => {
  it('keeps the two values separate and never shows a total', () => {
    expect(formatConfiguration({ mainWeightKg: 45, additionalPlateCount: 0 })).toBe('45 kg');
    expect(formatConfiguration({ mainWeightKg: 27, additionalPlateCount: 1 })).toBe('27 kg + 1 plate');
    expect(formatConfiguration({ mainWeightKg: 52.5, additionalPlateCount: 2 })).toBe('52.5 kg + 2 plates');
  });
});

describe('dates', () => {
  const now = new Date(2026, 2, 10, 0, 30).getTime();
  it('goes by calendar day, not elapsed hours', () => {
    expect(formatDay(new Date(2026, 2, 10, 0, 5).getTime(), now)).toBe('Today');
    expect(formatWhen(new Date(2026, 2, 9, 23, 50).getTime(), now)).toBe('Yesterday, 23:50');
    expect(formatWhen(new Date(2026, 2, 2, 9, 0).getTime(), now)).toBe('2 March');
    expect(formatWhen(new Date(2025, 11, 20, 9, 0).getTime(), now)).toBe('20 December 2025');
  });
});
