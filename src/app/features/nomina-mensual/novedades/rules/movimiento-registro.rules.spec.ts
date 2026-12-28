import { describe, expect, it } from 'vitest';

import type { FormularioMovimiento, MovimientoVista } from '../models/movimiento-vista.model';
import {
  asignacionFicticia,
  CONCEPTO_DESCUENTO,
  conceptoFicticio,
  novedadFicticia,
} from '../testing/movimientos.fixtures';
import {
  asignacionDesdeFormulario,
  asignacionTerminada,
  asignacionTerminaEnPeriodo,
  cambiarTipoFormulario,
  cuotasDesdeFechas,
  formularioDesdeMovimiento,
  formularioInicial,
  hastaDesdeCuotas,
  novedadDesdeFormulario,
  validarFormularioMovimiento,
} from './movimiento-registro.rules';

const PERIODO = '2026-12';
const formulario = (datos: Partial<FormularioMovimiento>): FormularioMovimiento => ({
  ...formularioInicial(datos.tipo ?? 'mes', PERIODO, [1]),
  ...datos,
});
const vista = (datos: Partial<MovimientoVista>): MovimientoVista =>
  ({ idPersona: 1, novedad: null, asignacion: null, ...datos }) as MovimientoVista;

describe('validarFormularioMovimiento', () => {
  it('del mes: pide persona, concepto y monto', () => {
    expect(validarFormularioMovimiento(formulario({ personas: [] }), PERIODO)).toEqual({
      personas: 'Elija al menos a una persona.',
      idConcepto: 'Elija un concepto.',
      monto: 'Escriba un monto mayor que 0.',
    });
    expect(
      validarFormularioMovimiento(formulario({ idConcepto: 5, monto: 80_000 }), PERIODO),
    ).toEqual({});
  });

  it.each([
    ['0 pesos', { monto: 0 }, { monto: 'Escriba un monto mayor que 0.' }],
    ['decimales', { monto: 1000.5 }, { monto: 'Use pesos, sin decimales.' }],
    ['otro mes', { fecha: '2026-11-30' }, { fecha: 'Debe ser un día de diciembre.' }],
    ['unidad sin cantidad', { unidad: 'horas' }, { cantidad: 'Escriba la cantidad.' }],
    [
      'cantidad sin unidad',
      { cantidad: 4 },
      { cantidad: 'Elija si son horas, días u otra unidad.' },
    ],
  ] as const)('del mes: rechaza %s', (_, datos, errores) => {
    const base = formulario({ idConcepto: 5, monto: 80_000, ...datos });
    expect(validarFormularioMovimiento(base, PERIODO)).toEqual(errores);
  });

  it.each([
    [
      'porcentaje sobre 100',
      { tipoValor: 'PORCENTAJE', monto: 101 },
      { monto: 'El porcentaje no puede superar 100.' },
    ],
    ['UF vacía', { tipoValor: 'UF', monto: null }, { monto: 'Escriba la cantidad en UF.' }],
    ['UF con decimales', { tipoValor: 'UF', monto: 1.25 }, {}],
    [
      'rango al revés',
      { hasta: '2026-11-30' },
      { hasta: 'Debe ser igual o posterior a la fecha desde.' },
    ],
    ['cuotas fuera de rango', { cuotas: 200 }, { cuotas: 'Use un número entre 1 y 120.' }],
  ] as const)('se repite: %s', (_, datos, errores) => {
    const base = formulario({ tipo: 'repite', idConcepto: 6, monto: 45_300, ...datos });
    expect(validarFormularioMovimiento(base, PERIODO)).toEqual(errores);
  });

  it('ausencia: pide motivo y días dentro del mes', () => {
    expect(validarFormularioMovimiento(formulario({ tipo: 'ausencia' }), PERIODO)).toEqual({
      motivo: 'Elija el motivo.',
      desde: 'Indique el primer día.',
      hasta: 'Indique el último día.',
    });
    expect(
      validarFormularioMovimiento(
        formulario({
          tipo: 'ausencia',
          motivo: 'PERMISO_LEGAL',
          desde: '2026-12-30',
          hasta: '2027-01-02',
        }),
        PERIODO,
      ),
    ).toEqual({ hasta: 'Llega hasta el fin de diciembre. Registre el resto en el mes siguiente.' });
  });

  it('ausencia: una licencia sin folio no se puede guardar', () => {
    const licencia = formulario({
      tipo: 'ausencia',
      motivo: 'LICENCIA_MEDICA',
      desde: '2026-12-01',
      hasta: '2026-12-03',
    });
    expect(validarFormularioMovimiento(licencia, PERIODO)).toEqual({
      referencia: 'Escriba el folio de la licencia.',
    });
  });
});

