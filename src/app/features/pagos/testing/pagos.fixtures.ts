/** Datos ficticios para los specs de Pagos. */
import type { ArchivoPago, DatosPagos, DetallePago, PagoPendiente } from '../models/pago.model';

export function pagoFicticio(datos: Partial<PagoPendiente> = {}): PagoPendiente {
  return {
    id: 'liquidacion-1',
    origen: 'liquidacion',
    idOrigen: 1,
    idPersona: 7,
    nombre: 'Ana Prueba Rojas',
    rut: '11.111.111-1',
    concepto: 'Sueldo de diciembre 2026',
    periodo: '2026-12',
    banco: 'Banco de Prueba',
    tipoCuenta: 'Cuenta corriente',
    cuentaFinal: '4410',
    monto: 850_000,
    estado: 'listo',
    motivoRechazo: null,
    anticipo: 0,
    ...datos,
  };
}

export function archivoFicticio(datos: Partial<ArchivoPago> = {}): ArchivoPago {
  return {
    id: 3,
    fecha: '2020-01-02',
    glosa: 'Sueldos noviembre',
    estado: 'generado',
    total: 850_000,
    cantidad: 1,
    rechazados: 0,
    cuenta: 'Banco de Prueba, terminada en 7782',
    ...datos,
  };
}

export function detalleFicticio(datos: Partial<DetallePago> = {}): DetallePago {
  return {
    id: 11,
    nombre: 'Ana Prueba Rojas',
    concepto: 'Sueldo de noviembre 2026',
    monto: 850_000,
    resultado: 'pendiente',
    motivoRechazo: null,
    destino: 'Banco de Prueba, Cuenta corriente, terminada en 4410',
    ...datos,
  };
}

export function datosFicticios(datos: Partial<DatosPagos> = {}): DatosPagos {
  return {
    pendientes: [pagoFicticio()],
    archivos: [],
    cuentas: [{ id: 5, nombre: 'Banco de Prueba, terminada en 7782' }],
    ...datos,
  };
}
