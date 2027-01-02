import type {
  HaberDescuentoAsignacionPrevalidacionMensualFila,
} from '../../haberes-descuentos/models/haber-descuento-asignacion.model';
import type { ParametroGeneral, ParametrosGeneralesCatalogos } from '../../parametros-generales/models/parametro-general.model';
import type { EntradaMensualMotor, MotorCalculoInput, ProcesoMensualPrevalidacion } from '../models/proceso-mensual.model';

import { generarCalculoPreliminarPeriodo } from './proceso-mensual-motor.rules';

function parametros(over: Partial<ParametroGeneral> = {}): ParametroGeneral {
  return {
    periodo: '2026-05',
    uf: 38000,
    utm: 60000,
    uta: null,
    sueldoMinimo: 539000,
    sueldoMinimo18a65: null,
    sueldoMinimoMenor18Mayor65: null,
    sueldoMinimoCasaParticular: null,
    ingresoMinimoNoRemuneracional: null,
    topeAfpUf: null,
    gratificacion: true,
    immGratificacion: null,
    topeAfp: null,
    topeIpsUf: null,
    topeIps: null,
    topeCesantiaUf: null,
    topeCesantia: null,
    topeApvMensualUf: null,
    topeApvMensual: null,
    topeApvAnualUf: null,
    topeApvAnual: null,
    topeDepositoConvenidoAnualUf: null,
    topeDepositoConvenidoAnual: null,
    topeAfpVoluntario: null,
    sis: 0.015,
    sanna: 0.03, // porcentaje (0,03 %), como en parametros_generales
    seguroSocialExpectativaVida: null,
    aporteEmpleadorAfp: null,
    saludObligatoria: 0.07,
    saludCcaf: null,
    saludFonasaConCcaf: null,
    descuentosBasePorDia: false,
    afcTrabajadorIndefinido: null,
    afcEmpleadorIndefinido: null,
    afcEmpleadorPlazo: null,
    afcEmpleadorIndefinidoOnceAnosMas: null,
    afcEmpleadorCasaParticular: null,
    trabajoPesadoEmpleador: null,
    trabajoPesadoTrabajador: null,
    trabajoMenosPesadoEmpleador: null,
    trabajoMenosPesadoTrabajador: null,
    fechaActualizacion: null,
    ...over,
  };
}

function catalogos(over: Partial<ParametrosGeneralesCatalogos> = {}): ParametrosGeneralesCatalogos {
  return {
    afp: [{ idAfp: 1, codigo: 'AFP', nombre: 'AFP Uno', periodo: '2026-05', tasaObligatoria: 0.1, comision: 0.011, sis: null, tasaEmpleador: null, vigente: true, vigenciaInicio: '2026-05-01', vigenciaFin: null }],
    isapres: [],
    saludInstituciones: [{ idSalud: 1, codigo: 'FONASA', nombre: 'Fonasa', tipo: 'FONASA', porcentajeCotizacion: 0.07, periodo: null, vigente: true, vigenciaInicio: null, vigenciaFin: null }],
    tramosCarga: [],
    tramosImpuesto: [],
    tablaImpuestoUnico: [{ id: 1, tramo: 1, desde: 0, hasta: 9999999, factor: 0, rebaja: 0, vigenciaInicio: '2026-05-01', vigenciaFin: null }],
    reformaPensiones: [],
    trabajosPesados: [],
    reformaPrevisional: [],
    ley16744Parametros: [{ idLey16744Parametro: 1, codigo: 'BASE', periodo: '2026-05', cotizacionBasicaEmpleador: 0.009, descripcionTasaAdicional: null, fuenteFinanciamiento: null, fuenteOrganismos: null, vigente: true, vigenciaInicio: '2026-05-01', vigenciaFin: null }],
    organismosLey16744: [],
    ccafEntidades: [],
    apvInstituciones: [],
    apvFormasPago: [],
    afcParametros: [{ idAfcParametro: 1, codigoTipoContrato: 'INDEFINIDO', aplicaSeguro: true, aplicaTrabajador: true, tasaTrabajador: 0.006, tasaEmpleador: 0.024, periodo: '2026-05', vigenciaInicio: '2026-05-01', vigenciaFin: null, observacion: null }],
    ...over,
  };
}

function prevalidacion(over: Partial<ProcesoMensualPrevalidacion> = {}): ProcesoMensualPrevalidacion {
  return {
    periodo: '2026-05',
    estado: 'LISTO_PARA_CALCULO',
    resumen: {
      periodo: '2026-05',
      hayBloqueos: false,
      hayAdvertencias: false,
      conteoMovimientosPorEstado: {},
      trabajadoresActivosAptos: 1,
      trabajadoresActivosNoAptos: 0,
      parametrosOperativos: true,
      parametrosGrupos: [],
      recurrentesAplicablesAlPeriodo: 0,
      recurrentesInvalidas: 0,
      recurrentesCerradas: 0,
      recurrentesFueraDelMes: 0,
    },
    bloqueos: [],
    advertencias: [],
    informaciones: [],
    items: [],
    trabajadoresPendientesRevision: [],
    ...over,
  };
}

function recurrente(over: Partial<HaberDescuentoAsignacionPrevalidacionMensualFila['asignacion']>): HaberDescuentoAsignacionPrevalidacionMensualFila {
  return {
    estadoVigencia: 'ACTIVA',
    intersectaPeriodo: true,
    asignacion: {
      idAsignacion: 1,
      idPersona: 1,
      idConcepto: 1,
      idContrato: 10,
      codigoConcepto: 'BONO',
      nombreConcepto: 'Bono',
      tipoConcepto: 'HABER',
      naturalezaConcepto: 'IMPONIBLE',
      codigoLre: null,
      esSistemaConcepto: false,
      calculoAutomaticoConcepto: false,
      imponible: true,
      tributable: true,
      monto: 100000,
      porcentaje: null,
      tipoValor: 'FIJO',
      tipohaber: null,
      periodicidad: 'MENSUAL',
      vigenciaInicio: '2026-05-01',
      vigenciaFin: null,
      observacion: null,
      estado: true,
      ...over,
    },
  };
}

function input(over: Partial<MotorCalculoInput> = {}): MotorCalculoInput {
  const pv = prevalidacion();
  return {
    periodo: '2026-05',
    prevalidacion: pv,
    preNomina: {
      periodo: '2026-05',
      estado: 'GENERADA',
      generadoEn: '2026-05-05T10:00:00.000Z',
      trabajadoresIncluidos: 1,
      recurrentesIncluidos: 0,
      movimientosVariablesValidados: 0,
      movimientosVariablesBorrador: 0,
      parametrosOperativos: true,
      codigosBloqueo: [],
      codigosAdvertencia: [],
      origenPrevalidacion: 'LISTO_PARA_CALCULO',
    },
    parametrosPeriodo: parametros(),
    catalogos: catalogos(),
    trabajadores: [{
      idPersona: 1,
      idContrato: 10,
      rut: '11.111.111-1',
      nombreCompleto: 'Ana Perez',
      estado: 'activo',
      aptoParaRemuneraciones: true,
      sueldoBase: 800000,
      tipoContrato: 'INDEFINIDO',
      idAfp: 1,
      idSalud: 1,
      valorPlanSalud: null,
      monedaPlanSalud: null,
      adicionalGesUf: null,
      horasSemanales: 42,
      cargasFamiliares: 0,
      idTramoCarga: null,
      tipoGratificacion: null,
      gratificacionProporcional: null,
    }],
    recurrentes: [],
    entradasMensuales: [],
    empresaLey16744: {
      idEmpresa: 1,
      idOrganismoAdministradorLey16744: 1,
      tasaAdicionalDiferenciada: 0.001,
      vigenciaInicio: '2026-05-01',
      vigenciaFin: null,
    },
    ...over,
  };
}

function entradaMotor(over: Partial<EntradaMensualMotor> = {}): EntradaMensualMotor {
  return {
    idEntrada: 'novedad:1',
    origen: 'novedad_mensual',
    origenId: 1,
    periodo: '2026-05',
    idPersona: 1,
    idContrato: 10,
    idConcepto: 99,
    tipoEntrada: 'haber',
    categoria: 'haber_variable',
    tipoMovimiento: 'haber',
    cantidad: null,
    unidad: null,
    monto: 50000,
    moneda: 'CLP',
    estado: 'aprobada',
    afectaBase: null,
    metadata: {},
    ...over,
  };
}