describe('cuotas', () => {
  it('termina el último día del mes de la última cuota', () => {
    expect(hastaDesdeCuotas('2026-12-01', 1)).toBe('2026-12-31');
    expect(hastaDesdeCuotas('2026-12-01', 3)).toBe('2027-02-28');
    expect(hastaDesdeCuotas('2027-12-15', 3)).toBe('2028-02-29');
    expect(hastaDesdeCuotas('', 3)).toBe('');
    expect(hastaDesdeCuotas('2026-12-01', null)).toBe('');
  });

  it('se deducen solo cuando el rango cierra un mes', () => {
    expect(cuotasDesdeFechas('2026-12-01', '2027-02-28')).toBe(3);
    expect(cuotasDesdeFechas('2026-12-01', '2027-02-15')).toBeNull();
    expect(cuotasDesdeFechas('2026-12-01', '')).toBeNull();
  });
});

describe('novedadDesdeFormulario', () => {
  it('el signo sale del concepto', () => {
    const datos = formulario({ idConcepto: 6, monto: 30_000 });
    expect(novedadDesdeFormulario(datos, 1, PERIODO, CONCEPTO_DESCUENTO)).toMatchObject({
      categoria: 'haber_variable',
      tipoMovimiento: 'descuento',
      monto: 30_000,
      origen: 'manual',
    });
    expect(novedadDesdeFormulario(datos, 1, PERIODO, conceptoFicticio()).tipoMovimiento).toBe(
      'haber',
    );
  });

  it('al editar conserva categoría y origen mientras no cambie el concepto', () => {
    const original = novedadFicticia({
      categoria: 'anticipo_descuento_unico',
      tipoMovimiento: 'descuento',
      origen: 'importacion',
    });
    const mismo = formulario({ idConcepto: 5, monto: 90_000 });
    expect(novedadDesdeFormulario(mismo, 1, PERIODO, conceptoFicticio(), original)).toMatchObject({
      categoria: 'anticipo_descuento_unico',
      tipoMovimiento: 'descuento',
      origen: 'importacion',
    });
    const otro = formulario({ idConcepto: 7, monto: 90_000 });
    expect(novedadDesdeFormulario(otro, 1, PERIODO, conceptoFicticio(), original)).toMatchObject({
      categoria: 'haber_variable',
      tipoMovimiento: 'haber',
      origen: 'importacion',
    });
  });

  // Dirección del Trabajo: en el permiso sin goce acordado el empleador no paga esos días.
  it.each([
    ['PERMISO_SIN_GOCE', 'ausencia_descuento_tiempo', 'descuento'],
    ['AUSENCIA_INJUSTIFICADA', 'ausencia_descuento_tiempo', 'descuento'],
    ['PERMISO_LEGAL', 'licencia_permiso', 'informativo'],
  ] as const)('%s guarda %s', (motivo, categoria, tipoMovimiento) => {
    const datos = formulario({
      tipo: 'ausencia',
      motivo,
      desde: '2026-12-10',
      hasta: '2026-12-12',
    });
    expect(novedadDesdeFormulario(datos, 1, PERIODO, null)).toMatchObject({
      categoria,
      tipoMovimiento,
      cantidad: 3,
      unidad: 'dias',
      monto: null,
      idConcepto: null,
      fechaEvento: '2026-12-10',
      codigoMotivoAusencia: motivo,
    });
  });
});

describe('lo que se repite', () => {
  it('guarda el valor en el campo de su unidad', () => {
    const base = { tipo: 'repite', idConcepto: 6, monto: 2.5 } as const;
    expect(
      asignacionDesdeFormulario(formulario({ ...base, tipoValor: 'UF' }), 1, CONCEPTO_DESCUENTO),
    ).toMatchObject({
      monto: null,
      porcentaje: null,
      valorMoneda: 2.5,
      vigenciaInicio: '2026-12-01',
      vigenciaFin: null,
    });
    expect(
      asignacionDesdeFormulario(formulario({ ...base, tipoValor: 'PORCENTAJE' }), 1, null),
    ).toMatchObject({
      monto: null,
      porcentaje: 2.5,
      valorMoneda: null,
    });
  });

  it('lo que venía de antes termina a fin de mes; lo que recién empieza se anula', () => {
    expect(asignacionTerminaEnPeriodo({ vigenciaInicio: '2026-06-01' }, PERIODO)).toBe(true);
    expect(asignacionTerminaEnPeriodo({ vigenciaInicio: '2026-12-01' }, PERIODO)).toBe(false);
    expect(asignacionTerminada(asignacionFicticia(), PERIODO)).toMatchObject({
      vigenciaInicio: '2026-06-01',
      vigenciaFin: '2026-12-31',
      estado: true,
      monto: 45_300,
    });
  });
});

