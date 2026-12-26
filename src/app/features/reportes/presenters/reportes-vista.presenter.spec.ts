import { describe, expect, it } from 'vitest';

import { datosFicticios, solicitudFicticia } from '../../vacaciones/testing/vacaciones.fixtures';
import { sumarPorPersona } from '../rules/remuneraciones-mes.rules';
import {
  empleadoFicticio,
  licenciaFicticia,
  liquidacionFicticia,
} from '../testing/reportes.fixtures';
import { COLUMNAS_REPORTE, filasCsv, filtrosReporte, sumar } from '../utils/reportes-grid.config';
import {
  centrosCostoPorPersona,
  filasAusencias,
  filasCambios,
  filasCostoCentro,
  filasRemuneraciones,
  vacacionesPorPagar,
} from './reportes-vista.presenter';

const personas = (...filas: Parameters<typeof liquidacionFicticia>[0][]) =>
  sumarPorPersona(filas.map(liquidacionFicticia), new Map());

describe('presenter de reportes', () => {
  it('costo empresa = haberes + aportes', () => {
    expect(filasRemuneraciones(personas({}))[0].costo).toBe(1_050_000);
  });

  it('agrupa el costo por centro de costo con su promedio', () => {
    const filas = filasCostoCentro(
      personas(
        { centroCosto: 'Bodega' },
        { idPersona: 2, centroCosto: 'Bodega', haberes: 500_000, aportes: 0 },
      ),
    );
    expect(filas).toEqual([
      expect.objectContaining({
        nombre: 'Bodega',
        trabajadores: 2,
        costo: 1_550_000,
        promedio: 775_000,
      }),
    ]);
    expect(filasCostoCentro([])).toEqual([]);
  });

  it('compara el líquido, con quien entra, quien sale y el líquido anterior en cero', () => {
    const filas = filasCambios(
      personas({ liquido: 900_000 }, { idPersona: 2 }, { idPersona: 4, liquido: 10 }),
      personas({}, { idPersona: 3 }, { idPersona: 4, liquido: 0 }),
    );
    const por = new Map(filas.map((f) => [f.id, f]));
    expect(por.get('1')).toMatchObject({ diferencia: 100_000, variacion: 12.5 });
    expect(por.get('2')).toMatchObject({ anterior: null, variacion: null });
    expect(por.get('3')).toMatchObject({ actual: null, diferencia: -800_000, variacion: null });
    expect(por.get('4')).toMatchObject({ anterior: 0, variacion: null });
  });

  it('sin mes anterior no compara', () => {
    expect(filasCambios(personas({}), [])).toEqual([]);
  });

  it('valoriza vacaciones; sin sueldo en pesos queda fuera del total', () => {
    const datos = datosFicticios({ solicitudes: [] });
    datos.personas[0].datos.saldoInicialFecha = '2026-12-01';
    datos.personas[0].datos.saldoInicialDias = 5;
    const enPesos = vacacionesPorPagar(datos, [empleadoFicticio()], '2026-12-25');
    expect(enPesos.filas[0].valor).toBeGreaterThan(0);
    expect(enPesos).toMatchObject({ sinSueldo: 0, sinSaldo: 0 });

    for (const empleado of [
      empleadoFicticio({ monedaContrato: 'UF' }),
      empleadoFicticio({ sueldoBase: 0 }),
    ]) {
      const vista = vacacionesPorPagar(datos, [empleado], '2026-12-25');
      expect(vista.filas[0].valor).toBeNull();
      expect(vista.sinSueldo).toBe(1);
    }
  });

  it('quien no tiene saldo de partida va marcado y fuera del total', () => {
    const vista = vacacionesPorPagar(
      datosFicticios({ solicitudes: [] }),
      [empleadoFicticio()],
      '2026-12-25',
    );
    expect(vista.filas[0].sinSaldo).toBe(true);
    expect(vista.sinSaldo).toBe(1);
    expect(sumar(vista.filas, 'valor')).toBe(0);
    expect(sumar(vista.filas, 'dias')).toBe(0);
  });

  it('junta vacaciones aprobadas y licencias registradas, sin tipo ni observación', () => {
    const filas = filasAusencias(
      datosFicticios({
        solicitudes: [
          solicitudFicticia({ estado: 'aprobada' }),
          solicitudFicticia({ id: 2, estado: 'pendiente' }),
          solicitudFicticia({
            id: 3,
            estado: 'aprobada',
            desde: '2025-01-06',
            hasta: '2025-01-10',
          }),
        ],
      }),
      [
        licenciaFicticia(),
        licenciaFicticia({ idLicencia: 2, estado: 'rechazada' }),
        licenciaFicticia({ idLicencia: 3, estado: 'pendiente_revision' }),
        licenciaFicticia({ idLicencia: 4, fechaTermino: null }),
      ],
      [empleadoFicticio()],
      '2026-12-25',
    );
    expect(filas.map((f) => [f.id, f.motivo, f.corridos])).toEqual([
      ['v1', 'Vacaciones', 12],
      ['l1', 'Licencia médica', 5],
    ]);
    // El centro de costo de la ficha, no el departamento que trae Vacaciones.
    expect(filas.map((f) => f.area)).toEqual(['CC Norte', 'CC Norte']);
    expect(JSON.stringify(filas)).not.toMatch(/comun|reservada/);
  });

  it('sin centros de costo no hay filtro', () => {
    const filtros = filtrosReporte('remuneraciones', [{ id: '1', nombre: 'Ana Prueba' }], '');
    expect(filtros.map((f) => f.id)).toEqual(['busqueda']);
  });

  it('el archivo lleva el centro de costo en su columna', () => {
    const [cabecera, fila] = filasCsv(
      filasRemuneraciones(personas({ centroCosto: 'Bodega' })),
      COLUMNAS_REPORTE.remuneraciones,
    );
    expect(cabecera.slice(0, 3)).toEqual(['Trabajador', 'Centro de costo', 'Haberes']);
    expect(fila.slice(0, 2)).toEqual(['Ana Prueba Rojas', 'Bodega']);
  });

  it('las vacaciones aprobadas a futuro todavía se deben', () => {
    const datos = datosFicticios({
      solicitudes: [
        solicitudFicticia({ estado: 'aprobada', desde: '2027-02-01', hasta: '2027-02-05' }),
      ],
    });
    datos.personas[0].datos.saldoInicialFecha = '2026-12-25';
    datos.personas[0].datos.saldoInicialDias = 10;
    const conFuturas = vacacionesPorPagar(datos, [empleadoFicticio()], '2026-12-25');
    const sinNada = { ...datos, solicitudes: [] };
    const base = vacacionesPorPagar(sinNada, [empleadoFicticio()], '2026-12-25');
    expect(base.filas[0].area).toBe('CC Norte');
    expect(base.filas[0].dias).toBeGreaterThan(0);
    expect(conFuturas.filas[0].dias).toBe(base.filas[0].dias);
    expect(conFuturas.filas[0].valor).toBe(base.filas[0].valor);
  });

  it('sin sueldo en pesos tampoco suma en los días', () => {
    const datos = datosFicticios({ solicitudes: [] });
    datos.personas[0].datos.saldoInicialFecha = '2026-12-01';
    datos.personas[0].datos.saldoInicialDias = 5;
    const vista = vacacionesPorPagar(
      datos,
      [empleadoFicticio({ monedaContrato: 'UF' })],
      '2026-12-25',
    );
    expect(sumar(vista.filas, 'dias')).toBe(0);
    expect(sumar(vista.filas, 'corridos')).toBe(0);
  });

  it('con dos contratos vale el centro de costo del más reciente', () => {
    const nuevo = empleadoFicticio({
      idContrato: 11,
      departamento: 'Taller',
      fechaIngreso: '2026-01-01',
    });
    const viejo = empleadoFicticio({ departamento: 'Bodega', fechaIngreso: '2020-01-01' });
    expect(centrosCostoPorPersona([nuevo, viejo]).get(1)).toBe('Taller');
    expect(centrosCostoPorPersona([viejo, nuevo]).get(1)).toBe('Taller');
  });
});
