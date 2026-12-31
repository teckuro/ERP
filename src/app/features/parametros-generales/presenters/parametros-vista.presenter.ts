import { TEMAS_USO, type RespuestasUso } from '../../../core/empresa-uso/uso-empresa.rules';
import type { ShellAviso } from '../../../layout/shell-page-context.service';
import { formatearClp, formatearClpDecimal } from '../../../shared/dominio/moneda';
import { formatearPeriodo } from '../../../shared/dominio/periodo';
import {
  PERIODO_INICIO_SIS_CEV,
  tasaExpectativaVida,
} from '../../nomina-mensual/rules/proceso-mensual-aportes-reforma.rules';
import type {
  CcafEntidad,
  OrganismoLey16744,
  ParametroGeneral,
  ParametrosGeneralesCatalogos,
  ReformaPrevisionalParametro,
} from '../models/parametro-general.model';
import {
  SIN_CAJA,
  type DatosEmpresaMes,
  type EstadoParametroFila,
  type ParametroFila,
  type ParametrosMes,
  type ParametrosVista,
  type PestanaParametros,
} from '../models/parametros-vista.model';
import { datosEmpresaIniciales } from '../rules/datos-empresa.rules';
import type { ParametrosCompletitudResultado } from '../rules/parametros-completitud.rules';

export const TEXTOS_ESTADO_PARAMETRO: Readonly<Record<EstadoParametroFila, string>> = {
  confirmar: 'Falta confirmar',
  falta: 'Falta cargar',
  cambio: 'Cambió',
  igual: 'Sin cambios',
  vigente: 'Vigente',
};

const SIN_DATO = '—';

// --- Formatos ---------------------------------------------------------------

const DECIMALES = new Intl.NumberFormat('es-CL', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 4,
});
const CORTO = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 4 });
const UNO = new Intl.NumberFormat('es-CL', { minimumFractionDigits: 1, maximumFractionDigits: 2 });

type Valor = number | null | undefined;
type Formato = (valor: number) => string;

const pesos: Formato = (valor) => formatearClp(valor);
const pesosExactos: Formato = (valor) => formatearClpDecimal(valor, 2);
// Espacio duro antes de la unidad: no se separa de la cifra al cortar la línea.
/** Las tasas que se leen en columna llevan siempre dos decimales. */
export const tasa: Formato = (valor) => `${DECIMALES.format(valor)}\u00a0%`;
const porcentaje: Formato = (valor) => `${CORTO.format(valor)}\u00a0%`;
const enUf: Formato = (valor) => `${UNO.format(valor)}\u00a0UF`;

const texto = (valor: Valor, formato: Formato): string =>
  valor === null || valor === undefined ? SIN_DATO : formato(valor);

// --- Nombres ----------------------------------------------------------------

/** El catálogo viene sin tildes y con la razón social completa. */
const MUTUALES: Readonly<Record<string, string>> = {
  ACHS: 'ACHS',
  MUSEG: 'Mutual CChC',
  IST: 'IST',
  ISL: 'ISL',
};
const CAJAS: Readonly<Record<string, string>> = {
  LOS_ANDES: 'Los Andes',
  LA_ARAUCANA: 'La Araucana',
  LOS_HEROES: 'Los Héroes',
  '18_SEPTIEMBRE': '18 de Septiembre',
};

export const nombreMutual = (mutual: Pick<OrganismoLey16744, 'codigo' | 'nombre'>): string =>
  MUTUALES[mutual.codigo] ?? mutual.nombre;

export const nombreCaja = (caja: Pick<CcafEntidad, 'codigo' | 'nombre'>): string =>
  CAJAS[caja.codigo] ?? caja.nombre.replace(/^CCAF /, '');

const TEXTOS_AUSENCIAS: Readonly<Record<DatosEmpresaMes['ausencias'], string>> = {
  BASE_30: 'Sobre 30 días',
  DIAS_MES: 'Días del mes',
};

// --- Filas ------------------------------------------------------------------

function fila(
  pestana: PestanaParametros,
  nombre: string,
  detalle: string,
  anterior: string,
  actual: string,
): ParametroFila {
  const estado: EstadoParametroFila =
    actual === SIN_DATO
      ? 'falta'
      : anterior === SIN_DATO
        ? 'vigente'
        : anterior === actual
          ? 'igual'
          : 'cambio';
  return { id: `${pestana}-${nombre}`, pestana, nombre, detalle, anterior, actual, estado };
}

