/**
 * Casos numéricos del motor preliminar (sin BD).
 * Antes de pruebas manuales en un período, limpiar snapshots:
 *   psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -v periodo=2026-05 -f bd/scripts/limpiar-nominas-mensuales.sql
 */
import type {
  HaberDescuentoAsignacionPrevalidacionMensualFila,
} from '../../haberes-descuentos/models/haber-descuento-asignacion.model';
import type { ParametroGeneral, ParametrosGeneralesCatalogos } from '../../parametros-generales/models/parametro-general.model';
import type { MotorCalculoInput, ProcesoMensualPrevalidacion } from '../models/proceso-mensual.model';

import {
  calcularTrabajador,
  generarCalculoPreliminarPeriodo,
  normalizarTasaNomina,
} from './proceso-mensual-motor.rules';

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
    gratificacion: false,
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
    sanna: 0.0003,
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
    afp: [{
      idAfp: 1,
      codigo: 'AFP',
      nombre: 'AFP Uno',
      periodo: '2026-05',
      tasaObligatoria: 0.1,
      comision: 0.011,
      sis: null,
      tasaEmpleador: null,
      vigente: true,
      vigenciaInicio: '2026-05-01',
      vigenciaFin: null,
    }],
    isapres: [],
    saludInstituciones: [{
      idSalud: 1,
      codigo: 'FONASA',
      nombre: 'Fonasa',
      tipo: 'FONASA',
      porcentajeCotizacion: 0.07,
      periodo: null,
      vigente: true,
      vigenciaInicio: null,
      vigenciaFin: null,
    }],
    tramosCarga: [],
    tramosImpuesto: [],
    tablaImpuestoUnico: [{
      id: 1,
      tramo: 1,
      desde: 0,
      hasta: 99999999,
      factor: 0,
      rebaja: 0,
      vigenciaInicio: '2026-05-01',
      vigenciaFin: null,
    }],
    reformaPensiones: [],
    trabajosPesados: [],
    reformaPrevisional: [],
    ley16744Parametros: [{
      idLey16744Parametro: 1,
      codigo: 'BASE',
      periodo: '2026-05',
      cotizacionBasicaEmpleador: 0.009,
      descripcionTasaAdicional: null,
      fuenteFinanciamiento: null,
      fuenteOrganismos: null,
      vigente: true,
      vigenciaInicio: '2026-05-01',
      vigenciaFin: null,
    }],
    organismosLey16744: [],
    ccafEntidades: [],
    apvInstituciones: [],
    apvFormasPago: [],
    afcParametros: [{
      idAfcParametro: 1,
      codigoTipoContrato: 'INDEFINIDO',
      aplicaSeguro: true,
      aplicaTrabajador: true,
      tasaTrabajador: 0.006,
      tasaEmpleador: 0.024,
      periodo: '2026-05',
      vigenciaInicio: '2026-05-01',
      vigenciaFin: null,
      observacion: null,
    }],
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

