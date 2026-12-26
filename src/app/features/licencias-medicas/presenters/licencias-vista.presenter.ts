import type { ShellAviso } from '../../../layout/shell-page-context.service';
import { textoBusqueda } from '../../../shared/dominio/busqueda';
import { formatearFecha } from '../../../shared/dominio/fecha';
import { formatearPeriodo } from '../../../shared/dominio/periodo';
import type { EmpleadoListado } from '../../empleados/models/empleado-listado.model';
import type { NominaPeriodoResumen } from '../../nomina-mensual/models/nomina-periodo.models';
import type { LicenciaMedica } from '../models/licencia-medica.model';
import type {
  BarraReposo,
  EstadoLicenciaVista,
  LicenciaFila,
  NominaDelMes,
} from '../models/licencia-vista.model';
import {
  etiquetaOrigenLicenciaMedica,
  etiquetaTipoLicenciaMedica,
  planificarNovedadesLicencia,
} from '../rules/licencia-medica-novedades.rules';

export const TEXTOS_ESTADO_LICENCIA: Readonly<Record<EstadoLicenciaVista, string>> = {
  revisar: 'Por revisar',
  vinculada: 'En la nómina',
  rechazada: 'Rechazada',
};

const ORDEN_ESTADO: readonly EstadoLicenciaVista[] = ['revisar', 'vinculada', 'rechazada'];
export const SIN_PERSONA = 'Sin reconocer';

const enMinuscula = (periodo: string) => formatearPeriodo(periodo).toLowerCase();
export const enDias = (dias: number) => `${dias} ${dias === 1 ? 'día' : 'días'}`;
const enLista = (partes: readonly string[]) =>
  new Intl.ListFormat('es', { type: 'conjunction' }).format(partes);

/** «Registrada» es una vinculación que no terminó: hay que volver a revisarla. */
export function estadoLicencia(estado: string): EstadoLicenciaVista {
  if (estado === 'vinculada_nomina') return 'vinculada';
  return estado === 'rechazada' ? 'rechazada' : 'revisar';
}

/** «04-12 al 15-12-2026»; el año se repite solo si cambia. */
export function vigencia(desde: string | null, hasta: string | null): string {
  if (!desde || !hasta) return '—';
  const inicio = formatearFecha(desde);
  const mismoAnio = desde.slice(0, 4) === hasta.slice(0, 4);
  return `${mismoAnio ? inicio.slice(0, 5) : inicio} al ${formatearFecha(hasta)}`;
}

export function presentarLicencias(
  licencias: readonly LicenciaMedica[],
  empleados: ReadonlyMap<number, Pick<EmpleadoListado, 'departamentoEmpresa'>>,
): LicenciaFila[] {
  return licencias.map((licencia) => {
    const estado = estadoLicencia(licencia.estado);
    const nombre = licencia.nombreTrabajador || SIN_PERSONA;
    const tipoTexto = etiquetaTipoLicenciaMedica(licencia.tipo);
    return {
      id: licencia.idLicencia,
      licencia,
      nombre,
      area:
        licencia.idPersona === null
          ? 'Falta indicar de quién es'
          : (empleados.get(licencia.idPersona)?.departamentoEmpresa ?? ''),
      folio: licencia.folio ?? '',
      tipo: licencia.tipo ?? '',
      tipoTexto,
      desde: licencia.fechaInicio ?? '',
      vigencia: vigencia(licencia.fechaInicio, licencia.fechaTermino),
      dias: licencia.dias,
      estado,
      estadoTexto: TEXTOS_ESTADO_LICENCIA[estado],
      ordenEstado: ORDEN_ESTADO.indexOf(estado),
      llegoPor: etiquetaOrigenLicenciaMedica(licencia.origen),
      fechaCreacion: licencia.fechaCreacion,
      busqueda: textoBusqueda([nombre, licencia.folio], licencia.rutTrabajador),
    };
  });
}

export function diasDelMes(periodo: string): number {
  const [anio, mes] = periodo.split('-').map(Number);
  return new Date(Date.UTC(anio, mes, 0)).getUTCDate();
}

/** Las licencias que tocan el mes, menos las rechazadas, por su primer día. */
export function barrasDelMes(filas: readonly LicenciaFila[], periodo: string): BarraReposo[] {
  const ultimo = diasDelMes(periodo);
  const primerDia = `${periodo}-01`;
  const ultimoDia = `${periodo}-${ultimo}`;
  return filas
    .filter(({ estado, licencia: { fechaInicio, fechaTermino } }) => {
      if (estado === 'rechazada' || !fechaInicio || !fechaTermino) return false;
      return fechaInicio <= ultimoDia && fechaTermino >= primerDia;
    })
    .sort((a, b) => a.desde.localeCompare(b.desde))
    .map((fila) => {
      const hasta = fila.licencia.fechaTermino!;
      return {
        id: fila.id,
        nombre: fila.nombre,
        texto: enDias(fila.dias ?? 0),
        desde: fila.desde < primerDia ? 1 : Number(fila.desde.slice(8)),
        hasta: hasta > ultimoDia ? ultimo : Number(hasta.slice(8)),
        porRevisar: fila.estado === 'revisar',
      };
    });
}