type Definicion = readonly [
  nombre: string,
  detalle: string,
  campo: (oficial: ParametroGeneral) => Valor,
  formato: Formato,
];

const INDICADORES: readonly Definicion[] = [
  ['UF', 'Convierte a pesos los planes de isapre y los topes', (o) => o.uf, pesosExactos],
  ['UTM', 'Define los tramos del impuesto único', (o) => o.utm, pesos],
  ['UTA', 'Doce UTM: la usan los topes anuales de impuestos', (o) => o.uta, pesos],
  [
    'Sueldo mínimo',
    'Ningún sueldo de jornada completa puede ser menor',
    (o) => o.sueldoMinimo18a65 ?? o.sueldoMinimo,
    pesos,
  ],
  [
    'Sueldo mínimo, menores de 18 y mayores de 65',
    'Mínimo para trabajadores de esas edades',
    (o) => o.sueldoMinimoMenor18Mayor65,
    pesos,
  ],
  [
    'Sueldo mínimo, casa particular',
    'Mínimo imponible de trabajadores de casa particular',
    (o) => o.sueldoMinimoCasaParticular,
    pesos,
  ],
  [
    'Ingreso mínimo para fines no remuneracionales',
    'Sirve para calcular multas y beneficios, no sueldos',
    (o) => o.ingresoMinimoNoRemuneracional,
    pesos,
  ],
  ['Tope AFP y salud', 'Sobre este sueldo ya no se cotiza AFP ni salud', (o) => o.topeAfpUf, enUf],
  ['Tope AFP y salud en pesos', 'El mismo tope con la UF del mes', (o) => o.topeAfp, pesos],
  [
    'Tope seguro de cesantía',
    'Sobre este sueldo ya no se cotiza cesantía',
    (o) => o.topeCesantiaUf,
    enUf,
  ],
  [
    'Tope seguro de cesantía en pesos',
    'El mismo tope con la UF del mes',
    (o) => o.topeCesantia,
    pesos,
  ],
  ['Tope ex INP (IPS)', 'Tope para quien cotiza en el sistema antiguo', (o) => o.topeIpsUf, enUf],
  [
    'Tope APV mensual',
    'Ahorro voluntario que rebaja impuestos, por mes',
    (o) => o.topeApvMensualUf,
    enUf,
  ],
  [
    'Tope APV anual',
    'Ahorro voluntario que rebaja impuestos, por año',
    (o) => o.topeApvAnualUf,
    enUf,
  ],
  [
    'Tope depósito convenido',
    'Aporte de la empresa a la AFP libre de impuestos, por año',
    (o) => o.topeDepositoConvenidoAnualUf,
    enUf,
  ],
];

const PREVISION: readonly Definicion[] = [
  [
    'SIS, paga la empresa',
    'Seguro de invalidez y sobrevivencia del trabajador',
    (o) => o.sis,
    porcentaje,
  ],
  [
    'Aporte a la cuenta, paga la empresa',
    'Va a la cuenta de AFP del trabajador',
    (o) => o.aporteEmpleadorAfp,
    porcentaje,
  ],
  [
    'SANNA, paga la empresa',
    'Seguro para acompañar a hijos con enfermedades graves',
    (o) => o.sanna,
    porcentaje,
  ],
  [
    'Trabajo pesado, trabajador',
    'Solo en puestos calificados como pesados',
    (o) => o.trabajoPesadoTrabajador,
    porcentaje,
  ],
  [
    'Trabajo pesado, empresa',
    'Solo en puestos calificados como pesados',
    (o) => o.trabajoPesadoEmpleador,
    porcentaje,
  ],
  [
    'Trabajo menos pesado, trabajador',
    'Solo en puestos calificados con menor desgaste',
    (o) => o.trabajoMenosPesadoTrabajador,
    porcentaje,
  ],
  [
    'Trabajo menos pesado, empresa',
    'Solo en puestos calificados con menor desgaste',
    (o) => o.trabajoMenosPesadoEmpleador,
    porcentaje,
  ],
];

