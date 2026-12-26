import { fechaLocalIso, formatearFecha, formatearFechaHora } from './fecha';
import { formatearClp, formatearClpDecimal } from './moneda';
import { esPeriodoRemuneracionValido, formatearPeriodo } from './periodo';

describe('esPeriodoRemuneracionValido', () => {
  it.each(['2026-01', '2026-12', ' 2026-11 ', '2000-01', '2100-12'])('acepta %s', (periodo) => {
    expect(esPeriodoRemuneracionValido(periodo)).toBe(true);
  });

  it.each([
    null,
    undefined,
    '',
    '2026-00',
    '2026-13',
    '2026-1',
    '1999-12',
    '2101-01',
    '2026-11-01',
  ])('rechaza %s', (periodo) => {
    expect(esPeriodoRemuneracionValido(periodo)).toBe(false);
  });
});

describe('formatearClp', () => {
  it('formatea pesos sin decimales y con separador de miles', () => {
    expect(formatearClp(1234567)).toBe('$1.234.567');
    expect(formatearClp(0)).toBe('$0');
  });

  it('redondea los decimales', () => {
    expect(formatearClp(999.6)).toBe('$1.000');
  });
});

describe('formatearClpDecimal', () => {
  it('muestra los decimales pedidos con el mismo símbolo', () => {
    expect(formatearClpDecimal(38123.456)).toBe('$38.123,46');
    expect(formatearClpDecimal(1.5, 3)).toBe('$1,500');
  });
});

describe('formatearPeriodo', () => {
  it('muestra el mes con mayúscula inicial y el año', () => {
    expect(formatearPeriodo('2026-05')).toBe('Mayo 2026');
    expect(formatearPeriodo('2026-12-01')).toBe('Diciembre 2026');
  });

  it('ausente es una raya', () => {
    expect(formatearPeriodo(null)).toBe('—');
    expect(formatearPeriodo('  ')).toBe('—');
  });
});

describe('formatearFecha', () => {
  it('muestra dd-mm-aaaa sin correr el día por la zona horaria', () => {
    expect(formatearFecha('2026-01-01')).toBe('01-01-2026');
    expect(formatearFecha(new Date(2026, 4, 9, 23, 59))).toBe('09-05-2026');
  });

  it('ausente o inválida es una raya', () => {
    expect(formatearFecha(null)).toBe('—');
    expect(formatearFecha('')).toBe('—');
    expect(formatearFecha('no-es-fecha')).toBe('—');
  });
});

describe('formatearFechaHora', () => {
  it('agrega la hora local en 24 horas', () => {
    expect(formatearFechaHora(new Date(2026, 5, 4, 9, 7))).toBe('04-06-2026 09:07');
  });

  it('una fecha sin hora se muestra sin hora', () => {
    expect(formatearFechaHora('2026-06-04')).toBe('04-06-2026');
  });
});

describe('fechaLocalIso', () => {
  it('usa el día local, también de noche', () => {
    expect(fechaLocalIso(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });
});
