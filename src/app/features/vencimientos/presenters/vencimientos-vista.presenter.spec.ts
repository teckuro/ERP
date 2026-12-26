import { describe, expect, it } from 'vitest';

import type { Vencimiento } from '../models/vencimiento.model';
import {
  avisoVencimientos,
  filasDePestana,
  presentarVencimientos,
  textoFallos,
  textoPlazo,
} from './vencimientos-vista.presenter';

const item = (fecha: string, listo = false): Vencimiento => ({
  id: fecha,
  fecha,
  titulo: 'Pagar Previred de noviembre',
  detalle: '',
  tipo: 'Declaración',
  listo,
  ruta: '/x',
  queryParams: {},
  estado: listo ? 'listo' : 'proximo',
});
const HOY = '2026-12-13';
const filas = presentarVencimientos(
  [item('2026-12-13'), item('2026-12-22'), item('2026-12-23'), item('2026-12-01', true)],
  HOY,
);

describe('presenter de vencimientos', () => {
  it('escribe el plazo', () => {
    expect(textoPlazo(0)).toBe('Hoy');
    expect(textoPlazo(1)).toBe('En 1 día');
    expect(textoPlazo(-2)).toBe('Hace 2 días');
    expect(filas[3].plazo).toBe('—');
  });

  it('reparte las pestañas', () => {
    expect(filasDePestana(filas, 'pendientes')).toHaveLength(3);
    expect(filasDePestana(filas, 'proximos')).toHaveLength(2);
    expect(filasDePestana(filas, 'listos')).toHaveLength(1);
  });

  it('avisa el más urgente y cuántos vienen', () => {
    expect(avisoVencimientos(filas, []).aviso).toMatchObject({
      contexto: 'Vence hoy',
      titulo: 'Pagar Previred de noviembre',
      detalle: '2 plazos vencidos o por vencer en 9 días',
      cantidad: 2,
    });
  });

  it('no dice que todo está al día si algo falló', () => {
    expect(avisoVencimientos([], []).aviso.titulo).toBe('Todo está al día');
    expect(avisoVencimientos([], ['contratos']).aviso.titulo).toBe('No se pudo revisar todo');
    expect(textoFallos(['contratos', 'licencias'])).toBe('No se pudo leer: contratos y licencias.');
  });
});
