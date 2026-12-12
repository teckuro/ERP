-- SEC-09b (AUDIT-SEC-2026-12) — RLS en las 17 tablas que no lo tenían
--
-- Problema (verificado 2026-12-11 en staging):
--   - 17 tablas de public no tenían RLS. SEC-02b (20260708250000) solo les había quitado los
--     permisos a anon ("deuda RLS documentada"), y en staging esos permisos habían vuelto
--     (ver SEC-09c). Sin RLS, cualquier usuario autenticado de cualquier empresa leía y
--     escribía préstamos, fichas de validación, liquidaciones legacy, finiquitos, vacaciones,
--     el diagnóstico del período y audit_log (incluso TRUNCATE).
--   - nomina_periodo_diagnostico no tenía empresa: un solo diagnóstico activo por período
--     compartido entre todas las empresas.
--
-- Cambio (mismo esquema de nombres que SEC-08):
--   - Datos de trabajador: SELECT por empresa (`_select_tenant`) y escritura por empresa más
--     permiso de módulo (`_insert/_update/_delete_modulo`).
--   - Catálogos: lectura para authenticated; escritura solo con permiso 'parametros'.
--   - audit_log: RLS sin políticas y sin permisos para anon/authenticated. Solo la escriben
--     funciones del servidor; service_role la sigue leyendo.
--   - nomina_periodo_diagnostico: columna id_empresa (por defecto la del JWT), índice único
--     por empresa y período, y RPC que filtran por empresa explícitamente.
--
-- Las funciones que leen estas tablas son SECURITY INVOKER (fn_calcular_dias_trabajados,
-- generar_liquidaciones_nomina, RPC del diagnóstico, fn_generar_liquidacion legacy): con estas
-- políticas siguen funcionando para usuarios de la empresa con el permiso del módulo.

BEGIN;

SET search_path = public;

SELECT pg_advisory_xact_lock(hashtext('SEC-09b-rls-tablas-legacy'));

-- ---------------------------------------------------------------------------
-- 1. Habilitar RLS en las 17 tablas
-- ---------------------------------------------------------------------------
DO $$
DECLARE
    t TEXT;
BEGIN
    FOREACH t IN ARRAY ARRAY[
        'anexo_contrato', 'audit_log', 'catalogo_lre', 'configuracion',
        'ficha_validacion_detalle', 'ficha_validacion_resumen', 'finiquito',
        'liquidacion', 'liquidacion_detalle', 'motivo_inasistencia', 'movimiento',
        'nomina_periodo_diagnostico', 'prestamo', 'tipo_movimiento',
        'vacacion_movimiento', 'vacacion_saldo', 'valores_flexibles'
    ] LOOP
        IF to_regclass('public.' || t) IS NULL THEN
            CONTINUE;
        END IF;
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon', t);
    END LOOP;
END;
$$;

-- ---------------------------------------------------------------------------
-- 2. Tablas con id_contrato o id_persona: empresa + permiso de módulo
-- ---------------------------------------------------------------------------
DO $$
DECLARE
    -- tabla → [columna de tenant, función de tenant, módulo de escritura]
    v_map CONSTANT JSONB := jsonb_build_object(
        'anexo_contrato',           jsonb_build_array('id_contrato', 'sec_contrato_tenant_ok', 'empleados'),
        'finiquito',                jsonb_build_array('id_contrato', 'sec_contrato_tenant_ok', 'empleados'),
        'vacacion_movimiento',      jsonb_build_array('id_contrato', 'sec_contrato_tenant_ok', 'empleados'),
        'vacacion_saldo',           jsonb_build_array('id_contrato', 'sec_contrato_tenant_ok', 'empleados'),
        'liquidacion',              jsonb_build_array('id_contrato', 'sec_contrato_tenant_ok', 'liquidaciones'),
        'movimiento',               jsonb_build_array('id_contrato', 'sec_contrato_tenant_ok', 'movimientos'),
        'ficha_validacion_resumen', jsonb_build_array('id_persona',  'sec_persona_tenant_ok',  'empleados'),
        'prestamo',                 jsonb_build_array('id_persona',  'sec_persona_tenant_ok',  'movimientos')
    );
    v_tabla TEXT;
    v_tenant TEXT;
    v_guard TEXT;
