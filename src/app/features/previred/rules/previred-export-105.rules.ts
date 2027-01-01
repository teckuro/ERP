import type { LiquidacionConcepto, LiquidacionTrabajador } from '../../liquidaciones-oficiales/models/liquidacion-oficial.model';
import { sumarHaberesImponibles } from '../../liquidaciones-oficiales/rules/liquidacion-haberes-imponibles.rules';
import { COTIZACIONES_TRABAJADOR } from '../../lre/rules/lre-formato-oficial.rules';
import type { NovedadMensual } from '../../nomina-mensual/novedades/models/novedad-mensual.model';
import {
  calcularRima,
  PERIODO_INICIO_SIS_CEV,
} from '../../nomina-mensual/rules/proceso-mensual-aportes-reforma.rules';
import { cumpleOnceAniosCesantia } from '../../nomina-mensual/rules/proceso-mensual-afc.rules';
import { formatearClp } from '../../../shared/dominio/moneda';
import type { PreviredAdvertencia, PreviredTrabajadorFila } from '../models/previred-export.model';
import {
  type Previred105ArchivoGenerado,
  type Previred105ValoresCampo,
  construirLineaMovimientoPrevired105,
  construirRegistro105Minimo,
  descomponerRutPrevired,
  generarArchivoPrevired105,
  nombreArchivoPrevired105,
} from './previred-archivo-105-posicion.rules';
import {
  agregarConceptosACamposPrevired,
  aplicarRentasImponiblesPrevired,
  repartirConCajaPrevired,
  type CatalogoCampoArchivoEntrada,
} from './previred-campo-archivo.rules';
import {
  calcularRimaPrevired,
  ETIQUETAS_MOVIMIENTO_PREVIRED,
  faltaFechaMovimiento,
  formatearFechaPrevired,
  resolverMovimientoPersonalPrevired,
  type ContratoMovimientoPrevired,
  type PreviredMovimientoPersonalResult,
} from './previred-movimiento-personal.rules';
import {
  esConceptoApv,
  esConceptoTrabajoPesado,
  resolverApvPrevired,
  resolverTrabajoPesadoPrevired,
} from './previred-pesado-apv.rules';
import {
  aplicarExencionTecnicoExtranjero,
  claveTrabajadorPrevired,
  codigoRegimenPrevired,
  esTecnicoExtranjeroSinCotizar,
  resolverTipoTrabajadorPrevired,
  type PreviredParametrosEmpresa,
  type PreviredTrabajadorEnriquecido,
} from './previred-trabajador-datos.rules';
import { evaluarAptitudPreviredTrabajador } from './previred-trabajador-validacion.rules';

/** Primer período en que Previred exige cada aporte de la reforma. */
const EXPECTATIVA_VIDA_DESDE = '2025-08';
const RENTABILIDAD_PROTEGIDA_DESDE = '2026-08';
/** Cotización básica de la Ley 16.744: con menos, solo está el SANNA. */
const TASA_BASICA_ACCIDENTES = 0.009;
const TOLERANCIA_ACCIDENTES = 2;
const TOLERANCIA_SIS_LICENCIA = 10;
const TOLERANCIA_CESANTIA = 2;
/** Ley 19.728, art. 5: aporte de la empresa al seguro de cesantía. */
const TASA_CESANTIA_INDEFINIDO = 0.024;
const TASA_CESANTIA_ONCE_ANIOS = 0.008;
const TASA_CESANTIA_PLAZO = 0.03;
const TASA_SALUD_LEGAL = 0.07;
/** Campos 19 a 21: lo más que Previred recibe de cada tipo de carga. */
const MAXIMO_CARGAS = { simples: 13, maternales: 1, invalidas: 1 } as const;
const MONEDA_PLAN_PESOS = 1;
const CODIGOS_SALUD = ['3143', '3144'];
const CODIGO_LRE_CREDITO_CAJA = '3110';
const ACCIDENTES = 'seguro de accidentes del trabajo';
/** Aporte que representa cada concepto de la empresa, por el nombre que escribe la liquidación. */
const APORTE_POR_NOMBRE: Readonly<Record<string, string>> = {
  'SIS empleador': 'SIS',
  'SANNA empleador': ACCIDENTES,
  'Mutual empleador': ACCIDENTES,
  'Expectativa de vida': 'expectativa de vida',
  'Rentabilidad protegida': 'rentabilidad protegida',
};

export interface PreviredTrabajadorLiquidacionInput {
  trabajador: LiquidacionTrabajador;
  conceptos: readonly LiquidacionConcepto[];
  enriquecido: PreviredTrabajadorEnriquecido | null;
  novedades: readonly NovedadMensual[];
  rentaImponibleMesAnterior: number | null;
  /** La misma renta sin el tope AFP. Sin valor, la base de cesantía sale del aporte de la empresa. */
  rentaCesantiaMesAnterior?: number | null;
}

