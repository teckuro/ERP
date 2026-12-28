-- =============================================================================
-- ANT-01 — El anticipo se descuenta en la nómina mensual
-- Fecha: 2027-01-02
--
-- Falla que corrige: conciliar un anticipo solo marcaba nomina_consolidacion como
-- 'aplicada'. Ningún cálculo lo restaba, y el sueldo se pagaba completo otra vez.
--
-- Cambio:
--   - listar_anticipos_nomina(): cuánto descontar a cada persona. Lo usa el cálculo
--     (calcular-nomina) y agrega una línea con origen 'nomina_anticipo'.
--   - La mensual no se concilia, valida, aprueba ni liquida si su cálculo vigente no
--     descuenta esos montos o si queda un anticipo calculado sin liquidaciones.
--   - Solo se descuenta lo aprobado (L5): las liquidaciones nacen de una nómina aprobada.
--   - Un anticipo ya descontado no se reabre, recalcula ni anula (L6): primero se reabre la
--     mensual. Tampoco se aprueba un anticipo si la mensual de esa persona ya se liquidó.
--
-- Monto: la liquidación vigente del anticipo o lo ya pagado, lo que sea mayor. Lo pagado
-- sigue el criterio de Pagos (PAG-01). No exige que el pago esté registrado: el anticipo
-- sin registrar sigue pendiente en Pagos.
--
-- No modifica datos. Depende de PAG-01. Se puede repetir.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '10s';
SET LOCAL search_path = public;
SELECT pg_advisory_xact_lock(hashtext('ANT-01'));

DO $$
BEGIN
    IF TO_REGPROCEDURE('public.pago_tipo_grupo(uuid)') IS NULL THEN
        RAISE EXCEPTION 'ANT-01 necesita PAG-01: aplique primero 20261227120000_pag01_pagos.sql.';
    END IF;
END;
$$;

-- -----------------------------------------------------------------------------
-- 1. Anticipos de un mes por persona (interna)
--    monto: lo que se descuenta. sin_pago: la parte sin pago registrado.
--    por_cerrar: anticipo calculado que aún no tiene liquidaciones.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.nomina_anticipos_base(p_empresa INTEGER, p_periodo TEXT)
RETURNS TABLE (id_persona INTEGER, monto NUMERIC, sin_pago NUMERIC, por_cerrar NUMERIC)
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
    WITH nominas AS MATERIALIZED (
        SELECT np.id, np.naturaleza, np.estado, np.calculo_vigente,
               np.id_calculo_periodo_vigente, public.pago_tipo_grupo(np.id) AS grupo
          FROM public.nomina_periodo np
         WHERE np.id_empresa = p_empresa AND np.periodo::TEXT = p_periodo
           AND public.pago_tipo_grupo(np.id) <> 'mensual'
    ),
    liq AS MATERIALIZED (
        SELECT t.id_liquidacion_trabajador AS id, t.id_persona, n.grupo, n.id AS id_nomina,
               ROUND(t.liquido_pagar) AS liquido,
               (t.fecha_pago IS NOT NULL OR COALESCE(t.estado_revision, '')
                    IN ('pago_registrado', 'documento_enviado')) AS marcada,
               n.naturaleza = 'anticipo' AND n.estado <> 'anulada'
                   AND lp.id_liquidacion_periodo = FIRST_VALUE(lp.id_liquidacion_periodo) OVER (
                       PARTITION BY n.id
                       ORDER BY lp.activo DESC, lp.fecha_generacion DESC,
                                lp.id_liquidacion_periodo DESC)
                   AND lp.activo AS vigente
          FROM nominas n
          JOIN public.nomina_liquidacion_periodo lp ON lp.id_nomina_periodo = n.id
          JOIN public.nomina_liquidacion_trabajador t
            ON t.id_liquidacion_periodo = lp.id_liquidacion_periodo
         WHERE t.id_persona IS NOT NULL
    ),
    -- Lo que dicen los archivos del banco: propia (con su monto) o cubierta por otra.
    archivo AS (
        SELECT x.id, SUM(x.monto) AS pagado
          FROM (
              SELECT d.id_liquidacion_trabajador AS id, d.monto
                FROM public.pago_archivo_detalle d
               WHERE d.id_empresa = p_empresa AND d.resultado = 'pagado'
                 AND d.id_liquidacion_trabajador IS NOT NULL
              UNION ALL
              SELECT u.id, 0
                FROM public.pago_archivo_detalle d
               CROSS JOIN LATERAL UNNEST(d.id_cubiertas) AS u(id)
               WHERE d.id_empresa = p_empresa AND d.resultado = 'pagado'
          ) x
         GROUP BY x.id
    ),
    grupos AS (
        SELECT l.id_persona, l.grupo,
               COALESCE(SUM(l.liquido) FILTER (WHERE l.vigente), 0) AS liquidado,
               SUM(COALESCE(a.pagado, CASE WHEN l.marcada THEN l.liquido ELSE 0 END)) AS pagado
          FROM liq l
          LEFT JOIN archivo a ON a.id = l.id
         GROUP BY l.id_persona, l.grupo
    ),
    filas AS (
        SELECT g.id_persona, GREATEST(g.liquidado, g.pagado) AS monto,
               GREATEST(g.liquidado - g.pagado, 0) AS sin_pago, 0::NUMERIC AS por_cerrar
          FROM grupos g
        UNION ALL
        SELECT ct.id_persona, 0, 0, ROUND(ct.liquido_preliminar)
          FROM nominas n
          JOIN public.nomina_calculo_trabajador ct
            ON ct.id_calculo_periodo = n.id_calculo_periodo_vigente
         WHERE n.naturaleza = 'anticipo' AND n.estado <> 'anulada' AND n.calculo_vigente
           AND NOT EXISTS (SELECT 1 FROM public.nomina_liquidacion_periodo lp
                            WHERE lp.id_nomina_periodo = n.id AND lp.activo)
    )
    SELECT f.id_persona::INTEGER, SUM(f.monto), SUM(f.sin_pago), SUM(f.por_cerrar)
      FROM filas f
     WHERE f.id_persona IS NOT NULL
     GROUP BY f.id_persona
    HAVING SUM(f.monto) > 0 OR SUM(f.por_cerrar) > 0;