BEGIN
    FOR v_tabla IN SELECT jsonb_object_keys(v_map) LOOP
        IF to_regclass('public.' || v_tabla) IS NULL THEN
            CONTINUE;
        END IF;
        v_tenant := format('public.%s(%I)', v_map -> v_tabla ->> 1, v_map -> v_tabla ->> 0);
        v_guard := format('(%s AND public.sec_permiso_modulo_escritura_ok(%L))', v_tenant, v_map -> v_tabla ->> 2);

        EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', v_tabla || '_select_tenant', v_tabla);
        EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', v_tabla || '_insert_modulo', v_tabla);
        EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', v_tabla || '_update_modulo', v_tabla);
        EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', v_tabla || '_delete_modulo', v_tabla);

        EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (%s)',
            v_tabla || '_select_tenant', v_tabla, v_tenant);
        EXECUTE format('CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK %s',
            v_tabla || '_insert_modulo', v_tabla, v_guard);
        EXECUTE format('CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING %s WITH CHECK %s',
            v_tabla || '_update_modulo', v_tabla, v_guard, v_guard);
        EXECUTE format('CREATE POLICY %I ON public.%I FOR DELETE TO authenticated USING %s',
            v_tabla || '_delete_modulo', v_tabla, v_guard);

        EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', v_tabla);
        EXECUTE format('REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.%I FROM authenticated', v_tabla);
    END LOOP;
END;
$$;

-- ---------------------------------------------------------------------------
-- 3. Tablas hijas: heredan la empresa de su cabecera
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS liquidacion_detalle_select_tenant ON public.liquidacion_detalle;
DROP POLICY IF EXISTS liquidacion_detalle_insert_modulo ON public.liquidacion_detalle;
DROP POLICY IF EXISTS liquidacion_detalle_update_modulo ON public.liquidacion_detalle;
DROP POLICY IF EXISTS liquidacion_detalle_delete_modulo ON public.liquidacion_detalle;

CREATE POLICY liquidacion_detalle_select_tenant ON public.liquidacion_detalle
    FOR SELECT TO authenticated
    USING (EXISTS (
        SELECT 1 FROM public.liquidacion l
         WHERE l.id_liquidacion = liquidacion_detalle.id_liquidacion
           AND public.sec_contrato_tenant_ok(l.id_contrato)
    ));
CREATE POLICY liquidacion_detalle_insert_modulo ON public.liquidacion_detalle
    FOR INSERT TO authenticated
    WITH CHECK (
        public.sec_permiso_modulo_escritura_ok('liquidaciones')
        AND EXISTS (
            SELECT 1 FROM public.liquidacion l
             WHERE l.id_liquidacion = liquidacion_detalle.id_liquidacion
               AND public.sec_contrato_tenant_ok(l.id_contrato)
        )
    );
CREATE POLICY liquidacion_detalle_update_modulo ON public.liquidacion_detalle
    FOR UPDATE TO authenticated
    USING (
        public.sec_permiso_modulo_escritura_ok('liquidaciones')
        AND EXISTS (
            SELECT 1 FROM public.liquidacion l
             WHERE l.id_liquidacion = liquidacion_detalle.id_liquidacion
               AND public.sec_contrato_tenant_ok(l.id_contrato)
        )
    )
    WITH CHECK (
        public.sec_permiso_modulo_escritura_ok('liquidaciones')
        AND EXISTS (
            SELECT 1 FROM public.liquidacion l
             WHERE l.id_liquidacion = liquidacion_detalle.id_liquidacion
               AND public.sec_contrato_tenant_ok(l.id_contrato)
        )
    );
CREATE POLICY liquidacion_detalle_delete_modulo ON public.liquidacion_detalle
    FOR DELETE TO authenticated
    USING (
        public.sec_permiso_modulo_escritura_ok('liquidaciones')
        AND EXISTS (
            SELECT 1 FROM public.liquidacion l
             WHERE l.id_liquidacion = liquidacion_detalle.id_liquidacion
               AND public.sec_contrato_tenant_ok(l.id_contrato)
        )
    );

DROP POLICY IF EXISTS ficha_validacion_detalle_select_tenant ON public.ficha_validacion_detalle;
DROP POLICY IF EXISTS ficha_validacion_detalle_insert_modulo ON public.ficha_validacion_detalle;
DROP POLICY IF EXISTS ficha_validacion_detalle_update_modulo ON public.ficha_validacion_detalle;
DROP POLICY IF EXISTS ficha_validacion_detalle_delete_modulo ON public.ficha_validacion_detalle;