export interface ConstruirArchivo105PreviredInput {
  periodo: string;
  trabajadores: readonly PreviredTrabajadorLiquidacionInput[];
  catalogoCampoArchivo: readonly CatalogoCampoArchivoEntrada[];
  parametrosEmpresa: PreviredParametrosEmpresa;
  /** La nómina es una rectificación: lo de quien ya se retiró es un pago posterior al finiquito. */
  esRectificacion?: boolean;
}

export interface PreviredArchivo105Export {
  formato: Previred105ArchivoGenerado['formato'];
  periodo: string;
  contenido: string;
  totalTrabajadores: number;
  totalLineas: number;
  advertencias: PreviredAdvertencia[];
  conceptosSinCampoArchivo: number;
  trabajadoresSinDatos: number;
  listoParaEnvio105: boolean;
  trabajadores: PreviredTrabajadorFila[];
}

export function construirRegistro105DesdeLiquidacion(input: {
  periodo: string;
  trabajador: LiquidacionTrabajador;
  conceptos: readonly LiquidacionConcepto[];
  enriquecido: PreviredTrabajadorEnriquecido | null;
  novedades: readonly NovedadMensual[];
  rentaImponibleMesAnterior: number | null;
  /** La misma renta sin el tope AFP. Sin valor, la base de cesantía sale del aporte de la empresa. */
  rentaCesantiaMesAnterior?: number | null;
  catalogoCampoArchivo: readonly CatalogoCampoArchivoEntrada[];
  parametrosEmpresa: PreviredParametrosEmpresa;
  esRectificacion?: boolean;
}): {
  registro: Previred105ValoresCampo | null;
  /** Una por cada movimiento de personal después del primero. */
  lineasAdicionales: Previred105ValoresCampo[];
  conceptosSinCampo: number;
  advertencias: PreviredAdvertencia[];
} {
  const advertencias: PreviredAdvertencia[] = [];
  const enriquecido = fichaInformada(input.enriquecido, input.conceptos);

  const aptitud = evaluarAptitudPreviredTrabajador({
    trabajador: input.trabajador,
    enriquecido,
  });
  if (!aptitud.apto) {
    advertencias.push(...aptitud.advertencias);
    return { registro: null, lineasAdicionales: [], conceptosSinCampo: 0, advertencias };
  }

  const rutRaw = enriquecido?.rut ?? input.trabajador.rut;
  const rutDescompuesto =
    rutRaw && enriquecido?.dv
      ? { rut: rutRaw.replace(/\D/g, ''), dv: enriquecido.dv }
      : rutRaw
        ? descomponerRutPrevired(rutRaw.includes('-') ? rutRaw : `${rutRaw}-${enriquecido?.dv ?? ''}`)
        : null;

  if (!rutDescompuesto || !enriquecido) {
    advertencias.push({
      nivel: 'bloqueo',
      mensaje: `${input.trabajador.nombreTrabajador}: RUT no válido para archivo Previred.`,
    });
    return { registro: null, lineasAdicionales: [], conceptosSinCampo: 0, advertencias };
  }

  const saludTipo = enriquecido.saludTipo;
  const regimen = enriquecido.regimenPrevisional;
  const tipoTrabajador = resolverTipoTrabajadorPrevired(
    enriquecido,
    input.periodo,
    sumarPorCodigoLre(input.conceptos, ['3141']) > 0,
  );
  const codigoMutual = input.parametrosEmpresa.codigoMutual ?? '00';
  const codigoCcaf = input.parametrosEmpresa.codigoCcaf ?? '00';
  const conCaja = codigoCcaf !== '00';
  const baseImponible = Math.max(0, Math.round(input.trabajador.baseImponible));
  const diasTrabajados = Math.min(
    30,
    Math.max(0, Math.round(Number(input.trabajador.diasTrabajados ?? 30))),
  );

  // Con Isapre la salud se reparte entre varios campos, no la suma el catálogo.
  const esSalud = (c: LiquidacionConcepto) =>
    saludTipo === 'ISAPRE' &&
    (CODIGOS_SALUD.includes(c.codigoLre?.trim() ?? '') ||
      (!c.codigoLre?.trim() && c.codigo?.trim().toUpperCase() === 'SALUD'));
  const saludIsapre = Math.round(
    input.conceptos.filter(esSalud).reduce((total, c) => total + c.monto, 0),
  );

  const agregacion = agregarConceptosACamposPrevired({
    conceptos: input.conceptos.filter(
      (c) => !esSalud(c) && !esConceptoTrabajoPesado(c) && !esConceptoApv(c),
    ),
    catalogo: input.catalogoCampoArchivo,
    saludTipo,
    incluirAportesEmpleador: true,
    codigoMutual,
  });

  const movimiento = resolverMovimientoPersonalPrevired(
    input.novedades,
    contratoMovimiento(input, enriquecido),
  );
  const topeCesantia = input.parametrosEmpresa.topeCesantia ?? null;
  const cesantiaMes = resolverBaseCesantia(input.conceptos, baseImponible, topeCesantia);
  // La empresa también aporta por los días de licencia: el 102 debe ser el 100 por la tasa.
  const cesantiaLicencia =
    input.rentaCesantiaMesAnterior && movimiento.diasLicencia > 0
      ? calcularRima({
          rentaMesAnterior: input.rentaCesantiaMesAnterior,
          diasLicencia: movimiento.diasLicencia,
          baseImponible: cesantiaMes,
          tope: topeCesantia,
        })
      : 0;

  const tasaCesantia = tasaCesantiaEmpresa(
    enriquecido.tipoContrato,
    enriquecido.fechaIngreso,
    input.periodo,
  );
  const cesantiaEmpresa = agregacion.montosPorCampo[102] ?? 0;
  // Con la renta del contrato, o en una rectificación (solo diferencias), los días de licencia no se
  // conocen aquí: la renta que se cotizó sale del aporte.
  const rentaCesantia =
    !input.rentaCesantiaMesAnterior &&
    tasaCesantia != null &&
    cesantiaEmpresa > 0 &&
    !calzaCesantia(cesantiaEmpresa, cesantiaMes, tasaCesantia)
      ? Math.round(cesantiaEmpresa / tasaCesantia)
      : cesantiaMes + cesantiaLicencia;

  const creditoSocial = sumarPorCodigoLre(input.conceptos, [CODIGO_LRE_CREDITO_CAJA]);
  const tasaSaludCcaf = input.parametrosEmpresa.tasaSaludCcaf ?? null;
  const montosPorCampo = aplicarRentasImponiblesPrevired({
    montosPorCampo: repartirConCajaPrevired({
      montosPorCampo: agregacion.montosPorCampo,
      conCaja,
      baseImponible,
      saludTipo,
      tasaSaludCcaf: tasaSaludCcaf ?? 0,
      creditoSocial,
    }),
    baseImponible,
    baseCesantia: rentaCesantia,
    regimenPrevisional: regimen,
    saludTipo,
    ccafCodigoPrevired: codigoCcaf,
    mutualCodigoPrevired: codigoMutual,
  });

  advertencias.push(...advertenciasMovimiento(input.trabajador.nombreTrabajador, movimiento));
  if (esTecnicoExtranjeroSinCotizar(enriquecido)) {
    advertencias.push({
      nivel: 'revision',
      mensaje: `${input.trabajador.nombreTrabajador}: se informa como técnico extranjero exento, sin AFP ni salud. Compruébelo en Previred antes de pagar.`,
    });
  }
  const rima = calcularRimaPrevired({
    movimientoPersonal: movimiento.codigoMovimientoPersonal,
    diasLicencia: movimiento.diasLicencia,
    rentaImponibleMesAnterior: input.rentaImponibleMesAnterior,
    baseImponible,
    topeImponible: input.parametrosEmpresa.topeImponible,
  });

  if (enriquecido.codigoSalud !== '00') {
    montosPorCampo[75] = Number(enriquecido.codigoSalud);
  }

  if (conCaja) {
    montosPorCampo[83] = Number(codigoCcaf);
  }

  if (saludIsapre > 0) {
    const legal = Math.min(saludIsapre, Math.round(baseImponible * TASA_SALUD_LEGAL));
    montosPorCampo[78] = MONEDA_PLAN_PESOS;
    montosPorCampo[79] = saludIsapre;
    montosPorCampo[80] = legal;
    montosPorCampo[81] = saludIsapre - legal;
  }

  if (codigoMutual !== '00') {
    montosPorCampo[96] = Number(codigoMutual);
    montosPorCampo[98] = montosPorCampo[98] ?? 0;
  }

  const nombre = input.trabajador.nombreTrabajador;
  const puesto = enriquecido.cargo?.trim() || input.trabajador.cargo?.trim() || '';
  const pesado = resolverTrabajoPesadoPrevired({
    nombre,
    conceptos: input.conceptos,
    baseImponible,
    ficha: {
      tipoTrabajoPesado: enriquecido.tipoTrabajoPesado,
      cargo: puesto,
      // Exentos de cotizar trabajo pesado: el motor no se lo cobra a ninguno de los dos.
      pensionado: enriquecido.pensionado || esTecnicoExtranjeroSinCotizar(enriquecido),
    },
  });
  const apv = resolverApvPrevired({
    nombre,
    conceptos: input.conceptos,
    apv: enriquecido.apv ?? null,
    regimenPrevired: codigoRegimenPrevired(regimen),
  });
  Object.assign(montosPorCampo, pesado.campos, apv.campos);

  const registro = construirRegistro105Minimo({
    rut: rutDescompuesto.rut,
    dv: rutDescompuesto.dv,
    apellidoPaterno: enriquecido.apellidoPaterno,
    apellidoMaterno: enriquecido.apellidoMaterno,
    nombres: enriquecido.nombres,
    sexo: enriquecido.sexo!,
    nacionalidad: enriquecido.nacionalidad,
    periodo: input.periodo,
    regimenPrevisional: codigoRegimenPrevired(regimen),
    tipoTrabajador,
    diasTrabajados,
    tipoJornada: enriquecido.tipoJornada,
    codigoAfp: enriquecido.codigoAfp,
    rentaImponibleAfp: montosPorCampo[27] ?? 0,
    cotizacionObligatoriaAfp: montosPorCampo[28] ?? 0,
    cotizacionSis: montosPorCampo[29] ?? 0,
    montosPorCampo: {
      ...montosPorCampo,
      15: movimiento.codigoMovimientoPersonal,
      16: movimiento.fechaDesde,
      17: movimiento.fechaHasta,
      37: pesado.campos[39] ? puesto : '',
      18: enriquecido.tramoAsignacionFamiliar,
      19: Math.min(enriquecido.cargasSimples, MAXIMO_CARGAS.simples),
      20: Math.min(enriquecido.cargasMaternales, MAXIMO_CARGAS.maternales),
      21: Math.min(enriquecido.cargasInvalidas, MAXIMO_CARGAS.invalidas),
      92: rima,
      105: input.trabajador.centroCosto ?? enriquecido.centroCosto ?? '',
    },
  });

  const aportes = advertenciasAportes({
    nombre,
    periodo: input.periodo,
    regimen,
    tipoTrabajador,
    baseImponible,
    montos: montosPorCampo,
    accidentes: sumarPorCodigoLre(input.conceptos, ['4152']),
  });
  advertencias.push(
    ...advertenciasNegativos(nombre, input.trabajador, [
      ...Object.values(montosPorCampo),
      // La salud de isapre va aparte y solo se reparte si es positiva.
      saludIsapre,
    ]),
    ...advertenciasCargas(
      nombre,
      enriquecido,
      // Con tramo D Previred no acepta montos en ninguno: la retroactiva llega solo al 73 o al 91.
      Math.max(...[22, 73, 91].map((campo) => montosPorCampo[campo] ?? 0)),
    ),
    ...advertenciasCaja({
      nombre,
      conCaja,
      reparteSalud: conCaja && saludTipo === 'FONASA' && baseImponible > 0,
      tasaSaludCcaf,
      creditoSocial,
    }),
    // Lo que falta y se arregla recalculando no se pide además a mano.
    ...advertenciasConceptosPerdidos(
      nombre,
      agregacion.conceptosPerdidos.filter(
        (c) => !aportes.faltan.includes(APORTE_POR_NOMBRE[c.nombre] ?? ''),
      ),
    ),
    ...pesado.advertencias,
    ...apv.advertencias,
    ...aportes.advertencias,
    ...advertenciasLicencia({
      nombre,
      periodo: input.periodo,
      regimen,
      tipoTrabajador,
      movimiento: movimiento.codigoMovimientoPersonal,
      rentaMesAnterior: input.rentaImponibleMesAnterior,
      rima,
      baseImponible,
      sis: montosPorCampo[29] ?? 0,
      tasaSis: input.parametrosEmpresa.tasaSis ?? null,
    }),
    ...advertenciasCesantiaLicencia({
      nombre,
      renta: rentaCesantia,
      licencia: cesantiaLicencia,
      tasa: tasaCesantia,
      empresa: cesantiaEmpresa,
      conSeguro: enriquecido.seguroCesantia,
    }),
  );

  return {
    registro,
    lineasAdicionales: movimiento.otros.map(({ codigo, desde, hasta }) =>
      construirLineaMovimientoPrevired105(registro, {
        codigo,
        desde: formatearFechaPrevired(desde),
        hasta: formatearFechaPrevired(hasta),
      }),
    ),
    conceptosSinCampo: agregacion.conceptosSinCampo,
    advertencias,
  };
}

