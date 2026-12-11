import { formatearTelefonoChile } from './empleado-telefono';

describe('formatearTelefonoChile', () => {
  it('móvil con o sin código de país', () => {
    expect(formatearTelefonoChile('912345678')).toBe('+56 9 1234 5678');
    expect(formatearTelefonoChile('+56912345678')).toBe('+56 9 1234 5678');
    expect(formatearTelefonoChile('+56 9 1234 5678')).toBe('+56 9 1234 5678');
  });

  it('fijo de Santiago y de otras áreas', () => {
    expect(formatearTelefonoChile('223456789')).toBe('+56 2 2345 6789');
    expect(formatearTelefonoChile('(32) 212 3456')).toBe('+56 32 212 3456');
  });

  it('lo que no reconoce queda igual', () => {
    expect(formatearTelefonoChile(' 12345 ')).toBe('12345');
    expect(formatearTelefonoChile('+54 11 4321 1234')).toBe('+54 11 4321 1234');
    expect(formatearTelefonoChile(null)).toBe('');
  });
});
