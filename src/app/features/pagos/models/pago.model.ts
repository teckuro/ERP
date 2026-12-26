export type OrigenPago = 'liquidacion' | 'finiquito';
/** `en_correccion` no viene de la base: su nómina se reabrió y el monto puede cambiar. */
export type EstadoPago = 'en_correccion' | 'por_autorizar' | 'sin_cuenta' | 'rechazado' | 'listo';
export type EstadoArchivo = 'generado' | 'conciliado' | 'anulado';
export type ResultadoPago = 'pendiente' | 'pagado' | 'rechazado' | 'anulado';

export interface PagoPendiente {
  /** `origen-idOrigen`: una liquidación y un finiquito pueden repetir número. */
  id: string;
  origen: OrigenPago;
  idOrigen: number;
  idPersona: number;
  nombre: string;
  rut: string;
  concepto: string;
  /** Mes del sueldo o del término del contrato (`YYYY-MM`). */
  periodo: string;
  banco: string | null;
  tipoCuenta: string | null;
  cuentaFinal: string | null;
  monto: number;
  estado: EstadoPago;
  motivoRechazo: string | null;
  /** Anticipos del mismo mes; 0 si no hay. */
  anticipo: number;
}

export interface ArchivoPago {
  id: number;
  fecha: string;
  glosa: string;
  estado: EstadoArchivo;
  total: number;
  cantidad: number;
  rechazados: number;
  cuenta: string;
}

export interface DetallePago {
  id: number;
  nombre: string;
  concepto: string;
  monto: number;
  resultado: ResultadoPago;
  motivoRechazo: string | null;
  destino: string;
}

export interface CuentaEmpresa {
  id: number;
  nombre: string;
}

export interface DatosPagos {
  pendientes: PagoPendiente[];
  archivos: ArchivoPago[];
  cuentas: CuentaEmpresa[];
}

export interface Opcion {
  id: number;
  nombre: string;
}

export interface CatalogosCuenta {
  bancos: Opcion[];
  tipos: Opcion[];
}

export interface CuentaNueva {
  idBanco: number;
  idTipo: number;
  numero: string;
}

export interface PedidoArchivo {
  idCuenta: number;
  fecha: string;
  glosa: string;
  origenes: { origen: OrigenPago; id: number }[];
  total: number;
}

export interface Rechazo {
  idDetalle: number;
  motivo: string;
}

/** Cuenta de la empresa desde donde se paga. */
export interface CuentaOrigen {
  bancoCodigo: string;
  numeroCuenta: string;
}

/** Una fila del contenido del archivo, con los datos completos para el banco. */
export interface PagoDeArchivo {
  rut: string;
  dv: string;
  nombre: string;
  bancoCodigo: string;
  banco: string;
  tipoCuenta: string;
  numeroCuenta: string;
  monto: number;
  glosa: string;
  correo: string;
}
