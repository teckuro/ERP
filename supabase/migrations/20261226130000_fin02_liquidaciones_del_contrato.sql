-- =============================================================================
-- FIN-02 — Finiquitos encuentra las liquidaciones de la persona
-- Fecha: 2026-12-26
--
-- Problema:
--   - generar_liquidaciones_nomina no guarda id_contrato en nomina_liquidacion_trabajador:
--     Finiquitos comparaba por contrato y no encontraba ninguna.
--
-- Cambio:
--   - liquidacion_contrato: el contrato guardado o, si falta, el de la persona en el mes.
--   - finiquito_preparar la usa. finiquito_aprobar y finiquito_pagar no comparan el contrato.
--   - No modifica datos de nómina.
--
-- Depende de FIN-01 (20261226120000_fin01_finiquitos.sql).
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '10s';
SET LOCAL search_path = public;
SELECT pg_advisory_xact_lock(hashtext('FIN-02'));

DO $$
BEGIN
    IF TO_REGCLASS('public.finiquito_contrato') IS NULL
       OR TO_REGPROCEDURE('public.finiquito_preparar(public.finiquito_contrato)') IS NULL THEN
        RAISE EXCEPTION 'FIN-02 necesita FIN-01: aplique primero 20261226120000_fin01_finiquitos.sql.';
    END IF;
END;
$$;

-- -----------------------------------------------------------------------------
-- 1. Contrato de una liquidación (interna)
--    Aprobar un finiquito pone fecha_termino dentro del mes: sigue saliendo el mismo.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.liquidacion_contrato(p_id_liquidacion_trabajador BIGINT)
RETURNS INTEGER
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
    SELECT COALESCE(t.id_contrato, (
               SELECT c.id_contrato
                 FROM public.contrato c
                WHERE c.id_persona = t.id_persona
                  AND c.id_empresa = COALESCE(lp.id_empresa, np.id_empresa)
                  -- Inicio a más tardar el último día del mes; término desde el primero.
                  AND c.fecha_inicio < (TO_DATE(lp.periodo, 'YYYY-MM') + INTERVAL '1 month')
                  AND (c.fecha_termino IS NULL
                       OR c.fecha_termino >= TO_DATE(lp.periodo, 'YYYY-MM'))
                ORDER BY c.fecha_inicio DESC, c.id_contrato DESC
                LIMIT 1))
      FROM public.nomina_liquidacion_trabajador t
      JOIN public.nomina_liquidacion_periodo lp
        ON lp.id_liquidacion_periodo = t.id_liquidacion_periodo
      LEFT JOIN public.nomina_periodo np ON np.id = lp.id_nomina_periodo
     WHERE t.id_liquidacion_trabajador = p_id_liquidacion_trabajador;
$$;

REVOKE ALL ON FUNCTION public.liquidacion_contrato(BIGINT) FROM PUBLIC, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 2. finiquito_preparar: igual que en FIN-01, salvo la comparación del contrato
-- -----------------------------------------------------------------------------
-- Valida los datos de partida y completa lo que calcula el servidor.
-- Quien llama ya comprobó el permiso y bloqueó el contrato.
CREATE OR REPLACE FUNCTION public.finiquito_preparar(p_fila public.finiquito_contrato)
RETURNS public.finiquito_contrato
LANGUAGE plpgsql
VOLATILE
SET search_path = ''
AS $$
DECLARE
    v public.finiquito_contrato%ROWTYPE := p_fila;
    v_contrato public.contrato%ROWTYPE;
    v_hoy DATE := (NOW() AT TIME ZONE 'America/Santiago')::DATE;
    v_liquido NUMERIC;
    v_dias_liquidados NUMERIC;
    v_mes DATE;
    v_calculo JSONB;
    v_error TEXT;