describe('proceso-mensual-motor.rules', () => {
  it('no calcula limpio si pre-nomina tiene bloqueo', () => {
    const r = generarCalculoPreliminarPeriodo(input({ preNomina: { ...input().preNomina, estado: 'NO_GENERABLE', codigosBloqueo: ['X'] } }), 'now');
    expect(r.estado).toBe('con_bloqueos');
    expect(r.issues.some((i) => i.codigo === 'PRE_NOMINA_BLOQUEADA')).toBe(true);
  });

  it('trabajador listo con sueldo base genera haberes imponibles', () => {
    const liq = generarCalculoPreliminarPeriodo(input(), 'now').liquidaciones[0];
    expect(liq.haberesImponibles.some((h) => h.codigo === 'SUELDO_BASE')).toBe(true);
    expect(liq.baseImponiblePrevisional).toBe(800000);
  });

  it('haber imponible recurrente suma a base imponible', () => {
    const liq = generarCalculoPreliminarPeriodo(input({ recurrentes: [recurrente({})] }), 'now').liquidaciones[0];
    expect(liq.baseImponiblePrevisional).toBe(900000);
  });

  it('haber recurrente propaga codigoLre e idConcepto del catálogo', () => {
    const liq = generarCalculoPreliminarPeriodo(
      input({ recurrentes: [recurrente({ codigoLre: '2111', idConcepto: 42 })] }),
      'now',
    ).liquidaciones[0];
    const bono = liq.haberesImponibles.find((h) => h.codigo === 'BONO');
    expect(bono?.codigoLre).toBe('2111');
    expect(bono?.idConcepto).toBe(42);
  });

  it('haber no imponible recurrente no suma a base imponible', () => {
    const liq = generarCalculoPreliminarPeriodo(input({ recurrentes: [recurrente({ imponible: false, naturalezaConcepto: 'NO_IMPONIBLE' })] }), 'now').liquidaciones[0];
    expect(liq.baseImponiblePrevisional).toBe(800000);
    expect(liq.totalHaberes).toBe(900000);
  });

  it('concepto sin clasificacion genera bloqueo', () => {
    const liq = generarCalculoPreliminarPeriodo(input({ recurrentes: [recurrente({ naturalezaConcepto: null })] }), 'now').liquidaciones[0];
    expect(liq.estado).toBe('con_bloqueos');
    expect(liq.issues.some((i) => i.codigo === 'CONCEPTO_SIN_CLASIFICACION')).toBe(true);
  });

  it('falta AFP vigente genera bloqueo', () => {
    const liq = generarCalculoPreliminarPeriodo(input({ catalogos: catalogos({ afp: [] }) }), 'now').liquidaciones[0];
    expect(liq.issues.some((i) => i.codigo === 'FALTA_AFP_VIGENTE')).toBe(true);
  });

  it('falta SIS genera bloqueo', () => {
    const liq = generarCalculoPreliminarPeriodo(input({ parametrosPeriodo: parametros({ sis: null }), catalogos: catalogos({ afp: [{ ...catalogos().afp[0], sis: null }] }) }), 'now').liquidaciones[0];
    expect(liq.issues.some((i) => i.codigo === 'FALTA_SIS')).toBe(true);
  });

  it('falta salud genera bloqueo', () => {
    const liq = generarCalculoPreliminarPeriodo(input({ trabajadores: [{ ...input().trabajadores[0], idSalud: null }] }), 'now').liquidaciones[0];
    expect(liq.issues.some((i) => i.codigo === 'FALTA_SALUD')).toBe(true);
  });

  it('SANNA faltante genera advertencia segun contrato MOTOR-01', () => {
    const liq = generarCalculoPreliminarPeriodo(input({ parametrosPeriodo: parametros({ sanna: null }) }), 'now').liquidaciones[0];
    expect(liq.issues.some((i) => i.codigo === 'SANNA_NO_DEFINIDO' && i.severidad === 'ADVERTENCIA')).toBe(true);
  });

  it('Ley 16.744 se calcula separado como cargo empleador', () => {
    const liq = generarCalculoPreliminarPeriodo(input(), 'now').liquidaciones[0];
    expect(liq.cotizacionLey16744).toBe(8000);
    expect(liq.totalDescuentos).not.toBeGreaterThan(800000);
  });

  it('SANNA 0.03 es 0,03 % (porcentaje, como se guarda y se ingresa), no 3 %', () => {
    const liq = generarCalculoPreliminarPeriodo(input({ parametrosPeriodo: parametros({ sanna: 0.03 }) }), 'now').liquidaciones[0];

    // base imponible previsional 800.000 * 0,03 % = 240 (antes: 24.000)
    expect(liq.baseImponiblePrevisional).toBe(800000);
    expect(liq.cotizacionSanna).toBe(240);
  });

  it('AFC empleador contrato indefinido: 2,4 % sobre la base AFC, como cargo empleador', () => {
    const liq = generarCalculoPreliminarPeriodo(input({
      catalogos: catalogos({
        afcParametros: [{ ...catalogos().afcParametros[0], tasaTrabajador: 0.6, tasaEmpleador: 2.4 }],
      }),
    }), 'now').liquidaciones[0];

    expect(liq.cotizacionAfcEmpleador).toBe(19200);
    // No es descuento del trabajador: el líquido no cambia por el aporte empleador.
    expect(liq.descuentosLegales.some((d) => d.codigo === 'AFC_EMPLEADOR')).toBe(false);
  });

  it('AFC empleador contrato a plazo fijo: 3 % aunque el trabajador no cotice', () => {
    const liq = generarCalculoPreliminarPeriodo(input({
      trabajadores: [{ ...input().trabajadores[0], tipoContrato: 'PLAZO_FIJO' }],
      catalogos: catalogos({
        afcParametros: [{ ...catalogos().afcParametros[0], codigoTipoContrato: 'PLAZO_FIJO', tasaTrabajador: 0, tasaEmpleador: 3 }],
      }),
    }), 'now').liquidaciones[0];

    expect(liq.cotizacionAfc).toBe(0);
    expect(liq.cotizacionAfcEmpleador).toBe(24000);
  });

  describe('AFC según contrato y condición del trabajador (Ley 19.728)', () => {
    const afcIndefinido = () => ({ ...catalogos().afcParametros[0], tasaTrabajador: 0.6, tasaEmpleador: 2.4 });

    it('pensionado: sin AFC de trabajador ni de empleador, y sin bloqueo (art. 2)', () => {
      const liq = generarCalculoPreliminarPeriodo(input({
        trabajadores: [{ ...input().trabajadores[0], pensionado: true }],
        catalogos: catalogos({ afcParametros: [afcIndefinido()] }),
      }), 'now').liquidaciones[0];

      expect(liq.cotizacionAfc).toBe(0);
      expect(liq.cotizacionAfcEmpleador).toBe(0);
      expect(liq.issues.some((i) => i.codigo === 'FALTA_AFC')).toBe(false);
      expect(liq.trazabilidad.some((t) => t.codigo === 'AFC_NO_APLICA' && t.valorEntrada === 'PENSIONADO')).toBe(true);
    });

    it('pensionado por invalidez parcial: sí cotiza AFC', () => {
      const liq = generarCalculoPreliminarPeriodo(input({
        trabajadores: [{ ...input().trabajadores[0], pensionado: true, pensionadoInvalidezParcial: true }],
        catalogos: catalogos({ afcParametros: [afcIndefinido()] }),
      }), 'now').liquidaciones[0];

      expect(liq.cotizacionAfc).toBe(4800);
    });

    it('menor de 18 años: sin AFC hasta que los cumple', () => {
      const liq = generarCalculoPreliminarPeriodo(input({
        trabajadores: [{ ...input().trabajadores[0], fechaNacimiento: '2008-06-15' }],
        catalogos: catalogos({ afcParametros: [afcIndefinido()] }),
      }), 'now').liquidaciones[0];

      expect(liq.cotizacionAfc).toBe(0);
      expect(liq.cotizacionAfcEmpleador).toBe(0);
    });

    it('tipo de contrato con aplica_seguro = false: sin AFC y sin bloqueo', () => {
      const liq = generarCalculoPreliminarPeriodo(input({
        catalogos: catalogos({ afcParametros: [{ ...afcIndefinido(), aplicaSeguro: false }] }),
      }), 'now').liquidaciones[0];

      expect(liq.cotizacionAfc).toBe(0);
      expect(liq.cotizacionAfcEmpleador).toBe(0);
      expect(liq.issues.some((i) => i.codigo === 'FALTA_AFC')).toBe(false);
    });

    it('aplica_trabajador = false: el trabajador no cotiza aunque la tasa venga cargada', () => {
      const liq = generarCalculoPreliminarPeriodo(input({
        catalogos: catalogos({ afcParametros: [{ ...afcIndefinido(), aplicaTrabajador: false }] }),
      }), 'now').liquidaciones[0];

      expect(liq.cotizacionAfc).toBe(0);
      expect(liq.cotizacionAfcEmpleador).toBe(19200);
    });

    it('indefinido con 11 años o más: trabajador 0 % y empleador 0,8 % (art. 5)', () => {
      const liq = generarCalculoPreliminarPeriodo(input({
        parametrosPeriodo: parametros({ afcEmpleadorIndefinidoOnceAnosMas: 0.8 }),
        trabajadores: [{ ...input().trabajadores[0], fechaIngreso: '2015-05-01' }],
        catalogos: catalogos({ afcParametros: [afcIndefinido()] }),
      }), 'now').liquidaciones[0];

      expect(liq.cotizacionAfc).toBe(0);
      expect(liq.cotizacionAfcEmpleador).toBe(6400);
    });

    it('indefinido con 10 años: sigue con 0,6 % + 2,4 %', () => {
      const liq = generarCalculoPreliminarPeriodo(input({
        parametrosPeriodo: parametros({ afcEmpleadorIndefinidoOnceAnosMas: 0.8 }),
        trabajadores: [{ ...input().trabajadores[0], fechaIngreso: '2016-01-01' }],
        catalogos: catalogos({ afcParametros: [afcIndefinido()] }),
      }), 'now').liquidaciones[0];

      expect(liq.cotizacionAfc).toBe(4800);
      expect(liq.cotizacionAfcEmpleador).toBe(19200);
    });

    it('tipo de contrato sin tasa en afc_parametro: sigue bloqueando', () => {
      const liq = generarCalculoPreliminarPeriodo(input({
        trabajadores: [{ ...input().trabajadores[0], tipoContrato: 'CASA_PARTICULAR' }],
        catalogos: catalogos({ afcParametros: [afcIndefinido()] }),
      }), 'now').liquidaciones[0];

      expect(liq.issues.some((i) => i.codigo === 'FALTA_AFC')).toBe(true);
    });
  });

  it('AFC interpreta 0.6 como 0,6% (no 60%)', () => {
    const liq = generarCalculoPreliminarPeriodo(input({
      catalogos: catalogos({
        afcParametros: [{ ...catalogos().afcParametros[0], tasaTrabajador: 0.6 }],
      }),
    }), 'now').liquidaciones[0];

    // base imponible previsional: 800.000 => 0,6% = 4.800
    expect(liq.baseImponiblePrevisional).toBe(800000);
    expect(liq.cotizacionAfc).toBe(4800);
    expect(liq.descuentosLegales.some((d) => d.codigo === 'AFC' && d.monto === 4800)).toBe(true);
  });

  it('sin datos de empresa no genera advertencia si existe tasa básica en parámetros', () => {
    const liq = generarCalculoPreliminarPeriodo(input({ empresaLey16744: null }), 'now').liquidaciones[0];
    expect(liq.cotizacionLey16744).toBeGreaterThan(0);
    expect(liq.issues.some((i) => i.codigo === 'LEY_16744_EMPRESA_INCOMPLETA')).toBe(false);
  });

  it('liquido preliminar = total haberes - descuentos trabajador', () => {
    const liq = generarCalculoPreliminarPeriodo(input(), 'now').liquidaciones[0];
    expect(liq.liquidoAPago).toBe(liq.totalHaberes - liq.totalDescuentos);
  });

  it('issues se propagan desde pre-nomina', () => {
    const pv = prevalidacion({ estado: 'CON_ADVERTENCIAS', advertencias: [{ codigo: 'MV_BORRADOR', area: 'MOVIMIENTOS_VARIABLES', severidad: 'ADVERTENCIA', texto: 'Borrador' }] });
    const r = generarCalculoPreliminarPeriodo(input({ prevalidacion: pv, preNomina: { ...input().preNomina, estado: 'GENERADA_CON_ADVERTENCIAS', codigosAdvertencia: ['MV_BORRADOR'] } }), 'now');
    expect(r.issues.some((i) => i.codigo === 'PRE_MV_BORRADOR')).toBe(true);
  });

  it('trazabilidad registra parametros usados', () => {
    const liq = generarCalculoPreliminarPeriodo(input(), 'now').liquidaciones[0];
    expect(liq.trazabilidad.some((t) => t.codigo === 'AFP_TASA_APLICADA')).toBe(true);
    expect(liq.trazabilidad.some((t) => t.codigo === 'BASE_IMPONIBLE_PREVISIONAL')).toBe(true);
  });

  it('periodo con trabajador bloqueado queda con estado con_bloqueos', () => {
    const r = generarCalculoPreliminarPeriodo(input({ trabajadores: [{ ...input().trabajadores[0], sueldoBase: null }] }), 'now');
    expect(r.estado).toBe('con_bloqueos');
  });

  it('periodo calculado sin bloqueos queda calculado_preliminar', () => {
    const r = generarCalculoPreliminarPeriodo(input(), 'now');
    expect(r.estado).toBe('calculado_preliminar');
  });

  it('gratificacion recurrente vigente se suma segun clasificacion', () => {
    const liq = generarCalculoPreliminarPeriodo(input({
      recurrentes: [recurrente({ codigoConcepto: 'GRAT', nombreConcepto: 'Gratificacion mensual', monto: 120000 })],
    }), 'now').liquidaciones[0];

    expect(liq.gratificacionLegal).toBe(120000);
    expect(liq.baseImponiblePrevisional).toBe(920000);
    expect(liq.issues.some((i) => i.codigo === 'GRATIFICACION_SIN_CONFIGURACION')).toBe(false);
  });

  it('semana corrida ya agregada como haber: no avisa', () => {
    const liq = generarCalculoPreliminarPeriodo(input({
      trabajadores: [{ ...input().trabajadores[0], semanaCorridaActiva: true }],
      recurrentes: [recurrente({ codigoConcepto: 'SEMCOR', nombreConcepto: 'Semana corrida', monto: 50000 })],
    }), 'now').liquidaciones[0];

    expect(liq.issues.some((i) => i.codigo === 'SEMANA_CORRIDA_NO_CALCULADA')).toBe(false);
  });

  it('gratificacion automatica articulo 50 aplica 25% con tope mensual si hay configuracion suficiente', () => {
    const liq = generarCalculoPreliminarPeriodo(input({
      trabajadores: [{ ...input().trabajadores[0], tipoGratificacion: 'ART_50', sueldoBase: 1200000 }],
    }), 'now').liquidaciones[0];

    expect(liq.gratificacionLegal).toBe(213354);
    expect(liq.haberesImponibles.some((h) => h.codigo === 'GRATIFICACION_ART_50')).toBe(true);
    expect(liq.issues.some((i) => i.codigo === 'GRATIFICACION_TOPE_APLICADO')).toBe(true);
  });

  it('gratificacion automatica sin configuracion genera advertencia y no inventa monto', () => {
    const liq = generarCalculoPreliminarPeriodo(input(), 'now').liquidaciones[0];

    expect(liq.gratificacionLegal).toBe(0);
    expect(liq.issues.some((i) => i.codigo === 'GRATIFICACION_SIN_CONFIGURACION' && i.severidad === 'ADVERTENCIA')).toBe(true);
  });

  it('tope de gratificacion queda trazado', () => {
    const liq = generarCalculoPreliminarPeriodo(input({
      trabajadores: [{ ...input().trabajadores[0], tipoGratificacion: 'ART50' }],
    }), 'now').liquidaciones[0];

    expect(liq.trazabilidad.some((t) => t.codigo === 'GRATIFICACION_ART_50_TOPE')).toBe(true);
    expect(liq.trazabilidad.some((t) => t.codigo === 'GRATIFICACION_ART_50_RESULTADO')).toBe(true);
  });

  it('impuesto unico identifica tramo correcto y calcula base por factor menos rebaja', () => {
    const liq = generarCalculoPreliminarPeriodo(input({
      parametrosPeriodo: parametros({ saludObligatoria: 0, sis: 0, sanna: 0 }),
      catalogos: catalogos({
        afp: [{ ...catalogos().afp[0], tasaObligatoria: 0, comision: 0 }],
        saludInstituciones: [{ ...catalogos().saludInstituciones[0], porcentajeCotizacion: 0 }],
        afcParametros: [{ ...catalogos().afcParametros[0], tasaTrabajador: 0 }],
        tablaImpuestoUnico: [
          { id: 1, tramo: 1, desde: 0, hasta: 500000, factor: 0, rebaja: 0, vigenciaInicio: '2026-05-01', vigenciaFin: null },
          { id: 2, tramo: 2, desde: 500001, hasta: 1000000, factor: 0.04, rebaja: 1000, vigenciaInicio: '2026-05-01', vigenciaFin: null },
        ],
      }),
    }), 'now').liquidaciones[0];

    expect(liq.baseTributable).toBe(800000);
    expect(liq.impuestoUnico).toBe(31000);
    expect(liq.trazabilidad.some((t) => t.codigo === 'IMPUESTO_UNICO_TRAMO' && t.valorResultado === 2)).toBe(true);
  });

  it('impuesto unico negativo queda en cero', () => {
    const liq = generarCalculoPreliminarPeriodo(input({
      parametrosPeriodo: parametros({ saludObligatoria: 0, sis: 0, sanna: 0 }),
      catalogos: catalogos({
        afp: [{ ...catalogos().afp[0], tasaObligatoria: 0, comision: 0 }],
        saludInstituciones: [{ ...catalogos().saludInstituciones[0], porcentajeCotizacion: 0 }],
        afcParametros: [{ ...catalogos().afcParametros[0], tasaTrabajador: 0 }],
        tablaImpuestoUnico: [{ id: 1, tramo: 1, desde: 0, hasta: 9999999, factor: 0.01, rebaja: 20000, vigenciaInicio: '2026-05-01', vigenciaFin: null }],
      }),
    }), 'now').liquidaciones[0];

    expect(liq.impuestoUnico).toBe(0);
    expect(liq.trazabilidad.some((t) => t.codigo === 'IMPUESTO_UNICO_RESULTADO')).toBe(true);
  });

  it('tabla impuesto faltante genera advertencia', () => {
    const liq = generarCalculoPreliminarPeriodo(input({ catalogos: catalogos({ tablaImpuestoUnico: [] }) }), 'now').liquidaciones[0];

    expect(liq.issues.some((i) => i.codigo === 'IMPUESTO_TABLA_NO_DISPONIBLE')).toBe(true);
  });

  it('tramo de impuesto no encontrado genera issue', () => {
    const liq = generarCalculoPreliminarPeriodo(input({
      catalogos: catalogos({ tablaImpuestoUnico: [{ id: 1, tramo: 1, desde: 1, hasta: 10, factor: 0.1, rebaja: 0, vigenciaInicio: '2026-05-01', vigenciaFin: null }] }),
    }), 'now').liquidaciones[0];

    expect(liq.issues.some((i) => i.codigo === 'IMPUESTO_TRAMO_NO_ENCONTRADO')).toBe(true);
  });

  it('si existe tope imponible limita base previsional', () => {
    const liq = generarCalculoPreliminarPeriodo(input({ parametrosPeriodo: parametros({ topeAfp: 500000 }) }), 'now').liquidaciones[0];

    expect(liq.baseImponiblePrevisional).toBe(500000);
    expect(liq.trazabilidad.some((t) => t.codigo === 'TOPE_IMPONIBLE_APLICADO')).toBe(true);
  });

  it('si no existe tope imponible genera issue sin hardcodear', () => {
    const liq = generarCalculoPreliminarPeriodo(input({ parametrosPeriodo: parametros({ topeAfp: null, topeAfpUf: null, uf: null }) }), 'now').liquidaciones[0];

    expect(liq.baseImponiblePrevisional).toBe(800000);
    expect(liq.issues.some((i) => i.codigo === 'TOPE_IMPONIBLE_NO_DISPONIBLE')).toBe(true);
  });

  it('jornada parcial <= 30 permite IMM proporcional', () => {
    const liq = generarCalculoPreliminarPeriodo(input({
      trabajadores: [{ ...input().trabajadores[0], horasSemanales: 20, sueldoBase: 300000 }],
    }), 'now').liquidaciones[0];

    expect(liq.estado).not.toBe('con_bloqueos');
    expect(liq.issues.some((i) => i.codigo === 'IMM_PROPORCIONAL_APLICADO')).toBe(true);
  });

  it('L4: un menor de 18 con el mínimo de su tramo no queda bloqueado', () => {
    const calcular = (fechaNacimiento: string) =>
      generarCalculoPreliminarPeriodo(
        input({
          parametrosPeriodo: parametros({ sueldoMinimoMenor18Mayor65: 402_082 }),
          trabajadores: [{ ...input().trabajadores[0], sueldoBase: 402_082, fechaNacimiento }],
        }),
        'now',
      ).liquidaciones[0].issues.map((i) => i.codigo);
    expect(calcular('2009-01-01')).not.toContain('SUELDO_BASE_BAJO_IMM');
    expect(calcular('1950-01-01')).not.toContain('SUELDO_BASE_BAJO_IMM');
    expect(calcular('1990-01-01')).toContain('SUELDO_BASE_BAJO_IMM');
  });

  it('L4: la jornada parcial se compara con el mínimo de su tramo', () => {
    const codigos = generarCalculoPreliminarPeriodo(
      input({
        parametrosPeriodo: parametros({ sueldoMinimoMenor18Mayor65: 420_000 }),
        trabajadores: [
          {
            ...input().trabajadores[0],
            sueldoBase: 210_000,
            horasSemanales: 21,
            fechaNacimiento: '2009-01-01',
          },
        ],
      }),
      'now',
    ).liquidaciones[0].issues.map((i) => i.codigo);
    expect(codigos).not.toContain('SUELDO_BASE_BAJO_IMM_PROPORCIONAL');
  });

  describe('M6: descuentos que superan el sueldo', () => {
    const calcular = (monto: number) =>
      generarCalculoPreliminarPeriodo(
        input({
          recurrentes: [
            recurrente({
              codigoConcepto: 'PRESTAMO',
              nombreConcepto: 'Préstamo',
              tipoConcepto: 'DESCUENTO',
              naturalezaConcepto: 'NO_IMPONIBLE',
              imponible: false,
              tributable: false,
              codigoLre: '3188',
              monto,
            }),
          ],
        }),
        'now',
      );
    const codigos = (monto: number) => calcular(monto).liquidaciones[0].issues.map((i) => i.codigo);

    it('un líquido negativo se advierte y el cálculo igual se puede guardar', () => {
      const resultado = calcular(900_000);
      expect(resultado.liquidaciones[0].liquidoAPago).toBeLessThan(0);
      expect(resultado.liquidaciones[0].issues).toContainEqual(
        expect.objectContaining({ codigo: 'LIQUIDO_NEGATIVO', severidad: 'ADVERTENCIA' }),
      );
      expect(resultado.estado).toBe('calculado_preliminar');
    });

    it('un líquido en cero no es negativo', () => {
      const sinDescuento = calcular(1).liquidaciones[0].liquidoAPago + 1;
      expect(calcular(sinDescuento).liquidaciones[0].liquidoAPago).toBe(0);
      expect(codigos(sinDescuento)).not.toContain('LIQUIDO_NEGATIVO');
    });

    it('avisa al pasar el 15 % de la remuneración', () => {
      expect(codigos(120_000)).not.toContain('TOPE_DESCUENTOS_SUPERADO');
      expect(codigos(120_001)).toContain('TOPE_DESCUENTOS_SUPERADO');
    });
  });

  it('jornada > 30 exige IMM completo', () => {
    const liq = generarCalculoPreliminarPeriodo(input({
      trabajadores: [{ ...input().trabajadores[0], horasSemanales: 31, sueldoBase: 300000 }],
    }), 'now').liquidaciones[0];

    expect(liq.estado).toBe('con_bloqueos');
    expect(liq.issues.some((i) => i.codigo === 'SUELDO_BASE_BAJO_IMM')).toBe(true);
  });

  it('tramo_carga existente permite calcular monto simple por carga', () => {
    const liq = generarCalculoPreliminarPeriodo(input({
      trabajadores: [{ ...input().trabajadores[0], cargasFamiliares: 2, idTramoCarga: 1 }],
      catalogos: catalogos({ tramosCarga: [{ idTramo: 1, periodo: '2026-05', tramo: 'A', desde: 0, hasta: 1000000, valor: 22007 }] }),
    }), 'now').liquidaciones[0];

    expect(liq.asignacionFamiliar).toBe(44014);
    expect(liq.haberesNoImponibles.some((h) => h.codigo === 'ASIGNACION_FAMILIAR')).toBe(true);
  });

  // Previred, campo 22: valor por carga × (simples + 2 × inválidas + maternales).
  it('una carga inválida se paga doble', () => {
    const liq = generarCalculoPreliminarPeriodo(input({
      trabajadores: [{ ...input().trabajadores[0], cargasFamiliares: 2, cargasInvalidas: 1, idTramoCarga: 1 }],
      catalogos: catalogos({ tramosCarga: [{ idTramo: 1, periodo: '2026-05', tramo: 'A', desde: 0, hasta: 1000000, valor: 22007 }] }),
    }), 'now').liquidaciones[0];

    expect(liq.asignacionFamiliar).toBe(66021);
  });

  it('asignacion familiar sin tramo genera issue', () => {
    const liq = generarCalculoPreliminarPeriodo(input({
      trabajadores: [{ ...input().trabajadores[0], cargasFamiliares: 1, idTramoCarga: 99 }],
    }), 'now').liquidaciones[0];

    expect(liq.asignacionFamiliar).toBe(0);
    expect(liq.issues.some((i) => i.codigo === 'ASIGNACION_FAMILIAR_SIN_TRAMO')).toBe(true);
  });

  it('regresion MOTOR-01: sueldo base simple sigue calculando liquido preliminar', () => {
    const liq = generarCalculoPreliminarPeriodo(input(), 'now').liquidaciones[0];

    expect(liq.liquidoAPago).toBeGreaterThan(0);
    expect(liq.liquidoAPago).toBe(liq.totalHaberes - liq.totalDescuentos);
  });

  it('regresion MOTOR-01: no persiste resultado fuera del objeto en memoria', () => {
    const r = generarCalculoPreliminarPeriodo(input(), 'now');

    expect(r.liquidaciones).toHaveLength(1);
    expect(r.generadoEn).toBe('now');
  });

  it('MOTOR-05: una entrada de haber imponible aumenta la base imponible (B6 corregido)', () => {
    const base = generarCalculoPreliminarPeriodo(input(), 'now').liquidaciones[0];
    const conEntradas = generarCalculoPreliminarPeriodo(input({
      entradasMensuales: [entradaMotor({ idConcepto: 99, monto: 50000, metadata: { contratoMotor: 'MOTOR-04_PREPARATORIO' } })],
    }), 'now').liquidaciones[0];

    expect(conEntradas.baseImponiblePrevisional).toBe(base.baseImponiblePrevisional + 50000);
    expect(conEntradas.haberesImponibles.some((h) => h.origen === 'entrada_mensual')).toBe(true);
    expect(conEntradas.cotizacionAfp).toBeGreaterThan(base.cotizacionAfp);
  });

  describe('gratificacion legal art. 50 (factor 4,75 y politica empresa)', () => {
    it('immGratificacion=4.75 con sueldoMinimo=539000 da tope mensual ~213354 y aplica tope', () => {
      const liq = generarCalculoPreliminarPeriodo(input({
        parametrosPeriodo: parametros({ gratificacion: true, immGratificacion: 4.75, sueldoMinimo: 539000, sueldoMinimo18a65: null }),
        trabajadores: [{ ...input().trabajadores[0], tipoGratificacion: 'LEGAL_ART_50', sueldoBase: 1200000 }],
      }), 'now').liquidaciones[0];

      expect(liq.gratificacionLegal).toBe(213354);
      expect(liq.issues.some((i) => i.codigo === 'GRATIFICACION_TOPE_APLICADO')).toBe(true);
    });

    it('trabajador que NO supera el tope recibe 25% de la base imponible', () => {
      const liq = generarCalculoPreliminarPeriodo(input({
        parametrosPeriodo: parametros({ gratificacion: true, immGratificacion: 4.75, sueldoMinimo: 539000, sueldoMinimo18a65: null }),
        trabajadores: [{ ...input().trabajadores[0], tipoGratificacion: 'LEGAL_ART_50', sueldoBase: 600000 }],
      }), 'now').liquidaciones[0];

      // base 600000 * 0,25 = 150000 < tope 213354,17
      expect(liq.gratificacionLegal).toBe(150000);
      expect(liq.issues.some((i) => i.codigo === 'GRATIFICACION_TOPE_APLICADO')).toBe(false);
    });

    it('el factor proviene de immGratificacion, no de un 4,75 hardcodeado', () => {
      const liq = generarCalculoPreliminarPeriodo(input({
        parametrosPeriodo: parametros({ gratificacion: true, immGratificacion: 10, sueldoMinimo: 539000, sueldoMinimo18a65: null }),
        trabajadores: [{ ...input().trabajadores[0], tipoGratificacion: 'LEGAL_ART_50', sueldoBase: 2000000 }],
      }), 'now').liquidaciones[0];

      // tope = (539000 * 10) / 12 = 449166,67 ; base 2.000.000 * 0,25 = 500.000 > tope
      expect(liq.gratificacionLegal).toBe(449167);
    });

    it('parametros.gratificacion=false no calcula gratificacion legal automatica', () => {
      const liq = generarCalculoPreliminarPeriodo(input({
        parametrosPeriodo: parametros({ gratificacion: false, immGratificacion: 4.75, sueldoMinimo: 539000 }),
        trabajadores: [{ ...input().trabajadores[0], tipoGratificacion: 'LEGAL_ART_50', sueldoBase: 1200000 }],
      }), 'now').liquidaciones[0];

      expect(liq.gratificacionLegal).toBe(0);
      expect(liq.issues.some((i) => i.codigo === 'GRATIFICACION_DESACTIVADA_EMPRESA')).toBe(true);
    });

    it('ausencia de sueldo minimo genera advertencia y no inventa monto', () => {
      const liq = generarCalculoPreliminarPeriodo(input({
        parametrosPeriodo: parametros({ gratificacion: true, immGratificacion: 4.75, sueldoMinimo: null, sueldoMinimo18a65: null }),
        trabajadores: [{ ...input().trabajadores[0], tipoGratificacion: 'LEGAL_ART_50', sueldoBase: 1200000 }],
      }), 'now').liquidaciones[0];

      expect(liq.gratificacionLegal).toBe(0);
      expect(liq.issues.some((i) => i.codigo === 'GRATIFICACION_SIN_CONFIGURACION' && i.severidad === 'ADVERTENCIA')).toBe(true);
    });
  });

  describe('MOTOR-05 entradas mensuales y prorrateo (B6/B7)', () => {
    it('mes completo sin entradas mensuales no prorratea ni altera base', () => {
      const liq = generarCalculoPreliminarPeriodo(input(), 'now').liquidaciones[0];

      expect(liq.baseImponiblePrevisional).toBe(800000);
      expect(liq.issues.some((i) => i.codigo === 'SUELDO_PRORRATEADO_AUSENCIA')).toBe(false);
      expect(liq.haberesImponibles.some((h) => h.origen === 'entrada_mensual')).toBe(false);
    });

    it('bono imponible suma a la base imponible', () => {
      const base = generarCalculoPreliminarPeriodo(input(), 'now').liquidaciones[0];
      const liq = generarCalculoPreliminarPeriodo(input({
        entradasMensuales: [entradaMotor({ categoria: 'haber_variable', tipoMovimiento: 'haber', monto: 50000 })],
      }), 'now').liquidaciones[0];

      expect(liq.baseImponiblePrevisional).toBe(base.baseImponiblePrevisional + 50000);
      expect(liq.haberesImponibles.some((h) => h.codigo === 'BONO' && h.monto === 50000)).toBe(true);
    });

    it('bono no imponible no afecta la base imponible pero suma a haberes', () => {
      const base = generarCalculoPreliminarPeriodo(input(), 'now').liquidaciones[0];
      const liq = generarCalculoPreliminarPeriodo(input({
        entradasMensuales: [entradaMotor({ categoria: 'haber_variable', tipoMovimiento: 'haber', monto: 40000, imponible: false })],
      }), 'now').liquidaciones[0];

      expect(liq.baseImponiblePrevisional).toBe(base.baseImponiblePrevisional);
      expect(liq.totalHaberes).toBe(base.totalHaberes + 40000);
      expect(liq.haberesNoImponibles.some((h) => h.origen === 'entrada_mensual' && h.monto === 40000)).toBe(true);
    });

    it('anticipo se descuenta del liquido sin afectar bases ni cotizaciones', () => {
      const base = generarCalculoPreliminarPeriodo(input(), 'now').liquidaciones[0];
      const liq = generarCalculoPreliminarPeriodo(input({
        entradasMensuales: [entradaMotor({ tipoEntrada: 'anticipo', categoria: 'anticipo_descuento_unico', tipoMovimiento: 'descuento', monto: 70000 })],
      }), 'now').liquidaciones[0];

      expect(liq.baseImponiblePrevisional).toBe(base.baseImponiblePrevisional);
      expect(liq.cotizacionAfp).toBe(base.cotizacionAfp);
      expect(liq.liquidoAPago).toBe(base.liquidoAPago - 70000);
      expect(liq.descuentosVoluntarios.some((d) => d.codigo === 'ANTICIPO' && d.monto === 70000)).toBe(true);
      expect(liq.issues.some((i) => i.codigo === 'ANTICIPO_DESCONTADO')).toBe(true);
    });

    it('ausencia de dias prorratea el sueldo base', () => {
      const liq = generarCalculoPreliminarPeriodo(input({
        entradasMensuales: [entradaMotor({ tipoEntrada: 'ausencia', categoria: 'ausencia_descuento_tiempo', tipoMovimiento: 'descuento', cantidad: 3, unidad: 'dias', monto: null })],
      }), 'now').liquidaciones[0];

      // 800000 * (30 - 3) / 30 = 720000
      expect(liq.baseImponiblePrevisional).toBe(720000);
      expect(liq.issues.some((i) => i.codigo === 'SUELDO_PRORRATEADO_AUSENCIA')).toBe(true);
      expect(liq.trazabilidad.some((t) => t.codigo === 'SUELDO_BASE_PRORRATEADO')).toBe(true);
    });

    it('deja los dias trabajados en la traza DIAS_TRABAJADOS para la liquidacion y el LRE', () => {
      const completo = generarCalculoPreliminarPeriodo(input(), 'now').liquidaciones[0];
      expect(completo.trazabilidad.find((t) => t.codigo === 'DIAS_TRABAJADOS')?.valorResultado).toBe(30);

      const conAusencia = generarCalculoPreliminarPeriodo(input({
        entradasMensuales: [entradaMotor({ tipoEntrada: 'ausencia', categoria: 'ausencia_descuento_tiempo', tipoMovimiento: 'descuento', cantidad: 3, unidad: 'dias', monto: null })],
      }), 'now').liquidaciones[0];
      expect(conAusencia.trazabilidad.find((t) => t.codigo === 'DIAS_TRABAJADOS')?.valorResultado).toBe(27);
    });

    it('sueldo prorrateado por media ausencia (15 dias)', () => {
      const liq = generarCalculoPreliminarPeriodo(input({
        entradasMensuales: [entradaMotor({ tipoEntrada: 'ausencia', categoria: 'ausencia_descuento_tiempo', tipoMovimiento: 'descuento', cantidad: 15, unidad: 'dias', monto: null })],
      }), 'now').liquidaciones[0];

      // 800000 * 15 / 30 = 400000
      expect(liq.baseImponiblePrevisional).toBe(400000);
    });

    it('con la opcion de tope proporcional, una ausencia no baja el tope: la base ya refleja los dias', () => {
      const liq = generarCalculoPreliminarPeriodo(input({
        parametrosPeriodo: parametros({ gratificacion: true, immGratificacion: 4.75, sueldoMinimo: 539000, sueldoMinimo18a65: null }),
        trabajadores: [{ ...input().trabajadores[0], gratificacionProporcional: true }],
        entradasMensuales: [entradaMotor({ tipoEntrada: 'ausencia', categoria: 'ausencia_descuento_tiempo', tipoMovimiento: 'descuento', cantidad: 6, unidad: 'dias', monto: null })],
      }), 'now').liquidaciones[0];

      // sueldo prorrateado 800000*24/30 = 640000 ; base*0,25 = 160000 ; tope 213354
      expect(liq.gratificacionLegal).toBe(160000);
    });

    it('horas extra imponibles suman a la base imponible', () => {
      const base = generarCalculoPreliminarPeriodo(input(), 'now').liquidaciones[0];
      const liq = generarCalculoPreliminarPeriodo(input({
        entradasMensuales: [entradaMotor({ categoria: 'tiempo_trabajado_adicional', tipoMovimiento: 'haber', cantidad: 5, unidad: 'horas', monto: 30000 })],
      }), 'now').liquidaciones[0];

      expect(liq.baseImponiblePrevisional).toBe(base.baseImponiblePrevisional + 30000);
      expect(liq.haberesImponibles.some((h) => h.codigo === 'HORA_EXTRA' && h.monto === 30000)).toBe(true);
    });

    it('combinacion bono imponible + ausencia + anticipo', () => {
      const base = generarCalculoPreliminarPeriodo(input(), 'now').liquidaciones[0];
      const liq = generarCalculoPreliminarPeriodo(input({
        entradasMensuales: [
          entradaMotor({ idEntrada: 'aus', tipoEntrada: 'ausencia', categoria: 'ausencia_descuento_tiempo', tipoMovimiento: 'descuento', cantidad: 3, unidad: 'dias', monto: null }),
          entradaMotor({ idEntrada: 'bono', categoria: 'haber_variable', tipoMovimiento: 'haber', monto: 50000 }),
          entradaMotor({ idEntrada: 'ant', tipoEntrada: 'anticipo', categoria: 'anticipo_descuento_unico', tipoMovimiento: 'descuento', monto: 70000 }),
        ],
      }), 'now').liquidaciones[0];

      // sueldo prorrateado 720000 + bono 50000 = 770000 imponible
      expect(liq.baseImponiblePrevisional).toBe(770000);
      expect(liq.haberesImponibles.some((h) => h.codigo === 'BONO' && h.monto === 50000)).toBe(true);
      expect(liq.descuentosVoluntarios.some((d) => d.codigo === 'ANTICIPO' && d.monto === 70000)).toBe(true);
      expect(liq.issues.some((i) => i.codigo === 'SUELDO_PRORRATEADO_AUSENCIA')).toBe(true);
      expect(liq.liquidoAPago).toBeLessThan(base.liquidoAPago);
    });
  });

  describe('MOTOR-06 dias trabajados por ingreso/retiro/licencia (paridad fn_calcular_dias_trabajados)', () => {
    it('mes completo (mayo 31 dias) paga base 30 sin prorratear', () => {
      const liq = generarCalculoPreliminarPeriodo(input(), 'now').liquidaciones[0];
      expect(liq.baseImponiblePrevisional).toBe(800000);
      expect(liq.issues.some((i) => i.codigo === 'SUELDO_PRORRATEADO_AUSENCIA')).toBe(false);
    });

    it('ingreso a mitad de mes prorratea el sueldo base', () => {
      const liq = generarCalculoPreliminarPeriodo(input({
        trabajadores: [{ ...input().trabajadores[0], fechaIngreso: '2026-05-16' }],
      }), 'now').liquidaciones[0];

      // 16..31 mayo = 16 dias calendario -> base 30 acotada a 16 ; 800000 * 16 / 30 = 426666,67
      expect(liq.baseImponiblePrevisional).toBe(426667);
      expect(liq.issues.some((i) => i.codigo === 'SUELDO_PRORRATEADO_AUSENCIA')).toBe(true);
      expect(liq.trazabilidad.some((t) => t.codigo === 'SUELDO_BASE_PRORRATEADO')).toBe(true);
    });

    it('retiro a mitad de mes prorratea el sueldo base', () => {
      const liq = generarCalculoPreliminarPeriodo(input({
        trabajadores: [{ ...input().trabajadores[0], fechaRetiro: '2026-05-15' }],
      }), 'now').liquidaciones[0];

      // 1..15 mayo = 15 dias -> 800000 * 15 / 30 = 400000
      expect(liq.baseImponiblePrevisional).toBe(400000);
      expect(liq.issues.some((i) => i.codigo === 'SUELDO_PRORRATEADO_AUSENCIA')).toBe(true);
    });

    it('ingreso despues del fin de mes deja dias trabajados en 0', () => {
      const liq = generarCalculoPreliminarPeriodo(input({
        trabajadores: [{ ...input().trabajadores[0], fechaIngreso: '2026-06-10' }],
      }), 'now').liquidaciones[0];

      expect(liq.baseImponiblePrevisional).toBe(0);
    });

    it('licencia medica parcial descuenta dias del largo real del mes', () => {
      const liq = generarCalculoPreliminarPeriodo(input({
        entradasMensuales: [entradaMotor({ tipoEntrada: 'licencia', categoria: 'licencia_medica', tipoMovimiento: 'informativo', cantidad: 5, unidad: 'dias', monto: null })],
      }), 'now').liquidaciones[0];

      // Mayo: 31 - 5 de licencia = 26 (DT, ord. 3105 de 2015); 800000 * 26 / 30 = 693333,33
      expect(liq.baseImponiblePrevisional).toBe(693333);
      expect(liq.issues.some((i) => i.codigo === 'SUELDO_PRORRATEADO_AUSENCIA')).toBe(true);
    });

    it('combinacion ingreso + licencia medica acota y descuenta dias', () => {
      const liq = generarCalculoPreliminarPeriodo(input({
        trabajadores: [{ ...input().trabajadores[0], fechaIngreso: '2026-05-11' }],
        entradasMensuales: [entradaMotor({ tipoEntrada: 'licencia', categoria: 'licencia_medica', tipoMovimiento: 'informativo', cantidad: 4, unidad: 'dias', monto: null })],
      }), 'now').liquidaciones[0];

      // 11..31 mayo = 21 dias calendario -> base 30 acotada a 21 ; menos 4 licencia = 17 ; 800000 * 17 / 30 = 453333,33
      expect(liq.baseImponiblePrevisional).toBe(453333);
    });
  });
});

