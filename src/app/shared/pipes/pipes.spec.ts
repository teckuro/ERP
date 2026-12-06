import { FechaPipe } from './fecha.pipe';
import { PeriodoPipe } from './periodo.pipe';

describe('PeriodoPipe', () => {
  it('muestra el período como «Mes Año»', () => {
    expect(new PeriodoPipe().transform('2026-05')).toBe('Mayo 2026');
    expect(new PeriodoPipe().transform(undefined)).toBe('—');
  });
});

describe('FechaPipe', () => {
  it('muestra la fecha y, si se pide, la hora', () => {
    const pipe = new FechaPipe();
    expect(pipe.transform('2026-11-30')).toBe('30-11-2026');
    expect(pipe.transform(new Date(2026, 10, 30, 14, 5), 'hora')).toBe('30-11-2026 14:05');
    expect(pipe.transform(null)).toBe('—');
  });
});