BEGIN
    IF public.sec_contrato_tenant_ok(v.id_contrato) IS NOT TRUE THEN
        RAISE EXCEPTION 'Trabajador no encontrado.';
    END IF;
    SELECT * INTO v_contrato FROM public.contrato c WHERE c.id_contrato = v.id_contrato;

    IF v_contrato.relacion_laboral IS DISTINCT FROM 'CONTRATO' THEN
        RAISE EXCEPTION 'El finiquito es solo para trabajadores con contrato de trabajo.';
    END IF;
    IF v.causal IS NULL OR v.causal NOT IN (3, 4, 5, 6, 7, 8, 11, 12, 13, 14, 15, 16, 18, 19,
                                            20, 24, 25, 26, 27, 28, 29) THEN
        RAISE EXCEPTION 'Elija una causal de término válida.';
    END IF;
    IF v.termino IS NULL THEN
        RAISE EXCEPTION 'Indique el último día de trabajo.';
    END IF;
    IF v.termino < v_contrato.fecha_inicio THEN
        RAISE EXCEPTION 'El término es anterior al inicio del contrato.';
    END IF;
    IF v.termino > (v_hoy + INTERVAL '1 year')::DATE THEN
        RAISE EXCEPTION 'El término no puede ser posterior a un año desde hoy.';
    END IF;
    IF v.fecha_pago_prevista IS NULL THEN
        RAISE EXCEPTION 'Indique la fecha prevista de pago.';
    END IF;
    IF v.fecha_pago_prevista < v.termino THEN
        RAISE EXCEPTION 'La fecha prevista de pago no puede ser anterior al término.';
    END IF;
    IF v.otro_pago > 0 AND v.otro_pago_glosa IS NULL THEN
        RAISE EXCEPTION 'Describa el otro pago acordado.';
    END IF;

    -- Art. 161 inciso final. El mensaje no dice que es una licencia.
    IF v.causal IN (18, 19) AND EXISTS (
        SELECT 1 FROM public.vacacion_licencias(v.id_contrato) l
         WHERE v.termino BETWEEN l.desde AND l.hasta
    ) THEN
        RAISE EXCEPTION 'Esta causal no se puede usar: hay una ausencia protegida ese día.';
    END IF;

    v.liquido_ultimo_mes := 0;
    IF v.id_liquidacion_trabajador IS NOT NULL THEN
        SELECT ROUND(t.liquido_pagar), t.dias_trabajados INTO v_liquido, v_dias_liquidados
          FROM public.nomina_liquidacion_trabajador t
          JOIN public.nomina_liquidacion_periodo p
            ON p.id_liquidacion_periodo = t.id_liquidacion_periodo
         WHERE t.id_liquidacion_trabajador = v.id_liquidacion_trabajador
           AND public.liquidacion_contrato(t.id_liquidacion_trabajador) = v.id_contrato
           AND p.activo
           AND p.periodo = TO_CHAR(v.termino, 'YYYY-MM')
           AND t.fecha_pago IS NULL
           AND COALESCE(t.estado_revision, 'pendiente_autorizar')
               IN ('pendiente_autorizar', 'autorizada')
           AND public.sec_liquidacion_periodo_tenant_ok(p.id_liquidacion_periodo);
        IF v_liquido IS NULL OR v_liquido < 0 THEN
            RAISE EXCEPTION 'La liquidación elegida no se puede incluir. Revise que sea del mes del término y que no esté pagada.';
        END IF;
        IF EXISTS (
            SELECT 1 FROM public.finiquito_contrato f
             WHERE f.id_liquidacion_trabajador = v.id_liquidacion_trabajador
               AND f.estado <> 'anulado'
               AND f.id_finiquito IS DISTINCT FROM v.id_finiquito
        ) THEN
            RAISE EXCEPTION 'Esa liquidación ya está incluida en otro finiquito.';
        END IF;
        -- Con término antes de fin de mes, la liquidación no puede pagar más días.
        v_mes := DATE_TRUNC('month', v.termino::TIMESTAMP)::DATE;
        IF v.termino < (v_mes + INTERVAL '1 month')::DATE - 1
           AND (v_dias_liquidados IS NULL
                OR v_dias_liquidados > v.termino - GREATEST(v_contrato.fecha_inicio, v_mes) + 1) THEN
            RAISE EXCEPTION 'La liquidación de ese mes paga más días que los trabajados. Recalcule la nómina con la fecha de término e inténtelo de nuevo.';
        END IF;
        v.liquido_ultimo_mes := v_liquido;
    END IF;

    -- UF oficial (la misma tabla que usa la nómina), del mes anterior al pago. Si aún no
    -- está, la última publicada; finiquito_aprobar exige la definitiva cuando importa.
    v.uf := NULL;
    v.uf_periodo := NULL;
    SELECT pg.uf, pg.periodo INTO v.uf, v.uf_periodo
      FROM public.parametros_generales pg
     WHERE pg.periodo <= TO_CHAR(v.fecha_pago_prevista - INTERVAL '1 month', 'YYYY-MM')
       AND pg.uf > 0
     ORDER BY pg.periodo DESC
     LIMIT 1;

    v_calculo := public.finiquito_calculo(JSONB_BUILD_OBJECT(
        'inicio', v_contrato.fecha_inicio,
        'termino', v.termino,
        'causal', v.causal,
        'casaParticular', COALESCE(
            v_contrato.codigo_tipo_contrato::TEXT = 'CASA_PARTICULAR'
            OR v_contrato.casa_particular_modalidad IS NOT NULL
            OR NULLIF(BTRIM(v_contrato.casa_particular_labores), '') IS NOT NULL
            OR NULLIF(BTRIM(v_contrato.casa_particular_domicilio_especifico), '') IS NOT NULL
            OR v_contrato.casa_particular_asistencia_cuidado, FALSE),
        'avisoConAnticipacion', v.aviso_anticipado,
        -- Solo genera un aviso no bloqueante, que muestra la pantalla.
        'horasSemanales', NULL,
        'conLicencia', FALSE,
        'base', v.base_indemnizacion,
        'uf', v.uf,
        'saldoVacaciones', v.saldo_vacaciones,
        'remuneracionVacaciones', v.remuneracion_vacaciones,
        'feriadosPropios', ARRAY(
            SELECT vf.fecha FROM public.vacacion_feriado vf
             WHERE vf.id_empresa = v_contrato.id_empresa
               AND (vf.id_sucursal IS NULL OR vf.id_sucursal = v_contrato.id_sucursal)),
        'aporteSeguroCesantia', v.aporte_cesantia,
        'liquidoUltimoMes', v.liquido_ultimo_mes,
        'otroPago', CASE WHEN v.otro_pago > 0
                         THEN JSONB_BUILD_OBJECT('monto', v.otro_pago, 'glosa', v.otro_pago_glosa) END,
        'prestamosAnticipos', v.prestamos));

    SELECT a ->> 'texto' INTO v_error
      FROM JSONB_ARRAY_ELEMENTS(v_calculo -> 'avisos') AS a
     WHERE (a ->> 'bloquea')::BOOLEAN
     LIMIT 1;
    IF v_error IS NOT NULL THEN
        RAISE EXCEPTION '%', v_error;
    END IF;
    IF (v_calculo ->> 'totalHaberes')::NUMERIC >= 1000000000000 THEN
        RAISE EXCEPTION 'Los montos son demasiado grandes. Revíselos.';
    END IF;

    v.lineas := JSONB_BUILD_OBJECT(
        'haberes', v_calculo -> 'haberes', 'descuentos', v_calculo -> 'descuentos');
    v.total_haberes := (v_calculo ->> 'totalHaberes')::NUMERIC;
    v.total_descuentos := (v_calculo ->> 'totalDescuentos')::NUMERIC;
    v.total := (v_calculo ->> 'total')::NUMERIC;
    v.plazo_pago := public.finiquito_plazo_pago(v.termino);
    RETURN v;
