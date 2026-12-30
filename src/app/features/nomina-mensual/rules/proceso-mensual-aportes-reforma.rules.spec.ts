import type {
  ParametroGeneral,
  ParametrosGeneralesCatalogos,
  ReformaPrevisionalParametro,
} from '../../parametros-generales/models/parametro-general.model';
import type {
  EntradaMensualMotor,
  LiquidacionCalculada,
  MotorCalculoInput,
  NominaSnapshotCompletoView,
  ProcesoMensualPrevalidacion,
  TrabajadorMotorCalculoSnapshot,
} from '../models/proceso-mensual.model';
import { generarCalculoPreliminarPeriodo } from './proceso-mensual-motor.rules';
import { generarCalculoRectificacionPeriodo } from './proceso-mensual-motor-rectificacion.rules';
import {
  mapResultadoMotorToSnapshotPayload,
  mapTrabajadorSnapshotToLiquidacion,
} from './proceso-mensual-snapshot.rules';

function fila(
  id: number,
  vigenciaInicio: string,
  vigenciaFin: string | null,
  cuenta: number,
  crp: number,
  sisCev: number,
): ReformaPrevisionalParametro {
  return {
    idReformaPrevisionalParametro: id,
    periodo: null,
    vigenciaInicio,
    vigenciaFin,
    aporteEmpleadorTotal: cuenta + crp + sisCev,
    cuentaCapitalizacionIndividual: cuenta,
    cotizacionRentabilidadProtegida: crp,
    seguroSocialSisCev: sisCev,
    fappSeguroSocial: sisCev,
    fuente: null,
  };
}

const FILAS = [
  fila(1, '2025-08-01', '2026-07-31', 0.1, 0, 0.9),
  fila(2, '2026-08-01', '2027-07-31', 0.1, 0.9, 2.5),
  fila(3, '2027-08-01', null, 0.25, 1.5, 2.5),
];

function trabajador(
  over: Partial<TrabajadorMotorCalculoSnapshot> = {},
): TrabajadorMotorCalculoSnapshot {
  return {
    idPersona: 1,
    idContrato: 10,
    rut: '11.111.111-1',
    nombreCompleto: 'Persona de Prueba',
    estado: 'activo',
    aptoParaRemuneraciones: true,
    sueldoBase: 1_000_000,
    tipoContrato: 'INDEFINIDO',
    idAfp: 1,
    idSalud: 1,
    valorPlanSalud: null,
    monedaPlanSalud: null,
    adicionalGesUf: null,
    horasSemanales: 40,
    cargasFamiliares: 0,
    idTramoCarga: null,
    tipoGratificacion: null,
    gratificacionProporcional: null,
    fechaNacimiento: '1990-01-15',
    ...over,
  };
}

interface Caso {
  periodo?: string;
  trabajador?: Partial<TrabajadorMotorCalculoSnapshot>;
  filas?: ReformaPrevisionalParametro[];
  diasLicencia?: number;
  rentaAnterior?: number;
  rentaCesantia?: number;
  topeAfp?: number | null;
  topeCesantia?: number;
  metodoAusencias?: MotorCalculoInput['metodoDescuentoAusencias'];
  sis?: number | null;
}