describe('CONC-02: moneda del recurrente, proporcionalidad y método de ausencias', () => {
  const ausencia = (dias: number) =>
    entradaMotor({ tipoEntrada: 'ausencia', categoria: 'ausencia_descuento_tiempo', tipoMovimiento: 'descuento', cantidad: dias, unidad: 'dias', monto: null });
  const lineaBono = (liq: ReturnType<typeof generarCalculoPreliminarPeriodo>['liquidaciones'][number]) =>
    liq.haberesImponibles.find((h) => h.codigo === 'BONO');
  const sueldo = (liq: ReturnType<typeof generarCalculoPreliminarPeriodo>['liquidaciones'][number]) =>
    liq.haberesImponibles.find((h) => h.codigo === 'SUELDO_BASE')?.monto;

  it('sin método informado se mantiene base 30 (cálculos anteriores no cambian)', () => {
    const liq = generarCalculoPreliminarPeriodo(input({ entradasMensuales: [ausencia(3)] }), 'now').liquidaciones[0];
    expect(sueldo(liq)).toBe(720000); // 800.000 * 27 / 30
  });

  it('días del mes: mayo (31 días) con 3 de ausencia paga 28/31', () => {
    const liq = generarCalculoPreliminarPeriodo(
      input({ entradasMensuales: [ausencia(3)], metodoDescuentoAusencias: 'DIAS_MES' }),
      'now',
    ).liquidaciones[0];
    expect(sueldo(liq)).toBe(722581);
    expect(liq.issues.find((i) => i.codigo === 'SUELDO_PRORRATEADO_AUSENCIA')?.mensaje ?? '').toContain('28/31');
  });

  it('días del mes sin ausencias paga el sueldo completo', () => {
    const liq = generarCalculoPreliminarPeriodo(input({ metodoDescuentoAusencias: 'DIAS_MES' }), 'now').liquidaciones[0];
    expect(sueldo(liq)).toBe(800000);
  });

  it('recurrente en UF se convierte con la UF del período', () => {
    const liq = generarCalculoPreliminarPeriodo(
      input({ recurrentes: [recurrente({ tipoValor: 'UF', monto: null, valorMoneda: 1.5 })] }),
      'now',
    ).liquidaciones[0];
    expect(lineaBono(liq)?.monto).toBe(57000); // 1,5 * 38.000
    expect(liq.trazabilidad.some((t) => t.codigo === 'RECURRENTE_CONVERTIDO_MONEDA')).toBe(true);
  });

  it('recurrente en UTM se convierte con la UTM del período', () => {
    const liq = generarCalculoPreliminarPeriodo(
      input({ recurrentes: [recurrente({ tipoValor: 'UTM', monto: null, valorMoneda: 2 })] }),
      'now',
    ).liquidaciones[0];
    expect(lineaBono(liq)?.monto).toBe(120000);
  });

  it('sin UF del período bloquea y no inventa el monto', () => {
    const liq = generarCalculoPreliminarPeriodo(
      input({
        parametrosPeriodo: parametros({ uf: null }),
        recurrentes: [recurrente({ tipoValor: 'UF', monto: null, valorMoneda: 1 })],
      }),
      'now',
    ).liquidaciones[0];
    expect(lineaBono(liq)).toBeUndefined();
    expect(liq.issues.some((i) => i.codigo === 'FALTA_VALOR_MONEDA' && i.severidad === 'BLOQUEO')).toBe(true);
  });

  it('concepto proporcional se prorratea con los días trabajados', () => {
    const liq = generarCalculoPreliminarPeriodo(
      input({ entradasMensuales: [ausencia(6)], recurrentes: [recurrente({ proporcionalDias: true })] }),
      'now',
    ).liquidaciones[0];
    expect(lineaBono(liq)?.monto).toBe(80000); // 100.000 * 24 / 30
  });

  it('concepto no proporcional se paga completo aunque haya ausencias', () => {
    const liq = generarCalculoPreliminarPeriodo(
      input({ entradasMensuales: [ausencia(6)], recurrentes: [recurrente({})] }),
      'now',
    ).liquidaciones[0];
    expect(lineaBono(liq)?.monto).toBe(100000);
  });

  it('proporcional con días del mes usa el divisor del mes', () => {
    const liq = generarCalculoPreliminarPeriodo(
      input({
        entradasMensuales: [ausencia(6)],
        recurrentes: [recurrente({ proporcionalDias: true })],
        metodoDescuentoAusencias: 'DIAS_MES',
      }),
      'now',
    ).liquidaciones[0];
    expect(lineaBono(liq)?.monto).toBe(80645);
  });
});