CREATE POLICY ficha_validacion_detalle_select_tenant ON public.ficha_validacion_detalle
    FOR SELECT TO authenticated
    USING (EXISTS (
        SELECT 1 FROM public.ficha_validacion_resumen r
         WHERE r.id_ficha_validacion = ficha_validacion_detalle.id_ficha_validacion
           AND public.sec_persona_tenant_ok(r.id_persona)
    ));
CREATE POLICY ficha_validacion_detalle_insert_modulo ON public.ficha_validacion_detalle
    FOR INSERT TO authenticated
    WITH CHECK (
        public.sec_permiso_modulo_escritura_ok('empleados')
        AND EXISTS (
            SELECT 1 FROM public.ficha_validacion_resumen r
             WHERE r.id_ficha_validacion = ficha_validacion_detalle.id_ficha_validacion
               AND public.sec_persona_tenant_ok(r.id_persona)
        )
    );
CREATE POLICY ficha_validacion_detalle_update_modulo ON public.ficha_validacion_detalle
    FOR UPDATE TO authenticated
    USING (
        public.sec_permiso_modulo_escritura_ok('empleados')
        AND EXISTS (
            SELECT 1 FROM public.ficha_validacion_resumen r
             WHERE r.id_ficha_validacion = ficha_validacion_detalle.id_ficha_validacion
               AND public.sec_persona_tenant_ok(r.id_persona)
        )
    )
    WITH CHECK (
        public.sec_permiso_modulo_escritura_ok('empleados')
        AND EXISTS (
            SELECT 1 FROM public.ficha_validacion_resumen r
             WHERE r.id_ficha_validacion = ficha_validacion_detalle.id_ficha_validacion
               AND public.sec_persona_tenant_ok(r.id_persona)
        )
    );
CREATE POLICY ficha_validacion_detalle_delete_modulo ON public.ficha_validacion_detalle
    FOR DELETE TO authenticated
    USING (
        public.sec_permiso_modulo_escritura_ok('empleados')
        AND EXISTS (
            SELECT 1 FROM public.ficha_validacion_resumen r
             WHERE r.id_ficha_validacion = ficha_validacion_detalle.id_ficha_validacion
               AND public.sec_persona_tenant_ok(r.id_persona)
        )
    );

GRANT SELECT, INSERT, UPDATE, DELETE ON public.liquidacion_detalle, public.ficha_validacion_detalle TO authenticated;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.liquidacion_detalle, public.ficha_validacion_detalle FROM authenticated;

-- ---------------------------------------------------------------------------
-- 4. Catálogos globales: lectura para authenticated, escritura con 'parametros'
-- ---------------------------------------------------------------------------
DO $$
DECLARE
    t TEXT;
    v_guard CONSTANT TEXT := 'public.sec_permiso_modulo_escritura_ok(''parametros'')';
BEGIN
    FOREACH t IN ARRAY ARRAY['catalogo_lre', 'configuracion', 'motivo_inasistencia', 'tipo_movimiento', 'valores_flexibles'] LOOP
        IF to_regclass('public.' || t) IS NULL THEN
            CONTINUE;
        END IF;
        EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_select_authenticated', t);
        EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_insert_modulo', t);
        EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_update_modulo', t);
        EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_delete_modulo', t);

        EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING ((SELECT auth.role()) = ''authenticated'')',
            t || '_select_authenticated', t);
        EXECUTE format('CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK (%s)', t || '_insert_modulo', t, v_guard);
        EXECUTE format('CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING (%s) WITH CHECK (%s)', t || '_update_modulo', t, v_guard, v_guard);
        EXECUTE format('CREATE POLICY %I ON public.%I FOR DELETE TO authenticated USING (%s)', t || '_delete_modulo', t, v_guard);

        EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
        EXECUTE format('REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.%I FROM authenticated', t);
    END LOOP;
END;
$$;

-- ---------------------------------------------------------------------------
-- 5. audit_log: sin acceso desde el cliente
-- ---------------------------------------------------------------------------
REVOKE ALL ON public.audit_log FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.audit_log TO service_role;

-- ---------------------------------------------------------------------------
-- 6. nomina_periodo_diagnostico: por empresa
-- ---------------------------------------------------------------------------
ALTER TABLE public.nomina_periodo_diagnostico
    ADD COLUMN IF NOT EXISTS id_empresa INTEGER
        REFERENCES public.empresa (id_empresa) ON DELETE RESTRICT;
