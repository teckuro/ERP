import type { Json, Tables } from '../../../core/models/database.types';
import { formatRut } from '../../../shared/dominio/rut';
import type { Linea } from '../rules/calculo-finiquito.rules';
import type {
  AccionFiniquito,
  DatosGuardar,
  EstadoFiniquito,
  EventoFiniquito,
  Finiquito,
  FormaPagoFiniquito,
  MinistroDeFe,
  Trabajador,
} from '../models/finiquito.model';

type PersonaRow = Pick<
  Tables<'persona'>,
  'rut' | 'dv' | 'nombres' | 'apellido_paterno' | 'apellido_materno'
>;

export type ContratoRow = Pick<
  Tables<'contrato'>,
  | 'id_contrato'
  | 'id_persona'
  | 'id_sucursal'
  | 'fecha_inicio'
  | 'fecha_termino'
  | 'causal_termino_lre'
  | 'codigo_tipo_contrato'
  | 'casa_particular_modalidad'
  | 'casa_particular_labores'
  | 'casa_particular_domicilio_especifico'
  | 'casa_particular_asistencia_cuidado'
> & { persona: PersonaRow | null };

export type FiniquitoRow = Pick<
  Tables<'finiquito_contrato'>,
  | 'id_finiquito'
  | 'id_contrato'
  | 'estado'
  | 'causal'
  | 'termino'
  | 'aviso_anticipado'
  | 'fecha_pago_prevista'
  | 'saldo_vacaciones'
  | 'remuneracion_vacaciones'
  | 'remuneracion_vacaciones_manual'
  | 'base_indemnizacion'
  | 'base_manual'
  | 'uf'
  | 'uf_periodo'
  | 'aporte_cesantia'
  | 'prestamos'
  | 'otro_pago'
  | 'otro_pago_glosa'
  | 'id_liquidacion_trabajador'
  | 'liquido_ultimo_mes'
  | 'lineas'
  | 'total_haberes'
  | 'total_descuentos'
  | 'total'
  | 'aviso_enviado'
  | 'cotizaciones_pagadas'
  | 'alimentos_revisado'
  | 'plazo_pago'
  | 'firmado_el'
  | 'firmado_ante'
  | 'reserva_derechos'
  | 'pagado_el'
  | 'recibe'
  | 'forma_pago'
  | 'motivo_anulacion'
> & { contrato: ContratoRow | null };

export type HistorialRow = Pick<
  Tables<'finiquito_historial'>,
  'id_historial' | 'accion' | 'creado_en' | 'usuario_nombre'
>;

export function mapTrabajador(row: ContratoRow, area: string): Trabajador {
  const persona = row.persona;
  return {
    idContrato: row.id_contrato,
    idPersona: row.id_persona,
    nombre: [persona?.nombres, persona?.apellido_paterno, persona?.apellido_materno]
      .map((parte) => (parte ?? '').trim())
      .filter(Boolean)
      .join(' '),
    rut: formatRut(persona?.rut ?? '', persona?.dv ?? ''),
    area,
    idSucursal: row.id_sucursal,
    inicio: row.fecha_inicio,
    fechaTermino: row.fecha_termino,
    causalTermino: row.causal_termino_lre,
    // La misma regla que usa la base al recalcular.
    casaParticular:
      row.codigo_tipo_contrato === 'CASA_PARTICULAR' ||
      !!row.casa_particular_modalidad ||
      !!row.casa_particular_labores?.trim() ||
      !!row.casa_particular_domicilio_especifico?.trim() ||
      row.casa_particular_asistencia_cuidado,
  };
}

type Objeto = Record<string, Json | undefined>;

const esObjeto = (valor: Json | undefined): valor is Objeto =>
  !!valor && typeof valor === 'object' && !Array.isArray(valor);

function mapLineas(valor: Json | undefined): Linea[] {
  if (!Array.isArray(valor)) return [];
  return valor.filter(esObjeto).map((linea) => ({
    clave: String(linea['clave']) as Linea['clave'],
    titulo: String(linea['titulo'] ?? ''),
    monto: Number(linea['monto'] ?? 0),
    detalle: String(linea['detalle'] ?? ''),
  }));
}

export function mapFiniquito(row: FiniquitoRow, trabajador: Trabajador): Finiquito {
  const lineas = esObjeto(row.lineas) ? row.lineas : {};
  const numero = (valor: number | null): number | null => (valor === null ? null : Number(valor));
  return {
    id: row.id_finiquito,
    idContrato: row.id_contrato,
    estado: row.estado as EstadoFiniquito,
    causal: row.causal,
    termino: row.termino,
    avisoAnticipado: row.aviso_anticipado,
    fechaPagoPrevista: row.fecha_pago_prevista,
    saldoVacaciones: Number(row.saldo_vacaciones),
    remuneracionVacaciones: numero(row.remuneracion_vacaciones),
    remuneracionVacacionesManual: row.remuneracion_vacaciones_manual,
    baseIndemnizacion: numero(row.base_indemnizacion),
    baseManual: row.base_manual,
    uf: numero(row.uf),
    ufPeriodo: row.uf_periodo,
    aporteCesantia: Number(row.aporte_cesantia),
    prestamos: Number(row.prestamos),
    otroPago: Number(row.otro_pago),
    otroPagoGlosa: row.otro_pago_glosa ?? '',
    idLiquidacion: row.id_liquidacion_trabajador,
    liquidoUltimoMes: Number(row.liquido_ultimo_mes),
    haberes: mapLineas(lineas['haberes']),
    descuentos: mapLineas(lineas['descuentos']),
    totalHaberes: Number(row.total_haberes),
    totalDescuentos: Number(row.total_descuentos),
    total: Number(row.total),
    avisoEnviado: row.aviso_enviado,
    cotizacionesPagadas: row.cotizaciones_pagadas,
    alimentosRevisado: row.alimentos_revisado,
    plazoPago: row.plazo_pago,
    firmadoEl: row.firmado_el,
    firmadoAnte: row.firmado_ante as MinistroDeFe | null,
    reserva: row.reserva_derechos ?? '',
    recibe: row.recibe ?? '',
    pagadoEl: row.pagado_el,
    formaPago: row.forma_pago as FormaPagoFiniquito | null,
    motivoAnulacion: row.motivo_anulacion ?? '',
    trabajador,
  };
}

export function mapEvento(row: HistorialRow): EventoFiniquito {
  return {
    id: row.id_historial,
    accion: row.accion as AccionFiniquito,
    fecha: row.creado_en,
    usuario: row.usuario_nombre ?? '',
  };
}

export function mapDatosToRpc(datos: DatosGuardar): Json {
  return {
    causal: datos.causal,
    termino: datos.termino,
    aviso_anticipado: datos.avisoAnticipado,
    fecha_pago_prevista: datos.fechaPagoPrevista,
    saldo_vacaciones: datos.saldoVacaciones,
    remuneracion_vacaciones: datos.remuneracionVacaciones,
    remuneracion_vacaciones_manual: datos.remuneracionVacacionesManual,
    base_indemnizacion: datos.baseIndemnizacion,
    base_manual: datos.baseManual,
    aporte_cesantia: datos.aporteCesantia,
    prestamos: datos.prestamos,
    otro_pago: datos.otroPago,
    otro_pago_glosa: datos.otroPagoGlosa || null,
    id_liquidacion_trabajador: datos.idLiquidacion,
  };
}