$$;

-- -----------------------------------------------------------------------------
-- 2. Lo que lee el cálculo. Vacío si la nómina no es la mensual ni su rectificación.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.listar_anticipos_nomina(p_id_nomina UUID)
RETURNS TABLE (id_persona INTEGER, monto NUMERIC, sin_pago NUMERIC, por_cerrar NUMERIC)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_empresa INTEGER := public.current_user_empresa_id();
    v_periodo TEXT;
    v_naturaleza TEXT;
BEGIN
    IF v_empresa IS NULL OR public.sec_puede_ver('nominas') IS NOT TRUE THEN
        RAISE EXCEPTION 'Su perfil no puede ver nóminas.' USING ERRCODE = '42501';
    END IF;

    -- Corre como dueña de las tablas: la empresa se exige aquí, no con RLS.
    SELECT np.periodo::TEXT, COALESCE(origen.naturaleza, np.naturaleza)
      INTO v_periodo, v_naturaleza
      FROM public.nomina_periodo np
      LEFT JOIN public.nomina_periodo origen
        ON origen.id = np.nomina_origen_id AND np.naturaleza = 'rectificacion'
     WHERE np.id = p_id_nomina AND np.id_empresa = v_empresa;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Nómina no encontrada';
    END IF;
    IF v_naturaleza <> 'liquidacion_legal' THEN
        RETURN;
    END IF;

    RETURN QUERY SELECT b.* FROM public.nomina_anticipos_base(v_empresa, v_periodo) b;
END;
$$;

COMMENT ON FUNCTION public.listar_anticipos_nomina(UUID) IS
    'ANT-01: anticipos del mes por persona que debe descontar la nómina mensual.';

-- -----------------------------------------------------------------------------
-- 3. Control: el cálculo vigente de la mensual descuenta los anticipos
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.nomina_anticipos_exigir(
    p_empresa INTEGER, p_periodo TEXT, p_id_calculo BIGINT
)
RETURNS VOID
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
    v_por_cerrar INTEGER;
    v_distintos INTEGER;
BEGIN
    SELECT COUNT(*) FILTER (WHERE COALESCE(a.por_cerrar, 0) > 0),
           COUNT(*) FILTER (WHERE COALESCE(a.monto, 0) <> x.descontado)
      INTO v_por_cerrar, v_distintos
      FROM (
          SELECT ct.id_persona,
                 COALESCE(SUM(c.monto) FILTER (WHERE c.origen = 'nomina_anticipo'), 0) AS descontado
            FROM public.nomina_calculo_trabajador ct
            LEFT JOIN public.nomina_calculo_concepto c
              ON c.id_calculo_trabajador = ct.id_calculo_trabajador
           WHERE ct.id_calculo_periodo = p_id_calculo
           GROUP BY ct.id_persona
      ) x
      LEFT JOIN public.nomina_anticipos_base(p_empresa, p_periodo) a
        ON a.id_persona = x.id_persona;

    IF v_por_cerrar > 0 THEN
        RAISE EXCEPTION 'Hay una nómina de anticipo de este mes sin cerrar (personas: %). Ciérrela o anúlela y vuelva a calcular esta nómina.', v_por_cerrar
            USING HINT = 'NOMINA_ANTICIPO_POR_CERRAR';
    END IF;
    IF v_distintos > 0 THEN
        RAISE EXCEPTION 'Los anticipos del mes cambiaron desde el último cálculo (personas: %). Vuelva a calcular la nómina para descontarlos.', v_distintos
            USING HINT = 'NOMINA_ANTICIPO_SIN_DESCONTAR';
    END IF;