ALTER TABLE public.nomina_periodo_diagnostico
    ALTER COLUMN id_empresa SET DEFAULT public.current_user_empresa_id();

-- Filas previas: si hay una sola empresa, son de ella. Con varias empresas no se puede saber
-- de cuál eran: se desactivan y quedan invisibles (fallar cerrado); el diagnóstico se regenera
-- al volver a verificar el período.
DO $$
DECLARE
    v_empresas INTEGER;
    v_sin_empresa INTEGER;
BEGIN
    SELECT COUNT(*) INTO v_empresas FROM public.empresa;
    IF v_empresas = 1 THEN
        UPDATE public.nomina_periodo_diagnostico
           SET id_empresa = (SELECT e.id_empresa FROM public.empresa e)
         WHERE id_empresa IS NULL;
    ELSE
        UPDATE public.nomina_periodo_diagnostico
           SET activo = FALSE, estado = 'obsoleto', updated_at = NOW()
         WHERE id_empresa IS NULL AND activo;
    END IF;

    SELECT COUNT(*) INTO v_sin_empresa FROM public.nomina_periodo_diagnostico WHERE id_empresa IS NULL;
    IF v_sin_empresa = 0 THEN
        ALTER TABLE public.nomina_periodo_diagnostico ALTER COLUMN id_empresa SET NOT NULL;
    ELSE
        RAISE NOTICE 'SEC-09b: % diagnósticos sin empresa quedan inactivos e invisibles', v_sin_empresa;
    END IF;
END;
$$;

DROP INDEX IF EXISTS public.uq_nomina_periodo_diagnostico_activo;
CREATE UNIQUE INDEX uq_nomina_periodo_diagnostico_activo
    ON public.nomina_periodo_diagnostico (id_empresa, periodo)
    WHERE activo = TRUE;
DROP INDEX IF EXISTS public.idx_nomina_periodo_diagnostico_periodo;
CREATE INDEX idx_nomina_periodo_diagnostico_periodo
    ON public.nomina_periodo_diagnostico (id_empresa, periodo, verificado_en DESC);

DROP POLICY IF EXISTS nomina_periodo_diagnostico_select_tenant ON public.nomina_periodo_diagnostico;
DROP POLICY IF EXISTS nomina_periodo_diagnostico_insert_modulo ON public.nomina_periodo_diagnostico;
DROP POLICY IF EXISTS nomina_periodo_diagnostico_update_modulo ON public.nomina_periodo_diagnostico;
DROP POLICY IF EXISTS nomina_periodo_diagnostico_delete_modulo ON public.nomina_periodo_diagnostico;

CREATE POLICY nomina_periodo_diagnostico_select_tenant ON public.nomina_periodo_diagnostico
    FOR SELECT TO authenticated
    USING (id_empresa = (SELECT public.current_user_empresa_id()));
CREATE POLICY nomina_periodo_diagnostico_insert_modulo ON public.nomina_periodo_diagnostico
    FOR INSERT TO authenticated
    WITH CHECK (id_empresa = (SELECT public.current_user_empresa_id())
                AND public.sec_permiso_modulo_escritura_ok('nominas'));
CREATE POLICY nomina_periodo_diagnostico_update_modulo ON public.nomina_periodo_diagnostico
    FOR UPDATE TO authenticated
    USING (id_empresa = (SELECT public.current_user_empresa_id())
           AND public.sec_permiso_modulo_escritura_ok('nominas'))
    WITH CHECK (id_empresa = (SELECT public.current_user_empresa_id())
                AND public.sec_permiso_modulo_escritura_ok('nominas'));
CREATE POLICY nomina_periodo_diagnostico_delete_modulo ON public.nomina_periodo_diagnostico
    FOR DELETE TO authenticated
    USING (id_empresa = (SELECT public.current_user_empresa_id())
           AND public.sec_permiso_modulo_escritura_ok('nominas'));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.nomina_periodo_diagnostico TO authenticated;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.nomina_periodo_diagnostico FROM authenticated;

