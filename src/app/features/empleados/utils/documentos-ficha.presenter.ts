import { formatearFecha } from '../../../shared/dominio/fecha';
import {
  FORMATOS_DOCUMENTO,
  TIPOS_DOCUMENTO,
  type DocumentoTrabajador,
  type TipoDocumento,
} from '../models/documento-trabajador.model';

export interface FilaDocumento {
  id: number;
  titulo: string;
  detalle: string;
  datos: string;
  vence: { texto: string; vencido: boolean } | null;
  documento: DocumentoTrabajador;
}

export function filasDocumentos(
  documentos: readonly DocumentoTrabajador[],
  hoy: string,
): FilaDocumento[] {
  return documentos.map((documento) => {
    const { id, tipo, detalle, venceEl, formato, bytes, creadoEn, creadoPor } = documento;
    const vencido = venceEl !== null && venceEl < hoy;
    return {
      id,
      titulo: TIPOS_DOCUMENTO[tipo],
      detalle,
      datos: [
        `${FORMATOS_DOCUMENTO[formato].toUpperCase()} de ${tamanoTexto(bytes)}`,
        `agregado el ${formatearFecha(creadoEn)}${creadoPor ? ` por ${creadoPor}` : ''}`,
      ].join(', '),
      vence: venceEl
        ? { texto: `${vencido ? 'Venció' : 'Vence'} el ${formatearFecha(venceEl)}`, vencido }
        : null,
      documento,
    };
  });
}

export function tamanoTexto(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return mb >= 0.95
    ? `${mb.toLocaleString('es-CL', { maximumFractionDigits: 1 })} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** Los de salud solo se ofrecen a quien puede ver Licencias; la base exige lo mismo. */
export function opcionesTipoDocumento(conSalud: boolean): { id: TipoDocumento; label: string }[] {
  return (Object.entries(TIPOS_DOCUMENTO) as [TipoDocumento, string][])
    .filter(([id]) => id !== 'salud' || conSalud)
    .map(([id, label]) => ({ id, label }));
}

/** «Anexo de contrato: Aumento de marzo», desde lo que DOC-01 deja en el historial de la ficha. */
export function detalleHistorialDocumento(datos: unknown): string {
  const { tipo, detalle } = (datos ?? {}) as { tipo?: string; detalle?: string };
  const nombre = TIPOS_DOCUMENTO[tipo as TipoDocumento] ?? TIPOS_DOCUMENTO.otro;
  return detalle ? `${nombre}: ${detalle}` : nombre;
}
