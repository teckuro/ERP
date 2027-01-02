import { esDiaHabil, sumarDias, sumarDiasHabiles } from '../../../shared/dominio/feriados';
import type { PermisosPorModulo } from '../../../core/auth/erp-permisos-modulos.rules';
import { formatearFecha } from '../../../shared/dominio/fecha';
import { formatearPeriodo } from '../../../shared/dominio/periodo';
import { vencimientoDeclaracion } from '../../declaraciones/rules/vencimiento-declaracion.rules';
import { enDias, diasTexto } from '../../vacaciones/presenters/vacaciones-vista.presenter';
import { sumarMeses } from '../../vacaciones/rules/saldo-vacaciones.rules';
import type {
  AnexoPorFirmar,
  AccesoVencimientos,
  ContratoConTermino,
  ContratoPorCrear,
  ContratoPorFirmar,
  DeclaracionMes,
  EntradaVencimientos,
  EstadoVencimiento,
  FiniquitoDeContrato,
  LicenciaPorTramitar,
  NuevoRecordatorio,
  Recordatorio,
  SueldosMes,
  VacacionesPendientes,
  Vencimiento,
} from '../models/vencimiento.model';

export const DIAS_PROXIMOS = 9;
export const DIAS_CONTRATO_ATRAS = 60;
export const DIAS_ADELANTE = 90;
const DIAS_HABILES_LICENCIA = 3;
const DIAS_REGISTRO_DT = 15;

/** Qué fuentes se leen según lo que el perfil puede ver. */
export function accesoVencimientos(ver: PermisosPorModulo): AccesoVencimientos {
  return {
    nomina: ver.nominas.ver && ver.liquidaciones.ver,
    empleados: ver.empleados.ver,
    licencias: ver.licencias.ver,
  };
}

/** Escribe recordatorios quien puede escribir en alguno de estos módulos. */
export function puedeEditarRecordatorios(permisos: PermisosPorModulo): boolean {
  return (
    ['empleados', 'nominas', 'liquidaciones', 'movimientos', 'licencias', 'parametros'] as const
  ).some((modulo) => permisos[modulo]?.editar);
}

type SinEstado = Omit<Vencimiento, 'estado'>;

export function diasEntre(desde: string, hasta: string): number {
  return Math.round((Date.parse(hasta) - Date.parse(desde)) / 86_400_000);
}

export function estadoVencimiento(fecha: string, listo: boolean, hoy: string): EstadoVencimiento {
  if (listo) return 'listo';
  const dias = diasEntre(hoy, fecha);
  if (dias < 0) return 'vencido';
  if (dias === 0) return 'hoy';
  return dias <= DIAS_PROXIMOS ? 'proximo' : 'a-tiempo';
}

/** `aaaa-mm` desplazado `meses` (negativo hacia atrás). */
export function moverPeriodo(periodo: string, meses: number): string {
  const [anio, mes] = periodo.split('-').map(Number);
  return new Date(Date.UTC(anio, mes - 1 + meses, 1)).toISOString().slice(0, 7);
}

export function ultimoDiaHabil(periodo: string): string {
  let fecha = sumarDias(`${moverPeriodo(periodo, 1)}-01`, -1);
  while (!esDiaHabil(fecha)) fecha = sumarDias(fecha, -1);
  return fecha;
}

/**
 * El empleador tramita la licencia dentro de los tres días hábiles siguientes a que la recibe
 * (D.S. 3 de 1984, Salud, artículo 13).
 */
export const plazoLicencia = (recibidaEl: string): string =>
  sumarDiasHabiles(recibidaEl, DIAS_HABILES_LICENCIA);

/** Con el año solo si no es el actual: «mayo», «mayo de 2025». */
export function nombreMes(periodo: string, hoy: string): string {
  const mes = formatearPeriodo(periodo).split(' ')[0].toLowerCase();
  const anio = periodo.slice(0, 4);
  return anio === hoy.slice(0, 4) ? mes : `${mes} de ${anio}`;
}

