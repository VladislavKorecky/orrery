import { describe, expect, it } from 'vitest';
import { readPort } from './port.ts';

describe('readPort', () => {
  it('falls back to 3000 when nothing is set', () => {
    expect(readPort(undefined)).toBe(3000);
    expect(readPort('')).toBe(3000);
    expect(readPort(' ')).toBe(3000);
  });

  it('uses the given port', () => {
    expect(readPort('4000')).toBe(4000);
  });

  it.each(['0', '65536', '-1', '80.5', 'abc'])('rejects %s', (value) => {
    expect(() => readPort(value)).toThrow('PORT');
  });
});