function fichaInformada(
  ficha: PreviredTrabajadorEnriquecido | null,
  conceptos: readonly LiquidacionConcepto[],
): PreviredTrabajadorEnriquecido | null {
  return (
    ficha &&
    aplicarExencionTecnicoExtranjero(
      ficha,
      sumarPorCodigoLre(conceptos, ['3141', ...CODIGOS_SALUD]) > 0,
    )
  );
}

/** Lo mismo que cotizó el motor: los haberes imponibles hasta el tope de cesantía. */
function resolverBaseCesantia(
  conceptos: readonly LiquidacionConcepto[],
  baseImponible: number,
  topeCesantia: number | null,
): number {
  if (topeCesantia == null) return baseImponible;
  return Math.min(Math.max(sumarHaberesImponibles(conceptos), baseImponible), topeCesantia);
}

function contratoMovimiento(
  { periodo, esRectificacion }: Pick<ConstruirArchivo105PreviredInput, 'periodo' | 'esRectificacion'>,
  ficha: PreviredTrabajadorEnriquecido,
): ContratoMovimientoPrevired {
  return {
    periodo,
    esRectificacion,
    tipoContrato: ficha.tipoContrato,
    indefinidoDesde: ficha.indefinidoDesde,
    fechaIngreso: ficha.fechaIngreso,
    fechaRetiro: ficha.fechaRetiro,
  };
}