const SALUD: readonly Definicion[] = [
  [
    'Salud obligatoria',
    'Se descuenta del sueldo, hasta el tope',
    (o) => o.saludObligatoria,
    porcentaje,
  ],
  [
    'Parte que recibe Fonasa',
    'Cuando la empresa tiene caja y la persona está en Fonasa',
    (o) => o.saludFonasaConCcaf,
    porcentaje,
  ],
  [
    'Parte que recibe la caja',
    'Cuando la empresa tiene caja y la persona está en Fonasa',
    (o) => o.saludCcaf,
    porcentaje,
  ],
];

const CESANTIA: readonly Definicion[] = [
  [
    'Indefinido, trabajador',
    'Se descuenta del sueldo',
    (o) => o.afcTrabajadorIndefinido,
    porcentaje,
  ],
  [
    'Indefinido, empresa',
    'Lo paga la empresa, además del sueldo',
    (o) => o.afcEmpleadorIndefinido,
    porcentaje,
  ],
  [
    'Plazo fijo, empresa',
    'Lo paga la empresa. Al trabajador no se le descuenta',
    (o) => o.afcEmpleadorPlazo,
    porcentaje,
  ],
  [
    'Más de 11 años, empresa',
    'Desde los 11 años de contrato el trabajador deja de aportar',
    (o) => o.afcEmpleadorIndefinidoOnceAnosMas,
    porcentaje,
  ],
  [
    'Casa particular, empresa',
    'Lo paga el empleador. Al trabajador no se le descuenta',
    (o) => o.afcEmpleadorCasaParticular,
    porcentaje,
  ],
];

/** Lo que no viene en ninguno de los dos meses no se muestra: no es un dato que falte. */
function deOficial(
  pestana: PestanaParametros,
  definiciones: readonly Definicion[],
  { actual, anterior }: ParametrosVista,
): ParametroFila[] {
  return definiciones
    .map(([nombre, detalle, campo, formato]) =>
      fila(
        pestana,
        nombre,
        detalle,
        texto(anterior.oficial && campo(anterior.oficial), formato),
        texto(actual.oficial && campo(actual.oficial), formato),
      ),
    )
    .filter(({ anterior: antes, actual: ahora }) => antes !== SIN_DATO || ahora !== SIN_DATO);
}

/** Cruza los dos meses por nombre, en el orden del mes que se ve. */
function deCatalogo<T>(
  pestana: PestanaParametros,
  vista: ParametrosVista,
  lista: (catalogos: ParametrosGeneralesCatalogos) => readonly T[],
  leer: (item: T, mes: ParametrosMes) => { nombre: string; detalle: string; valor: string },
): ParametroFila[] {
  const antes = new Map(
    lista(vista.anterior.catalogos).map((item) => {
      const { nombre, valor } = leer(item, vista.anterior);
      return [nombre, valor];
    }),
  );
  const vistos = new Set<string>();
  return lista(vista.actual.catalogos).flatMap((item) => {
    const { nombre, detalle, valor } = leer(item, vista.actual);
    if (vistos.has(nombre)) return [];
    vistos.add(nombre);
    return [fila(pestana, nombre, detalle, antes.get(nombre) ?? SIN_DATO, valor)];
  });
}

const alfabetico = <T extends { nombre: string }>(lista: readonly T[]): T[] =>
  [...lista].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

const filasAfp = (vista: ParametrosVista): ParametroFila[] =>
  deCatalogo(
    'afp',
    vista,
    (c) => alfabetico(c.afp.filter((afp) => afp.vigente)),
    ({ nombre, tasaObligatoria, comision }) => ({
      nombre: nombre.replace(/^AFP /i, ''),
      detalle:
        tasaObligatoria === null || comision === null
          ? 'Cotización del trabajador'
          : `Del trabajador: ${porcentaje(tasaObligatoria)} más ${tasa(comision)} de comisión`,
      valor:
        tasaObligatoria === null || comision === null ? SIN_DATO : tasa(tasaObligatoria + comision),
    }),
  );

/** La reforma sube por tramos: rige el último que ya empezó. */
function reformaDelMes({ periodo, catalogos }: ParametrosMes): ReformaPrevisionalParametro | null {
  return (
    catalogos.reformaPrevisional
      .filter(
        (r) =>
          r.vigenciaInicio.slice(0, 7) <= periodo &&
          (!r.vigenciaFin || r.vigenciaFin.slice(0, 7) >= periodo),
      )
      .sort((a, b) => b.vigenciaInicio.localeCompare(a.vigenciaInicio))[0] ?? null
  );
}