function input(caso: Caso = {}): MotorCalculoInput {
  const periodo = caso.periodo ?? '2026-09';
  const prevalidacion = {
    periodo,
    estado: 'LISTO_PARA_CALCULO',
    bloqueos: [],
    advertencias: [],
  } as unknown as ProcesoMensualPrevalidacion;
  const catalogos = {
    afp: [
      {
        idAfp: 1,
        codigo: 'AFP',
        nombre: 'AFP Uno',
        tasaObligatoria: 10,
        comision: 1.1,
        sis: null,
        vigente: true,
      },
    ],
    isapres: [],
    saludInstituciones: [
      {
        idSalud: 1,
        codigo: 'FONASA',
        nombre: 'Fonasa',
        tipo: 'FONASA',
        porcentajeCotizacion: 7,
        vigente: true,
      },
    ],
    tramosCarga: [],
    tablaImpuestoUnico: [{ id: 1, tramo: 1, desde: 0, hasta: 99_999_999, factor: 0, rebaja: 0 }],
    reformaPrevisional: caso.filas ?? FILAS,
    ley16744Parametros: [{ idLey16744Parametro: 1, cotizacionBasicaEmpleador: 0.9, vigente: true }],
    afcParametros: [
      {
        codigoTipoContrato: 'INDEFINIDO',
        aplicaSeguro: true,
        aplicaTrabajador: true,
        tasaTrabajador: 0.6,
        tasaEmpleador: 2.4,
        periodo,
        vigenciaInicio: `${periodo}-01`,
        vigenciaFin: null,
      },
      {
        codigoTipoContrato: 'PLAZO_FIJO',
        aplicaSeguro: true,
        aplicaTrabajador: false,
        tasaTrabajador: 0,
        tasaEmpleador: 3,
        periodo,
        vigenciaInicio: `${periodo}-01`,
        vigenciaFin: null,
      },
    ],
  } as unknown as ParametrosGeneralesCatalogos;
  const licencia = caso.diasLicencia
    ? [
        {
          idEntrada: 'l1',
          idPersona: 1,
          periodo,
          tipoEntrada: 'licencia',
          categoria: 'licencia_permiso',
          cantidad: caso.diasLicencia,
          metadata: { licenciaMedica: true },
        } as unknown as EntradaMensualMotor,
      ]
    : [];
  return {
    periodo,
    preNomina: {
      estado: 'GENERADA',
      codigosBloqueo: [],
      codigosAdvertencia: [],
    } as unknown as MotorCalculoInput['preNomina'],
    prevalidacion,
    parametrosPeriodo: {
      periodo,
      sis: caso.sis === undefined ? 1.78 : caso.sis,
      sanna: 0.03,
      saludObligatoria: 7,
      gratificacion: false,
      topeAfp: caso.topeAfp ?? null,
      topeCesantia: caso.topeCesantia ?? null,
      afcEmpleadorIndefinidoOnceAnosMas: 0.8,
    } as unknown as ParametroGeneral,
    catalogos,
    trabajadores: [trabajador(caso.trabajador)],
    recurrentes: [],
    entradasMensuales: licencia,
    empresaLey16744: null,
    metodoDescuentoAusencias: caso.metodoAusencias,
    ...(caso.rentaAnterior != null
      ? { rentasImponiblesMesAnterior: new Map([[1, caso.rentaAnterior]]) }
      : {}),
    ...(caso.rentaCesantia != null
      ? { rentasCesantiaMesAnterior: new Map([[1, caso.rentaCesantia]]) }
      : {}),
  };
}

function calcular(caso: Caso = {}): LiquidacionCalculada {
  return generarCalculoPreliminarPeriodo(input(caso), '2026-09-30T00:00:00Z').liquidaciones[0];
}

function aportes(l: LiquidacionCalculada) {
  return {
    sis: l.cotizacionSis,
    cev: l.cotizacionExpectativaVida,
    crp: l.cotizacionRentabilidadProtegida,
    cuenta: l.cotizacionCuentaIndividualEmpleador,
  };
}

const codigos = (l: LiquidacionCalculada) => l.issues.map((i) => i.codigo);

