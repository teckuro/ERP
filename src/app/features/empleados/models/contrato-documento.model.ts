/** Mismos valores que el CHECK de `contrato_documento.tipo` (CON-01). */
export type TipoContratoDocumento = 'INDEFINIDO' | 'PLAZO_FIJO' | 'OBRA_SERVICIO';

/** Lo que se escribe al crear el contrato. */
export type CampoContrato =
  | 'funciones'
  | 'lugar'
  | 'obra'
  | 'variable'
  | 'horario'
  | 'colacion'
  | 'diaPago'
  | 'formaPago'
  | 'zona'
  | 'procedencia'
  | 'beneficios'
  | 'documentos'
  | 'fecha'
  // Solo en un anexo.
  | 'temas'
  | 'otro'
  | 'rige'
  | 'contratoFecha';

/** Los tipos que viajan a la base son `type`: una `interface` no se puede enviar como `Json`. */
export type TramoHorario = {
  /** 1 = lunes. */
  dias: number[];
  /** `HH:MM`, o `''` si falta. */
  entra: string;
  sale: string;
};

export type DatosContrato = {
  funciones: string;
  lugar: string;
  obra: string;
  variable: string;
  turnos: boolean;
  horarios: TramoHorario[];
  colacion: number;
  diaPago: string;
  formaPago: string;
  /** Los tres que siguen, vacíos si no corresponden: su cláusula no se imprime. */
  zona: string;
  procedencia: string;
  beneficios: string;
  /** Qué se entrega al firmar: `reglamento`, `protocolo` o `aparte`. */
  documentos: string;
  /** `aaaa-mm-dd`: la que lleva el texto. */
  fecha: string;
  opcionales: string[];
};

/** Un trozo del texto. Con `m` es un dato: `t` nulo si falta, `campo` si se escribe aquí. */
export interface ParteContrato {
  t: string | null;
  m?: string;
  campo?: CampoContrato;
}

export interface ClausulaContrato {
  titulo: string;
  partes: ParteContrato[];
}

/** El contrato ya redactado, tal como se imprime. */
export interface HojaContrato {
  titulo: string;
  encabezado: ParteContrato[];
  clausulas: ClausulaContrato[];
  /** En cada una, quién firma va primero. */
  firmas: string[][];
}

/** Lo que impide emitir y dónde se corrige. */
export interface FaltaContrato {
  campo: string;
  en: 'datos' | 'ficha' | 'empresa' | 'plantilla';
  texto: string;
}

/** Vista previa que arma la base con la ficha y lo escrito. */
export interface VistaContrato {
  idPersona: number;
  nombre: string;
  tipo: TipoContratoDocumento;
  /** `aaaa-mm-dd` */
  inicio: string;
  firmarHasta: string;
  /** Horas semanales que suma el horario, ya con coma decimal. */
  horas: string | null;
  /** Sin límite de jornada (art. 22, inciso segundo): no se pide horario. */
  sinHorario: boolean;
  conVariable: boolean;
  /** N° del contrato del mismo cargo del que salen las funciones y el horario propuestos. */
  copiadoDe?: number | null;
  opcionales: { clave: string; titulo: string }[];
  faltan: FaltaContrato[];
  avisos: string[];
  datos: DatosContrato;
  documento: HojaContrato;
}

/** Un contrato emitido que no está anulado. */
export interface ContratoEmitido {
  id: number;
  numero: number;
  idContrato: number;
  idPersona: number;
  tipo: TipoContratoDocumento;
  emitidoEl: string;
  /** Fecha del contrato: desde ella corre el plazo para registrarlo. */
  fecha: string;
  firmarHasta: string;
  emitidoPor: string;
  /** Archivo de la copia firmada, o `null` si falta. */
  rutaFirmado: string | null;
  /** Tuvo copia firmada, aunque después se eliminara: anularlo pide un motivo. */
  seFirmo: boolean;
  /** Cuándo se marcó como registrado en la Dirección del Trabajo. */
  registradoEl: string | null;
}