/** Misma regla que el cálculo de la nómina: desde 2026-08 el seguro social de la ley incluye el SIS. */
function expectativaVida(mes: ParametrosMes): number | null {
  const reforma = reformaDelMes(mes);
  const sis = mes.oficial?.sis ?? null;
  if (!reforma || (sis === null && mes.periodo >= PERIODO_INICIO_SIS_CEV)) return null;
  const tasaCev = tasaExpectativaVida(reforma.seguroSocialSisCev, (sis ?? 0) / 100, mes.periodo);
  return Math.max(0, tasaCev * 100);
}

function filasReforma(vista: ParametrosVista): ParametroFila[] {
  const ahora = reformaDelMes(vista.actual);
  const antes = reformaDelMes(vista.anterior);
  const conDato = (valor: Valor) => texto(valor, porcentaje);
  const filas = [
    fila(
      'afp',
      'Expectativa de vida, paga la empresa',
      'Aporte al Seguro Social por la reforma de pensiones',
      conDato(expectativaVida(vista.anterior)),
      conDato(expectativaVida(vista.actual)),
    ),
    fila(
      'afp',
      'Rentabilidad protegida, paga la empresa',
      'Parte del aporte que se devuelve al jubilar',
      conDato(antes?.cotizacionRentabilidadProtegida),
      conDato(ahora?.cotizacionRentabilidadProtegida),
    ),
    fila(
      'afp',
      'Total del aporte por la reforma',
      vista.actual.periodo >= PERIODO_INICIO_SIS_CEV
        ? 'Suma de lo que aporta la empresa por la reforma de pensiones, incluido el SIS'
        : 'Suma de lo que aporta la empresa por la reforma de pensiones, aparte del SIS',
      conDato(antes?.aporteEmpleadorTotal),
      conDato(ahora?.aporteEmpleadorTotal),
    ),
  ];
  // Un aporte que todavía no parte viene en cero: aparece el mes en que empieza a regir.
  return filas.filter(({ actual }) => actual !== SIN_DATO && actual !== porcentaje(0));
}

const filasSalud = (vista: ParametrosVista): ParametroFila[] => [
  ...deOficial('salud', SALUD, vista),
  ...deCatalogo(
    'salud',
    vista,
    (c) => alfabetico([...c.isapres, ...c.saludInstituciones].filter((salud) => salud.vigente)),
    ({ nombre, porcentajeCotizacion }) => ({
      nombre: /^fonasa$/i.test(nombre) ? 'Fonasa' : nombre,
      detalle: /^fonasa$/i.test(nombre)
        ? 'Cotización del trabajador'
        : 'Cotización mínima. El plan de cada persona está en su ficha',
      valor: texto(porcentajeCotizacion, porcentaje),
    }),
  ),
];

function filasImpuesto(vista: ParametrosVista): ParametroFila[] {
  return deCatalogo(
    'impuesto',
    vista,
    (c) => [...c.tablaImpuestoUnico].sort((a, b) => a.tramo - b.tramo),
    ({ desde, hasta, factor, rebaja }, { oficial }) => {
      const utm = oficial?.utm;
      const limite = (monto: number) =>
        utm
          ? `${UNO.format(Math.round((monto / utm) * 10) / 10).replace(/,0$/, '')} UTM`
          : pesos(monto);
      const primero = desde <= 1;
      return {
        nombre:
          primero && hasta !== null
            ? `Hasta ${limite(hasta)}`
            : hasta === null
              ? `Más de ${limite(desde)}`
              : `${limite(desde).replace(' UTM', '')} a ${limite(hasta)}`,
        detalle: factor
          ? `Renta ${hasta === null ? `desde ${pesos(desde)}` : `de ${pesos(desde)} a ${pesos(hasta)}`}, rebaja de ${pesos(rebaja)}`
          : 'No paga impuesto',
        valor: factor ? porcentaje(Math.round(factor * 100000) / 1000) : 'Exento',
      };
    },
  );
}

