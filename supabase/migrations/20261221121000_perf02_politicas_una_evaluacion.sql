-- =============================================================================
-- PERF-02 — Las políticas evalúan sesión y permiso una vez por consulta, no por fila
-- Fecha: 2026-12-21
--
-- Problema: 65 políticas llamaban a current_user_empresa_id() y más de 200 a funciones de
-- permiso directamente. Postgres las ejecuta por cada fila, aunque el resultado no cambie
-- durante la consulta. Desde SEC-11 cada permiso además consulta auth.users y perfil_acceso.
--
-- Cambio: esas llamadas quedan como (SELECT funcion()), que se evalúa una sola vez (InitPlan).
-- La condición es la misma. Solo se tocan funciones STABLE cuyo argumento es una constante; las
-- que reciben una columna (sec_contrato_tenant_ok, sec_persona_tenant_ok…) dependen de la fila.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '10s';
SET LOCAL search_path = public;
SELECT pg_advisory_xact_lock(hashtext('PERF-02'));

DO $$
DECLARE
    -- Sin argumentos o con un texto constante, y que no esté ya dentro de un SELECT.
    c_patron CONSTANT TEXT :=
        '(?<!SELECT )\m((?:current_user_empresa_id|erp_es_admin_sistema|sec_movvar_escritura_ok|auth\.role|auth\.uid|auth\.jwt)\(\)'
        || '|sec_permiso_modulo_escritura_ok\(''[a-z_]+''::text\))';
    v_pol RECORD;
    v_using TEXT;
    v_check TEXT;
    v_total INTEGER := 0;
    v_pendientes INTEGER;
BEGIN
    FOR v_pol IN
        SELECT tablename, policyname, qual, with_check
          FROM pg_policies
         WHERE schemaname = 'public'
           AND (qual ~ c_patron OR with_check ~ c_patron)
    LOOP
        v_using := regexp_replace(v_pol.qual, c_patron, '(SELECT \1)', 'g');
        v_check := regexp_replace(v_pol.with_check, c_patron, '(SELECT \1)', 'g');
        EXECUTE format('ALTER POLICY %I ON public.%I', v_pol.policyname, v_pol.tablename)
            || COALESCE(' USING (' || v_using || ')', '')
            || COALESCE(' WITH CHECK (' || v_check || ')', '');
        v_total := v_total + 1;
    END LOOP;

    SELECT COUNT(*) INTO v_pendientes
      FROM pg_policies
     WHERE schemaname = 'public'
       AND (qual ~ c_patron OR with_check ~ c_patron);
    IF v_pendientes > 0 THEN
        RAISE EXCEPTION 'PERF-02 smoke: quedan % políticas con llamadas por fila', v_pendientes;
    END IF;
    RAISE NOTICE 'PERF-02: % políticas actualizadas', v_total;
END;
$$;

COMMIT;
