import { describe, expect, it } from 'vitest';

import { fichaDePrueba } from '../testing/ficha-empleado.fixture';
import { datosFichaListado } from './empleado-listado-ficha.mapper';
import { mapPersonaFactorToEmpleado } from './empleado-listado.mapper';

const catalogos = { entidadesSalud: [{ value: 1, label: 'Fonasa' }] } as Parameters<
  typeof datosFichaListado
>[1];

describe('datos de la ficha para el listado', () => {
  it('traduce contrato, jornada, régimen y salud', () => {
    expect(datosFichaListado(fichaDePrueba(), catalogos, undefined)).toEqual({
      tipoContrato: 'Indefinido',
      jornada: '42 horas en 5 días',
      regimenPrevisional: 'AFP',
      salud: 'Fonasa',
      pendientes: undefined,
    });
  });

  it('a honorarios no le inventa una jornada, y lo que no está queda sin dato', () => {
    const ficha = fichaDePrueba();
    Object.assign(ficha.valoresGuardados.contrato, { relacionLaboral: 'HONORARIOS' });
    Object.assign(ficha.valoresGuardados.previsionSalud, {
      tipoRegimenPrevisional: null,
      idSalud: null,
    });
    expect(datosFichaListado(ficha, catalogos, undefined)).toMatchObject({
      tipoContrato: 'Honorarios',
      jornada: undefined,
      regimenPrevisional: undefined,
      salud: undefined,
    });
  });
});

describe('apellidos y nombres', () => {
  const mapear = (fila: Record<string, unknown>) =>
    mapPersonaFactorToEmpleado(
      { id_persona: 1, ...fila } as Parameters<typeof mapPersonaFactorToEmpleado>[0],
      new Map(),
    );

  it('vienen separados de la base, aunque sean compuestos', () => {
    expect(
      mapear({ nombres: 'María José', apellido_paterno: 'De la Fuente', apellido_materno: 'Soto' }),
    ).toMatchObject({ apellidos: 'De la Fuente Soto', nombres: 'María José' });
  });

  it('sin apellidos no parte el nombre', () => {
    expect(mapear({ nombres: 'Ana Rojas' }).apellidos).toBeUndefined();
  });
});
