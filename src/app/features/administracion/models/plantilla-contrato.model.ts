/** Mismos valores que el CHECK de `contrato_plantilla.tipo` (CON-01). */
export type TipoPlantilla = 'INDEFINIDO' | 'PLAZO_FIJO' | 'OBRA_SERVICIO';

/**
 * `opcional` se elige en cada contrato; `variable` va solo con sueldo variable; `dato`, solo si
 * existe el dato que pide (haberes, beneficios, zona…); `jornada`, solo si tiene límite de jornada.
 */
export type CuandoClausula = 'siempre' | 'opcional' | 'variable' | 'dato' | 'jornada';

// `type` y no `interface`: así se puede enviar como `Json`.
export type Clausula = {
  clave: string;
  titulo: string;
  texto: string;
  cuando: CuandoClausula;
};

/** Un dato que la plantilla debe pedir, y en qué cláusula. */
export interface MarcaExigida {
  marca: string;
  cuando: CuandoClausula;
}

export interface PlantillaContrato {
  tipo: TipoPlantilla;
  /** 0: texto de partida del sistema, que la empresa todavía no cambia ni revisa. */
  version: number;
  /** `aaaa-mm-dd` */
  revisadaEl: string | null;
  revisadaPor: string | null;
  clausulas: readonly Clausula[];
  /** Datos que el texto puede pedir entre corchetes. */
  marcas: readonly string[];
  /** Los que pide la ley: sin ellos no se guarda. */
  exigidas: readonly MarcaExigida[];
}

export interface PlantillasEmpresa {
  /** Sin revisión, el contrato no se emite. */
  exigirRevision: boolean;
  plantillas: readonly PlantillaContrato[];
}