function declaraciones(mes: DeclaracionMes, hoy: string): SinEstado[] {
  const queryParams = (pestana: 'previred' | 'lre'): Record<string, string> => ({
    pestana,
    periodo: mes.periodo,
    ...(mes.idNomina ? { nominaPeriodoId: mes.idNomina } : {}),
  });
  // Sin liquidaciones no hay qué declarar: primero hay que terminar la nómina.
  const aLaNomina = mes.sinLiquidaciones && mes.idNomina !== null;
  const base = {
    tipo: 'Declaración' as const,
    ruta: aLaNomina ? `/remuneraciones/nominas/${mes.idNomina}` : '/remuneraciones/declaraciones',
  };
  return [
    {
      ...base,
      id: `previred-${mes.periodo}`,
      mensual: { obligacion: 'previred', periodo: mes.periodo },
      fecha: vencimientoDeclaracion('previred', mes.periodo),
      titulo: `Pagar Previred de ${nombreMes(mes.periodo, hoy)}`,
      detalle: 'Hasta el día 13 por internet',
      listo: mes.previredEnviado,
      queryParams: aLaNomina ? {} : queryParams('previred'),
    },
    {
      ...base,
      id: `libro-${mes.periodo}`,
      mensual: { obligacion: 'libro', periodo: mes.periodo },
      fecha: vencimientoDeclaracion('lre', mes.periodo),
      titulo: `Enviar el Libro de ${nombreMes(mes.periodo, hoy)} a la DT`,
      detalle: '15.º día hábil del mes siguiente',
      listo: mes.libroEnviado,
      queryParams: aLaNomina ? {} : queryParams('lre'),
    },
  ];
}

function sueldos({ periodo, nomina, pagados }: SueldosMes, hoy: string): SinEstado {
  const conLiquidaciones = nomina?.estado === 'liquidada' || nomina?.estado === 'cerrada';
  const destino: Pick<Vencimiento, 'ruta' | 'queryParams'> = !nomina
    ? { ruta: '/remuneraciones/nominas', queryParams: { nueva: '1', periodo } }
    : conLiquidaciones
      ? {
          ruta: '/remuneraciones/liquidaciones',
          queryParams: { periodo, nominaPeriodoId: nomina.id },
        }
      : { ruta: `/remuneraciones/nominas/${nomina.id}`, queryParams: {} };
  return {
    ...destino,
    id: `sueldos-${periodo}`,
    mensual: { obligacion: 'sueldos', periodo },
    fecha: nomina?.fechaPago ?? ultimoDiaHabil(periodo),
    titulo: `Pagar los sueldos de ${nombreMes(periodo, hoy)}`,
    detalle: nomina?.fechaPago ? 'Fecha de pago de la nómina' : 'Último día hábil del mes',
    tipo: 'Nómina',
    listo: pagados,
  };
}

/** Por persona vale el contrato que termina más tarde: uno sin término o renovado reemplaza al anterior. */
function contratos(lista: readonly ContratoConTermino[], hoy: string): SinEstado[] {
  const vigentes = new Map<number, ContratoConTermino>();
  for (const contrato of lista) {
    const otro = vigentes.get(contrato.idPersona);
    if (!otro || (contrato.fechaTermino ?? '9999') > (otro.fechaTermino ?? '9999')) {
      vigentes.set(contrato.idPersona, contrato);
    }
  }
  const desde = sumarDias(hoy, -DIAS_CONTRATO_ATRAS);
  const hasta = sumarDias(hoy, DIAS_ADELANTE);
  return [...vigentes.values()].flatMap((contrato) => {
    const fecha = contrato.fechaTermino;
    if (!fecha || fecha < desde || fecha > hasta) return [];
    const termino = fecha < hoy;
    return {
      id: `contrato-${contrato.idContrato}`,
      fecha,
      titulo: `${termino ? 'Terminó' : 'Termina'} el contrato de ${contrato.nombre}`,
      persona: contrato.nombre,
      detalle: detalleContrato(contrato.tipo, termino),
      tipo: 'Contrato' as const,
      listo: false,
      ruta: '/finiquitos',
      queryParams: { contrato: String(contrato.idContrato) },
    };
  });
}

