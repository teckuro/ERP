import { describe, expect, it } from 'vitest';

import type { Vencimiento } from '../models/vencimiento.model';
import {
  accionDePlazo,
  cuentaRegresiva,
  marcasDeRegla,
  plazosMensuales,
} from './plazos-regla.rules';

const HOY = '2026-12-29';
const item = (datos: Partial<Vencimiento>): Vencimiento => ({
  id: 'previred-2026-12',
  fecha: '2027-01-13',
  titulo: 'Pagar Previred de diciembre',
  detalle: '',
  tipo: 'Declaración',
  listo: false,
  ruta: '/remuneraciones/declaraciones',
  queryParams: { pestana: 'previred' },
  estado: 'a-tiempo',
  mensual: { obligacion: 'previred', periodo: '2026-12' },
  ...datos,
});
const contrato = item({
  id: 'contrato-1',
  fecha: '2027-01-13',
  titulo: 'Termina el contrato de Ana Prueba',
  tipo: 'Contrato',
  mensual: undefined,
});

describe('plazosMensuales', () => {
  it('deja lo mensual pendiente que cabe en la regla, y el pago que viene', () => {
    const plazos = plazosMensuales(
      [
        item({ id: 'vencido', fecha: '2026-12-13' }),
        item({}),
        item({ id: 'hecho', listo: true }),
        contrato,
      ],
      HOY,
      true,
    );
    expect(plazos.map((p) => [p.id, p.dias, p.corto])).toEqual([
      ['previred-2026-12', 15, 'Pagar Previred'],
      ['sueldos-2027-01', 31, 'Pagar los sueldos de enero'],
    ]);
    expect(plazos[1].destino).toBeNull();
  });

  it('sin ver nóminas no anuncia pagos', () => {
    expect(plazosMensuales([], HOY, false)).toEqual([]);
  });

  it('a comienzos de mes el pago del siguiente aún no cabe', () => {
    expect(plazosMensuales([], '2026-12-01', true)).toEqual([]);
  });
});

describe('marcasDeRegla', () => {
  it('si coinciden, nombra primero lo de la empresa', () => {
    expect(marcasDeRegla([contrato, item({})], HOY, false).map((m) => m.etiqueta)).toEqual([
      'Previred',
      'Contrato',
    ]);
  });
});

describe('textos', () => {
  it('cuenta los días', () => {
    const titulo = 'Pagar los sueldos de diciembre';
    expect(cuentaRegresiva({ dias: 0, titulo })).toBe(
      'Hoy es el último día para pagar los sueldos de diciembre',
    );
    expect(cuentaRegresiva({ dias: 1, titulo })).toContain('Queda 1 día');
    expect(cuentaRegresiva({ dias: 2, titulo })).toContain('Quedan 2 días');
  });

  it.each([
    ['/remuneraciones/declaraciones', { pestana: 'lre' }, 'Ir al Libro'],
    ['/remuneraciones/declaraciones', { pestana: 'previred' }, 'Ir a Previred'],
    ['/remuneraciones/nominas', { nueva: '1' }, 'Crear nómina'],
    ['/remuneraciones/nominas/n1', {}, 'Ir a la nómina'],
    ['/remuneraciones/liquidaciones', {}, 'Ir a Liquidaciones'],
    ['/licencias-medicas', { licencia: '1' }, 'Ir a Licencias'],
    ['/empleados/contratos', { contrato: '1' }, 'Ir al contrato'],
    ['', {}, 'Resolver'],
  ])('el botón de %s %o dice a dónde va', (ruta, queryParams, texto) => {
    expect(accionDePlazo({ ruta, queryParams: queryParams as Record<string, string> })).toBe(texto);
  });
});