describe('formularioDesdeMovimiento', () => {
  it('vuelve a armar una ausencia desde sus días', () => {
    const novedad = novedadFicticia({
      idConcepto: null,
      codigoMotivoAusencia: 'PERMISO_LEGAL',
      categoria: 'licencia_permiso',
      cantidad: 3,
      unidad: 'dias',
      monto: null,
      fechaEvento: '2026-12-10',
    });
    expect(formularioDesdeMovimiento(vista({ tipo: 'ausencia', novedad }), PERIODO)).toMatchObject({
      motivo: 'PERMISO_LEGAL',
      desde: '2026-12-10',
      hasta: '2026-12-12',
      cantidad: null,
      unidad: '',
    });
  });

  it('una unidad antigua que la base ya no admite queda sin elegir', () => {
    const novedad = novedadFicticia({ cantidad: 4, unidad: 'hrs' });
    expect(formularioDesdeMovimiento(vista({ tipo: 'mes', novedad }), PERIODO)).toMatchObject({
      cantidad: 4,
      unidad: '',
      monto: 80_000,
    });
  });

  it('lo que se repite trae su unidad y sus cuotas', () => {
    const asignacion = asignacionFicticia({ tipoValor: 'UTM', monto: null, valorMoneda: 1.5 });
    expect(formularioDesdeMovimiento(vista({ tipo: 'repite', asignacion }), PERIODO)).toMatchObject(
      {
        tipoValor: 'UTM',
        monto: 1.5,
        cuotas: 24,
      },
    );
  });
});

it('al cambiar el tipo conserva a quién y descarta lo que ya no aplica', () => {
  const del = formulario({
    personas: [1, 2],
    idConcepto: 5,
    monto: 10,
    fecha: '2026-12-02',
    autorizaOtraPersona: true,
  });
  expect(cambiarTipoFormulario(del, 'repite', PERIODO)).toMatchObject({
    personas: [1, 2],
    idConcepto: 5,
    monto: 10,
    fecha: '',
    desde: '2026-12-01',
    autorizaOtraPersona: false,
  });
  expect(cambiarTipoFormulario(del, 'ausencia', PERIODO)).toMatchObject({
    personas: [1, 2],
    idConcepto: null,
    monto: null,
    desde: '',
    autorizaOtraPersona: true,
  });
  expect(cambiarTipoFormulario(del, 'mes', PERIODO)).toBe(del);
});

describe('horas extra: se registran en horas', () => {
  const HORAS_EXTRA = conceptoFicticio({ idConcepto: 3, codigo: 'HORAS_EXTRAS' });
  const validar = (datos: Partial<FormularioMovimiento>) =>
    validarFormularioMovimiento(formulario({ idConcepto: 3, ...datos }), PERIODO, HORAS_EXTRA);

  it('bastan las horas, sin monto ni unidad', () => {
    expect(validar({ cantidad: 6.5 })).toEqual({});
    expect(validar({})).toEqual({ cantidad: 'Escriba las horas.' });
    expect(validar({ cantidad: 0 })).toEqual({ cantidad: 'Escriba las horas.' });
  });

  it('el monto escrito sigue siendo válido y se revisa', () => {
    expect(validar({ monto: 30_000 })).toEqual({});
    expect(validar({ cantidad: 6, monto: 10.5 })).toEqual({ monto: 'Use pesos, sin decimales.' });
  });

  it('si se repite todos los meses pide el monto', () => {
    expect(validar({ tipo: 'repite', desde: '2026-12-01', cantidad: 6 })).toHaveProperty('monto');
  });

  it('guarda la cantidad en horas y el monto vacío', () => {
    const datos = formulario({ idConcepto: 3, cantidad: 6 });
    expect(novedadDesdeFormulario(datos, 1, PERIODO, HORAS_EXTRA)).toMatchObject({
      categoria: 'haber_variable',
      tipoMovimiento: 'haber',
      cantidad: 6,
      unidad: 'horas',
      monto: null,
    });
  });
});
