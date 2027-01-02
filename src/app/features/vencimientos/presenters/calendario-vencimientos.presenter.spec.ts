import { describe, expect, it } from 'vitest';

import type { ObligacionMensual, Vencimiento } from '../models/vencimiento.model';
import { estadoVencimiento } from '../rules/vencimientos.rules';
import {
  MAXIMO_ATRASOS,
  MAXIMO_POR_DIA,
  presentarCalendario,
} from './calendario-vencimientos.presenter';
import { presentarVencimientos } from './vencimientos-vista.presenter';

const HOY = '2026-12-29';
const item = (
  id: string,
  fecha: string,
  datos: Partial<Vencimiento> = {},
  hoy = HOY,
): Vencimiento => ({
  id,
  fecha,
  titulo: id,
  detalle: '',
  tipo: 'Contrato',
  listo: false,
  ruta: '/x',
  queryParams: {},
  estado: estadoVencimiento(fecha, datos.listo ?? false, hoy),
  ...datos,
});
const mensual = (obligacion: ObligacionMensual, periodo: string, fecha: string, listo = false) =>
  item(`${obligacion}-${periodo}`, fecha, {
    mensual: { obligacion, periodo },
    listo,
    tipo: 'Declaración',
  });
const vista = (items: Vencimiento[], fallos: string[] = [], hoy = HOY) =>
  presentarCalendario(presentarVencimientos(items, hoy), hoy, fallos);
/** Seis meses de Previred atrasado, para que los atrasos vayan en la tabla. */
const seisMeses = ['06', '07', '08', '09', '10', '11'].map((mes) =>
  mensual('previred', `2026-${mes}`, `2026-${String(Number(mes) + 1).padStart(2, '0')}-13`),
);

describe('presentarCalendario', () => {
  it('sin nada pendiente no hay días ni atrasos', () => {
    expect(vista([])).toEqual({ dias: [], atrasos: null });
    expect(vista([mensual('sueldos', '2026-12', '2026-12-31', true)])).toEqual({
      dias: [],
      atrasos: null,
    });
  });

  it('junta por fecha y dice cuándo es', () => {
    const { dias } = vista([
      item('contrato-1', '2027-01-04'),
      mensual('libro', '2026-12', '2027-01-04'),
      item('contrato-2', HOY),
    ]);
    expect(dias.map((d) => [d.titulo, d.corta, d.cuando, d.filas.length])).toEqual([
      ['Martes 29 de diciembre', '29 dic', 'Vence hoy', 1],
      ['Lunes 4 de enero', '4 ene', 'En 6 días', 2],
    ]);
    expect(dias[1].grupos[0].clase).toBe('empresa');
    expect(dias[1].resto).toBe('y contrato-1');
  });

  it('un día cargado muestra los primeros grupos y ofrece el panel', () => {
    const { dias } = vista(
      Array.from({ length: 9 }, (_, i) =>
        item(`recordatorio-${i}`, '2027-01-05', { tipo: 'Recordatorio' }),
      ),
    );
    expect(dias[0].visibles).toHaveLength(MAXIMO_POR_DIA);
    expect(dias[0].conPanel).toBe(true);
    expect(dias[0].resto).toBe('y 8 más');
  });

  it('con pocos atrasos los lista desde el más reciente, sin tabla', () => {
    const { atrasos } = vista([
      mensual('previred', '2026-11', '2026-12-13'),
      item('licencia-1', '2026-12-28', { tipo: 'Licencia' }),
    ]);
    expect(atrasos).toMatchObject({
      titulo: '2 atrasados',
      cuando: 'El más antiguo, hace 16 días',
      meses: [],
    });
    expect(atrasos!.grupos.map((g) => g.detalle)).toEqual([
      'Venció el 28 de diciembre, hace 1 día',
      'Venció el 13 de diciembre, hace 16 días',
    ]);
  });

  it('con muchos atrasos de la empresa arma la tabla por mes, del más nuevo al más antiguo', () => {
    const { atrasos } = vista([
      ...seisMeses,
      mensual('previred', '2025-11', '2025-12-13'),
      mensual('sueldos', '2026-11', '2026-11-30', true),
      mensual('libro', '2026-11', '2027-01-04'),
    ]);
    const { meses, cuando, grupos } = atrasos!;
    expect(meses.map((m) => m.corto)).toEqual([
      'Nov',
      'Oct',
      'Sept',
      'Ago',
      'Jul',
      'Jun',
      'Nov 25',
    ]);
    expect(cuando).toBe('Desde diciembre de 2025');
    expect(grupos).toEqual([]);
    expect(meses[0].celdas.map((c) => [c.estado, c.fecha, c.texto])).toEqual([
      ['listo', '', 'Pagado'],
      ['vencido', '13 dic', '16 días'],
      ['pendiente', '4 ene', ''],
    ]);
  });

  it('un mes antiguo que no llega está hecho, salvo que su fuente fallara', () => {
    expect(vista(seisMeses).atrasos!.meses[0].celdas[0]).toMatchObject({
      estado: 'listo',
      texto: 'Pagado',
    });
    expect(vista(seisMeses, ['pagos de sueldos']).atrasos!.meses[0].celdas[0]).toMatchObject({
      estado: 'sin-datos',
      texto: 'Sin datos',
    });
  });

  it('el mes en curso sin nómina no da por enviados Previred ni el Libro', () => {
    const items = [...seisMeses, mensual('sueldos', '2027-01', '2027-01-29')];
    const enero = (fallos: string[] = []) =>
      vista(items, fallos, '2027-01-31').atrasos!.meses[0].celdas.map((c) => c.estado);
    expect(enero()).toEqual(['vencido', 'sin-nomina', 'sin-nomina']);
    expect(enero(['declaraciones'])).toEqual(['vencido', 'sin-datos', 'sin-datos']);
  });

  it('con muchos atrasos muestra los primeros y cuenta el resto', () => {
    const { atrasos } = vista(
      Array.from({ length: 300 }, (_, i) =>
        item(`recordatorio-${i}`, '2026-12-20', { tipo: 'Recordatorio' }),
      ),
    );
    expect(atrasos!.total).toBe(300);
    expect(atrasos!.grupos).toHaveLength(MAXIMO_ATRASOS);
    expect(atrasos!.ocultos).toBe(300 - MAXIMO_ATRASOS);
  });
});
