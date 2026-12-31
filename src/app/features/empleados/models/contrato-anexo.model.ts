import type { DatosContrato, VistaContrato } from './contrato-documento.model';

/** Mismos valores que `contrato_anexo_temas()` (CON-03). */
export type TemaAnexo =
  'cargo' | 'lugar' | 'jornada' | 'sueldo' | 'haberes' | 'variable' | 'pago' | 'plazo' | 'otro';

/** Lo del contrato que cambia, y lo propio del anexo. */
export type DatosAnexo = DatosContrato & {
  temas: TemaAnexo[];
  otro: string;
  /** `aaaa-mm-dd`: desde cuándo rige el cambio. */
  rige: string;
  /** Se escribe solo si el contrato se firmó fuera del sistema. */
  contratoFecha: string;
};

/** Qué decía lo firmado y qué dice hoy la ficha. `null`: no se sabe o no hay. */
export interface CambioAnexo {
  tema: TemaAnexo;
  antes: string | null;
  ahora: string | null;
}

/** Vista previa que arma la base con lo pactado, la ficha y lo escrito. */
export interface VistaAnexo extends Pick<
  VistaContrato,
  | 'idPersona'
  | 'nombre'
  | 'horas'
  | 'sinHorario'
  | 'conVariable'
  | 'faltan'
  | 'avisos'
  | 'documento'
> {
  /** N° del contrato emitido aquí, o `null` si se firmó fuera del sistema. */
  contrato: number | null;
  cambios: CambioAnexo[];
  datos: DatosAnexo;
}

/** Un anexo emitido que no está anulado. */
export interface AnexoEmitido {
  id: number;
  numero: number;
  idContrato: number;
  idPersona: number;
  temas: TemaAnexo[];
  emitidoEl: string;
  /** Fecha del anexo: desde ella corre el plazo para registrarlo. */
  fecha: string;
  rige: string;
  emitidoPor: string;
  /** Archivo de la copia firmada, o `null` si falta. */
  rutaFirmado: string | null;
  /** Tuvo copia firmada, aunque después se eliminara: anularlo pide un motivo. */
  seFirmo: boolean;
  registradoEl: string | null;
}
