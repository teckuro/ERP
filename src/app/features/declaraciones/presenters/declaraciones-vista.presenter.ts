import type { ShellAviso } from '../../../layout/shell-page-context.service';
import { textoBusqueda } from '../../../shared/dominio/busqueda';
import { formatearFecha } from '../../../shared/dominio/fecha';
import { formatearClp } from '../../../shared/dominio/moneda';
import { SIN_DEPARTAMENTO, type EmpleadoListado } from '../../empleados/models/empleado-listado.model';
import type { SeccionCorregibleFicha } from '../../empleados/rules/enlace-completar-ficha.rules';
import type {
  LreBorradorExport,
  LreConceptoSinCodigo,
  LreDatoPendienteExport,
  LreTrabajadorLibro,
} from '../../lre/models/lre-export.model';
import { ETIQUETAS_IDENTIFICACION_LRE } from '../../lre/presenters/lre-export.presenter';
import type { NominaPeriodoResumen } from '../../nomina-mensual/models/nomina-periodo.models';
import type {
  MovimientoInformadoPrevired,
  PreviredAdvertencia,
  PreviredTrabajadorFila,
} from '../../previred/models/previred-export.model';
import { ETIQUETAS_MOVIMIENTO_PREVIRED } from '../../previred/rules/previred-movimiento-personal.rules';
import type { EnvioDeclaracion } from '../../remuneraciones-salidas/rules/envio-declaracion.rules';
import type {
  BloqueDeclaracion,
  CorreccionDeclaracion,
  DeclaracionFila,
  EstadoDeclaracionFila,
  ParDeclaracion,
  TipoDeclaracion,
} from '../models/declaracion-vista.model';
import { diaYMes, textoVencimiento } from '../rules/vencimiento-declaracion.rules';

export const NOMBRES_DECLARACION: Readonly<Record<TipoDeclaracion, string>> = {
  previred: 'Previred',
  lre: 'Libro de remuneraciones',
};

export const ETIQUETAS_ESTADO_DECLARACION: Readonly<Record<EstadoDeclaracionFila, string>> = {
  corregir: 'Falta corregir',
  revisar: 'Por revisar',
  listo: 'Listo',
};

const ORDEN_ESTADO: Readonly<Record<EstadoDeclaracionFila, number>> = {
  corregir: 0,
  revisar: 1,
  listo: 2,
};

type Empleados = ReadonlyMap<number, Pick<EmpleadoListado, 'departamentoEmpresa' | 'rut'>>;
type DatosFila = Pick<DeclaracionFila, 'estado' | 'correcciones' | 'dias'> &
  Partial<DeclaracionFila>;

function crearFila(
  trabajador: Pick<
    LreTrabajadorLibro,
    'idLiquidacionTrabajador' | 'idPersona' | 'nombreTrabajador' | 'rut'
  >,
  empleados: Empleados,
  datos: DatosFila,
): DeclaracionFila {
  const empleado = empleados.get(trabajador.idPersona ?? -1);
  const rut = empleado?.rut || trabajador.rut;
  return {
    id: trabajador.idLiquidacionTrabajador,
    idPersona: trabajador.idPersona,
    nombre: trabajador.nombreTrabajador,
    rut,
    departamento: empleado?.departamentoEmpresa || SIN_DEPARTAMENTO,
    estadoTexto: ETIQUETAS_ESTADO_DECLARACION[datos.estado],
    ordenEstado: ORDEN_ESTADO[datos.estado],
    haberes: 0,
    descuentos: 0,
    liquido: 0,
    afp: '',
    salud: '',
    imponible: 0,
    pagar: 0,
    busqueda: textoBusqueda([trabajador.nombreTrabajador], rut),
    ...datos,
  };
}

const ordenar = (filas: DeclaracionFila[]): DeclaracionFila[] =>
  filas.sort((a, b) => a.ordenEstado - b.ordenEstado || a.nombre.localeCompare(b.nombre, 'es'));

// --- Previred ---------------------------------------------------------------

/** Los avisos del archivo empiezan con el nombre de la persona, que en su panel ya se ve. */
function correccionPrevired(
  { mensaje, seccion }: PreviredAdvertencia,
  nombre: string,
): CorreccionDeclaracion {
  const texto = mensaje.startsWith(`${nombre}: `) ? mensaje.slice(nombre.length + 2) : mensaje;
  const titulo = texto.charAt(0).toUpperCase() + texto.slice(1).replace(/\.$/, '');
  return seccion
    ? { tipo: 'ficha', titulo, detalle: 'Se corrige en la ficha.', seccion }
    : { tipo: 'aviso', titulo, detalle: '' };
}

