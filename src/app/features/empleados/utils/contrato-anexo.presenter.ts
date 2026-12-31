import { formatearFecha } from '../../../shared/dominio/fecha';
import { sumarDiasHabiles } from '../../../shared/dominio/feriados';
import { sinCortar } from '../../../shared/dominio/texto-contrato';
import type { AnexoEmitido, CambioAnexo, TemaAnexo } from '../models/contrato-anexo.model';
import type { EstadoContrato, FilaContrato, PapelEnPasos } from './contrato-documento.presenter';

/** En el orden en que salen en el anexo. */
export const TEMAS_ANEXO: readonly { id: TemaAnexo; texto: string }[] = [
  { id: 'cargo', texto: 'Cargo o funciones' },
  { id: 'lugar', texto: 'Lugar de trabajo' },
  { id: 'jornada', texto: 'Jornada' },
  { id: 'sueldo', texto: 'Sueldo base' },
  { id: 'haberes', texto: 'Bonos y otros haberes fijos' },
  { id: 'variable', texto: 'Remuneración variable' },
  { id: 'pago', texto: 'Día o forma de pago' },
  { id: 'plazo', texto: 'Duración del contrato' },
  { id: 'otro', texto: 'Otros acuerdos' },
];

const fechaEntera = (iso: string): string => sinCortar(formatearFecha(iso));

/** La Dirección del Trabajo pide registrar el anexo en 15 días hábiles desde que se firma. */
export const registrarAnexoHasta = (fecha: string): string => sumarDiasHabiles(fecha, 15);

export function estadoAnexo(
  { rutaFirmado, registradoEl, fecha, rige }: AnexoEmitido,
  hoy: string,
): EstadoContrato {
  if (rutaFirmado && registradoEl) return { texto: 'Firmado y registrado', tono: 'listo' };
  if (!rutaFirmado) {
    return rige < hoy
      ? { texto: `Por firmar, y ya rige desde el ${fechaEntera(rige)}`, tono: 'critico' }
      : { texto: `Por firmar, rige desde el ${fechaEntera(rige)}`, tono: 'pendiente' };
  }
  const plazo = registrarAnexoHasta(fecha);
  return plazo < hoy
    ? {
        texto: `Firmado, por registrar, el plazo venció el ${fechaEntera(plazo)}`,
        tono: 'critico',
      }
    : { texto: `Firmado, por registrar, a más tardar el ${fechaEntera(plazo)}`, tono: 'pendiente' };
}

export const nombresTemas = (temas: readonly TemaAnexo[]): string =>
  TEMAS_ANEXO.filter(({ id }) => temas.includes(id))
    .map(({ texto }, i) => (i ? texto.toLowerCase() : texto))
    .join(', ');

export function detalleAnexo({ temas, emitidoEl, emitidoPor }: AnexoEmitido): string {
  const quien = emitidoPor ? ` por ${emitidoPor}` : '';
  return `${nombresTemas(temas)}, emitido el ${fechaEntera(emitidoEl)}${quien}`;
}

/** Sin `id`, para crear uno. */
export const enlaceAnexo = (
  idPersona: number,
  idContrato: number,
  id?: number,
): (string | number)[] => [
  '/empleados',
  idPersona,
  'contrato',
  idContrato,
  'anexo',
  ...(id ? [id] : []),
];

export function filasAnexo(anexos: readonly AnexoEmitido[], hoy: string): FilaContrato[] {
  return anexos.map((anexo) => ({
    id: anexo.id,
    titulo: `Anexo N° ${anexo.numero}`,
    detalle: detalleAnexo(anexo),
    estado: estadoAnexo(anexo, hoy),
    firmado: anexo.rutaFirmado !== null,
    enlace: enlaceAnexo(anexo.idPersona, anexo.idContrato, anexo.id),
  }));
}

export const pasosDelAnexo = (anexo: AnexoEmitido, hoy: string): PapelEnPasos => ({
  papel: 'anexo',
  titulo: `Anexo N° ${anexo.numero}`,
  estado: estadoAnexo(anexo, hoy),
  detalle: detalleAnexo(anexo),
  firmado: anexo.rutaFirmado !== null,
  firmarHasta: null,
  registrarHasta: registrarAnexoHasta(anexo.fecha),
  registradoEl: anexo.registradoEl,
});

/** «Antes $900.000, ahora $950.000», para los datos que vienen de la ficha. */
export function textoCambio(
  cambios: readonly CambioAnexo[],
  tema: TemaAnexo,
): { antes: string; ahora: string } | null {
  const cambio = cambios.find((otro) => otro.tema === tema);
  if (!cambio?.ahora) return null;
  return { antes: cambio.antes ?? '', ahora: cambio.ahora };
}

/** «Anexo N° 2», desde lo que CON-03 deja en el historial de la ficha. */
export function detalleHistorialAnexo(datos: unknown): string {
  const { numero } = (datos ?? {}) as { numero?: number };
  return numero ? `Anexo N° ${numero}` : 'Anexo de contrato';
}
