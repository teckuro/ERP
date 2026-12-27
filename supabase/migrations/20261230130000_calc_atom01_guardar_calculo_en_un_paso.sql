-- =============================================================================
-- CALC-ATOM-01 — Guardar un cálculo y dejarlo vigente en la nómina, en un solo paso
-- Fecha: 2026-12-26
--
-- Falla que corrige: la app guardaba el cálculo con guardar_nomina_calculo_snapshot, que anula el
-- anterior, y después cambiaba la nómina con otras llamadas. Si la página se recargaba entre
-- medio, la nómina seguía apuntando al cálculo anulado.
--
-- Ahora, si se indica la nómina, la misma transacción guarda el cálculo y deja la nómina en
-- calculada, apuntando a él. Queda todo o no queda nada. Sin nómina, la función hace lo de siempre.
--
-- La firma no cambia: guardar_nomina_calculo_snapshot_servidor también pasa por aquí. Una app
-- anterior a este cambio sigue funcionando: repite el cambio de estado y suma una versión de más.
--
-- No modifica datos y se puede repetir. Requiere SEC-03 (20260708230000) y BKL-06 (20260703180500).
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
    v_nomina public.nomina_periodo%ROWTYPE;
    v_calculo public.nomina_calculo_periodo%ROWTYPE;
    v_id_calculo INTEGER;
BEGIN
    PERFORM public.sec_assert_snapshot_empresa(p_id_empresa, p_id_nomina_periodo);

    IF p_id_nomina_periodo IS NOT NULL THEN
        -- Bloquea la nómina antes de tocar el cálculo: dos cálculos a la vez se ordenan aquí.
        SELECT *
        INTO v_nomina
        FROM public.nomina_periodo
        WHERE id = p_id_nomina_periodo
        FOR UPDATE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Nómina no autorizada para calcular'
                USING ERRCODE = '42501';
        END IF;

        IF v_nomina.estado NOT IN ('en_revision', 'reabierta', 'calculada', 'validada') THEN
            RAISE EXCEPTION 'La nómina debe estar en revisión antes de calcular.'
                USING ERRCODE = 'P0001';
        END IF;
    END IF;

    v_id_calculo := public.guardar_nomina_calculo_snapshot_impl(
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

    IF p_id_nomina_periodo IS NULL THEN
        RETURN v_id_calculo;
    END IF;

    IF v_nomina.estado IN ('calculada', 'validada') THEN
        v_nomina := public.transicionar_nomina_periodo(
            p_nomina_id => v_nomina.id,
            p_estado_esperado => v_nomina.estado,
            p_estado_destino => 'en_revision',
            p_motivo => 'Recálculo solicitado.',
            p_version_estado_esperada => v_nomina.version_estado
        );
    END IF;

    SELECT *
    INTO STRICT v_calculo
    FROM public.nomina_calculo_periodo
    WHERE id_calculo_periodo = v_id_calculo;

    PERFORM public.transicionar_nomina_periodo(
        p_nomina_id => v_nomina.id,
        p_estado_esperado => v_nomina.estado,
        p_estado_destino => 'calculada',
        p_id_calculo_periodo => v_id_calculo,
        p_total_trabajadores => v_calculo.total_trabajadores,
        p_total_haberes => v_calculo.total_haberes,
        p_total_descuentos => v_calculo.total_descuentos,
        p_total_liquido => v_calculo.total_liquido,
        p_version_estado_esperada => v_nomina.version_estado
    );

    RETURN v_id_calculo;
END;
$$;

COMMENT ON FUNCTION public.guardar_nomina_calculo_snapshot(
    TEXT, INTEGER, JSONB, JSONB, JSONB, JSONB, JSONB, JSONB, BIGINT, UUID
) IS
    'CALC-ATOM-01: valida la empresa, guarda el cálculo y, si se indica la nómina, la deja calculada con él en la misma transacción.';

REVOKE ALL ON FUNCTION public.guardar_nomina_calculo_snapshot(
    TEXT, INTEGER, JSONB, JSONB, JSONB, JSONB, JSONB, JSONB, BIGINT, UUID
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.guardar_nomina_calculo_snapshot(
    TEXT, INTEGER, JSONB, JSONB, JSONB, JSONB, JSONB, JSONB, BIGINT, UUID
) TO authenticated, service_role;

COMMIT;

NOTIFY pgrst, 'reload schema';