const impideEnviar = (t: PreviredTrabajadorFila): boolean =>
  !t.exportable || t.advertencias.some((a) => a.nivel === 'bloqueo');

export function presentarPrevired(
  trabajadores: readonly PreviredTrabajadorFila[],
  empleados: Empleados,
): DeclaracionFila[] {
  return ordenar(
    trabajadores.map((t) =>
      crearFila(t, empleados, {
        estado: impideEnviar(t) ? 'corregir' : t.advertencias.length > 0 ? 'revisar' : 'listo',
        correcciones: t.advertencias.map((a) => correccionPrevired(a, t.nombreTrabajador)),
        // El archivo informa 30 días cuando la liquidación no los guardó.
        dias: t.diasTrabajados ?? 30,
        afp: t.afp ?? '—',
        salud: t.salud ?? '—',
        imponible: t.baseImponible,
        pagar: t.totalPlanilla,
      }),
    ),
  );
}

function notaMovimiento({
  codigo,
  desde,
  hasta,
}: MovimientoInformadoPrevired): string | undefined {
  if (!codigo || (!desde && !hasta)) return undefined;
  const fechas = desde && hasta ? `del ${desde} al ${hasta}` : `el ${desde || hasta}`;
  return `Código ${codigo}, ${fechas}`;
}

export function bloquesPrevired(t: PreviredTrabajadorFila): BloqueDeclaracion[] {
  return [
    {
      titulo: 'Lo que se informa a Previred',
      pares: [
        { nombre: 'Renta imponible', valor: formatearClp(t.baseImponible) },
        { nombre: 'Días trabajados', valor: String(t.diasTrabajados ?? 30) },
        { nombre: 'AFP', valor: t.afp ?? '—' },
        { nombre: 'Salud', valor: t.salud ?? '—' },
        ...[t.movimiento, ...t.otrosMovimientos].map((movimiento) => ({
          nombre: 'Movimiento',
          valor:
            ETIQUETAS_MOVIMIENTO_PREVIRED[movimiento.codigo] ?? `Código ${movimiento.codigo}`,
          nota: notaMovimiento(movimiento),
        })),
      ],
    },
    {
      titulo: 'Lo que se paga',
      pares: [
        ...t.cotizaciones.map((cotizacion) => ({
          nombre: cotizacion.nombre,
          valor: formatearClp(cotizacion.monto),
          nota: cotizacion.aporteEmpresa ? 'Lo paga la empresa' : undefined,
        })),
        { nombre: 'A pagar', valor: formatearClp(t.totalPlanilla), total: true },
      ],
    },
  ];
}

// --- Libro de remuneraciones ------------------------------------------------

const COMUNA_EMPRESA = '1106';
const SECCION_POR_CODIGO: Readonly<Record<string, SeccionCorregibleFicha>> = {
  '1101': 'general',
  '1102': 'laboral',
  '1103': 'laboral',
  '1104': 'laboral',
  '1107': 'laboral',
  '1141': 'prevision',
  '1142': 'prevision',
  '1143': 'prevision',
};

function correccionDato({ codigo, motivo }: LreDatoPendienteExport): CorreccionDeclaracion {
  const titulo = motivo.replace(/\.$/, '');
  if (codigo === COMUNA_EMPRESA) {
    return {
      tipo: 'comuna',
      titulo,
      detalle: 'La Dirección del Trabajo la exige. Vale para todas las personas de la empresa.',
    };
  }
  const detalle = 'La Dirección del Trabajo lo exige para recibir el libro.';
  const seccion = SECCION_POR_CODIGO[codigo];
  return seccion ? { tipo: 'ficha', titulo, detalle, seccion } : { tipo: 'aviso', titulo, detalle };
}

/** La primera frase del aviso es el título; el resto dice qué hacer. */
function correccionAviso(texto: string): CorreccionDeclaracion {
  const [titulo, ...resto] = texto.split('. ');
  return { tipo: 'aviso', titulo: titulo.replace(/\.$/, ''), detalle: resto.join('. ') };
}

