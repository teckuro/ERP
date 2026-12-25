import type { ShellAviso } from '../../../layout/shell-page-context.service';
import type { EstadoTono } from '../../../shared/components/ui/data-grid';
import { formatearFecha } from '../../../shared/dominio/fecha';
import { sumarDias } from '../../../shared/dominio/feriados';
import { formatearClp } from '../../../shared/dominio/moneda';
import { formatearPeriodo } from '../../../shared/dominio/periodo';
import type {
  ArchivoPago,
  DetallePago,
  EstadoArchivo,
  EstadoPago,
  PagoPendiente,
} from '../models/pago.model';

export const DIAS_MAXIMOS_PAGO = 60;
export const LARGO_GLOSA = 40;

export const MOTIVOS_RECHAZO = [
  'Cuenta inexistente',
  'RUT no coincide con la cuenta',
  'Cuenta bloqueada',
  'Otro motivo del banco',
] as const;

export const ESTADOS_PAGO: Readonly<
  Record<EstadoPago, { texto: string; tono: EstadoTono; orden: number }>
> = {
  por_autorizar: { texto: 'Falta autorizar', tono: 'pendiente', orden: 0 },
  rechazado: { texto: 'Rechazado por el banco', tono: 'pendiente', orden: 1 },
  sin_cuenta: { texto: 'Sin cuenta bancaria', tono: 'pendiente', orden: 2 },
  listo: { texto: 'Listo para enviar', tono: 'curso', orden: 3 },
};

export const ESTADOS_ARCHIVO: Readonly<
  Record<EstadoArchivo, { texto: string; tono: EstadoTono; orden: number }>
> = {
  generado: { texto: 'Falta resultado', tono: 'pendiente', orden: 0 },
  conciliado: { texto: 'Conciliado', tono: 'listo', orden: 1 },
  anulado: { texto: 'Anulado', tono: 'curso', orden: 2 },
};

export interface FilaPago extends PagoPendiente {
  cuentaTexto: string;
  estadoTexto: string;
  tono: EstadoTono;
  ordenEstado: number;
}

export interface FilaArchivo extends ArchivoPago {
  estadoTexto: string;
  tono: EstadoTono;
  ordenEstado: number;
}

export const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

export const totalDe = (filas: readonly { monto: number }[]) =>
  filas.reduce((suma, fila) => suma + fila.monto, 0);

export function textoCuenta(tipo: string | null, final: string | null): string {
  if (!final) return '—';
  // «Cuenta RUT» conserva la sigla; «Cuenta Corriente» pasa a «Cuenta corriente».
  const nombre = (tipo ?? 'Cuenta').replace(/ ([A-ZÁÉÍÓÚ])(?=[a-záéíóú])/g, (t) => t.toLowerCase());
  return `${nombre} …${final}`;
}

export function filasPago(pendientes: readonly PagoPendiente[]): FilaPago[] {
  return pendientes
    .map((pago) => ({
      ...pago,
      cuentaTexto: textoCuenta(pago.tipoCuenta, pago.cuentaFinal),
      estadoTexto: ESTADOS_PAGO[pago.estado].texto,
      tono: ESTADOS_PAGO[pago.estado].tono,
      ordenEstado: ESTADOS_PAGO[pago.estado].orden,
    }))
    .sort((a, b) => a.ordenEstado - b.ordenEstado || a.nombre.localeCompare(b.nombre, 'es'));
}

export interface PagosDeOtroMes {
  periodo: string;
  texto: string;
  cantidad: number;
}

/** Lo que queda por pagar fuera del mes que se ve, del más antiguo al más nuevo. */
export function pagosDeOtrosMeses(
  pendientes: readonly PagoPendiente[],
  periodo: string,
): PagosDeOtroMes[] {
  const meses = new Map<string, PagoPendiente[]>();
  for (const pago of pendientes) {
    if (pago.periodo === periodo) continue;
    meses.set(pago.periodo, [...(meses.get(pago.periodo) ?? []), pago]);
  }
  return [...meses]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([mes, pagos]) => ({
      periodo: mes,
      texto: `${formatearPeriodo(mes)}: ${plural(pagos.length, 'pago', 'pagos')}, ${formatearClp(totalDe(pagos))}`,
      cantidad: pagos.length,
    }));
}

export function filasArchivoPago(archivos: readonly ArchivoPago[]): FilaArchivo[] {
  return archivos.map((archivo) => ({
    ...archivo,
    estadoTexto: ESTADOS_ARCHIVO[archivo.estado].texto,
    tono: ESTADOS_ARCHIVO[archivo.estado].tono,
    ordenEstado: ESTADOS_ARCHIVO[archivo.estado].orden,
  }));
}

