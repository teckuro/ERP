import { describe, expect, it } from 'vitest';

import type { Vencimiento } from '../models/vencimiento.model';
import { agruparPlazos, nombreCorto } from './grupos-plazos.presenter';
import { presentarVencimientos } from './vencimientos-vista.presenter';

const contrato = (n: number, persona: string, datos: Partial<Vencimiento> = {}): Vencimiento => ({
  id: `contrato-${n}`,
  fecha: '2027-01-15',
  titulo: `Termina el contrato de ${persona}`,
  detalle: 'Plazo fijo',
  tipo: 'Contrato',
  listo: false,
  ruta: '/empleados/contratos',
  queryParams: {},
  estado: 'a-tiempo',
  persona,
  ...datos,
});
const agrupar = (items: Vencimiento[], hoy = '2027-01-02') =>
  agruparPlazos(presentarVencimientos(items, hoy), 'dia');

describe('agruparPlazos', () => {
  it('una persona queda con su nombre aparte y su propio botón', () => {
    const [grupo] = agrupar([contrato(1, 'Ana Soto')]);
    expect(grupo).toMatchObject({
      clase: 'persona',
      accion: 'Termina el contrato de',
      persona: 'Ana Soto',
      detalle: 'Plazo fijo',
      boton: 'Ir al contrato',
    });
  });

  it('varias con lo mismo van en una fila, sin perder a ninguna', () => {
    const [grupo, ...otros] = agrupar([
      contrato(1, 'Ana Soto'),
      contrato(2, 'Luis Rojas'),
      contrato(3, 'Eva Díaz'),
    ]);
    expect(otros).toEqual([]);
    expect(grupo.titulo).toBe('Terminan 3 contratos');
    expect(grupo.detalle).toBe('Ana Soto, Luis Rojas y 1 más');
    expect(grupo.filas.map(({ id }) => id)).toEqual(['contrato-1', 'contrato-2', 'contrato-3']);
  });

  it('lo vencido se dice en pasado', () => {
    const items = [contrato(1, 'Ana Soto'), contrato(2, 'Luis Rojas')];
    expect(agrupar(items, '2027-01-20')[0].titulo).toBe('Terminaron 2 contratos');
  });

  it('lo de la empresa va primero y los recordatorios al final, de a uno', () => {
    const recordatorio = (n: number) =>
      contrato(0, '', { id: `recordatorio-${n}`, tipo: 'Recordatorio', titulo: `Aviso ${n}` });
    const grupos = agrupar([
      recordatorio(1),
      recordatorio(2),
      contrato(1, 'Ana Soto'),
      contrato(0, '', {
        id: 'previred-2026-12',
        tipo: 'Declaración',
        titulo: 'Pagar Previred',
        mensual: { obligacion: 'previred', periodo: '2026-12' },
      }),
    ]);
    expect(grupos.map(({ clase }) => clase)).toEqual([
      'empresa',
      'persona',
      'recordatorio',
      'recordatorio',
    ]);
  });
});

it.each([
  ['Ana María Soto Pérez', 'Ana Soto'],
  ['Ana Soto Pérez', 'Ana Soto'],
  ['Ana Soto', 'Ana Soto'],
  ['Juan de la Cruz Soto', 'Juan de la Cruz Soto'],
  ['', ''],
])('nombreCorto %s → %s', (nombre, corto) => expect(nombreCorto(nombre)).toBe(corto));