-- RPC: filtran por la empresa del JWT además de RLS, y rechazan sin empresa (42501).
CREATE OR REPLACE FUNCTION public.guardar_nomina_periodo_diagnostico(
    p_periodo TEXT,
    p_payload JSONB,
    p_fingerprint TEXT DEFAULT NULL
)
RETURNS public.nomina_periodo_diagnostico
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
    v_row public.nomina_periodo_diagnostico%ROWTYPE;
    v_usuario_id UUID := auth.uid();
    v_id_empresa INTEGER := public.current_user_empresa_id();
BEGIN
    IF v_usuario_id IS NULL OR v_id_empresa IS NULL THEN
        RAISE EXCEPTION 'guardar_nomina_periodo_diagnostico: empresa no identificada' USING ERRCODE = '42501';
    END IF;
    IF NOT public.sec_permiso_modulo_escritura_ok('nominas') THEN
        RAISE EXCEPTION 'guardar_nomina_periodo_diagnostico: sin permiso de escritura en nóminas' USING ERRCODE = '42501';
    END IF;

    UPDATE public.nomina_periodo_diagnostico
       SET activo = FALSE, estado = 'obsoleto', updated_at = NOW()
     WHERE id_empresa = v_id_empresa
       AND periodo = BTRIM(p_periodo)
       AND activo = TRUE;

    INSERT INTO public.nomina_periodo_diagnostico (
        id_empresa, periodo, estado, verificado_en, verificado_por, payload, fingerprint, activo
    )
    VALUES (
        v_id_empresa,
        BTRIM(p_periodo),
        'abierto',
        NOW(),
        v_usuario_id,
        COALESCE(p_payload, '{}'::JSONB),
        NULLIF(BTRIM(COALESCE(p_fingerprint, '')), ''),
        TRUE
    )
    RETURNING * INTO v_row;

    RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.obtener_nomina_periodo_diagnostico_activo(p_periodo TEXT)
RETURNS public.nomina_periodo_diagnostico
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
    SELECT *
      FROM public.nomina_periodo_diagnostico
     WHERE id_empresa = public.current_user_empresa_id()
       AND periodo = BTRIM(p_periodo)
       AND activo = TRUE
       AND estado = 'abierto'
     ORDER BY verificado_en DESC
     LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.cerrar_nomina_periodo_diagnostico(p_periodo TEXT, p_motivo TEXT DEFAULT NULL)
RETURNS public.nomina_periodo_diagnostico
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
    v_row public.nomina_periodo_diagnostico%ROWTYPE;
    v_id_empresa INTEGER := public.current_user_empresa_id();
BEGIN
    IF v_id_empresa IS NULL THEN
        RAISE EXCEPTION 'cerrar_nomina_periodo_diagnostico: empresa no identificada' USING ERRCODE = '42501';
    END IF;
    IF NOT public.sec_permiso_modulo_escritura_ok('nominas') THEN
        RAISE EXCEPTION 'cerrar_nomina_periodo_diagnostico: sin permiso de escritura en nóminas' USING ERRCODE = '42501';
    END IF;

    UPDATE public.nomina_periodo_diagnostico
       SET activo = FALSE,
           estado = 'resuelto',
           cerrado_en = NOW(),
           cerrado_motivo = NULLIF(BTRIM(COALESCE(p_motivo, '')), ''),
           updated_at = NOW()
     WHERE id_empresa = v_id_empresa
       AND periodo = BTRIM(p_periodo)
       AND activo = TRUE
    RETURNING * INTO v_row;

    RETURN v_row;
END;
$$;

-- ---------------------------------------------------------------------------
-- 7. Smoke
-- ---------------------------------------------------------------------------
DO $$
DECLARE
    v_lista TEXT;
BEGIN
    SELECT string_agg(c.relname, ', ')
      INTO v_lista
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND NOT c.relrowsecurity;
    IF v_lista IS NOT NULL THEN
        RAISE EXCEPTION 'SEC-09b smoke: tablas sin RLS: %', v_lista;
    END IF;

    SELECT string_agg(p.tablename || '.' || p.policyname, ', ')
      INTO v_lista
      FROM pg_policies p
     WHERE p.schemaname = 'public'
       AND (COALESCE(p.qual, '') IN ('true', '(true)') OR COALESCE(p.with_check, '') IN ('true', '(true)')
            OR p.roles && ARRAY['public', 'anon']::NAME[]);
    IF v_lista IS NOT NULL THEN
        RAISE EXCEPTION 'SEC-09b smoke: políticas permisivas: %', v_lista;
    END IF;
END;
$$;

COMMIT;