describe('aportes del empleador de la reforma previsional (Ley 21.735)', () => {
  it('2026-09: CEV es 2,5 menos el SIS', () => {
    expect(aportes(calcular())).toEqual({ sis: 17_800, cev: 7_200, crp: 9_000, cuenta: 1_000 });
  });

  it('2026-07: CEV 0,9 sin SIS incluido y sin rentabilidad protegida', () => {
    expect(aportes(calcular({ periodo: '2026-07' }))).toEqual({
      sis: 17_800,
      cev: 9_000,
      crp: 0,
      cuenta: 1_000,
    });
  });

  it('2027-08: 0,25 + 1,5 + 2,5', () => {
    const l = calcular({ periodo: '2027-08' });
    expect(aportes(l)).toMatchObject({ cuenta: 2_500, crp: 15_000 });
    expect(l.cotizacionSis + (l.cotizacionExpectativaVida ?? 0)).toBe(25_000);
  });

  it('antes de 2025-08 sin fila: sin aporte ni advertencia', () => {
    const l = calcular({ periodo: '2025-07' });
    expect(aportes(l)).toMatchObject({ cev: 0, crp: 0, cuenta: 0 });
    expect(codigos(l)).not.toContain('REFORMA_PREVISIONAL_NO_DISPONIBLE');
  });

  it('desde 2025-08 sin fila: advertencia', () => {
    const l = calcular({ filas: [] });
    expect(aportes(l)).toMatchObject({ cev: 0, crp: 0, cuenta: 0 });
    expect(l.issues).toContainEqual(
      expect.objectContaining({
        codigo: 'REFORMA_PREVISIONAL_NO_DISPONIBLE',
        severidad: 'ADVERTENCIA',
      }),
    );
  });

  it('SIS mayor que el seguro social: CEV 0 con advertencia', () => {
    const l = calcular({ sis: 2.6 });
    expect(l.cotizacionExpectativaVida).toBe(0);
    expect(codigos(l)).toContain('SIS_SUPERA_SEGURO_SOCIAL');
  });

  it('calcula sobre la renta topada', () => {
    expect(aportes(calcular({ topeAfp: 500_000 }))).toEqual({
      sis: 8_900,
      cev: 3_600,
      crp: 4_500,
      cuenta: 500,
    });
  });

  it('pensionado: sin SIS ni aportes, y sin SIS no bloquea', () => {
    const l = calcular({ trabajador: { pensionado: true }, sis: null });
    expect(aportes(l)).toEqual({ sis: 0, cev: 0, crp: 0, cuenta: 0 });
    expect(codigos(l)).not.toContain('FALTA_SIS');
  });

  it('pensionado por invalidez parcial: sin SIS, con los aportes', () => {
    const l = calcular({ trabajador: { pensionado: true, pensionadoInvalidezParcial: true } });
    expect(aportes(l)).toEqual({ sis: 0, cev: 7_200, crp: 9_000, cuenta: 1_000 });
  });

  it('65 años cumplidos al primer día del mes: excluido', () => {
    expect(aportes(calcular({ trabajador: { fechaNacimiento: '1961-09-01' } }))).toEqual({
      sis: 0,
      cev: 0,
      crp: 0,
      cuenta: 0,
    });
  });

  it('cumple 65 el día 2: todavía paga', () => {
    expect(calcular({ trabajador: { fechaNacimiento: '1961-09-02' } }).cotizacionSis).toBe(17_800);
  });

  it('mujer de 62 años que sigue cotizando: paga', () => {
    expect(aportes(calcular({ trabajador: { fechaNacimiento: '1964-03-10' } }))).toEqual({
      sis: 17_800,
      cev: 7_200,
      crp: 9_000,
      cuenta: 1_000,
    });
  });

  it('sin fecha de nacimiento se cobra', () => {
    expect(calcular({ trabajador: { fechaNacimiento: null } }).cotizacionSis).toBe(17_800);
  });

  it('no cambian descuentos, base tributable ni líquido', () => {
    const con = calcular();
    const sin = calcular({ filas: [] });
    expect([con.totalDescuentos, con.baseTributable, con.liquidoAPago]).toEqual([
      sin.totalDescuentos,
      sin.baseTributable,
      sin.liquidoAPago,
    ]);
  });
});

describe('licencia médica: SIS y expectativa de vida sobre RI + RIMA (desde 2026-08)', () => {
  it('licencia parcial', () => {
    const l = calcular({ diasLicencia: 12, rentaAnterior: 1_000_000 });
    expect(l.baseImponiblePrevisional).toBe(600_000);
    expect(aportes(l)).toEqual({ sis: 17_800, cev: 7_200, crp: 5_400, cuenta: 600 });
    expect(l.trazabilidad).toContainEqual(
      expect.objectContaining({ codigo: 'RIMA_LICENCIA_APLICADA', valorResultado: 400_000 }),
    );
  });

  it('no avisa que la licencia médica no altera montos: sí rebaja el sueldo', () => {
    const l = calcular({ diasLicencia: 12, rentaAnterior: 1_000_000 });
    expect(codigos(l)).not.toContain('ENTRADA_NO_SOPORTADA');
  });

  it('licencia de mes completo', () => {
    const l = calcular({ diasLicencia: 30, rentaAnterior: 1_000_000 });
    expect(l.baseImponiblePrevisional).toBe(0);
    expect(aportes(l)).toEqual({ sis: 17_800, cev: 7_200, crp: 0, cuenta: 0 });
  });

  it('RI + RIMA no supera el tope', () => {
    // 600.000 del mes + 320.000 de licencia pasan el tope de 800.000.
    const l = calcular({ diasLicencia: 12, rentaAnterior: 800_000, topeAfp: 800_000 });
    expect(aportes(l)).toEqual({ sis: 14_240, cev: 5_760, crp: 5_400, cuenta: 600 });
  });

  it('la renta anterior tampoco supera el tope', () => {
    // 1.200.000 ÷ 30 × 12 = 480.000, más 600.000 del mes.
    const l = calcular({ diasLicencia: 12, rentaAnterior: 3_000_000, topeAfp: 1_200_000 });
    expect(aportes(l)).toEqual({ sis: 19_224, cev: 7_776, crp: 5_400, cuenta: 600 });
  });

  it('sin renta anterior: calcula sobre RI y advierte', () => {
    const l = calcular({ diasLicencia: 12 });
    expect(aportes(l)).toEqual({ sis: 10_680, cev: 4_320, crp: 5_400, cuenta: 600 });
    expect(l.issues).toContainEqual(
      expect.objectContaining({ codigo: 'RIMA_NO_DISPONIBLE', severidad: 'ADVERTENCIA' }),
    );
  });

  it('antes de 2026-08 no usa la RIMA ni advierte', () => {
    // Julio paga 31 - 12 = 19 días.
    const l = calcular({ periodo: '2026-07', diasLicencia: 12, rentaAnterior: 1_000_000 });
    expect(aportes(l)).toEqual({ sis: 11_273, cev: 5_700, crp: 0, cuenta: 633 });
    expect(codigos(l)).not.toContain('RIMA_NO_DISPONIBLE');
  });

  it('la RIMA no cambia el líquido', () => {
    expect(calcular({ diasLicencia: 12, rentaAnterior: 1_000_000 }).liquidoAPago).toBe(
      calcular({ diasLicencia: 12 }).liquidoAPago,
    );
  });
});