const filasFamiliar = (vista: ParametrosVista): ParametroFila[] =>
  deCatalogo(
    'familiar',
    vista,
    (c) => [...c.tramosCarga].sort((a, b) => (a.desde ?? 0) - (b.desde ?? 0)),
    ({ tramo, desde, hasta, valor }) => ({
      nombre: `Tramo ${tramo ?? ''}`.trim(),
      // Los topes de renta oficiales altos (999.999.999) significan «sin límite».
      detalle:
        hasta === null || hasta >= 99_999_999
          ? `Renta desde ${texto(desde, pesos)}`
          : desde
            ? `Por carga, con renta de ${pesos(desde)} a ${pesos(hasta)}`
            : `Por carga, con renta de hasta ${pesos(hasta)}`,
      valor: valor ? pesos(valor) : 'Sin asignación',
    }),
  );

// --- De la empresa ----------------------------------------------------------

/** Cotización básica de la Ley 16.744: la paga toda empresa. `null` si no se cargó en el mes. */
export const tasaBasicaMutual = ({ catalogos }: ParametrosMes): number | null =>
  catalogos.ley16744Parametros[0]?.cotizacionBasicaEmpleador ?? null;

const cajaElegida = (caja: DatosEmpresaMes['caja'], catalogos: ParametrosGeneralesCatalogos) => {
  if (caja === SIN_CAJA) return 'Sin caja';
  const entidad = catalogos.ccafEntidades.find((c) => c.idCcafEntidad === caja);
  return entidad ? nombreCaja(entidad) : SIN_DATO;
};

function filasEmpresa(vista: ParametrosVista): ParametroFila[] {
  const { actual, anterior } = vista;
  const datos = datosEmpresaIniciales(vista);
  const basica = tasaBasicaMutual(actual);
  const confirmado = !!actual.config;
  const mutual = actual.catalogos.organismosLey16744.find(
    (o) => o.idOrganismoAdministradorLey16744 === datos.idMutual,
  );
  const antes = anterior.config
    ? datosEmpresaIniciales({ ...vista, actual: anterior, ultimaConfig: null })
    : null;
  // La tasa y las ausencias son de la empresa, no del mes: no hay un valor anterior que mostrar.
  const filas = [
    fila(
      'empresa',
      'Tasa de la mutual',
      `${mutual ? nombreMutual(mutual) : 'Sin mutual elegida'}, cubre accidentes del trabajo`,
      SIN_DATO,
      mutual && basica !== null ? tasa(basica + datos.tasaAdicional) : SIN_DATO,
    ),
    fila(
      'empresa',
      'Caja de compensación',
      'Paga subsidios y créditos sociales',
      antes ? cajaElegida(antes.caja, anterior.catalogos) : SIN_DATO,
      cajaElegida(datos.caja, actual.catalogos),
    ),
    fila(
      'empresa',
      'Descuento de ausencias',
      'Cómo se valora un día no trabajado',
      SIN_DATO,
      TEXTOS_AUSENCIAS[datos.ausencias],
    ),
    fila(
      'empresa',
      'Gratificación legal',
      'Se paga cada mes, el 25 % del sueldo con tope',
      antes ? (antes.gratificacion ? 'Mensual' : 'No se paga') : SIN_DATO,
      datos.gratificacion ? 'Mensual' : 'No se paga',
    ),
  ];
  return filas.map((f) =>
    !confirmado || f.estado === 'falta' ? { ...f, estado: 'confirmar' as const } : f,
  );
}

export const FILA_USO = 'Qué usa su empresa';

function filaUso(respuestas: RespuestasUso | null): ParametroFila {
  const respondidas = Object.keys(respuestas ?? {}).length;
  return {
    ...fila(
      'empresa',
      FILA_USO,
      'Seis preguntas para mostrar solo lo que necesita',
      SIN_DATO,
      respuestas ? `${respondidas} de ${TEMAS_USO.length} respuestas` : 'Sin responder',
    ),
    estado: 'vigente',
  };
}

const CON_CAJA: readonly string[] = ['Parte que recibe Fonasa', 'Parte que recibe la caja'];
const CASA_PARTICULAR: readonly string[] = [
  'Sueldo mínimo, casa particular',
  'Casa particular, empresa',
];

/** Lo que esta empresa no usa: sin caja no hay reparto con Fonasa, y lo que respondió que no. */
function sinUso(vista: ParametrosVista, uso: RespuestasUso | null): (f: ParametroFila) => boolean {
  const sinCaja = datosEmpresaIniciales(vista).caja === SIN_CAJA;
  return ({ nombre }) =>
    (sinCaja && CON_CAJA.includes(nombre)) ||
    (uso?.casa_particular === false && CASA_PARTICULAR.includes(nombre)) ||
    (uso?.trabajo_pesado === false && /^Trabajo (menos )?pesado, /.test(nombre));
}