/** Previred solo recibe montos positivos: una diferencia a la baja se corrige en su sitio. */
function advertenciasNegativos(
  nombre: string,
  trabajador: LiquidacionTrabajador,
  montos: readonly number[],
): PreviredAdvertencia[] {
  return trabajador.baseImponible < 0 || montos.some((monto) => monto < 0)
    ? [
        {
          nivel: 'bloqueo',
          mensaje: `${nombre}: hay diferencias a la baja y Previred no recibe montos negativos. Corrija la planilla del mes en Previred.`,
        },
      ]
    : [];
}

function advertenciasCargas(
  nombre: string,
  ficha: PreviredTrabajadorEnriquecido,
  asignacionFamiliar: number,
): PreviredAdvertencia[] {
  const tipos = [
    ['simples', ficha.cargasSimples],
    ['maternales', ficha.cargasMaternales],
    ['invalidas', ficha.cargasInvalidas],
  ] as const;
  const sobran = tipos
    .filter(([tipo, cantidad]) => cantidad > MAXIMO_CARGAS[tipo])
    .map(
      ([tipo, cantidad]): PreviredAdvertencia => ({
        nivel: 'revision',
        mensaje: `${nombre}: tiene ${cantidad} cargas ${tipo === 'invalidas' ? 'inválidas' : tipo} y el archivo de Previred acepta ${MAXIMO_CARGAS[tipo]}. Corrija el resto en Previred.`,
      }),
    );
  if (ficha.tramoAsignacionFamiliar !== 'D' || asignacionFamiliar <= 0) return sobran;
  return [
    ...sobran,
    {
      nivel: 'bloqueo',
      mensaje: `${nombre}: tiene asignación familiar y no se conoce su tramo. Indíquelo en la ficha.`,
      seccion: 'laboral',
    },
  ];
}

