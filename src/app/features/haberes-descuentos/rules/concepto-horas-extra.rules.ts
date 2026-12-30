const CODIGOS_HORAS_EXTRA: ReadonlySet<string> = new Set(['HORAS_EXTRAS', 'HORA_EXTRA']);

/** Concepto cuyo monto sale de las horas informadas: se reconoce por su código o el del motor. */
export function esConceptoHorasExtra(
  concepto: { codigo?: string | null; codigoMotor?: string | null } | null | undefined,
): boolean {
  return [concepto?.codigo, concepto?.codigoMotor].some((codigo) =>
    CODIGOS_HORAS_EXTRA.has((codigo ?? '').trim().toUpperCase()),
  );
}