function correccionConcepto(concepto: LreConceptoSinCodigo): CorreccionDeclaracion {
  const titulo = `«${concepto.nombreConcepto}» no tiene código del libro`;
  const fuera = `Sin código, ${formatearClp(concepto.monto)} quedan fuera del archivo.`;
  if (concepto.tipo === 'cotizacion') {
    return {
      tipo: 'aviso',
      titulo,
      detalle: `${fuera} Es un aporte de la empresa calculado antes de que el libro lo incluyera: vuelva a calcular la nómina.`,
    };
  }
  if (concepto.idConcepto == null) {
    return {
      tipo: 'aviso',
      titulo,
      detalle: `${fuera} El movimiento se registró sin un concepto del catálogo: corríjalo en Movimientos y vuelva a calcular la nómina.`,
    };
  }
  return {
    tipo: 'codigo',
    titulo,
    detalle: `${fuera} Vale para todas las personas que lo tengan.`,
    idConcepto: concepto.idConcepto,
    concepto: concepto.nombreConcepto,
    descuento: concepto.tipo === 'descuento',
  };
}

export function presentarLibro(
  borrador: Pick<LreBorradorExport, 'trabajadores' | 'conceptosSinCodigo'>,
  empleados: Empleados,
): DeclaracionFila[] {
  const sinCodigo = borrador.conceptosSinCodigo ?? [];
  return ordenar(
    (borrador.trabajadores ?? []).map((t) => {
      const correcciones = [
        ...t.pendientes.map(correccionDato),
        ...sinCodigo
          .filter((c) => c.idLiquidacionTrabajador === t.idLiquidacionTrabajador)
          .map(correccionConcepto),
      ];
      return crearFila(t, empleados, {
        estado: correcciones.length > 0 ? 'corregir' : t.avisos.length > 0 ? 'revisar' : 'listo',
        correcciones: [...correcciones, ...t.avisos.map(correccionAviso)],
        dias: t.diasTrabajados,
        haberes: t.totalHaberes,
        descuentos: t.totalDescuentos,
        liquido: t.liquido,
      });
    }),
  );
}

export function bloquesLibro(t: LreTrabajadorLibro): BloqueDeclaracion[] {
  const linea = (nombre: string, codigo: string, monto: number, empresa = false): ParDeclaracion => ({
    nombre,
    nota: empresa ? `Código ${codigo}, lo paga la empresa` : `Código ${codigo}`,
    valor: formatearClp(monto),
  });
  return [
    {
      titulo: t.rectificado
        ? 'Lo que va en el libro, con la rectificación'
        : 'Lo que va en el libro',
      pares: [
        ...t.lineas.map((l) =>
          linea(l.nombreConcepto, l.codigoLre, l.monto, l.tipo === 'cotizacion'),
        ),
        linea('Total haberes', '5201', t.totalHaberes),
        linea('Total descuentos', '5301', t.totalDescuentos),
        { ...linea('Líquido', '5501', t.liquido), total: true },
      ],
    },
    {
      titulo: 'Datos que se informan',
      pares: ETIQUETAS_IDENTIFICACION_LRE.flatMap(([codigo, nombre]) => {
        const valor = t.identificacion[codigo];
        return valor ? [{ nombre, nota: `Código ${codigo}`, valor }] : [];
      }),
    },
  ].filter((bloque) => bloque.pares.length > 0);
}

// --- Avance -----------------------------------------------------------------

export type AccionDeclaracion = 'corregir' | 'empresa' | 'caja' | 'descargar' | 'registrar_envio';

export interface AvanceDeclaracion {
  tipo: TipoDeclaracion;
  filas: readonly DeclaracionFila[];
  /** La empresa no tiene mutual reconocida: impide el archivo y no es de una persona. */
  faltaMutual?: boolean;
  /** EMP-02: los datos de la empresa solo los cambia el dueño del ERP. */
  puedeEditarEmpresa: boolean;
  /** La caja del mes está sin confirmar o no se reconoce: también impide el archivo. */
  faltaCaja?: boolean;
  /** El archivo que se sube al portal ya se descargó. */
  descargado: boolean;
  envio: EnvioDeclaracion | null;
  vence: string;
  hoy: string;
  puedeRegistrar: boolean;
}

export const porCorregir = (filas: readonly DeclaracionFila[]): DeclaracionFila[] =>
  filas.filter((fila) => fila.estado === 'corregir');

const PEDIR_AL_DUENO = 'Pida al administrador del ERP que la agregue.';