describe('montos en pesos enteros', () => {
  const lineas = (liq: ReturnType<typeof generarCalculoPreliminarPeriodo>['liquidaciones'][number]) => ({
    haberes: [...liq.haberesImponibles, ...liq.haberesNoImponibles].map((l) => l.monto),
    descuentos: [...liq.descuentosLegales, ...liq.descuentosVoluntarios].map((l) => l.monto),
  });
  const suma = (montos: number[]) => montos.reduce((acc, monto) => acc + monto, 0);

  it('con el tope de gratificación, el líquido que se paga es la suma de las líneas del Libro', () => {
    // Antes: tope 213.354,17 y cotizaciones con centavos. Se pagaba $1 distinto de lo declarado.
    const [liq] = generarCalculoPreliminarPeriodo(input({
      parametrosPeriodo: parametros({ gratificacion: true, immGratificacion: 4.75, sueldoMinimo: 539000, sueldoMinimo18a65: 539000 }),
      trabajadores: [{ ...input().trabajadores[0], tipoGratificacion: 'ART_50', sueldoBase: 900001 }],
    }), 'now').liquidaciones;
    const { haberes, descuentos } = lineas(liq);

    expect([...haberes, ...descuentos].every(Number.isInteger)).toBe(true);
    expect(liq.totalHaberes).toBe(suma(haberes));
    expect(liq.totalDescuentos).toBe(suma(descuentos));
    expect(liq.liquidoAPago).toBe(suma(haberes) - suma(descuentos));
  });

  it('un sueldo base y un plan de isapre con decimales también quedan enteros', () => {
    const [liq] = generarCalculoPreliminarPeriodo(input({
      catalogos: catalogos({
        isapres: [{ ...catalogos().saludInstituciones[0], idSalud: 2, codigo: 'ISAPRE', nombre: 'Isapre Uno', tipo: 'ISAPRE' }],
      }),
      trabajadores: [{ ...input().trabajadores[0], sueldoBase: 800000.4, idSalud: 2, valorPlanSalud: 98765.5, monedaPlanSalud: 'CLP' }],
    }), 'now').liquidaciones;

    expect(liq.baseImponiblePrevisional).toBe(800000);
    expect(liq.cotizacionSalud).toBe(98766);
  });

  it('un medio peso exacto sube aunque el decimal se guarde impreciso', () => {
    // 1.005 * (0,09 + 0,01) da 100,49999999999999 en coma flotante.
    const [liq] = generarCalculoPreliminarPeriodo(input({
      trabajadores: [{ ...input().trabajadores[0], sueldoBase: 1005 }],
      catalogos: catalogos({ afp: [{ ...catalogos().afp[0], tasaObligatoria: 0.09, comision: 0.01 }] }),
    }), 'now').liquidaciones;

    expect(liq.cotizacionAfp).toBe(101);
  });
});

