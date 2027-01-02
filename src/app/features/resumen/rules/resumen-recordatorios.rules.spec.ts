import { describe, expect, it } from 'vitest';

import type { ContratoPorFirmar } from '../../vencimientos/models/vencimiento.model';
import { construirVencimientos } from '../../vencimientos/rules/vencimientos.rules';
import { construirRecordatorios, seccionesRecordatorios } from './resumen-recordatorios.rules';

/** Lunes. */
const HOY = '2027-01-11';

const firma = (id: number, firmarHasta: string, firmado = false): ContratoPorFirmar => ({
  id,
  numero: id,
  idContrato: id,
  idPersona: id,
  nombre: `Persona ${id}`,
  firmarHasta,
  firmado,
  fecha: '2026-12-31',
});
const propio = (id: number, fecha: string, listo = false) => ({
  id,
  titulo: `Llamar ${id}`,
  fecha,
  detalle: null,
  listo,
});

const vencimientos = (
  porFirmar: ContratoPorFirmar[],
  recordatorios: ReturnType<typeof propio>[] = [],
) =>
  construirVencimientos({
    hoy: HOY,
    declaraciones: [],
    sueldos: [{ periodo: '2027-01', nomina: null, pagados: false }],
    contratos: [],
    vacaciones: [],
    licencias: [],
    porFirmar,
    recordatorios,
  });

describe('construirRecordatorios', () => {
  it('junta los del mismo tipo y día; uno solo conserva su nombre y su enlace', () => {
    const filas = construirRecordatorios(
      vencimientos([
        firma(1, '2027-01-15'),
        firma(2, '2027-01-15'),
        firma(3, '2027-01-20'),
        firma(4, '2027-01-15', true),
      ]),
      HOY,
    );
    expect(filas.map(({ titulo, ruta }) => [titulo, ruta])).toEqual([
      ['Firmar 2 contratos', '/vencimientos'],
      ['Registrar en la DT el contrato de Persona 4', '/empleados/4/contrato/4'],
      ['Firmar el contrato de Persona 3', '/empleados/3/contrato/3'],
    ]);
  });

  it('los propios nunca se juntan, y deja fuera plazos del mes, vencidos y listos', () => {
    const lista = vencimientos(
      [firma(1, '2027-01-08')],
      [propio(1, HOY), propio(2, HOY), propio(3, '2027-01-12', true)],
    );
    expect(construirRecordatorios(lista, HOY).map((f) => [f.titulo, f.cuando, f.detalle])).toEqual([
      ['Llamar 1', 'Hoy', ''],
      ['Llamar 2', 'Hoy', ''],
    ]);
    // Lo recién marcado sigue a la vista para poder deshacerlo.
    const conMarcado = construirRecordatorios(lista, HOY, new Set([3]));
    expect(conMarcado[2]).toMatchObject({ cuando: 'Mañana', listo: true });
  });
});

describe('seccionesRecordatorios', () => {
  it('separa por semanas de lunes a domingo', () => {
    const secciones = (hoy: string, fechas: string[]) =>
      seccionesRecordatorios(
        construirRecordatorios(
          vencimientos(
            [],
            fechas.map((fecha, i) => propio(i + 1, fecha)),
          ),
          hoy,
        ),
        hoy,
      ).map(({ titulo, filas }) => [titulo, filas.length]);
    expect(secciones(HOY, [HOY, '2027-01-17', '2027-01-18', '2027-01-24', '2027-01-25'])).toEqual([
      ['Hoy', 1],
      ['Esta semana', 1],
      ['Próxima semana', 2],
      ['Más adelante', 1],
    ]);
    // En domingo no queda semana: mañana ya es la próxima.
    expect(secciones('2027-01-17', ['2027-01-17', '2027-01-18'])).toEqual([
      ['Hoy', 1],
      ['Próxima semana', 1],
    ]);
    expect(secciones(HOY, [])).toEqual([]);
  });
});
