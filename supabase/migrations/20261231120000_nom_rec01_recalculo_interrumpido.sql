-- =============================================================================
-- NOM-REC-01 — Un recálculo interrumpido no deja la nómina con un cálculo anulado
-- Fecha: 2026-12-26
--
-- Falla que corrige: recalcular son varias llamadas. La primera guarda el cálculo nuevo y anula
-- el anterior; las siguientes cambian la nómina. Si la página se recargaba entre medio, la nómina
-- seguía «Calculada» y apuntando al cálculo anulado.
--
-- Ahora la misma transacción que anula el cálculo devuelve la nómina a «En revisión». Si el
-- proceso se corta ahí, la app dice «Hay que recalcular». Si sigue, registrarCalculo la encuentra
-- en revisión y la pasa a «Calculada» como siempre: no exige cambios en la app ni en la función
-- calcular-nomina.
--
-- También rechaza guardar un cálculo en una nómina aprobada, liquidada, cerrada o que aún no
-- confirma su dotación. Antes el rechazo llegaba después de haber anulado el cálculo vigente.
--
-- No modifica datos y se puede repetir.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '10s';

CREATE OR REPLACE FUNCTION public.guardar_nomina_calculo_snapshot(
  p_periodo TEXT,
  p_id_empresa INTEGER,
  p_cabecera JSONB,
  p_trabajadores JSONB,
  p_conceptos JSONB DEFAULT '[]'::JSONB,
  p_observaciones JSONB DEFAULT '[]'::JSONB,
  p_trazabilidad JSONB DEFAULT '[]'::JSONB,
  p_parametros JSONB DEFAULT '[]'::JSONB,
  p_id_preparacion_nomina BIGINT DEFAULT NULL,
  p_id_nomina_periodo UUID DEFAULT NULL
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_estado TEXT;
BEGIN
  PERFORM public.sec_assert_snapshot_empresa(p_id_empresa, p_id_nomina_periodo);

  IF p_id_nomina_periodo IS NOT NULL THEN
    -- El bloqueo de la fila ordena dos recálculos simultáneos de la misma nómina.
    SELECT estado INTO v_estado
      FROM public.nomina_periodo
     WHERE id = p_id_nomina_periodo
       FOR UPDATE;

    IF v_estado IS NULL OR v_estado NOT IN ('en_revision', 'reabierta', 'calculada', 'validada') THEN
      RAISE EXCEPTION 'La nómina debe estar en revisión antes de calcular.'
        USING ERRCODE = '23514';
    END IF;

    IF v_estado IN ('calculada', 'validada') THEN
      PERFORM public.transicionar_nomina_periodo(
        p_nomina_id => p_id_nomina_periodo,
        p_estado_esperado => v_estado,
        p_estado_destino => 'en_revision',
        p_motivo => 'Recálculo solicitado.'
      );
    END IF;
  END IF;

  RETURN public.guardar_nomina_calculo_snapshot_impl(
    p_periodo,
    p_id_empresa,
    p_cabecera,
    p_trabajadores,
    p_conceptos,
    p_observaciones,
    p_trazabilidad,
    p_parametros,
    p_id_preparacion_nomina,
    p_id_nomina_periodo
  );
END;
$$;

COMMENT ON FUNCTION public.guardar_nomina_calculo_snapshot(
  TEXT, INTEGER, JSONB, JSONB, JSONB, JSONB, JSONB, JSONB, BIGINT, UUID
) IS
  'Guarda el cálculo de una nómina y, en la misma transacción, la deja en revisión hasta registrarlo (SEC-03, F09, NOM-REC-01).';

REVOKE ALL ON FUNCTION public.guardar_nomina_calculo_snapshot(
  TEXT, INTEGER, JSONB, JSONB, JSONB, JSONB, JSONB, JSONB, BIGINT, UUID
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.guardar_nomina_calculo_snapshot(
  TEXT, INTEGER, JSONB, JSONB, JSONB, JSONB, JSONB, JSONB, BIGINT, UUID
) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';

COMMIT;
