import { SIN_DEPARTAMENTO } from '../../empleados/models/empleado-listado.model';
import type { Database, Tables } from '../../../core/models/database.types';
import { formatRut } from '../../../shared/dominio/rut';
import {
  type CambioDatos,
  type DatosContratoVacaciones,
  type FeriadoEmpresa,
  type PersonaVacaciones,
  type RegistroVacaciones,
  type SolicitudVacaciones,
} from '../models/vacaciones.model';
import type { EstadoSolicitud } from '../rules/revision-solicitud.rules';

type Funciones = Database['public']['Functions'];

export type ContratoRow = Pick<
  Tables<'contrato'>,
  'id_contrato' | 'id_sucursal' | 'fecha_inicio' | 'fecha_termino'
> & {
  persona: Pick<
    Tables<'persona'>,
    'rut' | 'dv' | 'nombres' | 'apellido_paterno' | 'apellido_materno'
  > | null;
};

export type DatosRow = Pick<
  Tables<'vacacion_contrato'>,
  | 'id_contrato'
  | 'cuenta_desde'
  | 'dias_anuales'
  | 'saldo_inicial_fecha'
  | 'saldo_inicial_dias'
  | 'meses_otros_empleadores'
  | 'meses_misma_empresa'
  | 'acreditado_el'
>;

export type SolicitudRow = Pick<
  Tables<'vacacion_solicitud'>,
  | 'id_solicitud'
  | 'id_contrato'
  | 'desde'
  | 'hasta'
  | 'dias_habiles'
  | 'dias_anticipo'
  | 'acuerdo_anticipo'
  | 'estado'
  | 'comentario'
  | 'motivo'
  | 'solicitada_el'
  | 'comprobante_firmado_el'
>;

export type FeriadoRow = Pick<
  Tables<'vacacion_feriado'>,
  'id_feriado' | 'fecha' | 'nombre' | 'id_sucursal'
>;

export type DiasMesRow = Funciones['vacacion_dias_por_mes']['Returns'][number];

export function mapDatos(row: DatosRow | undefined): DatosContratoVacaciones {
  return {
    cuentaDesde: row?.cuenta_desde ?? null,
    diasAnuales: Number(row?.dias_anuales) === 20 ? 20 : 15,
    saldoInicialFecha: row?.saldo_inicial_fecha ?? null,
    saldoInicialDias: row?.saldo_inicial_dias == null ? null : Number(row.saldo_inicial_dias),
    mesesOtrosEmpleadores: row?.meses_otros_empleadores ?? 0,
    mesesMismaEmpresa: row?.meses_misma_empresa ?? 0,
    acreditadoEl: row?.acreditado_el ?? null,
  };
}

export function mapPersona(
  row: ContratoRow,
  area: string | undefined,
  datos: DatosRow | undefined,
): PersonaVacaciones {
  const persona = row.persona;
  const nombre = [persona?.nombres, persona?.apellido_paterno, persona?.apellido_materno]
    .map((parte) => (parte ?? '').trim())
    .filter(Boolean)
    .join(' ');
  return {
    idContrato: row.id_contrato,
    nombre: nombre || 'Sin nombre',
    rut: persona?.rut ? formatRut(persona.rut, persona.dv ?? '') : 'Sin RUT',
    area: area ?? SIN_DEPARTAMENTO,
    idSucursal: row.id_sucursal,
    fechaInicio: row.fecha_inicio,
    fechaTermino: row.fecha_termino,
    datos: mapDatos(datos),
  };
}

/** `efectivos`: días que descuentan según `vacacion_dias_por_mes`; sin dato, los fijados. */
export function mapSolicitud(row: SolicitudRow, efectivos?: number): SolicitudVacaciones {
  const diasHabiles = Number(row.dias_habiles ?? 0);
  return {
    id: row.id_solicitud,
    idContrato: row.id_contrato,
    desde: row.desde,
    hasta: row.hasta,
    diasHabiles,
    diasAnticipo: Number(row.dias_anticipo),
    acuerdoAnticipo: row.acuerdo_anticipo,
    estado: row.estado as EstadoSolicitud,
    comentario: row.comentario ?? '',
    motivo: row.motivo ?? '',
    solicitadaEl: row.solicitada_el,
    comprobanteFirmadoEl: row.comprobante_firmado_el,
    diasEfectivos: efectivos ?? diasHabiles,
  };
}

export function mapFeriado(row: FeriadoRow): FeriadoEmpresa {
  return { id: row.id_feriado, fecha: row.fecha, nombre: row.nombre, idSucursal: row.id_sucursal };
}

export function sumarDiasEfectivos(filas: readonly DiasMesRow[]): Map<number, number> {
  const dias = new Map<number, number>();
  for (const fila of filas) {
    dias.set(fila.id_solicitud, (dias.get(fila.id_solicitud) ?? 0) + Number(fila.dias));
  }
  return dias;
}

export function mapRegistroToRpc(
  registro: RegistroVacaciones,
): Funciones['vacacion_registrar']['Args'] {
  return {
    p_ids_contrato: registro.idsContrato,
    p_desde: registro.desde,
    p_hasta: registro.hasta,
    p_comentario: registro.comentario.trim() || undefined,
    p_aprobar: registro.aprobar,
    p_cierre_colectivo: registro.cierreColectivo,
    p_anticipos: registro.anticipos,
    p_acuerdo_anticipo: registro.acuerdoAnticipo,
  };
}

/** La función recibe `NULL` en lo que se deja vacío; los tipos generados no lo expresan. */
export function mapDatosToRpc(cambio: CambioDatos): Funciones['vacacion_guardar_datos']['Args'] {
  return {
    p_id_contrato: cambio.idContrato,
    p_cuenta_desde: cambio.cuentaDesde,
    p_dias_anuales: cambio.diasAnuales,
    p_saldo_inicial_fecha: cambio.saldoInicialFecha,
    p_saldo_inicial_dias: cambio.saldoInicialDias,
    p_meses_otros_empleadores: cambio.mesesOtrosEmpleadores,
    p_meses_misma_empresa: cambio.mesesMismaEmpresa,
    p_acreditado_el: cambio.acreditadoEl,
  } as Funciones['vacacion_guardar_datos']['Args'];
}
