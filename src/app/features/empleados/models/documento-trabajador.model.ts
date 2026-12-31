/** Mismos valores que el CHECK de `documento_trabajador.tipo` (DOC-01). */
export const TIPOS_DOCUMENTO = {
  contrato: 'Contrato de trabajo',
  anexo: 'Anexo de contrato',
  finiquito: 'Finiquito',
  identidad: 'Cédula, pasaporte o visa',
  prevision: 'Certificado de AFP o salud',
  estudios: 'Título o certificado de estudios',
  entrega: 'Reglamento o elementos entregados',
  amonestacion: 'Carta de amonestación',
  salud: 'Licencia o certificado médico',
  otro: 'Otro documento',
} as const;

export type TipoDocumento = keyof typeof TIPOS_DOCUMENTO;

/** Los guarda cualquier plan: son papeles que la ley pide conservar (PLAN-01). */
export const DOCUMENTOS_FIRMADOS: readonly TipoDocumento[] = ['contrato', 'anexo', 'finiquito'];

/** Cómo se ordena la lista de la ficha. Cada tipo va en un solo grupo. */
export const GRUPOS_DOCUMENTO: readonly { titulo: string; tipos: readonly TipoDocumento[] }[] = [
  { titulo: 'Contrato', tipos: ['contrato', 'anexo', 'finiquito'] },
  { titulo: 'Identidad, previsión y estudios', tipos: ['identidad', 'prevision', 'estudios'] },
  { titulo: 'Entregas y cartas', tipos: ['entrega', 'amonestacion'] },
  { titulo: 'Salud', tipos: ['salud'] },
  { titulo: 'Otros', tipos: ['otro'] },
];

/** Formatos que acepta el bucket, con la extensión que se guarda. */
export const FORMATOS_DOCUMENTO = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
} as const;

export type FormatoDocumento = keyof typeof FORMATOS_DOCUMENTO;

export interface DocumentoTrabajador {
  id: number;
  tipo: TipoDocumento;
  detalle: string;
  /** `aaaa-mm-dd` o `null` si no vence. */
  venceEl: string | null;
  ruta: string;
  formato: FormatoDocumento;
  bytes: number;
  creadoEn: string;
  creadoPor: string;
}

/** Un archivo agregado o eliminado, tal como quedó en el historial de la ficha. */
export interface CambioDocumento {
  id: number;
  eliminado: boolean;
  /** `{ tipo, detalle? }`; los de salud no traen detalle. */
  datos: unknown;
  fecha: string | null;
  usuario: string;
}

/** Lo que escribe la persona al agregar un documento. */
export interface NuevoDocumento {
  archivo: File;
  tipo: TipoDocumento;
  detalle: string;
  venceEl: string | null;
}