function advertenciasCaja(input: {
  nombre: string;
  conCaja: boolean;
  reparteSalud: boolean;
  tasaSaludCcaf: number | null;
  creditoSocial: number;
}): PreviredAdvertencia[] {
  if (input.reparteSalud && !input.tasaSaludCcaf) {
    return [
      {
        nivel: 'bloqueo',
        mensaje: `${input.nombre}: falta la parte de Fonasa que recibe la caja. Complétela en Parámetros.`,
      },
    ];
  }
  return !input.conCaja && input.creditoSocial !== 0
    ? [
        {
          nivel: 'revision',
          mensaje: `${input.nombre}: tiene un crédito de caja (${formatearClp(input.creditoSocial)}) y la empresa no tiene caja en Parámetros. No va en el archivo.`,
        },
      ]
    : [];
}

function advertenciasConceptosPerdidos(
  nombre: string,
  conceptos: readonly LiquidacionConcepto[],
): PreviredAdvertencia[] {
  return conceptos.map((concepto) => ({
    nivel: 'revision',
    mensaje: `${nombre}: «${concepto.nombre}» (${formatearClp(concepto.monto)}) no va en el archivo. Agréguelo en Previred.`,
  }));
}

/** Aportes que Previred exige según el tipo de trabajador, y los que rechaza. */
function advertenciasAportes(input: {
  nombre: string;
  periodo: string;
  regimen: PreviredTrabajadorEnriquecido['regimenPrevisional'];
  tipoTrabajador: number;
  baseImponible: number;
  montos: Record<number, number>;
  accidentes: number;
}): { advertencias: PreviredAdvertencia[]; faltan: string[] } {
  const { nombre, periodo, montos, tipoTrabajador } = input;
  const trae = (campo: number) => (montos[campo] ?? 0) > 0;
  const activo = tipoTrabajador === 0;
  // Con invalidez parcial (9) no hay SIS, pero sí aportes de la reforma.
  const conReforma = activo || tipoTrabajador === 9;

  const sobran = [
    ...(!activo && trae(29) ? ['SIS'] : []),
    ...(!conReforma && trae(94) ? ['expectativa de vida'] : []),
    ...(!conReforma && trae(95) ? ['rentabilidad protegida'] : []),
  ];

  // Con licencia de mes completo la base es 0 y no hay nada que exigir.
  const exige = input.baseImponible > 0;
  const enAfp = exige && input.regimen === 'AFP' && conReforma;
  const minimoAccidentes =
    Math.round(input.baseImponible * TASA_BASICA_ACCIDENTES) - TOLERANCIA_ACCIDENTES;
  const faltan = [
    ...(enAfp && activo && !trae(29) ? ['SIS'] : []),
    ...(enAfp && periodo >= EXPECTATIVA_VIDA_DESDE && !trae(94) ? ['expectativa de vida'] : []),
    ...(enAfp && periodo >= RENTABILIDAD_PROTEGIDA_DESDE && !trae(95)
      ? ['rentabilidad protegida']
      : []),
    ...(exige && input.accidentes < minimoAccidentes ? [ACCIDENTES] : []),
  ];

  const mensajes = [
    ...(faltan.length
      ? [`${nombre}: la liquidación no trae ${enumerar(faltan)}. Vuelva a calcular la nómina.`]
      : []),
    ...(sobran.length
      ? [
          `${nombre}: la liquidación trae ${enumerar(sobran)} y no corresponde por su condición. Vuelva a calcular la nómina.`,
        ]
      : []),
  ];
  return {
    advertencias: mensajes.map((mensaje) => ({ nivel: 'bloqueo', mensaje, recalcular: true })),
    faltan,
  };
}