/**
 * Todos los parámetros del mes. Vacío si todavía no se cargan los datos oficiales.
 * `uso` en `undefined`: no se pudo leer, así que no se ofrece ni oculta nada por él.
 */
export function filasParametros(
  vista: ParametrosVista,
  uso?: RespuestasUso | null,
): ParametroFila[] {
  if (!vista.actual.oficial) return [];
  const deMas = sinUso(vista, uso ?? null);
  return [
    ...filasEmpresa(vista),
    ...(uso === undefined ? [] : [filaUso(uso)]),
    ...deOficial('indicadores', INDICADORES, vista),
    ...filasAfp(vista),
    ...deOficial('afp', PREVISION, vista),
    ...filasReforma(vista),
    ...filasSalud(vista),
    ...deOficial('cesantia', CESANTIA, vista),
    ...filasImpuesto(vista),
    ...filasFamiliar(vista),
  ].filter((f) => !deMas(f));
}

// --- Aviso de la cabecera ---------------------------------------------------

export type AccionParametros = 'confirmar' | 'heredar' | 'actualizar' | 'ir_a_movimientos';

export interface SituacionParametros {
  periodo: string;
  oficial: boolean;
  confirmado: boolean;
  cerrado: boolean;
  puedeEditar: boolean;
  /** Mes del que se pueden mantener los datos de la empresa con un clic. */
  heredaDe?: string | null;
  completitud: Pick<
    ParametrosCompletitudResultado,
    'pendientesPorGrupo' | 'reconciliacionPendiente'
  >;
}

export function avisoParametros(
  situacion: SituacionParametros,
): Omit<ShellAviso, 'accion'> & { accion?: { tipo: AccionParametros; label: string } } {
  const { oficial, cerrado, puedeEditar, completitud } = situacion;
  const mes = formatearPeriodo(situacion.periodo);
  const accion = (tipo: AccionParametros, label: string) =>
    puedeEditar ? { tipo, label } : undefined;
  if (cerrado)
    return { contexto: `${mes}, cerrado`, titulo: 'Los parámetros de este mes ya no cambian' };
  if (!oficial) {
    return {
      contexto: `${mes}, sin datos oficiales`,
      titulo: 'Faltan los datos oficiales',
      detalle: 'Se cargan desde Previred y el Servicio de Impuestos Internos.',
      cantidad: 1,
    };
  }
  const { configuracionCliente, oficialesMensuales, vigencias } = completitud.pendientesPorGrupo;
  if (!situacion.confirmado && situacion.heredaDe && puedeEditar) {
    const anterior = formatearPeriodo(situacion.heredaDe);
    return {
      contexto: `${mes}, falta confirmar`,
      titulo: 'Confirme los datos de la empresa',
      detalle: 'Si algo cambió, edítelos en la pestaña «De la empresa».',
      cantidad: 1,
      accion: { tipo: 'heredar', label: `Mantener los de ${anterior}` },
    };
  }
  if (!situacion.confirmado || configuracionCliente.length > 0) {
    return {
      contexto: `${mes}, falta confirmar`,
      titulo: 'Confirme los datos de la empresa',
      cantidad: 1,
      accion: accion('confirmar', 'Revisar y confirmar'),
    };
  }
  if (completitud.reconciliacionPendiente) {
    return {
      contexto: `${mes}, por actualizar`,
      titulo: 'Los datos oficiales cambiaron',
      detalle: 'La empresa los confirmó antes del cambio.',
      cantidad: 1,
      accion: accion('actualizar', 'Actualizar'),
    };
  }
  const [falta, ...otros] = [...oficialesMensuales, ...vigencias];
  if (falta) {
    return {
      contexto: `${mes}, incompleto`,
      titulo: 'Faltan datos oficiales',
      detalle: otros.length ? `${falta} Y ${otros.length} más.` : falta,
      cantidad: otros.length + 1,
    };
  }
  return {
    contexto: `${mes}, listos`,
    titulo: 'Los parámetros están listos para calcular',
    accion: { tipo: 'ir_a_movimientos', label: 'Ir a Movimientos' },
  };
}
