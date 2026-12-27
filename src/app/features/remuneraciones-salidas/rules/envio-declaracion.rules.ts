/** Envío de una declaración, hecho por la persona en el portal de Previred o en Mi DT. */
export interface EnvioDeclaracion {
  folio: string;
  /** `aaaa-mm-dd` */
  fecha: string;
}

export type ErroresEnvio = Partial<Record<keyof EnvioDeclaracion, string>>;

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const FOLIO = /^[A-Za-z0-9-]{1,40}$/;

/** Cada registro de exportación guarda aparte sus datos libres; ahí va el envío. */
export function leerEnvio(metadata: unknown): EnvioDeclaracion | null {
  const envio = (metadata as { envio?: Partial<EnvioDeclaracion> } | null)?.envio;
  if (typeof envio?.folio !== 'string' || typeof envio.fecha !== 'string') return null;
  return FECHA.test(envio.fecha) ? { folio: envio.folio, fecha: envio.fecha } : null;
}

export function normalizarEnvio(envio: EnvioDeclaracion): EnvioDeclaracion {
  return { folio: envio.folio.trim(), fecha: envio.fecha };
}

/** `desde`: primer día en que se pudo enviar, el comienzo del mes que se declara. */
export function validarEnvio(
  envio: EnvioDeclaracion,
  limites: { desde: string; hoy: string },
): ErroresEnvio {
  const errores: ErroresEnvio = {};
  const { folio, fecha } = normalizarEnvio(envio);
  if (!folio) errores.folio = 'Escriba el número.';
  else if (!FOLIO.test(folio)) errores.folio = 'Use solo letras, números y guiones.';
  if (!FECHA.test(fecha) || fecha > limites.hoy) {
    errores.fecha = 'Indique una fecha hasta hoy.';
  } else if (fecha < limites.desde) {
    errores.fecha = 'Es anterior al mes que se declara.';
  }
  return errores;
}

export interface ExportacionesLiquidacion<Registro> {
  /** Último registro, sea descarga o envío. */
  registro: Registro | null;
  /** Última vez que se obtuvo el archivo que se sube al portal. */
  archivo: Registro | null;
  envio: EnvioDeclaracion | null;
  tablaDesplegada: boolean;
}

/** `registros` viene del más reciente al más antiguo: vale el último envío anotado. */
export function resumirExportaciones<
  Registro extends { canal: string; envio: EnvioDeclaracion | null },
>(
  registros: readonly Registro[],
  canalOficial: Registro['canal'],
): ExportacionesLiquidacion<Registro> {
  return {
    registro: registros[0] ?? null,
    archivo: registros.find((r) => r.canal === canalOficial) ?? null,
    envio: registros.find((r) => r.envio)?.envio ?? null,
    tablaDesplegada: true,
  };
}