END;
$$;

NOTIFY pgrst, 'reload schema';

-- -----------------------------------------------------------------------------
-- 3. Smoke
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_funcion TEXT;
BEGIN
    FOREACH v_funcion IN ARRAY ARRAY[
        'public.liquidacion_contrato(bigint)',
        'public.finiquito_preparar(public.finiquito_contrato)'] LOOP
        IF has_function_privilege('anon', v_funcion, 'EXECUTE')
           OR has_function_privilege('authenticated', v_funcion, 'EXECUTE') THEN
            RAISE EXCEPTION 'FIN-02 smoke: la app puede ejecutar %', v_funcion;
        END IF;
    END LOOP;
    IF POSITION('public.liquidacion_contrato(' IN (
        SELECT p.prosrc FROM pg_proc p
         WHERE p.oid = 'public.finiquito_preparar(public.finiquito_contrato)'::REGPROCEDURE)) = 0 THEN
        RAISE EXCEPTION 'FIN-02 smoke: finiquito_preparar no usa liquidacion_contrato';
    END IF;
    -- Compila y corre sin datos.
    IF public.liquidacion_contrato(-1) IS NOT NULL THEN
        RAISE EXCEPTION 'FIN-02 smoke: liquidacion_contrato sin liquidación';
    END IF;
END;
$$;

COMMIT;
