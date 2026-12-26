import { Injectable } from '@angular/core';

import {
  lanzarErrorSupabaseRepositorio,
  lanzarSiErrorSupabase,
} from '../../../core/errors/erp-supabase-user-message';
import { injectSupabase } from '../../../core/services/supabase.service';
import { leerTodasLasFilas } from '../../../shared/dominio/paginacion';
import type { CuentaNueva, PedidoArchivo, Rechazo } from '../models/pago.model';

export interface PendienteRow {
  origen: string;
  id_origen: number;
  id_persona: number;
  nombre: string;
  rut: string;
  dv: string;
  concepto: string;
  periodo: string;
  banco: string | null;
  tipo_cuenta: string | null;
  cuenta_final: string | null;
  monto: number;
  estado: string;
  motivo_rechazo: string | null;
  anticipo: number;
}

export interface CuentaRow {
  id_cuenta_empresa: number;
  cuenta_final: string;
  activa: boolean;
  banco: { nombre: string } | null;
}

export interface ArchivoRow {
  id_archivo: number;
  id_cuenta_empresa: number;
  fecha_pago: string;
  glosa: string;
  estado: string;
  total: number;
  cantidad: number;
}

export interface DetalleRow {
  id_detalle: number;
  nombre: string;
  concepto: string;
  monto: number;
  resultado: string;
  motivo_rechazo: string | null;
  banco_nombre: string | null;
  tipo_cuenta: string | null;
  cuenta_final: string | null;
}

export interface ContenidoRow {
  rut: string;
  dv: string;
  nombre: string;
  banco_codigo: string | null;
  banco_nombre: string | null;
  tipo_cuenta: string | null;
  numero_cuenta: string;
  monto: number;
  glosa: string;
  email: string | null;
}

/** `P0001`: la base ya escribió el motivo para la persona; el resto se traduce. */
function lanzarErrorDeAccion(error: { code?: string; message: string }, contexto: string): never {
  if (error.code === 'P0001') throw new Error(error.message);
  lanzarErrorSupabaseRepositorio(error, contexto);
}

@Injectable({ providedIn: 'root' })
export class PagosRepository {
  private readonly supabase = injectSupabase();

  async listarPendientes(): Promise<PendienteRow[]> {
    const { data, error } = await leerTodasLasFilas((desde, hasta) =>
      this.supabase
        .rpc('pago_pendientes')
        .order('origen')
        .order('id_origen')
        .range(desde, hasta)
        .returns<PendienteRow[]>(),
    );
    lanzarSiErrorSupabase(error, 'cargar los pagos pendientes');
    return data;
  }

  /**
   * Liquidaciones vigentes cuya nómina se reabrió y aún no se liquida otra vez. La base las
   * sigue dando por pagar, pero sus montos se están corrigiendo.
   */
  async listarEnCorreccion(): Promise<number[]> {
    const { data, error } = await leerTodasLasFilas((desde, hasta) =>
      this.supabase
        .from('nomina_liquidacion_trabajador')
        .select(
          'id_liquidacion_trabajador, nomina_liquidacion_periodo!inner(activo, nomina_periodo!inner(estado))',
        )
        .eq('nomina_liquidacion_periodo.activo', true)
        .not(
          'nomina_liquidacion_periodo.nomina_periodo.estado',
          'in',
          '(liquidada,cerrada,anulada)',
        )
        .order('id_liquidacion_trabajador')
        .range(desde, hasta)
        .returns<{ id_liquidacion_trabajador: number }[]>(),
    );
    lanzarSiErrorSupabase(error, 'revisar las nóminas reabiertas');
    return data.map((fila) => fila.id_liquidacion_trabajador);
  }

  async listarCuentas(): Promise<CuentaRow[]> {
    const { data, error } = await this.supabase
      .from('pago_cuenta_empresa')
      .select('id_cuenta_empresa, cuenta_final, activa, banco(nombre:nombre_corto)')
      .order('id_cuenta_empresa')
      .returns<CuentaRow[]>();
    lanzarSiErrorSupabase(error, 'cargar las cuentas de la empresa');
    return data ?? [];
  }

  async listarArchivos(): Promise<ArchivoRow[]> {
    const { data, error } = await leerTodasLasFilas((desde, hasta) =>
      this.supabase
        .from('pago_archivo')
        .select('id_archivo, id_cuenta_empresa, fecha_pago, glosa, estado, total, cantidad')
        .order('id_archivo', { ascending: false })
        .range(desde, hasta)
        .returns<ArchivoRow[]>(),
    );
    lanzarSiErrorSupabase(error, 'cargar los archivos de pago');
    return data;
  }