function motorInput(over: Partial<MotorCalculoInput> = {}): MotorCalculoInput {
  return {
    periodo: '2026-05',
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
    prevalidacion: prevalidacion(),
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

describe('normalizarTasaNomina', () => {
  it.each([
    { entrada: 0.07, esperado: 0.07, nota: 'decimal 7%' },
    { entrada: 7, esperado: 0.07, nota: 'porcentaje 7' },
    { entrada: 0.006, esperado: 0.006, nota: 'decimal 0,6%' },
    { entrada: 0.6, esperado: 0.006, nota: 'porcentaje 0,6 (AFC típico)' },
    { entrada: 0.1, esperado: 0.1, nota: 'decimal 10%' },
    { entrada: 10, esperado: 0.1, nota: 'porcentaje 10' },
    { entrada: 1.1, esperado: 0.011, nota: 'porcentaje 1,1 comisión AFP' },
    { entrada: 0.011, esperado: 0.011, nota: 'decimal 1,1%' },
    { entrada: 1.5, esperado: 0.015, nota: 'porcentaje 1,5 SIS' },
    { entrada: 0.015, esperado: 0.015, nota: 'decimal 1,5%' },
  ])('$nota: $entrada → $esperado', ({ entrada, esperado }) => {
    expect(normalizarTasaNomina(entrada)).toBeCloseTo(esperado, 8);
  });
});

describe('motor — personas sin límite de jornada o exentas de AFP', () => {
  const calcular = (ficha: Partial<MotorCalculoInput['trabajadores'][number]>) =>
    generarCalculoPreliminarPeriodo(
      motorInput({ trabajadores: [{ ...motorInput().trabajadores[0], ...ficha }] }),
      '2026-05-28T12:00:00Z',
    ).liquidaciones[0];
  const codigos = (liq: ReturnType<typeof calcular>) => liq.issues.map((i) => i.codigo);

  it('art. 22 inc. 2° CT: sin límite de jornada, más de 42 horas no bloquea', () => {
    expect(codigos(calcular({ horasSemanales: 45 }))).toContain('JORNADA_SUPERA_MAXIMO_LEGAL');
    expect(codigos(calcular({ horasSemanales: 45, sinLimiteJornada: true }))).not.toContain(
      'JORNADA_SUPERA_MAXIMO_LEGAL',
    );
  });

  it('sin límite de jornada exige el sueldo mínimo completo aunque anote pocas horas', () => {
    const ficha = { horasSemanales: 20, sueldoBase: 300_000 };
    expect(codigos(calcular(ficha))).not.toContain('SUELDO_BASE_BAJO_IMM');
    expect(codigos(calcular({ ...ficha, sinLimiteJornada: true }))).toContain(
      'SUELDO_BASE_BAJO_IMM',
    );
  });

  it.each([
    ['pensionado', { pensionado: true }, true],
    ['hombre de 65', { sexo: 'M', fechaNacimiento: '1961-05-01' }, true],
    ['hombre que cumple 65 en el mes', { sexo: 'M', fechaNacimiento: '1961-05-02' }, false],
    ['mujer de 60', { sexo: 'F', fechaNacimiento: '1966-05-01' }, true],
    ['hombre de 60', { sexo: 'M', fechaNacimiento: '1966-05-01' }, false],
    ['invalidez parcial', { pensionadoInvalidezParcial: true }, false],
  ])('art. 69 DL 3.500, exento de AFP: %s', (_caso, persona, exento) => {
    const liq = calcular({
      ...persona,
      exentoCotizacionPension: true,
      exencionPensionConRespaldo: true,
    });

    expect(liq.cotizacionAfp).toBe(exento ? 0 : 88_800);
    expect(liq.descuentosLegales.some((d) => d.codigo === 'AFP')).toBe(!exento);
    expect(liq.cotizacionSalud).toBe(56_000);
    expect(codigos(liq).includes('EXENCION_AFP_NO_APLICADA')).toBe(!exento);
  });

  const exenta = {
    sexo: 'F',
    fechaNacimiento: '1966-05-01',
    exentoCotizacionPension: true,
    exencionPensionConRespaldo: true,
  };

  it('SP oficio 24.851: mujer de 60 exenta, la empresa solo paga cesantía y accidentes', () => {
    const conAportes = (ficha: Partial<MotorCalculoInput['trabajadores'][number]>) =>
      calcular({ ...ficha, tipoContrato: 'INDEFINIDO' });
    const comun = conAportes({});
    const liq = conAportes(exenta);

    expect(comun.cotizacionSis).toBeGreaterThan(0);
    expect(liq.cotizacionSis).toBe(0);
    expect(liq.cotizacionExpectativaVida).toBe(0);
    expect(liq.cotizacionRentabilidadProtegida).toBe(0);
    expect(liq.cotizacionCuentaIndividualEmpleador).toBe(0);
    expect(liq.cotizacionSalud).toBe(comun.cotizacionSalud);
    expect(liq.cotizacionAfcEmpleador).toBe(comun.cotizacionAfcEmpleador);
    expect(liq.cotizacionLey16744).toBe(comun.cotizacionLey16744);
  });

  it('mujer de 60 que no pidió la exención: se paga todo como siempre', () => {
    const liq = calcular({ ...exenta, exentoCotizacionPension: false });

    expect(liq.cotizacionAfp).toBe(88_800);
    expect(liq.cotizacionSis).toBeGreaterThan(0);
  });

  it('sin respaldo de la solicitud escrita no se aplica, y avisa', () => {
    const liq = calcular({ ...exenta, exencionPensionConRespaldo: false });

    expect(liq.cotizacionAfp).toBe(88_800);
    expect(liq.cotizacionSis).toBeGreaterThan(0);
    expect(liq.issues.find((i) => i.codigo === 'EXENCION_AFP_NO_APLICADA')?.mensaje).toContain(
      'falta marcar el respaldo',
    );
  });

  it.each([
    ['desde el mes siguiente', { exencionPensionDesde: '2026-06-01' }, 88_800],
    ['desde este mes', { exencionPensionDesde: '2026-05-20' }, 0],
    ['terminada el mes anterior', { exencionPensionHasta: '2026-04-30' }, 88_800],
  ])('la exención no es retroactiva: %s', (_caso, fechas, afp) => {
    expect(calcular({ ...exenta, ...fechas }).cotizacionAfp).toBe(afp);
  });

  it('un pensionado que no está marcado como exento sigue cotizando', () => {
    expect(calcular({ pensionado: true }).cotizacionAfp).toBe(88_800);
  });

  const tecnico = {
    tecnicoExtranjeroExento: true,
    exencionPensionConRespaldo: true,
    exencionPensionDesde: '2026-05-01',
  };

  it.each([
    ['con la AFP y la salud de antes en la ficha', {}],
    ['sin AFP ni salud', { idAfp: null, idSalud: null }],
  ])('Ley 18.156, técnico extranjero exento %s: sin pensión ni salud', (_caso, prevision) => {
    const comun = calcular({ tipoContrato: 'INDEFINIDO' });
    const liq = calcular({ ...tecnico, ...prevision, tipoContrato: 'INDEFINIDO' });

    expect(liq.cotizacionAfp).toBe(0);
    expect(liq.cotizacionSalud).toBe(0);
    expect(liq.cotizacionSis).toBe(0);
    expect(liq.cotizacionExpectativaVida).toBe(0);
    expect(liq.cotizacionRentabilidadProtegida).toBe(0);
    expect(liq.cotizacionCuentaIndividualEmpleador).toBe(0);
    expect(liq.descuentosLegales.map((d) => d.codigo)).toEqual(['AFC']);
    expect(liq.liquidoAPago).toBe(comun.liquidoAPago + 88_800 + 56_000);
    expect(liq.issues.filter((i) => i.severidad === 'BLOQUEO')).toEqual([]);
    // DT, ord. 659 de 2025: la exención no alcanza al seguro de cesantía; tampoco a accidentes ni SANNA.
    expect(liq.cotizacionAfc).toBe(comun.cotizacionAfc);
    expect(liq.cotizacionAfcEmpleador).toBe(comun.cotizacionAfcEmpleador);
    expect(liq.cotizacionLey16744).toBe(comun.cotizacionLey16744);
    expect(liq.cotizacionSanna).toBe(comun.cotizacionSanna);
  });

  it.each([
    ['sin respaldo', { exencionPensionConRespaldo: false }],
    ['sin la fecha del aviso a la AFP', { exencionPensionDesde: null }],
  ])('técnico extranjero %s: bloquea en vez de adivinar', (_caso, cambios) => {
    const liq = calcular({ ...tecnico, ...cambios });

    expect(liq.issues.filter((i) => i.severidad === 'BLOQUEO').map((i) => i.codigo)).toEqual([
      'TECNICO_EXTRANJERO_SIN_RESPALDO',
    ]);
  });

  it.each([
    ['el aviso a la AFP es del mes siguiente', { exencionPensionDesde: '2026-06-01' }],
    ['terminó el mes anterior', { exencionPensionHasta: '2026-04-30' }],
  ])('técnico extranjero: cotiza como todos si %s', (_caso, fechas) => {
    const liq = calcular({ ...tecnico, ...fechas });

    expect(liq.cotizacionAfp).toBe(88_800);
    expect(liq.cotizacionSalud).toBe(56_000);
    expect(liq.cotizacionSis).toBeGreaterThan(0);
  });

  it('técnico extranjero: avisa si la exención empezó a mitad de mes, salvo que sea su ingreso', () => {
    const aMitad = { ...tecnico, exencionPensionDesde: '2026-05-15' };

    expect(codigos(calcular({ ...aMitad, fechaIngreso: '2025-01-01' }))).toContain(
      'TECNICO_EXTRANJERO_MES_PARCIAL',
    );
    expect(codigos(calcular({ ...aMitad, fechaIngreso: '2026-05-15' }))).not.toContain(
      'TECNICO_EXTRANJERO_MES_PARCIAL',
    );
  });

  it('técnico extranjero en un puesto pesado: no cobra trabajo pesado y lo avisa', () => {
    const liq = calcular({ ...tecnico, tipoTrabajoPesado: 'PESADO' });

    expect(liq.cotizacionTrabajoPesadoEmpleador).toBe(0);
    expect(codigos(liq)).toContain('TRABAJO_PESADO_TECNICO_EXTRANJERO');
    expect(codigos(liq)).not.toContain('FALTA_TRABAJO_PESADO');
  });
});

describe('motor — datos de la ficha que no se calculan solos', () => {
  const calcular = (
    ficha: Partial<MotorCalculoInput['trabajadores'][number]>,
    over: Partial<MotorCalculoInput> = {},
  ) =>
    generarCalculoPreliminarPeriodo(
      motorInput({
        parametrosPeriodo: parametros({ gratificacion: true, immGratificacion: 4.75 }),
        trabajadores: [{ ...motorInput().trabajadores[0], ...ficha }],
        ...over,
      }),
      '2026-05-28T12:00:00Z',
    ).liquidaciones[0];
  const avisos = (liq: ReturnType<typeof calcular>) =>
    liq.issues.filter((i) => i.severidad === 'ADVERTENCIA').map((i) => i.codigo);

  it.each(['LEGAL_ART_47', 'VOLUNTARIA'])(
    'gratificación %s: no paga el art. 50 aunque diga proporcional, y avisa',
    (tipoGratificacion) => {
      const liq = calcular({ tipoGratificacion, gratificacionProporcional: true });

      expect(liq.baseImponiblePrevisional).toBe(800_000);
      expect(avisos(liq)).toContain('GRATIFICACION_NO_AUTOMATICA');
    },
  );

  it('art. 50 proporcional se sigue pagando', () => {
    const liq = calcular({ tipoGratificacion: 'LEGAL_ART_50', gratificacionProporcional: true });

    expect(liq.baseImponiblePrevisional).toBe(1_000_000);
  });

  describe('tope de gratificación en jornada parcial (art. 40 bis B del Código del Trabajo)', () => {
    const parametrosPeriodo = parametros({
      gratificacion: true,
      immGratificacion: 4.75,
      sueldoMinimo18a65: 539_000,
    });
    // Tope completo: 539.000 * 4,75 / 12 = 213.354.
    const gratificacion = (ficha: Parameters<typeof calcular>[0], periodo = '2026-05') =>
      calcular(
        { tipoGratificacion: 'LEGAL_ART_50', sueldoBase: 1_000_000, ...ficha },
        { parametrosPeriodo, periodo },
      );

    it('sin pacto usa el tope completo, sin avisos', () => {
      const liq = gratificacion({ horasSemanales: 21, gratificacionProporcional: false });

      expect(liq.gratificacionLegal).toBe(213_354);
      expect(avisos(liq)).not.toContain('GRATIFICACION_TOPE_JORNADA_NO_APLICADO');
    });

    it.each([
      ['2026-05', 21, 106_677], // 213.354 * 21 / 42
      ['2026-05', 30, 152_396], // 213.354 * 30 / 42, el límite de la jornada parcial
      ['2026-03', 22, 106_677], // antes del 26-04-2026 la jornada ordinaria era de 44 horas
    ])('con pacto, en %s y %i horas el tope es %i', (periodo, horasSemanales, tope) => {
      const liq = gratificacion({ horasSemanales, gratificacionProporcional: true }, periodo);

      expect(liq.gratificacionLegal).toBe(tope);
    });

    it('con pacto, bajo el tope reducido paga el 25 % completo', () => {
      const liq = gratificacion({
        horasSemanales: 21,
        sueldoBase: 400_000,
        gratificacionProporcional: true,
      });

      expect(liq.gratificacionLegal).toBe(100_000);
    });

    it.each([
      ['más de 30 horas', { horasSemanales: 31 }],
      ['sin horas', { horasSemanales: null }],
      ['sin límite de jornada', { horasSemanales: 20, sinLimiteJornada: true }],
    ])('marcada con %s: tope completo y avisa', (_caso, ficha) => {
      const liq = gratificacion({ ...ficha, gratificacionProporcional: true });

      expect(liq.gratificacionLegal).toBe(213_354);
      expect(avisos(liq)).toContain('GRATIFICACION_TOPE_JORNADA_NO_APLICADO');
    });
  });

  describe('semana corrida (art. 45 del Código del Trabajo)', () => {
    const ficha = { semanaCorridaActiva: true, semanaCorridaDiasLaborables: [1, 2, 3, 4, 5] };
    const comision = (afectoSemanaCorrida: boolean) => ({
      entradasMensuales: [
        {
          idEntrada: 'n1', origen: 'novedad_mensual' as const, origenId: 1, periodo: '2026-05',
          idPersona: 1, idContrato: 1, idConcepto: 9, tipoEntrada: 'haber' as const,
          categoria: 'haber_variable', tipoMovimiento: 'haber', cantidad: null, unidad: null,
          monto: 200_000, moneda: 'CLP', estado: 'aprobada' as const, afectaBase: null,
          imponible: true, tributable: true, metadata: { afectoSemanaCorrida },
        },
      ],
    });
    const linea = (liq: ReturnType<typeof calcular>) =>
      liq.haberesImponibles.find((h) => h.codigo === 'SEMANA_CORRIDA');

    it('mayo de 2026: 19 días de trabajo, 5 domingos y 2 festivos', () => {
      const liq = calcular(ficha, comision(true));

      expect(linea(liq)).toMatchObject({ monto: 73_684, imponible: true, tributable: true });
      expect(liq.baseImponiblePrevisional).toBe(1_073_684);
      expect(avisos(liq).filter((a) => a.startsWith('SEMANA_CORRIDA'))).toEqual([]);
    });

    it('sin haberes marcados no calcula y avisa', () => {
      const liq = calcular(ficha, comision(false));

      expect(linea(liq)).toBeUndefined();
      expect(avisos(liq)).toContain('SEMANA_CORRIDA_SIN_BASE');
    });

    it('no calcula sin la marca de la ficha ni con menos de cinco días a la semana', () => {
      expect(linea(calcular({}, comision(true)))).toBeUndefined();
      const parcial = calcular({ ...ficha, semanaCorridaDiasLaborables: [1, 2, 3] }, comision(true));
      expect(linea(parcial)).toBeUndefined();
      expect(avisos(parcial)).toContain('SEMANA_CORRIDA_NO_CALCULADA');
    });
  });

  it('técnico extranjero: avisa que el impuesto no rebaja lo que cotiza en su país', () => {
    const tabla = [{ ...catalogos().tablaImpuestoUnico[0], factor: 0.04 }];
    const conImpuesto = { catalogos: catalogos({ tablaImpuestoUnico: tabla }) };
    const tecnico = {
      tecnicoExtranjeroExento: true,
      exencionPensionConRespaldo: true,
      exencionPensionDesde: '2026-05-01',
    };

    expect(avisos(calcular(tecnico, conImpuesto))).toContain('TECNICO_EXTRANJERO_IMPUESTO');
    expect(avisos(calcular(tecnico))).not.toContain('TECNICO_EXTRANJERO_IMPUESTO');
    expect(avisos(calcular({}, conImpuesto))).not.toContain('TECNICO_EXTRANJERO_IMPUESTO');
  });

  // Ley 18.156, art. 2, y SII, oficio 2.758 de 2002: lo cotizado afuera no es renta hasta el tope imponible.
  describe('técnico extranjero: lo que cotiza fuera de Chile', () => {
    const tecnico = {
      tecnicoExtranjeroExento: true,
      exencionPensionConRespaldo: true,
      exencionPensionDesde: '2026-05-01',
      tipoContrato: 'INDEFINIDO',
    };
    const conCotizacion = (monto: number, topeAfp: number | null = 3_420_000) => ({
      catalogos: catalogos({ tablaImpuestoUnico: [{ ...catalogos().tablaImpuestoUnico[0], factor: 0.04 }] }),
      parametrosPeriodo: parametros({ gratificacion: true, immGratificacion: 4.75, topeAfp }),
      entradasMensuales: monto === 0 ? [] : [
        {
          idEntrada: 'n1', origen: 'novedad_mensual' as const, origenId: 1, periodo: '2026-05',
          idPersona: 1, idContrato: 1, idConcepto: 9, tipoEntrada: 'descuento' as const,
          categoria: 'descuento_variable', tipoMovimiento: 'descuento', cantidad: null, unidad: null,
          monto, moneda: 'CLP', estado: 'aprobada' as const, afectaBase: null,
          imponible: false, tributable: false,
          metadata: { codigoConcepto: 'COTIZACION_EXTERIOR', nombreConcepto: 'Cotización fuera de Chile', codigoLre: '3146' },
        },
      ],
    });

    it('baja el líquido, rebaja el impuesto y queda con el código 3146', () => {
      const sin = calcular(tecnico, conCotizacion(0));
      const con = calcular(tecnico, conCotizacion(150_000));

      expect(con.baseTributable).toBe(sin.baseTributable - 150_000);
      expect(con.impuestoUnico).toBe(sin.impuestoUnico - 6_000);
      expect(con.liquidoAPago).toBe(sin.liquidoAPago - 150_000 + 6_000);
      expect(con.baseImponiblePrevisional).toBe(sin.baseImponiblePrevisional);
      expect(con.cotizacionAfc).toBe(sin.cotizacionAfc);
      expect(con.descuentosVoluntarios).toMatchObject([{ monto: 150_000, codigoLre: '3146' }]);
      expect(avisos(sin)).toContain('TECNICO_EXTRANJERO_IMPUESTO');
      expect(avisos(con)).not.toContain('TECNICO_EXTRANJERO_IMPUESTO');
    });

    it('sobre el tope imponible rebaja solo hasta el tope y avisa', () => {
      const ficha = { ...tecnico, sueldoBase: 5_000_000 };
      const sin = calcular(ficha, conCotizacion(0));
      const con = calcular(ficha, conCotizacion(3_500_000));

      expect(con.baseTributable).toBe(sin.baseTributable - 3_420_000);
      expect(avisos(con)).toContain('COTIZACION_EXTERIOR_SOBRE_TOPE');
    });

    it.each([
      ['no es técnico extranjero exento', {}, 3_420_000, 'COTIZACION_EXTERIOR_SIN_EXENCION'],
      ['la exención empieza el mes siguiente', { ...tecnico, exencionPensionDesde: '2026-06-01' }, 3_420_000, 'COTIZACION_EXTERIOR_SIN_EXENCION'],
      ['falta el tope del período', tecnico, null, 'COTIZACION_EXTERIOR_SIN_TOPE'],
    ])('no rebaja el impuesto si %s, y avisa', (_caso, ficha, tope, codigo) => {
      const sin = calcular(ficha, conCotizacion(0, tope));
      const con = calcular(ficha, conCotizacion(150_000, tope));

      expect(con.baseTributable).toBe(sin.baseTributable);
      expect(con.liquidoAPago).toBe(sin.liquidoAPago - 150_000);
      expect(avisos(con)).toContain(codigo);
    });
  });

  it('zona extrema: baja la base del impuesto y no lo imponible (DL 889)', () => {
    const tabla = [{ ...catalogos().tablaImpuestoUnico[0], factor: 0.04 }];
    const conImpuesto = { catalogos: catalogos({ tablaImpuestoUnico: tabla }) };

    const sin = calcular({ sueldoBase: 1_500_000 }, { ...conImpuesto, periodo: '2026-07' });
    const con = calcular(
      { sueldoBase: 1_500_000, zonaExtremaActiva: true, zonaExtremaPorcentaje: 56 },
      { ...conImpuesto, periodo: '2026-07' },
    );
    const rebaja = con.trazabilidad.find((x) => x.codigo === 'ZONA_EXTREMA_REBAJA')?.valorResultado;

    expect(rebaja).toBe(417_276);
    expect(con.baseTributable).toBe(sin.baseTributable - 417_276);
    expect(con.impuestoUnico).toBeLessThan(sin.impuestoUnico);
    expect(con.baseImponiblePrevisional).toBe(sin.baseImponiblePrevisional);
    expect(con.totalHaberes).toBe(sin.totalHaberes);
    expect(avisos(con)).not.toContain('ZONA_EXTREMA_NO_REBAJADA');
  });

  it('zona extrema sin porcentaje: no rebaja y avisa', () => {
    const liq = calcular({ zonaExtremaActiva: true, zonaExtremaPorcentaje: null });

    expect(liq.baseTributable).toBe(calcular({}).baseTributable);
    expect(avisos(liq)).toContain('ZONA_EXTREMA_NO_REBAJADA');
    expect(avisos(calcular({}))).not.toContain('ZONA_EXTREMA_NO_REBAJADA');
  });
});

describe('motor — desglose legal previsional (casos concretos)', () => {
  const base = 800_000;
  const tasaAfp = 0.1 + 0.011;
  const tasaSalud = 0.07;
  const tasaAfc = 0.006;

  function liqEstandar(over: Partial<MotorCalculoInput> = {}) {
    return generarCalculoPreliminarPeriodo(motorInput(over), '2026-05-28T12:00:00Z').liquidaciones[0];
  }

  it('escenario base 800.000: AFP, salud y AFC en montos esperados', () => {
    const liq = liqEstandar();

    expect(liq.baseImponiblePrevisional).toBe(base);
    expect(liq.cotizacionAfp).toBe(Math.round(base * tasaAfp));
    expect(liq.cotizacionSalud).toBe(Math.round(base * tasaSalud));
    expect(liq.cotizacionAfc).toBe(Math.round(base * tasaAfc));
    expect(liq.cotizacionAfp).toBe(88_800);
    expect(liq.cotizacionSalud).toBe(56_000);
    expect(liq.cotizacionAfc).toBe(4_800);
  });

  it('escenario revisión ~1.810.002 imponible: AFC ~0,6% no millones', () => {
    const imponible = 1_810_002;
    const liq = liqEstandar({
      trabajadores: [{
        ...motorInput().trabajadores[0],
        sueldoBase: imponible,
      }],
    });

    expect(liq.baseImponiblePrevisional).toBe(imponible);
    expect(liq.cotizacionAfc).toBe(Math.round(imponible * tasaAfc));
    expect(liq.cotizacionAfc).toBe(10_860);
    expect(liq.cotizacionAfc).toBeLessThan(20_000);
    expect(liq.descuentosLegales.find((d) => d.descripcion.includes('cesantia'))?.monto).toBe(10_860);
  });

  it('AFC con tasa 0.6 en catálogo coincide con tasa 0.006 decimal', () => {
    const desdeDecimal = liqEstandar({
      catalogos: catalogos({
        afcParametros: [{ ...catalogos().afcParametros[0], tasaTrabajador: 0.006 }],
      }),
    });
    const desdePorcentaje = liqEstandar({
      catalogos: catalogos({
        afcParametros: [{ ...catalogos().afcParametros[0], tasaTrabajador: 0.6 }],
      }),
    });

    expect(desdeDecimal.cotizacionAfc).toBe(desdePorcentaje.cotizacionAfc);
    expect(desdeDecimal.cotizacionAfc).toBe(4_800);
  });

  it('AFP acepta tasas en formato porcentaje (10 + 1,1)', () => {
    const liq = liqEstandar({
      catalogos: catalogos({
        afp: [{
          ...catalogos().afp[0],
          tasaObligatoria: 10,
          comision: 1.1,
        }],
      }),
    });

    expect(liq.cotizacionAfp).toBe(88_800);
  });

  it('salud acepta 7 como porcentaje y 0.07 como decimal', () => {
    const decimal = liqEstandar({
      parametrosPeriodo: parametros({ saludObligatoria: 0.07 }),
      catalogos: catalogos({
        saludInstituciones: [{ ...catalogos().saludInstituciones[0], porcentajeCotizacion: 0.07 }],
      }),
    });
    const porcentaje = liqEstandar({
      parametrosPeriodo: parametros({ saludObligatoria: 7 }),
      catalogos: catalogos({
        saludInstituciones: [{ ...catalogos().saludInstituciones[0], porcentajeCotizacion: 7 }],
      }),
    });

    expect(decimal.cotizacionSalud).toBe(56_000);
    expect(porcentaje.cotizacionSalud).toBe(56_000);
  });

  it('base tributable = haberes tributables − AFP − salud − AFC', () => {
    const liq = liqEstandar();
    const esperada = liq.totalHaberes
      - liq.cotizacionAfp
      - liq.cotizacionSalud
      - liq.cotizacionAfc;

    expect(liq.baseTributable).toBe(Math.round(esperada * 100) / 100);
    expect(liq.baseTributable).toBe(650_400);
  });

  it('líquido = haberes − descuentos legales y voluntarios', () => {
    const liq = liqEstandar({
      recurrentes: [recurrenteDescuento(50_000)],
    });

    expect(liq.totalDescuentos).toBe(
      liq.cotizacionAfp + liq.cotizacionSalud + liq.cotizacionAfc + liq.impuestoUnico + 50_000,
    );
    expect(liq.liquidoAPago).toBe(liq.totalHaberes - liq.totalDescuentos);
    expect(liq.liquidoAPago).toBe(600_400);
  });

  it('tope imponible AFP reduce cotizaciones proporcionalmente', () => {
    const liq = liqEstandar({ parametrosPeriodo: parametros({ topeAfp: 500_000 }) });

    expect(liq.baseImponiblePrevisional).toBe(500_000);
    expect(liq.cotizacionAfp).toBe(55_500);
    expect(liq.cotizacionSalud).toBe(35_000);
    expect(liq.cotizacionAfc).toBe(3_000);
  });

  it('tope cesantía limita base AFC sin inflar descuento', () => {
    const liq = liqEstandar({
      parametrosPeriodo: parametros({ topeCesantia: 500_000 }),
    });

    expect(liq.cotizacionAfc).toBe(3_000);
    expect(liq.cotizacionAfc).toBeLessThan(liq.baseImponiblePrevisional * 0.01);
  });

  it('Ley 16.744 no entra en descuentos del trabajador', () => {
    const liq = liqEstandar();

    expect(liq.cotizacionLey16744).toBe(8_000);
    const sumaDescuentosLineas = liq.descuentosLegales.reduce((a, d) => a + d.monto, 0)
      + liq.descuentosVoluntarios.reduce((a, d) => a + d.monto, 0);
    expect(liq.totalDescuentos).toBe(sumaDescuentosLineas);
    expect(liq.descuentosLegales.some((d) => d.descripcion.toLowerCase().includes('mutual'))).toBe(false);
  });

  it('haber imponible recurrente eleva base y cotizaciones', () => {
    const liq = liqEstandar({
      recurrentes: [recurrenteHaber(100_000)],
    });

    expect(liq.baseImponiblePrevisional).toBe(900_000);
    expect(liq.cotizacionAfp).toBe(99_900);
    expect(liq.cotizacionAfc).toBe(5_400);
  });

  it('calcularTrabajador aislado coincide con liquidación del período', () => {
    const input = motorInput();
    const desdePeriodo = generarCalculoPreliminarPeriodo(input, 't').liquidaciones[0];
    const desdeDirecto = calcularTrabajador({ input, trabajador: input.trabajadores[0] });

    expect(desdeDirecto.cotizacionAfc).toBe(desdePeriodo.cotizacionAfc);
    expect(desdeDirecto.liquidoAPago).toBe(desdePeriodo.liquidoAPago);
  });
});

function recurrenteHaber(monto: number): HaberDescuentoAsignacionPrevalidacionMensualFila {
  return {
    estadoVigencia: 'ACTIVA',
    intersectaPeriodo: true,
    asignacion: {
      idAsignacion: 1,
      idPersona: 1,
      idConcepto: 1,
      idContrato: 10,
      codigoConcepto: 'BONO',
      nombreConcepto: 'Bono imponible',
      tipoConcepto: 'HABER',
      naturalezaConcepto: 'IMPONIBLE',
      codigoLre: null,
      esSistemaConcepto: false,
      calculoAutomaticoConcepto: false,
      imponible: true,
      tributable: true,
      monto,
      porcentaje: null,
      tipoValor: 'FIJO',
      tipohaber: null,
      periodicidad: 'MENSUAL',
      vigenciaInicio: '2026-05-01',
      vigenciaFin: null,
      observacion: null,
      estado: true,
    },
  };
}

function recurrenteDescuento(monto: number): HaberDescuentoAsignacionPrevalidacionMensualFila {
  return {
    estadoVigencia: 'ACTIVA',
    intersectaPeriodo: true,
    asignacion: {
      idAsignacion: 2,
      idPersona: 1,
      idConcepto: 2,
      idContrato: 10,
      codigoConcepto: 'ANTICIPO',
      nombreConcepto: 'Anticipo',
      tipoConcepto: 'DESCUENTO',
      naturalezaConcepto: 'NO_IMPONIBLE',
      codigoLre: null,
      esSistemaConcepto: false,
      calculoAutomaticoConcepto: false,
      imponible: false,
      tributable: false,
      monto,
      porcentaje: null,
      tipoValor: 'FIJO',
      tipohaber: null,
      periodicidad: 'MENSUAL',
      vigenciaInicio: '2026-05-01',
      vigenciaFin: null,
      observacion: null,
      estado: true,
    },
  };
}