END;
$$;

-- Una rectificación guarda solo la diferencia: se compara lo que descontó la original más
-- esa diferencia. Un anticipo sin cerrar no la detiene: con la original cerrada ya no se puede
-- aprobar (nomina_anticipo_exigir_editable).
CREATE OR REPLACE FUNCTION public.nomina_anticipos_exigir_rectificacion(
    p_empresa INTEGER, p_periodo TEXT, p_id_calculo BIGINT, p_id_origen UUID
)
RETURNS VOID
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
    v_calculo_origen BIGINT;
    v_distintos INTEGER;
BEGIN
    SELECT np.id_calculo_periodo_vigente INTO v_calculo_origen
      FROM public.nomina_periodo np
     WHERE np.id = p_id_origen AND np.naturaleza = 'liquidacion_legal';
    IF NOT FOUND THEN
        RETURN;
    END IF;

    SELECT COUNT(*) INTO v_distintos
      FROM (
          SELECT ct.id_persona,
                 COALESCE(SUM(c.monto) FILTER (WHERE c.origen = 'nomina_anticipo'), 0) AS descontado
            FROM public.nomina_calculo_trabajador rect
            JOIN public.nomina_calculo_trabajador ct
              ON ct.id_persona = rect.id_persona
             AND ct.id_calculo_periodo IN (p_id_calculo, v_calculo_origen)
            LEFT JOIN public.nomina_calculo_concepto c
              ON c.id_calculo_trabajador = ct.id_calculo_trabajador
           WHERE rect.id_calculo_periodo = p_id_calculo
           GROUP BY ct.id_persona
      ) x
      LEFT JOIN public.nomina_anticipos_base(p_empresa, p_periodo) a
        ON a.id_persona = x.id_persona
     WHERE COALESCE(a.monto, 0) <> x.descontado;
    IF v_distintos > 0 THEN
        RAISE EXCEPTION 'Los anticipos del mes cambiaron desde el último cálculo (personas: %). Vuelva a calcular la rectificación para descontarlos.', v_distintos
            USING HINT = 'NOMINA_ANTICIPO_SIN_DESCONTAR';
    END IF;
END;
$$;

-- L5 y L6: el anticipo no cambia si la mensual que lo descontó, o que debió descontarlo,
-- ya avanzó. Se mira por persona: puede haber más de una mensual en el mes.
CREATE OR REPLACE FUNCTION public.nomina_anticipo_exigir_editable(
    p_id_anticipo UUID, p_empresa INTEGER, p_periodo TEXT, p_id_calculo BIGINT, p_destino TEXT
)
RETURNS VOID
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
BEGIN
    IF p_destino IN ('en_revision', 'reabierta', 'anulada') AND EXISTS (
        SELECT 1
          FROM public.nomina_periodo m
          JOIN public.nomina_calculo_trabajador ct
            ON ct.id_calculo_periodo = m.id_calculo_periodo_vigente
          JOIN public.nomina_calculo_concepto c
            ON c.id_calculo_trabajador = ct.id_calculo_trabajador
           AND c.origen = 'nomina_anticipo'
          JOIN public.nomina_liquidacion_periodo lp
            ON lp.id_nomina_periodo = p_id_anticipo AND lp.activo
          JOIN public.nomina_liquidacion_trabajador t
            ON t.id_liquidacion_periodo = lp.id_liquidacion_periodo
           AND t.id_persona = ct.id_persona
         WHERE m.id_empresa = p_empresa AND m.periodo::TEXT = p_periodo
           AND m.naturaleza = 'liquidacion_legal'
           AND m.estado IN ('validada', 'aprobada', 'liquidada', 'cerrada')) THEN
        RAISE EXCEPTION 'Este anticipo ya se descontó en la nómina mensual. Para cambiarlo, primero reabra esa nómina o vuélvala a revisión.'
            USING HINT = 'NOMINA_ANTICIPO_APLICADO';
    END IF;

    IF p_destino IN ('aprobada', 'liquidada') AND EXISTS (
        SELECT 1
          FROM public.nomina_periodo m
          JOIN public.nomina_calculo_trabajador ct
            ON ct.id_calculo_periodo = m.id_calculo_periodo_vigente
          JOIN public.nomina_calculo_trabajador a
            ON a.id_calculo_periodo = p_id_calculo AND a.id_persona = ct.id_persona
         WHERE m.id_empresa = p_empresa AND m.periodo::TEXT = p_periodo
           AND m.naturaleza = 'liquidacion_legal'
           AND m.estado IN ('liquidada', 'cerrada')) THEN
        RAISE EXCEPTION 'La nómina mensual de este período ya tiene liquidaciones y no descontaría este anticipo. Reábrala antes de aprobarlo.'
            USING HINT = 'NOMINA_ANTICIPO_TARDIO';
    END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.nomina_anticipos_proteger()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_nomina public.nomina_periodo%ROWTYPE;