describe('plan de isapre pactado en UF', () => {
  const conIsapre = (
    plan: {
      valorPlanSalud: number;
      monedaPlanSalud: 'CLP' | 'UF' | null;
      adicionalGesUf?: number;
      sueldoBase?: number;
    },
    uf: number | null = 38000,
    topeAfpUf: number | null = null,
  ) =>
    generarCalculoPreliminarPeriodo(input({
      parametrosPeriodo: parametros({ uf, topeAfpUf }),
      catalogos: catalogos({
        isapres: [{ ...catalogos().saludInstituciones[0], idSalud: 2, codigo: 'ISAPRE', nombre: 'Isapre Uno', tipo: 'ISAPRE' }],
      }),
      trabajadores: [{ ...input().trabajadores[0], idSalud: 2, ...plan }],
    }), 'now').liquidaciones[0];

  it('se convierte con la UF del período y se descuenta completo si supera el 7 %', () => {
    // 4,2 UF * 38.000 = 159.600 ; el 7 % de 800.000 son 56.000.
    const liq = conIsapre({ valorPlanSalud: 4.2, monedaPlanSalud: 'UF' });

    expect(liq.cotizacionSalud).toBe(159600);
    expect(liq.descuentosLegales.find((d) => d.codigo === 'SALUD')?.monto).toBe(159600);
    expect(liq.trazabilidad.find((t) => t.codigo === 'SALUD_PLAN_CONVERTIDO_UF')).toMatchObject({
      valorEntrada: 38000,
      valorResultado: 159600,
    });
    expect(liq.issues.some((i) => i.severidad === 'BLOQUEO')).toBe(false);
  });

  it('si el plan vale menos que el 7 %, se descuenta el 7 %', () => {
    expect(conIsapre({ valorPlanSalud: 1.2, monedaPlanSalud: 'UF' }).cotizacionSalud).toBe(56000);
  });

  it('un plan en pesos no se convierte', () => {
    const liq = conIsapre({ valorPlanSalud: 90000, monedaPlanSalud: 'CLP' });
    expect(liq.cotizacionSalud).toBe(90000);
    expect(liq.trazabilidad.some((t) => t.codigo === 'SALUD_PLAN_CONVERTIDO_UF')).toBe(false);
  });

  it.each([null, 0])('sin valor de la UF (%s) se bloquea en vez de descontar de menos', (uf) => {
    const liq = conIsapre({ valorPlanSalud: 4.2, monedaPlanSalud: 'UF' }, uf);
    expect(liq.cotizacionSalud).toBe(0);
    expect(liq.issues.some((i) => i.codigo === 'FALTA_VALOR_MONEDA' && i.severidad === 'BLOQUEO')).toBe(true);
  });

  // Circular del FUN (Superintendencia de Salud): cotización pactada = plan + GES.
  it('el GES en UF se suma al plan, en UF o en pesos', () => {
    // (4,2 + 0,785) * 38.000 = 189.430 ; 90.000 + 0,785 * 38.000 = 119.830.
    expect(conIsapre({ valorPlanSalud: 4.2, monedaPlanSalud: 'UF', adicionalGesUf: 0.785 }).cotizacionSalud).toBe(189430);
    expect(conIsapre({ valorPlanSalud: 90000, monedaPlanSalud: 'CLP', adicionalGesUf: 0.785 }).cotizacionSalud).toBe(119830);
  });

  it('un plan en pesos con GES y sin valor de la UF se bloquea', () => {
    const liq = conIsapre({ valorPlanSalud: 90000, monedaPlanSalud: 'CLP', adicionalGesUf: 0.785 }, null);
    expect(liq.cotizacionSalud).toBe(0);
    expect(liq.issues.some((i) => i.codigo === 'FALTA_VALOR_MONEDA' && i.severidad === 'BLOQUEO')).toBe(true);
  });

  it('un plan en pesos sin GES no necesita la UF', () => {
    expect(conIsapre({ valorPlanSalud: 90000, monedaPlanSalud: 'CLP', adicionalGesUf: 0 }, null).cotizacionSalud).toBe(90000);
  });

  it('sin la moneda del plan se bloquea: no se suponen pesos', () => {
    const liq = conIsapre({ valorPlanSalud: 4.2, monedaPlanSalud: null });
    expect(liq.cotizacionSalud).toBe(0);
    expect(liq.issues.some((i) => i.codigo === 'SALUD_PLAN_SIN_MONEDA' && i.severidad === 'BLOQUEO')).toBe(true);
  });

  // Art. 84 inc. 3° del DL 3.500 y Oficio SII 2406 de 2016.
  describe('tope de la rebaja de salud en el impuesto único', () => {
    // Tope: 90 UF * 38.000 * 7 % = 239.400. AFP 88.800 y AFC 4.800 sobre 800.000.
    it('lo que supera el 7 % del tope imponible se descuenta, pero no rebaja la base', () => {
      const liq = conIsapre({ valorPlanSalud: 10, monedaPlanSalud: 'UF' }, 38000, 90);
      expect(liq.cotizacionSalud).toBe(380000);
      expect(liq.baseTributable).toBe(800000 - 88800 - 4800 - 239400);
      expect(liq.trazabilidad.find((t) => t.codigo === 'SALUD_TOPE_TRIBUTARIO')?.valorResultado).toBe(239400);
    });

    it('el tope es el legal, no el 7 % del sueldo: bajo él se rebaja el plan completo', () => {
      const liq = conIsapre({ valorPlanSalud: 4.2, monedaPlanSalud: 'UF' }, 38000, 90);
      expect(liq.baseTributable).toBe(800000 - 88800 - 4800 - 159600);
      expect(liq.trazabilidad.some((t) => t.codigo === 'SALUD_TOPE_TRIBUTARIO')).toBe(false);
    });

    it('también limita los planes en pesos', () => {
      const liq = conIsapre({ valorPlanSalud: 300000, monedaPlanSalud: 'CLP' }, 38000, 90);
      expect(liq.baseTributable).toBe(800000 - 88800 - 4800 - 239400);
    });

    it('con un sueldo sobre el tope, el 7 % legal completo rebaja la base', () => {
      const liq = conIsapre(
        { valorPlanSalud: 1, monedaPlanSalud: 'UF', sueldoBase: 5_000_000 }, 38000, 90,
      );
      expect(liq.cotizacionSalud).toBe(239400);
      expect(liq.baseTributable).toBe(5_000_000 - liq.cotizacionAfp - liq.cotizacionAfc - 239400);
    });
  });

  describe('L3: horas extra calculadas desde las horas (art. 32 CT)', () => {
    const horasExtra = (over: Partial<EntradaMensualMotor> = {}) =>
      entradaMotor({
        cantidad: 10,
        unidad: 'horas',
        monto: null,
        metadata: { codigoConcepto: 'HORAS_EXTRAS', nombreConcepto: 'Horas extras', codigoMotor: 'HORA_EXTRA' },
        ...over,
      });
    const calcular = (over: Partial<MotorCalculoInput> = {}) =>
      generarCalculoPreliminarPeriodo(input({ entradasMensuales: [horasExtra()], ...over }), 'now').liquidaciones[0];
    const linea = (liq: ReturnType<typeof calcular>) =>
      liq.haberesImponibles.find((h) => h.codigo === 'HORAS_EXTRAS')?.monto;

    it('paga 10 horas con el sueldo base, la jornada y el 50 % de recargo', () => {
      const liq = calcular();

      // 800.000 / 30 * 28 / (42 * 4) * 1,5 * 10
      expect(linea(liq)).toBe(66_667);
      expect(liq.baseImponiblePrevisional).toBe(866_667);
      expect(liq.trazabilidad.find((t) => t.codigo === 'HORAS_EXTRA_CALCULADAS')?.valorResultado).toBe(66_667);
      expect(liq.issues.some((i) => i.codigo === 'ENTRADA_SIN_MONTO')).toBe(false);
    });

    it('con un monto escrito, se paga ese monto', () => {
      expect(linea(calcular({ entradasMensuales: [horasExtra({ monto: 30_000 })] }))).toBe(30_000);
    });

    it('un haber recurrente entra en el valor de la hora solo si el concepto lo marca', () => {
      const con = (afectoHorasExtra: boolean) =>
        linea(calcular({ recurrentes: [recurrente({ monto: 80_000, tipoValor: 'FIJO', afectoHorasExtra })] }));

      expect(con(true)).toBe(73_333); // sobre 880.000
      expect(con(false)).toBe(66_667);
    });

    it('las ausencias del mes no bajan el valor de la hora', () => {
      const ausencia = entradaMotor({ idEntrada: 'novedad:2', tipoEntrada: 'ausencia', categoria: 'ausencia_descuento_tiempo', tipoMovimiento: 'descuento', cantidad: 15, unidad: 'dias', monto: null });

      expect(linea(calcular({ entradasMensuales: [horasExtra(), ausencia] }))).toBe(66_667);
    });

    it('sin jornada semanal bloquea en vez de pagar de menos', () => {
      const liq = calcular({ trabajadores: [{ ...input().trabajadores[0], horasSemanales: null }] });

      expect(liq.estado).toBe('con_bloqueos');
      expect(liq.issues).toContainEqual(expect.objectContaining({ codigo: 'HORAS_EXTRA_SIN_JORNADA', severidad: 'BLOQUEO' }));
      expect(linea(liq)).toBeUndefined();
    });

    it('otro concepto sin monto, aunque venga en horas, sigue avisando', () => {
      const liq = calcular({ entradasMensuales: [horasExtra({ metadata: { codigoConcepto: 'BONO_TURNO' } })] });

      expect(liq.issues.some((i) => i.codigo === 'ENTRADA_SIN_MONTO')).toBe(true);
    });
  });

  describe('ausencias y permisos', () => {
    const calcular = (entrada: Partial<EntradaMensualMotor>) =>
      generarCalculoPreliminarPeriodo(
        input({ entradasMensuales: [entradaMotor({ cantidad: 2, unidad: 'dias', monto: null, ...entrada })] }),
        'now',
      ).liquidaciones[0];
    const codigos = (entrada: Partial<EntradaMensualMotor>) => calcular(entrada).issues.map((i) => i.codigo);

    it('una ausencia sin días avisa, porque no descuenta nada', () => {
      const ausencia = { tipoEntrada: 'ausencia' as const, categoria: 'AUSENCIA', tipoMovimiento: 'descuento' };
      expect(codigos({ ...ausencia, cantidad: null })).toContain('AUSENCIA_SIN_DIAS');
      expect(codigos(ausencia)).not.toContain('AUSENCIA_SIN_DIAS');
    });

    it('un permiso con goce no deja la nota de que aún no se calcula', () => {
      const permiso = { tipoEntrada: 'licencia' as const, categoria: 'licencia_permiso', tipoMovimiento: 'informativo' };
      expect(codigos({ ...permiso, metadata: { codigoMotivoAusencia: 'PERMISO_LEGAL' } })).not.toContain('ENTRADA_NO_SOPORTADA');
      expect(codigos({ ...permiso, metadata: {} })).toContain('ENTRADA_NO_SOPORTADA');
    });
  });

  describe('M7: trabajo pesado (Ley 19.404)', () => {
    const tasa = (codigo: string, tasaTrabajador: number, tasaEmpleador: number) => ({
      idTrabajoPesadoParametro: 1, codigo, periodo: '2026-05', nombre: codigo, tasaTrabajador, tasaEmpleador,
      tasaTotal: tasaTrabajador + tasaEmpleador, requiereDictamenCen: true, fuente: null, vigente: true,
      vigenciaInicio: '2026-01-01', vigenciaFin: null,
    });
    const trabajosPesados = [tasa('PESADO', 2, 2), tasa('MENOS_PESADO', 1, 1)];
    const calcular = (tipoTrabajoPesado: 'PESADO' | 'MENOS_PESADO' | null, over: Partial<ParametrosGeneralesCatalogos> = {}) =>
      generarCalculoPreliminarPeriodo(input({
        catalogos: catalogos({ trabajosPesados, ...over }),
        trabajadores: [{ ...input().trabajadores[0], tipoTrabajoPesado }],
      }), 'now').liquidaciones[0];

    it.each([['PESADO', 16_000], ['MENOS_PESADO', 8_000]] as const)('%s cotiza lo mismo trabajador y empresa', (tipo, monto) => {
      const sin = calcular(null);
      const liq = calcular(tipo);

      expect(liq.descuentosLegales.find((d) => d.codigo === 'TRABAJO_PESADO')?.monto).toBe(monto);
      expect(liq.cotizacionTrabajoPesadoEmpleador).toBe(monto);
      expect(liq.liquidoAPago).toBe(sin.liquidoAPago - monto);
      // Art. 18 del DL 3.500: la cotización del art. 17 bis no paga impuesto.
      expect(liq.baseTributable).toBe(sin.baseTributable - monto);
    });

    it('sin calificación no cambia nada', () => {
      const liq = calcular(null);

      expect(liq.cotizacionTrabajoPesadoEmpleador).toBe(0);
      expect(liq.descuentosLegales.some((d) => d.codigo === 'TRABAJO_PESADO')).toBe(false);
    });

    it('usa la base con tope imponible', () => {
      const liq = generarCalculoPreliminarPeriodo(input({
        parametrosPeriodo: parametros({ topeAfp: 500_000 }),
        catalogos: catalogos({ trabajosPesados }),
        trabajadores: [{ ...input().trabajadores[0], tipoTrabajoPesado: 'PESADO' }],
      }), 'now').liquidaciones[0];

      expect(liq.cotizacionTrabajoPesadoEmpleador).toBe(10_000);
    });

    // SP, oficio ord. 1.476 del 15-01-2016.
    describe('pensionados', () => {
      const conCondicion = (condicion: Partial<MotorCalculoInput['trabajadores'][number]>) =>
        generarCalculoPreliminarPeriodo(input({
          catalogos: catalogos({ trabajosPesados }),
          trabajadores: [{ ...input().trabajadores[0], tipoTrabajoPesado: 'PESADO', ...condicion }],
        }), 'now').liquidaciones[0];
      const cobrado = (liq: ReturnType<typeof conCondicion>) => [
        liq.descuentosLegales.find((d) => d.codigo === 'TRABAJO_PESADO')?.monto ?? 0,
        liq.cotizacionTrabajoPesadoEmpleador ?? 0,
      ];
      const avisa = (liq: ReturnType<typeof conCondicion>) =>
        liq.issues.some((i) => i.codigo === 'TRABAJO_PESADO_PENSIONADO' && i.severidad === 'ADVERTENCIA');

      it('con la edad legal cumplida no se cobra a la persona ni a la empresa', () => {
        const liq = conCondicion({ pensionado: true, fechaNacimiento: '1955-01-01', sexo: 'M' });

        expect(cobrado(liq)).toEqual([0, 0]);
        expect(avisa(liq)).toBe(false);
      });

      it('antes de la edad legal tampoco, y avisa por Capredena y Dipreca', () => {
        const liq = conCondicion({ pensionado: true, fechaNacimiento: '1980-01-01', sexo: 'M' });

        expect(cobrado(liq)).toEqual([0, 0]);
        expect(avisa(liq)).toBe(true);
      });

      it.each([
        ['invalidez parcial', { pensionadoInvalidezParcial: true }],
        ['edad legal cumplida sin pensionarse', { fechaNacimiento: '1955-01-01', sexo: 'M' }],
      ])('con %s se sigue cobrando', (_caso, condicion) => {
        expect(cobrado(conCondicion(condicion))).toEqual([16_000, 16_000]);
      });
    });

    it('sin la tasa del período bloquea', () => {
      const liq = calcular('PESADO', { trabajosPesados: [] });

      expect(liq.estado).toBe('con_bloqueos');
      expect(liq.issues.some((i) => i.codigo === 'FALTA_TRABAJO_PESADO' && i.severidad === 'BLOQUEO')).toBe(true);
    });
  });

  describe('M7: APV de la ficha', () => {
    type Apv = NonNullable<MotorCalculoInput['trabajadores'][number]['apv']>;
    const calcular = (apv: Partial<Apv> | null, over: Partial<MotorCalculoInput> = {}) =>
      generarCalculoPreliminarPeriodo(input({
        parametrosPeriodo: parametros({ topeApvMensual: 1_900_000 }),
        trabajadores: [{
          ...input().trabajadores[0],
          apv: apv && { idInstitucion: 2, valor: 50_000, moneda: 'CLP', regimen: 'B', ...apv },
        }],
        ...over,
      }), 'now').liquidaciones[0];
    const sin = calcular(null);
    const linea = (liq: typeof sin) => liq.descuentosVoluntarios.find((d) => d.codigo === 'APV');

    it('régimen B: descuenta del líquido y rebaja el impuesto', () => {
      const liq = calcular({ regimen: 'B' });

      expect(linea(liq)).toMatchObject({ monto: 50_000, codigoLre: '3156' });
      expect(liq.liquidoAPago).toBe(sin.liquidoAPago - 50_000);
      expect(liq.baseTributable).toBe(sin.baseTributable - 50_000);
    });

    it('régimen A: descuenta del líquido sin rebajar el impuesto', () => {
      const liq = calcular({ regimen: 'A' });

      expect(linea(liq)).toMatchObject({ monto: 50_000, codigoLre: '3155' });
      expect(liq.baseTributable).toBe(sin.baseTributable);
    });

    it('sin régimen descuenta, no rebaja y avisa', () => {
      const liq = calcular({ regimen: null });

      expect(linea(liq)).toMatchObject({ monto: 50_000, codigoLre: null });
      expect(liq.baseTributable).toBe(sin.baseTributable);
      expect(liq.issues.some((i) => i.codigo === 'APV_SIN_REGIMEN' && i.severidad === 'ADVERTENCIA')).toBe(true);
    });

    it('la rebaja no pasa del tope mensual de 50 UF', () => {
      const liq = calcular({ valor: 60_000 }, { parametrosPeriodo: parametros({ topeApvMensual: 40_000 }) });

      expect(linea(liq)?.monto).toBe(60_000);
      expect(liq.baseTributable).toBe(sin.baseTributable - 40_000);
    });

    it('convierte la UF del período, y sin ella bloquea', () => {
      expect(linea(calcular({ valor: 2, moneda: 'UF' }))?.monto).toBe(76_000);
      const sinUf = calcular({ valor: 2, moneda: 'UF' }, { parametrosPeriodo: parametros({ uf: null }) });
      expect(sinUf.issues.some((i) => i.codigo === 'FALTA_VALOR_MONEDA' && i.severidad === 'BLOQUEO')).toBe(true);
    });

    it('sin moneda bloquea: no se suponen pesos', () => {
      const liq = calcular({ moneda: null });

      expect(liq.issues.some((i) => i.codigo === 'APV_SIN_MONEDA' && i.severidad === 'BLOQUEO')).toBe(true);
      expect(linea(liq)).toBeUndefined();
    });

    it('si ya viene como descuento recurrente, no se descuenta dos veces', () => {
      const liq = calcular({}, {
        recurrentes: [recurrente({ tipoConcepto: 'DESCUENTO', codigoConcepto: 'AHORRO', nombreConcepto: 'Ahorro previsional voluntario', monto: 50_000, tipoValor: 'FIJO', codigoLre: '3156' })],
      });

      expect(liq.totalDescuentos).toBe(sin.totalDescuentos + 50_000);
      expect(liq.baseTributable).toBe(sin.baseTributable - 50_000);
      expect(liq.issues.some((i) => i.codigo === 'APV_YA_INFORMADO')).toBe(true);
    });

    it('en un mes sin remuneración no se descuenta', () => {
      const liq = calcular({}, {
        entradasMensuales: [entradaMotor({ tipoEntrada: 'licencia', categoria: 'licencia_medica', tipoMovimiento: 'informativo', cantidad: 31, unidad: 'dias', monto: null })],
      });

      expect(linea(liq)).toBeUndefined();
      expect(liq.issues.some((i) => i.codigo === 'LIQUIDO_NEGATIVO')).toBe(false);
    });

    it('«No Cotiza A.P.V.» equivale a no tener APV', () => {
      const liq = calcular({ idInstitucion: 1 }, {
        catalogos: catalogos({ apvInstituciones: [{ idInstitucionApv: 1, codigo: '000', nombre: 'No Cotiza A.P.V.', vigente: true, periodo: null }] }),
      });

      expect(liq.totalDescuentos).toBe(sin.totalDescuentos);
    });

    it('no cuenta para el tope del 15 % de los descuentos acordados', () => {
      expect(calcular({ valor: 300_000 }).issues.some((i) => i.codigo === 'TOPE_DESCUENTOS_SUPERADO')).toBe(false);
    });
  });

  describe('L3, M6 y M7 según la configuración de la empresa', () => {
    // Mayo: 3 días de ausencia, 10 horas extra, trabajo pesado, APV en régimen B y un préstamo.
    const calcular = (
      gratificacion: boolean,
      metodoDescuentoAusencias: 'BASE_30' | 'DIAS_MES',
      prestamo: number,
    ) =>
      generarCalculoPreliminarPeriodo(input({
        metodoDescuentoAusencias,
        parametrosPeriodo: parametros({ gratificacion, topeApvMensual: 1_900_000 }),
        catalogos: catalogos({
          trabajosPesados: [{
            idTrabajoPesadoParametro: 1, codigo: 'PESADO', periodo: '2026-05', nombre: 'Pesado', tasaTrabajador: 2,
            tasaEmpleador: 2, tasaTotal: 4, requiereDictamenCen: true, fuente: null, vigente: true,
            vigenciaInicio: '2026-01-01', vigenciaFin: null,
          }],
        }),
        trabajadores: [{
          ...input().trabajadores[0],
          tipoGratificacion: 'ART_50',
          tipoTrabajoPesado: 'PESADO',
          apv: { idInstitucion: 2, valor: 50_000, moneda: 'CLP', regimen: 'B' },
        }],
        entradasMensuales: [
          entradaMotor({ cantidad: 10, unidad: 'horas', monto: null, metadata: { codigoConcepto: 'HORAS_EXTRAS' } }),
          entradaMotor({ idEntrada: 'novedad:2', tipoEntrada: 'ausencia', categoria: 'ausencia_descuento_tiempo', tipoMovimiento: 'descuento', cantidad: 3, unidad: 'dias', monto: null }),
        ],
        recurrentes: [recurrente({
          codigoConcepto: 'PRESTAMO', nombreConcepto: 'Préstamo', tipoConcepto: 'DESCUENTO',
          naturalezaConcepto: 'NO_IMPONIBLE', imponible: false, tributable: false, codigoLre: '3188', monto: prestamo,
        })],
      }), 'now').liquidaciones[0];

    // sueldo pagado + 66.667 de horas extra, y 25 % más si la empresa paga gratificación
    it.each([
      [false, 'BASE_30', 786_667, 15_733],
      [false, 'DIAS_MES', 789_248, 15_785],
      [true, 'BASE_30', 983_334, 19_667],
      [true, 'DIAS_MES', 986_560, 19_731],
    ] as const)('gratificación %s y ausencias %s', (gratificacion, metodo, imponible, trabajoPesado) => {
      const tope = Math.floor(imponible * 0.15);
      const liq = calcular(gratificacion, metodo, tope);
      const avisa = (l: typeof liq) => l.issues.some((i) => i.codigo === 'TOPE_DESCUENTOS_SUPERADO');

      // La hora extra vale lo mismo en todas: no depende de estas dos opciones.
      expect(liq.haberesImponibles.find((h) => h.codigo === 'HORAS_EXTRAS')?.monto).toBe(66_667);
      expect(liq.baseImponiblePrevisional).toBe(imponible);
      expect(liq.cotizacionTrabajoPesadoEmpleador).toBe(trabajoPesado);
      expect(liq.descuentosVoluntarios.find((d) => d.codigo === 'APV')?.monto).toBe(50_000);
      expect(avisa(liq)).toBe(false);
      expect(avisa(calcular(gratificacion, metodo, tope + 1))).toBe(true);
    });
  });
});