export function fraseReposo(barras: readonly BarraReposo[], periodo: string): string {
  const dias = barras
    .filter((barra) => !barra.porRevisar)
    .reduce((total, barra) => total + barra.hasta - barra.desde + 1, 0);
  const mes = enMinuscula(periodo);
  if (dias === 0) return `Ninguna licencia descuenta en ${mes}`;
  return dias === 1
    ? `1 día de reposo ya descuenta en ${mes}`
    : `${dias} días de reposo ya descuentan en ${mes}`;
}

/** Nómina principal de cada mes; sin nómina, el mes sigue abierto. */
export function nominasPorMes(
  resumenes: readonly Pick<NominaPeriodoResumen, 'periodo' | 'estado' | 'naturaleza'>[],
): ReadonlyMap<string, NominaDelMes> {
  const meses = new Map<string, NominaDelMes>();
  for (const { periodo, estado, naturaleza } of resumenes) {
    if (naturaleza !== 'liquidacion_legal') continue;
    if (estado === 'liquidada' || estado === 'cerrada') meses.set(periodo, 'liquidada');
    else if (['calculada', 'validada', 'aprobada'].includes(estado)) {
      if (!meses.has(periodo)) meses.set(periodo, 'calculada');
    }
  }
  return meses;
}

/** Meses del reposo cuya nómina ya entregó liquidaciones: ahí solo cabe rectificar. */
export function mesesLiquidados(
  licencia: Pick<LicenciaMedica, 'fechaInicio' | 'fechaTermino'>,
  nominas: ReadonlyMap<string, NominaDelMes>,
): string[] {
  return planificarNovedadesLicencia({
    fechaInicio: licencia.fechaInicio ?? '',
    fechaTermino: licencia.fechaTermino ?? '',
    tipo: null,
  })
    .map((tramo) => tramo.periodo)
    .filter((periodo) => nominas.get(periodo) === 'liquidada')
    .map(enMinuscula);
}

export interface EfectoEnNomina {
  texto: string;
  /** Lo que hay que hacer aparte, porque la nómina ya avanzó. */
  alerta: string;
}

/** Qué pasa con el sueldo al vincularla. `null` mientras falten la persona o las fechas. */
export function efectoEnNomina(
  desde: string,
  hasta: string,
  nombre: string | null,
  nominas: ReadonlyMap<string, NominaDelMes>,
): EfectoEnNomina | null {
  const tramos = planificarNovedadesLicencia({
    fechaInicio: desde,
    fechaTermino: hasta,
    tipo: null,
  });
  if (!nombre || tramos.length === 0) return null;
  const partes = tramos.map(
    ({ cantidad, periodo }) => `${enDias(cantidad)} del sueldo de ${enMinuscula(periodo)}`,
  );
  const uno = tramos.length === 1 && tramos[0].cantidad === 1;
  const mesesEn = (estado: NominaDelMes) =>
    tramos.map((t) => t.periodo).filter((p) => nominas.get(p) === estado);
  const liquidados = mesesEn('liquidada').map(enMinuscula);
  const calculados = mesesEn('calculada').map(enMinuscula);
  const alertas = [
    liquidados.length
      ? `Las liquidaciones de ${enLista(liquidados)} ya se emitieron: para incluirla, rectifique esa nómina.`
      : '',
    calculados.length
      ? `La nómina de ${enLista(calculados)} ya se calculó: vuelva a calcularla después de vincular.`
      : '',
  ];
  return {
    texto: `Se ${uno ? 'descuenta' : 'descuentan'} ${enLista(partes)} de ${nombre}.`,
    alerta: alertas.filter(Boolean).join(' '),
  };
}

export function avisoLicencias(
  filas: readonly LicenciaFila[],
  periodo: string,
): Omit<ShellAviso, 'accion'> {
  const mes = formatearPeriodo(periodo);
  const pendientes = filas.filter((fila) => fila.estado === 'revisar');
  if (pendientes.length === 0) {
    return { contexto: `${mes}, todo al día`, titulo: 'No hay licencias por revisar' };
  }
  const porCorreo = pendientes.some((fila) => fila.licencia.origen === 'correo');
  return {
    contexto: `${mes}, ${porCorreo ? 'llegaron por correo' : 'por revisar'}`,
    titulo:
      pendientes.length === 1
        ? '1 licencia por revisar'
        : `${pendientes.length} licencias por revisar`,
    detalle: 'No descuentan días hasta que las vincule a la nómina.',
    cantidad: pendientes.length,
  };
}