function detalleContrato(tipo: ContratoConTermino['tipo'], termino: boolean): string {
  if (tipo === 'PLAZO_FIJO') {
    // Art. 159 N°4 del Código del Trabajo.
    return termino
      ? 'Sigue activo: si trabaja con conocimiento de la empresa, el contrato pasa a indefinido'
      : 'Plazo fijo: renovar, pasar a indefinido o terminar';
  }
  if (termino) return 'Sigue activo: revise su contrato';
  return tipo === 'OBRA_SERVICIO'
    ? 'Obra o faena: confirme si continúa o termina'
    : 'Revise el contrato antes de esa fecha';
}

/**
 * Art. 70 del Código del Trabajo: con dos períodos acumulados, el primero se otorga antes de
 * completar el año que da derecho a uno nuevo.
 */
function vacaciones(persona: VacacionesPendientes, hoy: string): SinEstado[] {
  const fecha = persona.sobreMaximo ? persona.ultimoAniversario : persona.proximoAniversario;
  if (fecha > sumarDias(hoy, DIAS_ADELANTE)) return [];
  return [
    {
      id: `vacaciones-${persona.idContrato}`,
      fecha,
      titulo: `Dar vacaciones a ${persona.nombre}`,
      persona: persona.nombre,
      detalle: persona.sobreMaximo
        ? `Tiene ${diasTexto(persona.dias)} días: más de dos períodos`
        : `Dos períodos acumulados: ${enDias(persona.dias)}`,
      tipo: 'Vacaciones',
      listo: false,
      ruta: '/vacaciones',
      queryParams: { contrato: String(persona.idContrato) },
    },
  ];
}

/**
 * Art. 9 del Código del Trabajo: el contrato consta por escrito en 15 días desde el ingreso, o en 5
 * si es por obra o de menos de 30 días.
 */
function crearContrato({
  idContrato,
  idPersona,
  nombre,
  tipo,
  fechaInicio,
  fechaTermino,
}: ContratoPorCrear): SinEstado {
  const corto =
    tipo === 'OBRA_SERVICIO' ||
    (tipo === 'PLAZO_FIJO' &&
      fechaTermino !== null &&
      diasEntre(fechaInicio, fechaTermino) + 1 < 30);
  return {
    id: `crear-contrato-${idContrato}`,
    fecha: sumarDias(fechaInicio, corto ? 5 : 15),
    titulo: `Hacer el contrato de ${nombre}`,
    persona: nombre,
    detalle: `Ingresa el ${formatearFecha(fechaInicio)} y no tiene contrato guardado`,
    tipo: 'Contrato',
    listo: false,
    ruta: `/empleados/${idPersona}/contrato/${idContrato}`,
    queryParams: {},
  };
}

/** Art. 9 y 9 bis del Código del Trabajo: firmarlo y, ya firmado, registrarlo en la DT (CON-01). */
function firma({
  id,
  numero,
  idContrato,
  idPersona,
  nombre,
  firmarHasta,
  firmado,
  fecha,
}: ContratoPorFirmar): SinEstado {
  return {
    id: `firma-${id}`,
    fecha: firmado ? sumarDias(fecha, DIAS_REGISTRO_DT) : firmarHasta,
    titulo: `${firmado ? 'Registrar en la DT' : 'Firmar'} el contrato de ${nombre}`,
    persona: nombre,
    detalle: `Contrato N° ${numero}: ${firmado ? 'ya está firmado' : 'falta guardar la copia firmada'}`,
    tipo: 'Contrato',
    listo: false,
    ruta: `/empleados/${idPersona}/contrato/${idContrato}`,
    queryParams: {},
  };
}

