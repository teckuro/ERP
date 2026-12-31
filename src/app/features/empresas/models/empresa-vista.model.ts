import type { EmpresaFormPayload, EmpresaListadoFila } from './empresa.model';

export type PestanaEmpresa = 'datos' | 'contacto' | 'mutual';

export interface EmpresaVista extends EmpresaListadoFila {
  mutualNombre: string;
  ausencias: string;
  planNombre: string;
  /** `null`: no se pudo contar. */
  trabajadores: number | null;
  completa: 'si' | 'no';
  datosTexto: string;
  busqueda: string;
}

/** Lo que se escribe en la ficha: el RUT y la tasa, tal como se digitan. */
export interface FormularioEmpresa extends EmpresaFormPayload {
  rutRepresentante: string;
  tasa: string;
}

export type ErroresEmpresa = Partial<Record<keyof FormularioEmpresa, string>>;
