import { describe, expect, it } from 'vitest';

import {
  mapFilaEmpleado,
  pendientesDesdeFaltantes,
  type FilaEmpleadoDb,
} from './empleado-listado-pagina.mapper';

const fila = (over: Partial<FilaEmpleadoDb> = {}): FilaEmpleadoDb => ({
  id_persona: 7,
  id_contrato: 70,
  rut: '11111111',
  dv: '1',
  nombres: 'Ana',
  apellido_paterno: 'Rojas',
  apellido_materno: null,
  cargo: 'Analista',
  departamento: 'Operaciones',
  centro_costo: 'CC Norte',
  fecha_inicio: '2024-01-15',
  sueldo_base: 900000,
  moneda: 'CLP',
  estado: 'ACTIVO',
  estado_ficha: 'VALIDO',
  apto_registrado: true,
  paso_alta: null,
  honorarios: false,
  tipo_contrato: 'Indefinido',
  jornada: '42 horas en 5 días',
  regimen_previsional: 'AFP',
  salud: 'Fonasa',
  faltan: [],
  ...over,
});

describe('mapFilaEmpleado', () => {
  it('una ficha completa queda al 100 %, con departamento y centro de costo por separado', () => {
    expect(mapFilaEmpleado(fila())).toMatchObject({
      id: 7,
      idContrato: 70,
      estado: 'activo',
      departamento: 'CC Norte',
      departamentoEmpresa: 'Operaciones',
      sueldoBase: 900000,
      monedaContrato: 'CLP',
      tipoContrato: 'Indefinido',
      pendientes: [],
      completitud: { porcentaje: 100, completa: true, participaEnNomina: true },
    });
  });

  it('cuenta los bloques con algo pendiente', () => {
    const { completitud } = mapFilaEmpleado(fila({ faltan: ['contact.commune', 'personal.sex'] }));
    expect(completitud).toMatchObject({ porcentaje: 80, bloquesPendientes: ['general'] });
  });

  it('a honorarios no se le cuentan previsión ni pago', () => {
    const { completitud } = mapFilaEmpleado(
      fila({ honorarios: true, faltan: ['honorarios.amount'] }),
    );
    expect(completitud).toMatchObject({
      totalBloques: 3,
      bloquesCompletos: 2,
      bloquesPendientes: ['remuneracion'],
      participaEnNomina: false,
    });
  });

  it('en un alta sin terminar no lista pendientes, y sin contrato no inventa datos', () => {
    const empleado = mapFilaEmpleado(
      fila({
        paso_alta: 2,
        id_contrato: null,
        departamento: null,
        centro_costo: null,
        fecha_inicio: null,
        sueldo_base: null,
        moneda: null,
        tipo_contrato: null,
        faltan: ['contract.start-date'],
      }),
    );
    expect(empleado.pendientes).toBeUndefined();
    expect(empleado).toMatchObject({ pasoAltaAvanzada: 2, sueldoBase: 0 });
    expect(empleado.tipoContrato).toBeUndefined();
  });

  it('banco, tipo y número de cuenta son un solo pendiente', () => {
    expect(
      pendientesDesdeFaltantes(['bank.bank', 'bank.account-type', 'bank.account-number']),
    ).toEqual([{ id: 'cuenta', texto: 'Falta la cuenta bancaria' }]);
  });
});
