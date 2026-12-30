import type { DocumentoTrabajador } from '../models/documento-trabajador.model';

/** Documento ficticio. */
export function documentoDePrueba(over: Partial<DocumentoTrabajador> = {}): DocumentoTrabajador {
  return {
    id: 5,
    tipo: 'contrato',
    detalle: 'Indefinido',
    venceEl: null,
    ruta: '1/7/00000000-0000-4000-8000-000000000001.pdf',
    formato: 'application/pdf',
    bytes: 200 * 1024,
    creadoEn: '2027-01-04T15:00:00Z',
    creadoPor: 'Rosa Soto',
    ...over,
  };
}