/** La renta del mes anterior a la licencia define la RIMA (campo 92) y el SIS. */
function advertenciasLicencia(input: {
  nombre: string;
  periodo: string;
  regimen: PreviredTrabajadorEnriquecido['regimenPrevisional'];
  tipoTrabajador: number;
  movimiento: number;
  rentaMesAnterior: number | null;
  rima: number;
  baseImponible: number;
  sis: number;
  tasaSis: number | null;
}): PreviredAdvertencia[] {
  const conLicencia = input.movimiento === 3 || input.movimiento === 6;
  if (!conLicencia || (input.tipoTrabajador !== 0 && input.tipoTrabajador !== 9)) return [];
  if (!input.rentaMesAnterior) {
    return [
      {
        nivel: 'revision',
        mensaje: `${input.nombre}: no se conoce la renta imponible del mes anterior a la licencia. Complete ese campo en Previred.`,
      },
    ];
  }

  const controla =
    input.tipoTrabajador === 0 &&
    input.regimen === 'AFP' &&
    input.periodo >= PERIODO_INICIO_SIS_CEV &&
    input.rima > 0 &&
    input.tasaSis != null;
  // Sin SIS y con renta en el mes ya está el aviso de aporte faltante.
  if (!controla || (input.sis === 0 && input.baseImponible > 0)) return [];
  const esperado = Math.round((input.baseImponible + input.rima) * input.tasaSis!);
  return Math.abs(input.sis - esperado) > TOLERANCIA_SIS_LICENCIA
    ? [
        {
          nivel: 'bloqueo',
          mensaje: `${input.nombre}: la licencia se calculó con otra renta del mes anterior. Vuelva a calcular la nómina.`,
          recalcular: true,
        },
      ]
    : [];
}

/** Una nómina calculada sin la cesantía de los días de licencia no calza con el campo 100. */
function advertenciasCesantiaLicencia(input: {
  nombre: string;
  renta: number;
  licencia: number;
  tasa: number | null;
  empresa: number;
  conSeguro: boolean;
}): PreviredAdvertencia[] {
  if (input.licencia === 0 || input.tasa == null) return [];
  if (input.empresa === 0 && !input.conSeguro) return [];
  return calzaCesantia(input.empresa, input.renta, input.tasa)
    ? []
    : [
        {
          nivel: 'bloqueo',
          mensaje: `${input.nombre}: el seguro de cesantía de la empresa no incluye bien los días de licencia. Vuelva a calcular la nómina.`,
          recalcular: true,
        },
      ];
}