/** La ley no fija plazo para firmar un anexo: se avisa por la fecha desde la que rige. */
function anexo({
  id,
  numero,
  idContrato,
  idPersona,
  nombre,
  rige,
  firmado,
  fecha,
}: AnexoPorFirmar): SinEstado {
  return {
    id: `anexo-${id}`,
    fecha: firmado ? sumarDiasHabiles(fecha, DIAS_REGISTRO_DT) : rige,
    titulo: `${firmado ? 'Registrar en la DT' : 'Firmar'} el anexo de ${nombre}`,
    persona: nombre,
    detalle: `Anexo N° ${numero}: ${firmado ? 'ya está firmado' : 'falta guardar la copia firmada'}`,
    tipo: 'Contrato',
    listo: false,
    ruta: `/empleados/${idPersona}/contrato/${idContrato}/anexo/${id}`,
    queryParams: {},
  };
}

function finiquito({ idContrato, nombre, plazoPago }: FiniquitoDeContrato): SinEstado {
  return {
    id: `finiquito-${idContrato}`,
    fecha: plazoPago,
    titulo: `Pagar el finiquito de ${nombre}`,
    persona: nombre,
    detalle: 'Diez días hábiles desde el término',
    tipo: 'Finiquito',
    listo: false,
    ruta: '/finiquitos',
    queryParams: { contrato: String(idContrato) },
  };
}

/** Sin tipo ni diagnóstico: son datos de salud. */
function licencia({ idLicencia, nombre, recibidaEl }: LicenciaPorTramitar): SinEstado {
  return {
    id: `licencia-${idLicencia}`,
    fecha: plazoLicencia(recibidaEl),
    titulo: nombre ? `Tramitar la licencia de ${nombre}` : 'Tramitar una licencia médica',
    ...(nombre ? { persona: nombre } : {}),
    detalle: 'Tres días hábiles desde que se recibe',
    tipo: 'Licencia',
    listo: false,
    ruta: '/licencias-medicas',
    queryParams: { licencia: String(idLicencia) },
  };
}

/** La base acepta fechas desde hoy y hasta dos años más. */
export const topeRecordatorio = (hoy: string): string => sumarMeses(hoy, 24);

export function erroresRecordatorio(
  { titulo, fecha }: NuevoRecordatorio,
  hoy: string,
): Partial<Record<'titulo' | 'fecha', string>> {
  return {
    ...(titulo.trim() ? {} : { titulo: 'Escriba qué hay que hacer.' }),
    ...(!fecha || fecha < hoy
      ? { fecha: 'Indique una fecha desde hoy.' }
      : fecha > topeRecordatorio(hoy)
        ? { fecha: 'Indique una fecha dentro de los próximos dos años.' }
        : {}),
  };
}

function recordatorio({ id, titulo, fecha, detalle, listo }: Recordatorio): SinEstado {
  return {
    id: `recordatorio-${id}`,
    idRecordatorio: id,
    fecha,
    titulo,
    detalle: detalle || 'Recordatorio propio',
    tipo: 'Recordatorio',
    listo,
    ruta: '',
    queryParams: {},
  };
}

/** Todos los plazos, del más antiguo al más lejano. */
export function construirVencimientos(entrada: EntradaVencimientos): Vencimiento[] {
  const { hoy, finiquitos = [] } = entrada;
  // Con el finiquito en curso o pagado, avisar también el término del contrato sería repetirlo.
  const conFiniquito = new Set(finiquitos.map(({ idContrato }) => String(idContrato)));
  return [
    ...entrada.declaraciones.flatMap((mes) => declaraciones(mes, hoy)),
    ...entrada.sueldos.map((mes) => sueldos(mes, hoy)),
    ...contratos(entrada.contratos, hoy).filter(
      ({ queryParams }) => !conFiniquito.has(queryParams['contrato']),
    ),
    ...(entrada.porCrear ?? []).map(crearContrato),
    ...(entrada.porFirmar ?? []).map(firma),
    ...(entrada.anexos ?? []).map(anexo),
    ...entrada.vacaciones.flatMap((persona) => vacaciones(persona, hoy)),
    ...entrada.licencias.map(licencia),
    ...finiquitos.filter(({ pagado }) => !pagado).map(finiquito),
    ...(entrada.recordatorios ?? []).map(recordatorio),
  ]
    .map((item) => ({ ...item, estado: estadoVencimiento(item.fecha, item.listo, hoy) }))
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.titulo.localeCompare(b.titulo, 'es'));
}