/**
 * AFC, «Qué debo hacer cuando un trabajador presenta una licencia médica»: la empresa aporta por
 * los días trabajados sobre la renta del mes y por los de licencia sobre la del mes anterior. El
 * 0,6 % del trabajador va solo sobre los días trabajados.
 */
describe('licencia médica: seguro de cesantía de la empresa', () => {
  const cesantia = (caso: Caso) => {
    const l = calcular(caso);
    return [l.cotizacionAfc, l.cotizacionAfcEmpleador];
  };

  it.each<[string, Caso, [number, number]]>([
    ['sin licencia', {}, [6_000, 24_000]],
    ['parcial, misma renta', { diasLicencia: 12, rentaAnterior: 1_000_000 }, [3_600, 24_000]],
    ['parcial, otra renta', { diasLicencia: 12, rentaAnterior: 1_500_000 }, [3_600, 28_800]],
    ['mes completo', { diasLicencia: 30, rentaAnterior: 1_000_000 }, [0, 24_000]],
    [
      'antes de 2026-08 también',
      { periodo: '2026-07', diasLicencia: 12, rentaAnterior: 1_000_000 },
      // Julio paga 31 - 12 = 19 días.
      [3_800, 24_800],
    ],
    [
      'usa la renta sin el tope AFP',
      { diasLicencia: 15, rentaAnterior: 1_000_000, rentaCesantia: 2_000_000 },
      [3_000, 36_000],
    ],
    [
      'la suma no pasa el tope de cesantía',
      { diasLicencia: 12, rentaAnterior: 3_000_000, topeCesantia: 900_000 },
      [3_600, 21_600],
    ],
    [
      '65 años sin pensión: sigue con seguro',
      {
        diasLicencia: 12,
        rentaAnterior: 1_000_000,
        trabajador: { fechaNacimiento: '1960-01-15' },
      },
      [3_600, 24_000],
    ],
    [
      'plazo fijo: todo lo paga la empresa',
      { diasLicencia: 12, rentaAnterior: 1_000_000, trabajador: { tipoContrato: 'PLAZO_FIJO' } },
      [0, 30_000],
    ],
    [
      '11 años con la empresa',
      { diasLicencia: 12, rentaAnterior: 1_000_000, trabajador: { fechaIngreso: '2010-01-01' } },
      [0, 8_000],
    ],
    // Octubre: 1.000.000 × 19 ÷ 31 = 612.903 del mes, más 400.000 de licencia (siempre sobre 30).
    [
      'empresa que descuenta por días del mes',
      {
        periodo: '2026-10',
        diasLicencia: 12,
        rentaAnterior: 1_000_000,
        metodoAusencias: 'DIAS_MES',
      },
      [3_677, 24_310],
    ],
    [
      'pensionado: sin seguro',
      { diasLicencia: 12, rentaAnterior: 1_000_000, trabajador: { pensionado: true } },
      [0, 0],
    ],
  ])('%s', (_caso, caso, esperado) => {
    expect(cesantia(caso)).toEqual(esperado);
  });

  // SUSESO: si no hay remuneración del mes anterior, se usa la estipulada en el contrato.
  it.each<[string, Caso, number]>([
    ['licencia parcial', { diasLicencia: 12 }, 24_000],
    ['mes completo', { diasLicencia: 30 }, 24_000],
    // Del 10 al 30 son 21 días: 9 trabajados (300.000) y 12 de licencia (400.000).
    ['ingresó este mes', { diasLicencia: 12, trabajador: { fechaIngreso: '2026-09-10' } }, 16_800],
  ])('sin renta anterior usa la del contrato y advierte: %s', (_caso, caso, esperado) => {
    const l = calcular(caso);
    expect(l.cotizacionAfcEmpleador).toBe(esperado);
    expect(l.issues).toContainEqual(
      expect.objectContaining({ codigo: 'AFC_LICENCIA_RENTA_CONTRATO', severidad: 'ADVERTENCIA' }),
    );
  });
});