/** En qué va la declaración, qué falta y el botón para seguir. `null`: no hay a quién declarar. */
export function avisoDeclaracion(
  avance: AvanceDeclaracion,
): (Omit<ShellAviso, 'accion'> & { accion?: { tipo: AccionDeclaracion; label: string } }) | null {
  const { tipo, filas, envio } = avance;
  if (filas.length === 0) return null;
  const nombre = NOMBRES_DECLARACION[tipo];
  if (envio) {
    return {
      contexto: `Enviado el ${formatearFecha(envio.fecha)}, folio ${envio.folio}`,
      titulo: `${nombre} enviado`,
    };
  }
  const contexto = textoVencimiento(avance.vence, avance.hoy);
  const pendientes = porCorregir(filas);
  const faltan = pendientes.length;
  const archivo = tipo === 'lre' ? 'el libro' : 'la planilla';
  if (avance.faltaMutual) {
    return {
      contexto,
      cantidad: 1,
      ...(avance.puedeEditarEmpresa
        ? {
            titulo: `Falta la mutual de la empresa para enviar ${archivo}`,
            accion: { tipo: 'empresa', label: 'Indicar la mutual' },
          }
        : { titulo: `Falta la mutual de la empresa para enviar ${archivo}. ${PEDIR_AL_DUENO}` }),
    };
  }
  if (avance.faltaCaja) {
    return {
      contexto,
      titulo: `Falta la caja de compensación del mes para enviar ${archivo}`,
      cantidad: 1,
      accion: { tipo: 'caja', label: 'Indicar la caja' },
    };
  }
  // Falta en todas las personas, pero se corrige una sola vez.
  if (faltan > 0 && pendientes.every((fila) => fila.correcciones[0]?.tipo === 'comuna')) {
    return {
      contexto,
      cantidad: 1,
      ...(avance.puedeEditarEmpresa
        ? {
            titulo: 'Falta la comuna de la empresa para enviar el libro',
            accion: { tipo: 'corregir', label: 'Agregar la comuna' },
          }
        : { titulo: `Falta la comuna de la empresa para enviar el libro. ${PEDIR_AL_DUENO}` }),
    };
  }
  if (faltan > 0) {
    const personas = faltan === 1 ? '1 persona' : `${faltan} personas`;
    return {
      contexto,
      titulo: `${faltan === 1 ? 'Falta' : 'Faltan'} ${personas} para enviar ${archivo}`,
      cantidad: faltan,
      accion: { tipo: 'corregir', label: `Corregir ${personas}` },
    };
  }
  if (!avance.descargado) {
    return {
      contexto,
      titulo:
        tipo === 'lre'
          ? 'El libro está listo para enviar'
          : 'La planilla de Previred está lista para enviar',
      cantidad: 1,
      accion: { tipo: 'descargar', label: 'Descargar archivo' },
    };
  }
  return {
    contexto,
    titulo: `Suba el archivo en ${tipo === 'lre' ? 'Mi DT' : 'Previred'} y registre el envío`,
    cantidad: 1,
    accion: avance.puedeRegistrar
      ? { tipo: 'registrar_envio', label: 'Registrar envío' }
      : undefined,
  };
}

/** Junto al nombre de la pestaña, para saber de la otra declaración sin abrirla. */
export function notaPestana(envio: EnvioDeclaracion | null, vence: string, hoy: string): string {
  if (envio) return 'enviado';
  if (vence === hoy) return 'vence hoy';
  return vence > hoy ? `vence el ${diaYMes(vence)}` : 'sin registrar';
}

/**
 * La nómina de un pago extraordinario repite el sueldo del mes, así que no se suma al archivo: se
 * avisa para que el pago se agregue en el portal.
 */
export function avisoPagoExtraordinario(
  tipo: TipoDeclaracion,
  nomina: Pick<NominaPeriodoResumen, 'periodo' | 'naturaleza'>,
  conLiquidacion: readonly Pick<NominaPeriodoResumen, 'periodo' | 'naturaleza'>[],
): string | null {
  const portal = tipo === 'previred' ? 'Previred' : 'Mi DT';
  if (nomina.naturaleza === 'pago_extraordinario') {
    return `Esta nómina es de un pago extraordinario y repite el sueldo del mes. Declare la nómina del mes y agregue el pago en ${portal}.`;
  }
  return conLiquidacion.some(
    (n) => n.periodo === nomina.periodo && n.naturaleza === 'pago_extraordinario',
  )
    ? `Este mes tiene un pago extraordinario y el archivo no lo incluye. Agréguelo en ${portal}.`
    : null;
}
