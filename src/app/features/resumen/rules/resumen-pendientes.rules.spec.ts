import { describe, expect, it } from 'vitest';

import type {
  ChecklistMes,
  IdPasoChecklist,
  PasoChecklistMes,
} from './resumen-checklist-mes.rules';
import type { ResumenAtencionItem } from './resumen-operativo.rules';
import { construirPendientesHoy, construirRecorridoMes } from './resumen-pendientes.rules';

const IDS: IdPasoChecklist[] = [
  'parametros',
  'fichas',
  'movimientos',
  'nomina',
  'liquidaciones',
  'declaraciones',
  'cierre',
];

function checklist(
  estados: Partial<Record<IdPasoChecklist, PasoChecklistMes['estado']>>,
  siguiente: IdPasoChecklist | null = null,
): ChecklistMes {
  const pasos = IDS.map((id): PasoChecklistMes => ({
    id,
    titulo: `Título ${id}`,
    estado: estados[id] ?? 'listo',
    detalle: `Detalle ${id}`,
    ruta: `/${id}`,
    accion: 'Ver',
  }));
  return {
    pasos,
    listos: 0,
    total: pasos.length,
    siguiente: pasos.find((p) => p.id === siguiente) ?? null,
    nomina: null,
  };
}

const atencion = (id: string): ResumenAtencionItem =>
  ({ id, titulo: `Atención ${id}`, detalle: 'x', ruta: `/a-${id}` }) as ResumenAtencionItem;

describe('construirPendientesHoy', () => {
  it('lista lo que se puede trabajar, sin pasos bloqueados ni sin datos', () => {
    const lista = construirPendientesHoy(
      checklist({
        parametros: 'sin-datos',
        fichas: 'revisar',
        nomina: 'pendiente',
        cierre: 'bloqueado',
      }),
      [],
    );
    expect(lista.map((p) => p.id)).toEqual(['fichas', 'nomina']);
    expect(lista[0].modulo).toBe('Empleados');
  });

  it('separa movimientos y licencias, cada uno con su pantalla', () => {
    const lista = construirPendientesHoy(checklist({ movimientos: 'pendiente' }), [
      atencion('licencias'),
      atencion('movimientos'),
    ]);
    expect(lista.map((p) => [p.modulo, p.ruta])).toEqual([
      ['Movimientos', '/a-movimientos'],
      ['Licencias médicas', '/a-licencias'],
    ]);
  });

  it('no repite las críticas que ya informa la nómina del mes', () => {
    const criticas = [atencion('nominas-criticas')];
    expect(construirPendientesHoy(checklist({ nomina: 'revisar' }), criticas)).toHaveLength(1);
    expect(construirPendientesHoy(checklist({}), criticas).map((p) => p.id)).toEqual([
      'nominas-criticas',
    ]);
  });

  it('con todo listo queda vacía', () => {
    expect(construirPendientesHoy(checklist({}), [])).toEqual([]);
  });
});

describe('construirRecorridoMes', () => {
  it('marca dónde está y qué falta mirar', () => {
    const pasos = construirRecorridoMes(
      checklist({ fichas: 'revisar', nomina: 'pendiente', cierre: 'bloqueado' }, 'nomina'),
    );
    expect(pasos.map((p) => p.estado)).toEqual([
      'listo',
      'pendiente',
      'listo',
      'actual',
      'listo',
      'listo',
      'pendiente',
    ]);
    expect(pasos[1].nota).toBe('Por revisar');
    expect(pasos[3].nota).toBe('Está aquí');
    expect(pasos[6].nota).toBe('');
  });
});