describe('aportes de la reforma en el cálculo guardado', () => {
  const snapshot = (caso: Caso = {}) =>
    mapResultadoMotorToSnapshotPayload({
      resultado: generarCalculoPreliminarPeriodo(input(caso), '2026-09-30T00:00:00Z'),
      fechaGeneracion: '2026-09-30T00:00:00Z',
    });

  it('guarda los conceptos con su código y su línea del Libro, y los relee sin duplicar', () => {
    const guardado = snapshot().trabajadores[0];
    expect(
      guardado.conceptos
        .filter((c) => c.tipo === 'cotizacion')
        .map((c) => [
          c.trazabilidadJson?.['codigo'],
          c.nombreConceptoSnapshot,
          c.codigoLreSnapshot,
          c.monto,
          c.afectaLiquido,
        ])
        .filter(([codigo]) =>
          ['RENTABILIDAD_PROTEGIDA', 'EXPECTATIVA_VIDA', 'CUENTA_INDIVIDUAL_EMPLEADOR'].includes(
            String(codigo),
          ),
        ),
    ).toEqual([
      ['RENTABILIDAD_PROTEGIDA', 'Rentabilidad protegida', '4158', 9_000, false],
      ['EXPECTATIVA_VIDA', 'Expectativa de vida', '4159', 7_200, false],
      ['CUENTA_INDIVIDUAL_EMPLEADOR', 'Cuenta individual empleador', '4160', 1_000, false],
    ]);
    const releido = mapTrabajadorSnapshotToLiquidacion(guardado, '2026-09');
    expect(aportes(releido)).toEqual({ sis: 17_800, cev: 7_200, crp: 9_000, cuenta: 1_000 });
    expect(releido.totalDescuentos).toBe(calcular().totalDescuentos);
  });

  it('la rectificación guarda solo la diferencia, aunque el líquido no cambie', () => {
    const origen = snapshot({ filas: [] });
    const resultado = generarCalculoRectificacionPeriodo({
      periodo: '2026-09',
      snapshotOrigen: {
        trabajadores: origen.trabajadores,
      } as unknown as NominaSnapshotCompletoView,
      resultadoRectificado: generarCalculoPreliminarPeriodo(input(), '2026-09-30T00:00:00Z'),
      nominaOrigenId: 'n1',
      versionCalculoOrigen: 1,
      generadoEn: '2026-09-30T00:00:00Z',
    });
    expect(resultado.liquidaciones).toHaveLength(1);
    // El origen no traia la fila: SIS igual, aportes de la reforma completos como diferencia.
    expect(aportes(resultado.liquidaciones[0])).toEqual({
      sis: 0,
      cev: 7_200,
      crp: 9_000,
      cuenta: 1_000,
    });
    expect(resultado.liquidaciones[0].liquidoAPago).toBe(0);
  });

  it('guarda y relee el trabajo pesado de la empresa con su línea del Libro (4154)', () => {
    const resultado = generarCalculoPreliminarPeriodo(input(), '2026-09-30T00:00:00Z');
    const [liquidacion] = resultado.liquidaciones;
    const guardado = mapResultadoMotorToSnapshotPayload({
      resultado: {
        ...resultado,
        liquidaciones: [{ ...liquidacion, cotizacionTrabajoPesadoEmpleador: 20_000 }],
      },
      fechaGeneracion: '2026-09-30T00:00:00Z',
    }).trabajadores[0];

    expect(
      guardado.conceptos.find((c) => c.nombreConceptoSnapshot === 'Trabajo pesado empleador'),
    ).toMatchObject({ tipo: 'cotizacion', codigoLreSnapshot: '4154', afectaLiquido: false });
    const releido = mapTrabajadorSnapshotToLiquidacion(guardado, '2026-09');
    expect(releido.cotizacionTrabajoPesadoEmpleador).toBe(20_000);
    expect(releido.totalDescuentos).toBe(liquidacion.totalDescuentos);
  });
});
