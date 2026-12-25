import { describe, expect, it } from 'vitest';

import type {
  ChecklistMes,
  IdPasoChecklist,
  PasoChecklistMes,
} from './resumen-checklist-mes.rules';
import type { ResumenAtencionItem } from './resumen-operativo.rules';
import { crearNominaResumen } from '../../nomina-mensual/models/nomina-periodo.models';
import {
  construirPendientesHoy,
  construirRecorridoMes,
  pendientesMesesAnteriores,
} from './resumen-pendientes.rules';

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

describe('pendientesMesesAnteriores', () => {
  it('lista cada nómina anterior sin cerrar, de la más antigua a la más nueva', () => {
    const nomina = (id: string, periodo: string, estado: 'liquidada' | 'cerrada' | 'anulada') =>
      crearNominaResumen({ id, periodo, estado, tipo: 'mensual' });
    const lista = pendientesMesesAnteriores(
      [
        nomina('jun', '2026-06', 'liquidada'),
        nomina('may', '2026-05', 'liquidada'),
        nomina('abr', '2026-04', 'cerrada'),
        nomina('mar', '2026-03', 'anulada'),
        nomina('dic', '2026-12', 'liquidada'),
      ],
      '2026-12',
    );
    expect(lista.map((item) => [item.titulo, item.ruta])).toEqual([
      ['Cerrar la nómina de mayo 2026', '/remuneraciones/nominas/may'],
      ['Cerrar la nómina de junio 2026', '/remuneraciones/nominas/jun'],
    ]);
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