BEGIN
    IF TG_TABLE_NAME = 'nomina_periodo' THEN
        v_nomina := NEW;
        -- Al volver a revisión o reabrir, la fila nueva ya no trae el cálculo.
        v_nomina.id_calculo_periodo_vigente :=
            COALESCE(NEW.id_calculo_periodo_vigente, OLD.id_calculo_periodo_vigente);
    ELSE
        SELECT * INTO v_nomina FROM public.nomina_periodo np WHERE np.id = NEW.id_nomina_destino;
    END IF;

    -- La mensual y sus anticipos se revisan de a uno: ninguno avanza con datos a medio cambiar.
    PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(
        'ANT-01:' || v_nomina.id_empresa || ':' || v_nomina.periodo));

    IF v_nomina.naturaleza = 'liquidacion_legal' THEN
        PERFORM public.nomina_anticipos_exigir(
            v_nomina.id_empresa, v_nomina.periodo::TEXT, v_nomina.id_calculo_periodo_vigente);
    ELSIF v_nomina.naturaleza = 'rectificacion' THEN
        PERFORM public.nomina_anticipos_exigir_rectificacion(
            v_nomina.id_empresa, v_nomina.periodo::TEXT, v_nomina.id_calculo_periodo_vigente,
            v_nomina.nomina_origen_id);
    ELSE
        PERFORM public.nomina_anticipo_exigir_editable(
            v_nomina.id, v_nomina.id_empresa, v_nomina.periodo::TEXT,
            v_nomina.id_calculo_periodo_vigente, NEW.estado);
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_nomina_anticipos_proteger ON public.nomina_periodo;
CREATE TRIGGER trg_nomina_anticipos_proteger
    BEFORE UPDATE OF estado ON public.nomina_periodo
    FOR EACH ROW
    WHEN (NEW.estado IS DISTINCT FROM OLD.estado
          AND ((NEW.naturaleza IN ('liquidacion_legal', 'rectificacion')
                AND NEW.estado IN ('validada', 'aprobada', 'liquidada'))
            OR (NEW.naturaleza = 'anticipo'
                AND NEW.estado IN ('en_revision', 'reabierta', 'anulada',
                                   'aprobada', 'liquidada'))))
    EXECUTE FUNCTION public.nomina_anticipos_proteger();

DROP TRIGGER IF EXISTS trg_nomina_anticipos_proteger ON public.nomina_consolidacion;
CREATE TRIGGER trg_nomina_anticipos_proteger
    BEFORE UPDATE OF estado ON public.nomina_consolidacion
    FOR EACH ROW
    WHEN (NEW.tipo = 'anticipo'
          AND NEW.estado = 'aplicada' AND OLD.estado IS DISTINCT FROM 'aplicada')
    EXECUTE FUNCTION public.nomina_anticipos_proteger();

-- -----------------------------------------------------------------------------
-- 4. Permisos: la app solo ejecuta listar_anticipos_nomina
-- -----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION
    public.nomina_anticipos_base(INTEGER, TEXT),
    public.nomina_anticipos_exigir(INTEGER, TEXT, BIGINT),
    public.nomina_anticipos_exigir_rectificacion(INTEGER, TEXT, BIGINT, UUID),
    public.nomina_anticipo_exigir_editable(UUID, INTEGER, TEXT, BIGINT, TEXT),
    public.nomina_anticipos_proteger(),
    public.listar_anticipos_nomina(UUID)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.listar_anticipos_nomina(UUID) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';

COMMIT;