describe('anticipo entregado con una nómina de anticipo (ANT-01)', () => {
  const anticiposNomina = new Map([[1, { monto: 400000, sinPago: 0, porCerrar: 0 }]]);

  it('baja del líquido sin cambiar haberes, bases, cotizaciones ni impuesto', () => {
    const sin = generarCalculoPreliminarPeriodo(input(), '2026-05-31').liquidaciones[0];
    const resultado = generarCalculoPreliminarPeriodo(input({ anticiposNomina }), '2026-05-31');
    const con = resultado.liquidaciones[0];

    expect(con.liquidoAPago).toBe(sin.liquidoAPago - 400000);
    expect(con.totalDescuentos).toBe(sin.totalDescuentos + 400000);
    expect(resultado.resumen.totalLiquidoPreliminar).toBe(con.liquidoAPago);
    expect(con.descuentosVoluntarios.map((d) => d.monto)).toEqual([400000]);
    expect(con.haberesImponibles).toEqual(sin.haberesImponibles);
    expect(con.descuentosLegales).toEqual(sin.descuentosLegales);
    expect(con.baseImponiblePrevisional).toBe(sin.baseImponiblePrevisional);
    expect(con.baseTributable).toBe(sin.baseTributable);
  });

  it('no afecta a quien no recibió anticipo', () => {
    const otro = new Map([[2, { monto: 400000, sinPago: 0, porCerrar: 0 }]]);
    const sin = generarCalculoPreliminarPeriodo(input(), '2026-05-31');
    const con = generarCalculoPreliminarPeriodo(input({ anticiposNomina: otro }), '2026-05-31');
    expect(con).toEqual(sin);
  });
});
