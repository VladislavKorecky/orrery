import { afterEach, describe, expect, it } from 'vitest';
import { dayOf, endOfDay, isDate } from './day.ts';

const zone = process.env.TZ;
afterEach(() => {
  if (zone === undefined) delete process.env.TZ;
  else process.env.TZ = zone;
});

describe.each(['Europe/Prague', 'America/Los_Angeles', 'Asia/Kolkata', 'Pacific/Auckland'])(
  'a day on a device in %s',
  (place) => {
    it('lasts until 04:00 of the next morning', () => {
      process.env.TZ = place;
      expect(dayOf(new Date(2027, 0, 2, 22, 15))).toBe('2027-01-02');
      expect(dayOf(new Date(2027, 0, 3, 0, 40))).toBe('2027-01-02');
      expect(dayOf(new Date(2027, 0, 3, 3, 59, 59, 999))).toBe('2027-01-02');
      expect(dayOf(new Date(2027, 0, 3, 4, 0))).toBe('2027-01-03');
    });

    it('crosses months and years', () => {
      process.env.TZ = place;
      expect(dayOf(new Date(2027, 0, 1, 3, 59))).toBe('2026-12-31');
      expect(dayOf(new Date(2028, 2, 1, 1, 0))).toBe('2028-02-29');
    });

    it('ends at the next 04:00', () => {
      process.env.TZ = place;
      expect(endOfDay(new Date(2027, 0, 2, 22))).toEqual(new Date(2027, 0, 3, 4));
      expect(endOfDay(new Date(2027, 0, 3, 3, 59))).toEqual(new Date(2027, 0, 3, 4));
      expect(endOfDay(new Date(2027, 0, 3, 4))).toEqual(new Date(2027, 0, 4, 4));
    });
  },
);

// In Prague, clocks skip from 02:00 to 03:00 on 28 March 2027 and repeat 02:00 to 03:00 on 31 October 2027.
describe('a day across a change of the clocks', () => {
  it.each([
    ['2027-03-28T01:59:59Z', '2027-03-27'], // 03:59:59 in summer time
    ['2027-03-28T02:00:00Z', '2027-03-28'], // 04:00 in summer time
    ['2027-10-31T00:30:00Z', '2027-10-30'], // 02:30 for the first time
    ['2027-10-31T01:30:00Z', '2027-10-30'], // 02:30 for the second time
    ['2027-10-31T02:59:59Z', '2027-10-30'], // 03:59:59 in winter time
    ['2027-10-31T03:00:00Z', '2027-10-31'], // 04:00 in winter time
  ])('at %s belongs to %s', (moment, day) => {
    process.env.TZ = 'Europe/Prague';
    expect(dayOf(new Date(moment))).toBe(day);
  });

  it('ends at 04:00 on the clock, not 24 hours later', () => {
    process.env.TZ = 'Europe/Prague';
    expect(endOfDay(new Date('2027-03-27T21:00:00Z'))).toEqual(new Date('2027-03-28T02:00:00Z'));
    expect(endOfDay(new Date('2027-10-30T20:00:00Z'))).toEqual(new Date('2027-10-31T03:00:00Z'));
  });
});

describe('isDate', () => {
  it('accepts dates that exist', () => {
    expect(isDate('2027-01-02')).toBe(true);
    expect(isDate('2028-02-29')).toBe(true);
  });
  it.each(['2027-02-29', '2027-13-01', '2027-1-2', '02.01.2027', '2027-01-02T00:00', ''])(
    'refuses %s',
    (text) => expect(isDate(text)).toBe(false),
  );
});
