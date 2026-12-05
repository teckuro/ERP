import { describe, expect, it } from 'vitest';

import type { EmpleadoListado } from '../models/empleado-listado.model';
import {
  aptitudRegistradaDesactualizada,
  calcularCompletitudFicha,
  fichaRequiereAtencion,
  resolverAptitudFicha,
  type ResolverAptitudInput,
} from './empleado-completitud-ficha.rules';
import {
  evaluarDiagnosticoFichaEmpleado,
  type EmpleadoFichaValidacionSnapshot,
} from './empleado-ficha-validacion.rules';

const COMPLETO: EmpleadoFichaValidacionSnapshot = {
  origenCreacion: 'avanzado',
  relacionLaboral: 'CONTRATO',
  estado: 'activo',
  rut: '11.111.111-1',
  nombres: 'Ana',
  apellidoPaterno: 'Rojas',
  fechaNacimiento: '1990-03-02',
  sexo: 'F',
  idPais: 1,
  estadoCivil: 'SOLTERO',
  email: 'ana@example.test',
  telefono: '912345678',
  idComuna: 1,
  idSucursal: 1,
  cargo: 'Analista',
  fechaContrato: '2024-01-15',
  fechaIngreso: '2024-01-15',
  tipoContrato: 'INDEFINIDO',
  idTipoTrabajador: 1,
  idTipoJornada: 1,
  sueldoBase: 900000,
  idMoneda: 1,
  horasSemanales: 42,
  diasSemanales: 5,
  tipoPrevision: 'AFP',
  idAfp: 1,
  idSalud: 1,
  tipoSalud: 'FONASA',
  idMonedaPlan: 1,
  idBanco: 1,
  idTipoCuentaBancaria: 1,
  numeroCuenta: '123456',
};

const completitud = (over: Partial<EmpleadoFichaValidacionSnapshot> = {}) => {
  return calcularCompletitudFicha(evaluarDiagnosticoFichaEmpleado({ ...COMPLETO, ...over }));
};

describe('calcularCompletitudFicha (REQ-020)', () => {
  it('ficha con todos sus datos: 100 %', () => {
    expect(completitud()).toEqual({
      porcentaje: 100,
      bloquesCompletos: 5,
      totalBloques: 5,
      completa: true,
      bloquesPendientes: [],
      participaEnNomina: true,
    });
  });

  it('sin comuna, con 45 horas y sin sueldo: 2 de 5 bloques, 40 %', () => {
    const resultado = completitud({ idComuna: null, horasSemanales: 45, sueldoBase: 0 });

    expect(resultado.porcentaje).toBe(40);
    expect(resultado.bloquesPendientes).toEqual(['general', 'laboral', 'remuneracion']);
  });

  it.each(['suspendido', 'inactivo', 'en_proceso'] as const)(
    'el estado %s no baja la completitud: no es un dato de la ficha',
    (estado) => {
      expect(completitud({ estado }).completa).toBe(true);
    },
  );

  it('un alta sin terminar no baja el porcentaje por el paso pendiente', () => {
    expect(completitud({ pasoAltaAvanzada: 9 }).porcentaje).toBe(100);
  });

  it('un aviso no deja el bloque incompleto', () => {
    expect(completitud({ cargas: 2, idTramoCarga: null }).completa).toBe(true);
  });

  it('honorarios: previsión y pago no aplican y no bajan el porcentaje', () => {
    const resultado = completitud({
      relacionLaboral: 'HONORARIOS',
      tipoPrevision: 'NINGUNA',
      idBanco: null,
      numeroCuenta: '',
    });

    expect(resultado).toMatchObject({ porcentaje: 100, totalBloques: 3, participaEnNomina: false });
  });

  it('sin ítems no se considera completa', () => {
    expect(calcularCompletitudFicha({ items: [], relacionLaboral: null })).toMatchObject({
      porcentaje: 0,
      completa: false,
    });
  });
});

describe('resolverAptitudFicha (REQ-020)', () => {
  const apta: ResolverAptitudInput = {
    estado: 'activo',
    estadoFicha: 'VALIDO',
    pasoAltaAvanzada: null,
    aptoRegistrado: true,
    completitud: { completa: true, participaEnNomina: true },
  };

  it.each<[string, Partial<ResolverAptitudInput>, string]>([
    ['completa, activa y registrada', {}, 'apta'],
    ['registrada pero incompleta', { completitud: { completa: false, participaEnNomina: true } }, 'no_apta'],
    ['completa y activa sin registro', { aptoRegistrado: false }, 'por_validar'],
    ['completa en proceso', { estado: 'en_proceso', estadoFicha: 'INCOMPLETO', aptoRegistrado: false }, 'por_validar'],
    ['completa suspendida', { estado: 'suspendido' }, 'no_apta'],
    ['completa inactiva', { estado: 'inactivo' }, 'no_apta'],
    ['alta sin terminar', { pasoAltaAvanzada: 9 }, 'no_apta'],
    ['ficha en borrador', { estadoFicha: 'BORRADOR' }, 'no_apta'],
    ['honorarios', { completitud: { completa: true, participaEnNomina: false } }, 'no_aplica'],
    ['sin evaluar: confía en el registro', { completitud: null }, 'apta'],
    ['sin evaluar y sin registro', { completitud: null, aptoRegistrado: false }, 'no_apta'],
  ])('%s', (_caso, over, esperado) => {
    expect(resolverAptitudFicha({ ...apta, ...over })).toBe(esperado);
  });
});

describe('fichaRequiereAtencion', () => {
  const fila = (over: Partial<EmpleadoListado>): EmpleadoListado =>
    ({
      estado: 'activo',
      estadoFicha: 'INCOMPLETO',
      aptoParaRemuneraciones: false,
      pasoAltaAvanzada: null,
      ...over,
    }) as EmpleadoListado;

  it.each(['borrador', 'en_proceso', 'activo'] as const)('%s no apto: sí', (estado) => {
    expect(fichaRequiereAtencion(fila({ estado }))).toBe(true);
  });

  it.each(['suspendido', 'inactivo', 'desvinculado', 'bloqueado'] as const)('%s: no', (estado) => {
    expect(fichaRequiereAtencion(fila({ estado }))).toBe(false);
  });

  it('apto: no', () => {
    expect(fichaRequiereAtencion(fila({ estadoFicha: 'VALIDO', aptoParaRemuneraciones: true }))).toBe(false);
  });
});

describe('aptitudRegistradaDesactualizada (E1)', () => {
  it('solo si la base la tiene como apta y la regla ya no', () => {
    const registrada = { estadoFicha: 'VALIDO', aptoParaRemuneraciones: true } as const;

    expect(aptitudRegistradaDesactualizada(registrada, false)).toBe(true);
    expect(aptitudRegistradaDesactualizada(registrada, true)).toBe(false);
    expect(
      aptitudRegistradaDesactualizada({ estadoFicha: 'INCOMPLETO', aptoParaRemuneraciones: false }, false),
    ).toBe(false);
  });
});