function calzaCesantia(aporte: number, renta: number, tasa: number): boolean {
  return Math.abs(aporte - renta * tasa) <= TOLERANCIA_CESANTIA;
}

function tasaCesantiaEmpresa(
  tipoContrato: string | null | undefined,
  fechaIngreso: string | null | undefined,
  periodo: string,
): number | null {
  if (!tipoContrato) return null;
  if (tipoContrato !== 'INDEFINIDO') return TASA_CESANTIA_PLAZO;
  return cumpleOnceAniosCesantia(fechaIngreso, periodo)
    ? TASA_CESANTIA_ONCE_ANIOS
    : TASA_CESANTIA_INDEFINIDO;
}

function enumerar(textos: readonly string[]): string {
  return textos.length < 2
    ? textos.join('')
    : `${textos.slice(0, -1).join(', ')} y ${textos.at(-1)}`;
}

/** Previred exige la fecha de cada movimiento. */
function advertenciasMovimiento(
  nombre: string,
  movimiento: PreviredMovimientoPersonalResult,
): PreviredAdvertencia[] {
  const principal = {
    codigo: movimiento.codigoMovimientoPersonal,
    desde: movimiento.fechaDesde,
    hasta: movimiento.fechaHasta,
  };
  const mensajes = [principal, ...movimiento.otros]
    .filter((m) => m.codigo !== 0 && faltaFechaMovimiento(m))
    .map(
      (m) =>
        `${nombre}: ${ETIQUETAS_MOVIMIENTO_PREVIRED[m.codigo].toLowerCase()} sin fecha. Indíquela en Movimientos.`,
    );
  return mensajes.map((mensaje) => ({ nivel: 'revision', mensaje }));
}

export function construirArchivo105Previred(
  input: ConstruirArchivo105PreviredInput,
): PreviredArchivo105Export {
  const registros: Previred105ValoresCampo[] = [];
  const advertencias: PreviredAdvertencia[] = [];
  let conceptosSinCampoArchivo = 0;
  let trabajadoresSinDatos = 0;
  let personasInformadas = 0;
  const filas: PreviredTrabajadorFila[] = [];

  for (const fila of input.trabajadores) {
    const resultado = construirRegistro105DesdeLiquidacion({
      periodo: input.periodo,
      trabajador: fila.trabajador,
      conceptos: fila.conceptos,
      enriquecido: fila.enriquecido,
      novedades: fila.novedades,
      rentaImponibleMesAnterior: fila.rentaImponibleMesAnterior,
      rentaCesantiaMesAnterior: fila.rentaCesantiaMesAnterior,
      catalogoCampoArchivo: input.catalogoCampoArchivo,
      parametrosEmpresa: input.parametrosEmpresa,
      esRectificacion: input.esRectificacion,
    });

    advertencias.push(...resultado.advertencias);
    conceptosSinCampoArchivo += resultado.conceptosSinCampo;
    filas.push(construirFilaTrabajadorPrevired(fila, resultado, input));

    if (!resultado.registro) {
      trabajadoresSinDatos++;
      continue;
    }
    personasInformadas++;
    registros.push(resultado.registro, ...resultado.lineasAdicionales);
  }

  if (input.parametrosEmpresa.codigoMutual == null) {
    advertencias.unshift({
      nivel: 'bloqueo',
      mensaje: 'Indique la mutual de la empresa.',
      empresa: true,
    });
  }

  if (input.parametrosEmpresa.codigoCcaf == null) {
    advertencias.unshift({
      nivel: 'bloqueo',
      mensaje:
        'Falta la caja de compensación del mes. Elíjala en Parámetros o indique que no tiene.',
      parametros: true,
    });
  }

  if (registros.length === 0) {
    advertencias.unshift({
      nivel: 'bloqueo',
      mensaje:
        'No hay trabajadores exportables al formato Previred de 105 campos. Revise RUT, ficha y liquidación.',
    });
  }

  const archivo = generarArchivoPrevired105({
    periodo: input.periodo,
    registros,
  });

  const tieneBloqueo = advertencias.some((a) => a.nivel === 'bloqueo');
  const totalLiquidados = input.trabajadores.length;
  const listoParaEnvio105 =
    !tieneBloqueo &&
    personasInformadas > 0 &&
    trabajadoresSinDatos === 0 &&
    personasInformadas === totalLiquidados;

  return {
    formato: archivo.formato,
    periodo: input.periodo,
    contenido: archivo.contenido,
    totalTrabajadores: personasInformadas,
    totalLineas: registros.length,
    advertencias,
    conceptosSinCampoArchivo,
    trabajadoresSinDatos,
    listoParaEnvio105,
    trabajadores: filas,
  };
}

