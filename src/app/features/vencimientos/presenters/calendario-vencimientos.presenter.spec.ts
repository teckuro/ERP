import { describe, expect, it } from 'vitest';

import type { ObligacionMensual, Vencimiento } from '../models/vencimiento.model';
import { estadoVencimiento } from '../rules/vencimientos.rules';
import { MAXIMO_POR_LISTA, presentarCalendario } from './calendario-vencimientos.presenter';
import { presentarVencimientos } from './vencimientos-vista.presenter';

const HOY = '2026-12-29';
const item = (id: string, fecha: string, datos: Partial<Vencimiento> = {}): Vencimiento => ({
  id,
  fecha,
  titulo: id,
  detalle: '',
  tipo: 'Declaración',
  listo: false,
  ruta: '/x',
  queryParams: {},
  estado: estadoVencimiento(fecha, datos.listo ?? false, HOY),
  ...datos,
});
const mensual = (obligacion: ObligacionMensual, periodo: string, fecha: string, listo = false) =>
  item(`${obligacion}-${periodo}`, fecha, { mensual: { obligacion, periodo }, listo });
const vista = (items: Vencimiento[], fallos: string[] = []) =>
  presentarCalendario(presentarVencimientos(items, HOY), HOY, fallos);

describe('presentarCalendario', () => {
  it('separa lo de la empresa de lo de los trabajadores', () => {
    const { viene, personas, atrasados } = vista([
      mensual('sueldos', '2026-12', '2026-12-31'),
      item('aviso', '2027-01-05', { tipo: 'Recordatorio' }),
      item('contrato', '2026-12-29', { tipo: 'Contrato' }),
    ]);
    expect(viene.visibles.map((p) => [p.dia, p.pie])).toEqual([
      ['31', 'jueves'],
      ['5', 'enero'],
    ]);
    expect(personas.visibles[0].pie).toBe('hoy');
    expect(atrasados).toBe(0);
  });

  it('junta los atrasos por mes, del más nuevo al más antiguo', () => {
    const { meses, atrasados } = vista([
      mensual('previred', '2025-11', '2025-12-13'),
      mensual('sueldos', '2026-11', '2026-11-30', true),
      mensual('previred', '2026-11', '2026-12-13'),
      mensual('libro', '2026-11', '2027-01-04'),
    ]);
    expect(atrasados).toBe(2);
    expect(meses.map((m) => [m.nombre, m.corto])).toEqual([
      ['Noviembre', 'Nov'],
      ['Noviembre 2025', 'Nov 25'],
    ]);
    expect(meses[0].celdas.map((c) => [c.estado, c.fecha, c.plazo])).toEqual([
      ['listo', '', 'Pagado'],
      ['vencido', '13 de diciembre', 'Hace 16 días'],
      ['pendiente', '4 de enero', 'En 6 días'],
    ]);
  });

  it('un mes antiguo que no llega está hecho, salvo que su fuente fallara', () => {
    const atraso = [mensual('previred', '2026-06', '2026-07-13')];
    expect(vista(atraso).meses[0].celdas[0]).toMatchObject({ estado: 'listo', plazo: 'Pagado' });
    expect(vista(atraso, ['pagos de sueldos']).meses[0].celdas[0]).toMatchObject({
      estado: 'sin-datos',
      plazo: 'Sin datos',
    });
  });

  it('el mes en curso sin nómina no da por enviados Previred ni el Libro', () => {
    const items = [mensual('sueldos', '2027-01', '2027-01-29')];
    const enero = (fallos: string[] = []) =>
      presentarCalendario(
        presentarVencimientos(items, '2027-01-31'),
        '2027-01-31',
        fallos,
      ).meses[0].celdas.map((c) => [c.estado, c.plazo]);
    expect(enero().slice(1)).toEqual([
      ['sin-nomina', 'Falta la nómina'],
      ['sin-nomina', 'Falta la nómina'],
    ]);
    expect(enero(['declaraciones'])[1]).toEqual(['sin-datos', 'Sin datos']);
  });

  it('los otros atrasos van aparte, desde el más reciente', () => {
    const { meses, otrosAtrasados } = vista([
      item('viejo', '2026-10-01', { tipo: 'Licencia' }),
      item('nuevo', '2026-12-20', { tipo: 'Licencia' }),
    ]);
    expect(meses).toEqual([]);
    expect(otrosAtrasados.visibles.map((p) => p.fila.id)).toEqual(['nuevo', 'viejo']);
  });

  it('con muchos plazos muestra los primeros y cuenta el resto', () => {
    const muchos = Array.from({ length: 300 }, (_, i) =>
      item(`c${i}`, '2027-01-05', { tipo: 'Contrato' }),
    );
    const { personas } = vista(muchos);
    expect(personas.visibles).toHaveLength(MAXIMO_POR_LISTA);
    expect(personas.ocultos).toBe(300 - MAXIMO_POR_LISTA);
  });
});
