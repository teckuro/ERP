import { inject, Injectable } from '@angular/core';

import { formatRut } from '../../../shared/dominio/rut';
import { descargarXlsx } from '../../../shared/dominio/xlsx';
import { PagosRepository } from '../data-access/pagos.repository';
import type {
  ArchivoPago,
  CatalogosCuenta,
  CuentaNueva,
  DatosPagos,
  DetallePago,
  EstadoArchivo,
  EstadoPago,
  OrigenPago,
  PedidoArchivo,
  Rechazo,
  ResultadoPago,
} from '../models/pago.model';
import {
  filasArchivo,
  formatoDe,
  nombreArchivo,
  type FormatoArchivo,
} from '../presenters/archivo-banco.presenter';
import { textoCuenta } from '../presenters/pagos-vista.presenter';

@Injectable({ providedIn: 'root' })
export class PagosService {
  private readonly repository = inject(PagosRepository);

  async cargar(): Promise<DatosPagos> {
    const [pendientes, archivos, cuentas, rechazados, idsEnCorreccion] = await Promise.all([
      this.repository.listarPendientes(),
      this.repository.listarArchivos(),
      this.repository.listarCuentas(),
      this.repository.listarRechazados(),
      this.repository.listarEnCorreccion(),
    ]);
    const enCorreccion = new Set(idsEnCorreccion);
    const nombres = new Map(
      cuentas.map((c) => [
        c.id_cuenta_empresa,
        `${c.banco?.nombre ?? 'Banco'}, terminada en ${c.cuenta_final}`,
      ]),
    );
    return {
      pendientes: pendientes.map((p) => ({
        id: `${p.origen}-${p.id_origen}`,
        origen: p.origen as OrigenPago,
        idOrigen: p.id_origen,
        idPersona: p.id_persona,
        nombre: p.nombre,
        rut: formatRut(p.rut, p.dv),
        concepto: p.concepto,
        periodo: p.periodo,
        banco: p.banco,
        tipoCuenta: p.tipo_cuenta,
        cuentaFinal: p.cuenta_final,
        monto: Number(p.monto),
        estado:
          p.origen === 'liquidacion' && enCorreccion.has(p.id_origen)
            ? 'en_correccion'
            : (p.estado as EstadoPago),
        motivoRechazo: p.motivo_rechazo,
        anticipo: Number(p.anticipo ?? 0),
      })),
      archivos: archivos.map((a) => ({
        id: a.id_archivo,
        fecha: a.fecha_pago,
        glosa: a.glosa,
        estado: a.estado as EstadoArchivo,
        total: Number(a.total),
        cantidad: a.cantidad,
        rechazados: rechazados.filter((r) => r.id_archivo === a.id_archivo).length,
        cuenta: nombres.get(a.id_cuenta_empresa) ?? 'Sin dato',
      })),
      cuentas: cuentas
        .filter((c) => c.activa)
        .map((c) => ({ id: c.id_cuenta_empresa, nombre: nombres.get(c.id_cuenta_empresa)! })),
    };
  }

  async detalle(idArchivo: number): Promise<DetallePago[]> {
    return (await this.repository.listarDetalle(idArchivo)).map((d) => ({
      id: d.id_detalle,
      nombre: d.nombre,
      concepto: d.concepto,
      monto: Number(d.monto),
      resultado: d.resultado as ResultadoPago,
      motivoRechazo: d.motivo_rechazo,
      destino: [d.banco_nombre, textoCuenta(d.tipo_cuenta, d.cuenta_final)]
        .filter(Boolean)
        .join(', '),
    }));
  }

  async catalogos(): Promise<CatalogosCuenta> {
    const [bancos, tipos] = await Promise.all([
      this.repository.listarBancos(),
      this.repository.listarTiposCuenta(),
    ]);
    return {
      bancos: bancos.map((b) => ({ id: b.id_banco, nombre: b.nombre })),
      tipos: tipos.map((t) => ({ id: t.id_tipo_cuenta_bancaria, nombre: t.nombre })),
    };
  }

  guardarCuenta(cuenta: CuentaNueva): Promise<number> {
    return this.repository.guardarCuenta(cuenta);
  }

  crearArchivo(pedido: PedidoArchivo): Promise<number> {
    return this.repository.crearArchivo(pedido);
  }

  /** Sin formato, el del banco desde donde se paga. */
  async descargar(
    { id, fecha }: Pick<ArchivoPago, 'id' | 'fecha'>,
    formato?: FormatoArchivo,
  ): Promise<void> {
    const cuenta = await this.repository.origen(id);
    const origen = { bancoCodigo: cuenta.banco_codigo, numeroCuenta: cuenta.numero_cuenta };
    const pagos = (await this.repository.contenido(id)).map((f) => ({
      rut: f.rut,
      dv: f.dv,
      nombre: f.nombre,
      bancoCodigo: f.banco_codigo ?? '',
      banco: f.banco_nombre ?? '',
      tipoCuenta: f.tipo_cuenta ?? '',
      numeroCuenta: f.numero_cuenta,
      monto: Number(f.monto),
      glosa: f.glosa,
      correo: f.email ?? '',
    }));
    if (!pagos.length) throw new Error('El archivo no tiene pagos. Actualice la lista.');
    descargarXlsx(
      nombreArchivo(fecha, id),
      filasArchivo(formato ?? formatoDe(origen), pagos, origen),
    );
  }

  registrarResultado(id: number, rechazados: readonly Rechazo[]): Promise<void> {
    return this.repository.registrarResultado(id, rechazados);
  }

  anular(id: number): Promise<void> {
    return this.repository.anular(id);
  }
}