/** Un finiquito solo se envía si el perfil también puede modificar Empleados. */
export function sePuedeEnviar(pago: PagoPendiente, puedeFiniquitos: boolean): boolean {
  return (
    (pago.estado === 'listo' || pago.estado === 'rechazado') &&
    (puedeFiniquitos || pago.origen !== 'finiquito')
  );
}

export function glosaSugerida(pagos: readonly PagoPendiente[]): string {
  if (pagos.length && pagos.every((p) => p.origen === 'finiquito')) return 'Finiquitos';
  const meses = new Set(pagos.map((p) => /^Sueldo de (\p{L}+)/u.exec(p.concepto)?.[1] ?? ''));
  const [mes] = meses;
  return meses.size === 1 && mes ? `Sueldos ${mes}` : 'Pagos';
}

export function porBanco(
  pagos: readonly PagoPendiente[],
): { banco: string; cantidad: number; total: number }[] {
  const bancos = new Map<string, PagoPendiente[]>();
  for (const pago of pagos) {
    const banco = pago.banco ?? 'Sin dato';
    bancos.set(banco, [...(bancos.get(banco) ?? []), pago]);
  }
  return [...bancos]
    .sort(([a], [b]) => a.localeCompare(b, 'es'))
    .map(([banco, lista]) => ({ banco, cantidad: lista.length, total: totalDe(lista) }));
}

export interface ErroresArchivo {
  cuenta?: string;
  fecha?: string;
  glosa?: string;
}

export function validarArchivo(
  datos: { idCuenta: number | null; fecha: string; glosa: string },
  hoy: string,
): ErroresArchivo {
  const errores: ErroresArchivo = {};
  const maximo = sumarDias(hoy, DIAS_MAXIMOS_PAGO);
  if (datos.idCuenta === null) errores.cuenta = 'Elija la cuenta.';
  if (!datos.fecha || datos.fecha < hoy || datos.fecha > maximo) {
    errores.fecha = `Debe estar entre hoy y el ${formatearFecha(maximo)}.`;
  }
  const glosa = datos.glosa.trim();
  if (!glosa) errores.glosa = 'Escriba el texto.';
  else if (glosa.length > LARGO_GLOSA) errores.glosa = `Máximo ${LARGO_GLOSA} caracteres.`;
  return errores;
}

export const numeroCuentaValido = (numero: string) => /^[0-9-]{1,30}$/.test(numero);

/** El banco informa el resultado desde la fecha de pago. */
export function esperaResultado(fecha: string, hoy: string): string {
  return fecha > hoy ? `Podrá registrarlo desde el ${formatearFecha(fecha)}.` : '';
}

export function notaDetalle(detalle: DetallePago): string {
  return detalle.resultado === 'rechazado'
    ? `Rechazado: ${(detalle.motivoRechazo ?? 'sin motivo').toLocaleLowerCase('es')}`
    : detalle.destino;
}

const PASOS = ['Elegir pagos', 'Subir al banco', 'Registrar resultado'];

export interface AvisoPagos {
  aviso: ShellAviso;
  archivo: ArchivoPago | null;
  listos: PagoPendiente[];
}

export function avisoPagos(
  pendientes: readonly PagoPendiente[],
  archivos: readonly ArchivoPago[],
  puedeFiniquitos: boolean,
  deOtrosMeses = 0,
): AvisoPagos {
  const archivo = archivos.find((a) => a.estado === 'generado') ?? null;
  const listos = pendientes.filter((p) => sePuedeEnviar(p, puedeFiniquitos));
  const trabados = pendientes.length - listos.length;
  const actual = archivo ? 1 : listos.length ? 0 : 3;
  let titulo = 'No hay pagos pendientes este mes';
  if (archivo) titulo = `Falta el resultado del banco para «${archivo.glosa}»`;
  else if (listos.length) titulo = `${formatearClp(totalDe(listos))} listos para enviar al banco`;
  else if (pendientes.length) titulo = 'Hay pagos por destrabar';
  let detalle = pendientes.length ? 'Todos listos para enviar' : 'Sin pagos bloqueados';
  if (trabados) detalle = plural(trabados, 'pago no se puede enviar', 'pagos no se pueden enviar');
  else if (!pendientes.length && deOtrosMeses) {
    detalle = plural(deOtrosMeses, 'pago pendiente', 'pagos pendientes') + ' de otros meses';
  }
  return {
    archivo,
    listos,
    aviso: {
      contexto: 'Pagos por banco',
      titulo,
      detalle,
      pasos: PASOS.map((label, i) => ({
        label,
        estado: i < actual ? 'listo' : i === actual ? 'actual' : 'pendiente',
      })),
    },
  };
}
