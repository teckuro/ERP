import { describe, expect, it } from 'vitest';

import { desplazarPeriodo } from './periodo';

describe('desplazarPeriodo', () => {
  it('avanza y retrocede cruzando el año', () => {
    expect(desplazarPeriodo('2026-12', 1)).toBe('2027-01');
    expect(desplazarPeriodo('2027-01', -1)).toBe('2026-12');
    expect(desplazarPeriodo('2026-05', -17)).toBe('2024-12');
  });
});