  /** Un elemento por cada pago rechazado, para contarlos por archivo. */
  async listarRechazados(): Promise<{ id_archivo: number }[]> {
    const { data, error } = await leerTodasLasFilas((desde, hasta) =>
      this.supabase
        .from('pago_archivo_detalle')
        .select('id_archivo')
        .eq('resultado', 'rechazado')
        .order('id_detalle')
        .range(desde, hasta),
    );
    lanzarSiErrorSupabase(error, 'cargar los pagos rechazados');
    return data;
  }

  async listarDetalle(idArchivo: number): Promise<DetalleRow[]> {
    const { data, error } = await leerTodasLasFilas((desde, hasta) =>
      this.supabase
        .from('pago_archivo_detalle')
        .select(
          'id_detalle, nombre, concepto, monto, resultado, motivo_rechazo, banco_nombre, tipo_cuenta, cuenta_final',
        )
        .eq('id_archivo', idArchivo)
        .order('id_detalle')
        .range(desde, hasta)
        .returns<DetalleRow[]>(),
    );
    lanzarSiErrorSupabase(error, 'cargar el contenido del archivo');
    return data;
  }

  async listarBancos(): Promise<{ id_banco: number; nombre: string }[]> {
    const { data, error } = await this.supabase
      .from('banco')
      .select('id_banco, nombre:nombre_corto')
      .eq('activo', true)
      .order('nombre_corto');
    lanzarSiErrorSupabase(error, 'cargar los bancos');
    return data ?? [];
  }

  async listarTiposCuenta(): Promise<{ id_tipo_cuenta_bancaria: number; nombre: string }[]> {
    const { data, error } = await this.supabase
      .from('tipo_cuenta_bancaria')
      .select('id_tipo_cuenta_bancaria, nombre')
      .eq('activo', true)
      .order('nombre');
    lanzarSiErrorSupabase(error, 'cargar los tipos de cuenta');
    return data ?? [];
  }

  async guardarCuenta({ idBanco, idTipo, numero }: CuentaNueva): Promise<number> {
    const { data, error } = await this.supabase.rpc('pago_cuenta_guardar', {
      p_id_banco: idBanco,
      p_id_tipo: idTipo,
      p_numero: numero,
    });
    if (error) lanzarErrorDeAccion(error, 'agregar la cuenta');
    return data;
  }

  async crearArchivo(pedido: PedidoArchivo): Promise<number> {
    const { data, error } = await this.supabase.rpc('pago_archivo_crear', {
      p_id_cuenta: pedido.idCuenta,
      p_fecha: pedido.fecha,
      p_glosa: pedido.glosa,
      p_origenes: pedido.origenes,
      p_total_esperado: pedido.total,
    });
    if (error) lanzarErrorDeAccion(error, 'crear el archivo');
    return data;
  }

  async contenido(id: number): Promise<ContenidoRow[]> {
    const { data, error } = await leerTodasLasFilas((desde, hasta) =>
      this.supabase
        .rpc('pago_archivo_contenido', { p_id: id })
        .order('nombre')
        .order('rut')
        .order('monto')
        .range(desde, hasta)
        .returns<ContenidoRow[]>(),
    );
    if (error) lanzarErrorDeAccion(error, 'descargar el archivo');
    return data;
  }

  /** Cuenta de la empresa con el número completo; solo para armar el archivo. */
  async origen(id: number): Promise<{ banco_codigo: string; numero_cuenta: string }> {
    const { data, error } = await this.supabase.rpc('pago_archivo_origen', { p_id: id }).single();
    if (error) lanzarErrorDeAccion(error, 'descargar el archivo');
    return data;
  }

  async registrarResultado(id: number, rechazados: readonly Rechazo[]): Promise<void> {
    const { error } = await this.supabase.rpc('pago_archivo_resultado', {
      p_id: id,
      p_rechazados: rechazados.map((r) => ({ id_detalle: r.idDetalle, motivo: r.motivo })),
    });
    if (error) lanzarErrorDeAccion(error, 'registrar el resultado');
  }

  async anular(id: number): Promise<void> {
    const { error } = await this.supabase.rpc('pago_archivo_anular', { p_id: id });
    if (error) lanzarErrorDeAccion(error, 'anular el archivo');
  }
}
