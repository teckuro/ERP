import { describe, expect, it } from 'vitest';

import type { AvanceMes, EtapaMes, IdEtapaMes } from '../../proceso-mes/models/avance-mes.model';
import type { Vencimiento } from '../../vencimientos/models/vencimiento.model';
import type { ResumenAtencionItem } from './resumen-operativo.rules';
import { crearNominaResumen } from '../../nomina-mensual/models/nomina-periodo.models';
import {
  construirPendientesHoy,
  pendientesMesesAnteriores,
  pendienteVencidos,
} from './resumen-pendientes.rules';

const IDS: IdEtapaMes[] = [
  'parametros',
  'movimientos',
  'nomina',
  'liquidaciones',
  'pagos',
  'declaraciones',
];

function avance(datos: Partial<Record<IdEtapaMes, Partial<EtapaMes>>>): AvanceMes {
  const etapas = IDS.map((id): EtapaMes => ({
    id,
    nombre: id,
    titulo: `Título ${id}`,
    estado: 'lista',
    nota: '',
    detalle: `Detalle ${id}`,
    pantalla: `/${id}`,
    ruta: `/${id}`,
    accion: 'Ver',
    ...datos[id],
  }));
  return { etapas, listas: 0, siguiente: null };
}

const atencion = (id: string): ResumenAtencionItem =>
  ({ id, titulo: `Atención ${id}`, detalle: 'x', ruta: `/a-${id}` }) as ResumenAtencionItem;

describe('construirPendientesHoy', () => {
  it('lista lo que se puede trabajar, sin etapas en espera ni sin datos', () => {
    const lista = construirPendientesHoy(
      avance({
        parametros: { estado: 'sin-datos' },
        nomina: { estado: 'pendiente' },
        pagos: { estado: 'espera' },
      }),
      [],
    );
    expect(lista.map((p) => [p.id, p.modulo])).toEqual([['nomina', 'Nóminas']]);
  });

  it('un pago que espera autorización no se repite como tarea', () => {
    const lista = construirPendientesHoy(
      avance({
        liquidaciones: { estado: 'pendiente' },
        pagos: { estado: 'pendiente', dependeDeOtra: true },
      }),
      [],
    );
    expect(lista.map((p) => p.id)).toEqual(['liquidaciones']);
  });

  it('cerrar la nómina queda al final, igual que en el aviso', () => {
    const lista = construirPendientesHoy(
      avance({
        nomina: { estado: 'pendiente', alFinal: true },
        declaraciones: { estado: 'pendiente' },
      }),
      [],
    );
    expect(lista.map((p) => p.id)).toEqual(['declaraciones', 'nomina']);
  });

  it('separa fichas, movimientos y licencias, cada uno con su pantalla', () => {
    const fichas = { ...atencion('fichas'), ruta: '/empleados?filtro=incompletas' };
    const lista = construirPendientesHoy(avance({ movimientos: { estado: 'pendiente' } }), [
      atencion('licencias'),
      atencion('movimientos'),
      fichas,
    ]);
    expect(lista.map((p) => [p.modulo, p.ruta])).toEqual([
      ['Empleados', '/empleados'],
      ['Movimientos', '/a-movimientos'],
      ['Licencias médicas', '/a-licencias'],
    ]);
    expect(lista[0].queryParams).toEqual({ filtro: 'incompletas' });
  });

  it('no repite los errores que ya informa la nómina del mes', () => {
    const criticas = [atencion('nominas-criticas')];
    const conErrores = avance({ nomina: { estado: 'pendiente' } });
    expect(construirPendientesHoy(conErrores, criticas)).toHaveLength(1);
    expect(construirPendientesHoy(avance({}), criticas).map((p) => p.id)).toEqual([
      'nominas-criticas',
    ]);
  });

  it('con todo listo queda vacía', () => {
    expect(construirPendientesHoy(avance({}), [])).toEqual([]);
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
    expect(lista).toHaveLength(1);
    expect(lista[0]).toMatchObject({ titulo: 'Nóminas sin cerrar', cantidad: 2 });
    expect(lista[0].partes).toEqual([
      {
        etiqueta: 'mayo',
        nombre: 'Cerrar la nómina de mayo 2026',
        ruta: '/remuneraciones/nominas/may',
      },
      {
        etiqueta: 'junio',
        nombre: 'Cerrar la nómina de junio 2026',
        ruta: '/remuneraciones/nominas/jun',
      },
    ]);
  });

  it('si es una sola, la abre directo', () => {
    const una = crearNominaResumen({
      id: 'dic',
      periodo: '2025-12',
      estado: 'liquidada',
      tipo: 'mensual',
    });
    expect(pendientesMesesAnteriores([una], '2026-01')).toMatchObject([
      { titulo: 'Cerrar la nómina de diciembre 2025', ruta: '/remuneraciones/nominas/dic' },
    ]);
    expect(pendientesMesesAnteriores([], '2026-01')).toEqual([]);
  });
});

describe('pendienteVencidos', () => {
  const vence = (titulo: string, estado: Vencimiento['estado']) =>
    ({ titulo, estado }) as Vencimiento;

  it('junta lo vencido en una línea con el más antiguo', () => {
    const lista = pendienteVencidos([
      vence('Pagar los sueldos de mayo', 'vencido'),
      vence('Pagar Previred de mayo', 'vencido'),
      vence('Pagar Previred de diciembre', 'a-tiempo'),
    ]);
    expect(lista).toMatchObject([
      { cantidad: 2, detalle: 'El más antiguo: pagar los sueldos de mayo.', ruta: '/vencimientos' },
    ]);
  });

  it('sin nada vencido no aparece', () => {
    expect(pendienteVencidos([vence('x', 'listo')])).toEqual([]);
  });
});