function sumarPorCodigoLre(
  conceptos: readonly LiquidacionConcepto[],
  codigos: readonly string[],
): number {
  return Math.round(
    conceptos
      .filter((c) => codigos.includes(c.codigoLre?.trim() ?? ''))
      .reduce((acc, c) => acc + Number(c.monto ?? 0), 0),
  );
}

function construirFilaTrabajadorPrevired(
  fila: PreviredTrabajadorLiquidacionInput,
  resultado: ReturnType<typeof construirRegistro105DesdeLiquidacion>,
  input: ConstruirArchivo105PreviredInput,
): PreviredTrabajadorFila {
  const enriquecido = fichaInformada(fila.enriquecido, fila.conceptos);
  const movimiento = resolverMovimientoPersonalPrevired(
    fila.novedades,
    enriquecido ? contratoMovimiento(input, enriquecido) : null,
  );
  const cotizaciones = cotizacionesPlanilla(
    fila.conceptos,
    (input.parametrosEmpresa.codigoCcaf ?? '00') !== '00',
  );
  return {
    idLiquidacionTrabajador: fila.trabajador.idLiquidacionTrabajador,
    idPersona: fila.trabajador.idPersona,
    rut: fila.trabajador.rut?.trim() || '—',
    nombreTrabajador: fila.trabajador.nombreTrabajador,
    afp:
      enriquecido?.regimenPrevisional === 'AFP'
        ? enriquecido.afpNombre ?? null
        : enriquecido?.regimenPrevisional === 'NINGUNA' ||
            (enriquecido && esTecnicoExtranjeroSinCotizar(enriquecido))
          ? 'Sin AFP'
          : enriquecido?.regimenPrevisional ?? null,
    salud: enriquecido?.saludNombre ?? null,
    seguroCesantia: enriquecido ? enriquecido.seguroCesantia : null,
    diasTrabajados: fila.trabajador.diasTrabajados ?? null,
    baseImponible: Math.round(Number(fila.trabajador.baseImponible ?? 0)),
    cotizacionAfp: sumarPorCodigoLre(fila.conceptos, ['3141']),
    cotizacionSalud: sumarPorCodigoLre(fila.conceptos, ['3143', '3144']),
    cotizacionCesantia: sumarPorCodigoLre(fila.conceptos, ['3151']),
    totalPlanilla: cotizaciones.reduce((total, cotizacion) => total + cotizacion.monto, 0),
    cotizaciones,
    movimiento: {
      codigo: movimiento.codigoMovimientoPersonal,
      desde: movimiento.fechaDesde,
      hasta: movimiento.fechaHasta,
    },
    otrosMovimientos: movimiento.otros.map(({ codigo, desde, hasta }) => ({
      codigo,
      desde: formatearFechaPrevired(desde),
      hasta: formatearFechaPrevired(hasta),
    })),
    exportable: !!resultado.registro,
    advertencias: resultado.advertencias,
  };
}

/** Lo que se paga en Previred por una persona: lo que se le descontó y lo que aporta la empresa. */
function cotizacionesPlanilla(
  conceptos: readonly LiquidacionConcepto[],
  conCaja: boolean,
): PreviredTrabajadorFila['cotizaciones'] {
  return conceptos.flatMap((concepto) => {
    const monto = Math.round(Number(concepto.monto ?? 0));
    const aporteEmpresa =
      concepto.tipo === 'cotizacion' || concepto.clasificacion === 'aporte_referencia';
    const codigoLre = concepto.codigoLre?.trim() ?? '';
    const esCotizacion =
      aporteEmpresa ||
      COTIZACIONES_TRABAJADOR.has(codigoLre) ||
      esConceptoApv(concepto) ||
      (conCaja && codigoLre === CODIGO_LRE_CREDITO_CAJA);
    return esCotizacion && monto !== 0 ? [{ nombre: concepto.nombre, monto, aporteEmpresa }] : [];
  });
}

export function puedeDescargarArchivo105Previred(
  exportacion: Pick<PreviredArchivo105Export, 'listoParaEnvio105' | 'totalLineas'> | null,
): boolean {
  return !!exportacion?.listoParaEnvio105 && exportacion.totalLineas > 0;
}

export function descargarArchivo105Previred(
  exportacion: Pick<PreviredArchivo105Export, 'contenido' | 'periodo'>,
): void {
  const blob = new Blob([exportacion.contenido], { type: 'text/plain;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombreArchivoPrevired105(exportacion.periodo);
  enlace.click();
  URL.revokeObjectURL(url);
}

export { claveTrabajadorPrevired };
