-- SEC-09c (AUDIT-SEC-2026-12) — anon sin acceso a public, también para objetos futuros
--
-- Problema (verificado 2026-12-11 en staging):
--   - anon tenía SELECT/INSERT/UPDATE/DELETE/TRUNCATE en todas las tablas de public y EXECUTE
--     en 129 funciones, incluidas SECURITY DEFINER como eliminar_nomina_completa,
--     guardar_perfil_acceso o erp_etiqueta_usuario (devuelve el email de un usuario por UUID).
--   - SEC-02b y SEC-02c ya lo habían revocado, pero los default privileges del esquema
--     (`anon=arwdDxtm` en tablas, `anon=X` en funciones) se lo devuelven a todo objeto creado
--     o restaurado después. Así quedó staging al clonarse, y así nacería cualquier tabla nueva.
--
-- Cambio:
--   - REVOKE a anon y PUBLIC en tablas, secuencias y funciones de public. Única excepción:
--     portafolio_parametros_publicos() (portafolio público, solo parámetros legales).
--   - Antes de quitar EXECUTE a PUBLIC se concede explícitamente a authenticated donde hoy lo
--     tiene solo por PUBLIC: su acceso efectivo no cambia. No se usa GRANT ... ON ALL FUNCTIONS
--     porque desharía CALC-SRV-03 (funciones *_servidor reservadas a service_role).
--   - ALTER DEFAULT PRIVILEGES para el rol postgres (dueño de las migraciones): los objetos
--     nuevos ya no nacen con permisos para anon ni EXECUTE para PUBLIC.

BEGIN;

SET search_path = public;

SELECT pg_advisory_xact_lock(hashtext('SEC-09c-revoke-anon'));

-- 1. Preservar el EXECUTE efectivo de authenticated antes de revocar PUBLIC.
DO $$
DECLARE
    f RECORD;
    v_concedidas INTEGER := 0;
BEGIN
    FOR f IN
        SELECT p.oid, p.oid::regprocedure AS firma
          FROM pg_proc p
          JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public'
           AND p.prokind IN ('f', 'p')
           AND has_function_privilege('authenticated', p.oid, 'EXECUTE')
           AND NOT EXISTS (
               SELECT 1
                 FROM aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) a
                WHERE a.grantee = 'authenticated'::regrole
                  AND a.privilege_type = 'EXECUTE'
           )
           -- Las extensiones (unaccent) administran sus propios permisos.
           AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')
    LOOP
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f.firma);
        v_concedidas := v_concedidas + 1;
    END LOOP;
    RAISE NOTICE 'SEC-09c: EXECUTE explícito a authenticated en % funciones', v_concedidas;
END;
$$;

-- 2. Revocar a anon y PUBLIC.
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;

DO $$
DECLARE
    f RECORD;
BEGIN
    FOR f IN
        SELECT p.oid::regprocedure AS firma
          FROM pg_proc p
          JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public'
           AND p.prokind IN ('f', 'p')
           AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')
    LOOP
        EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon', f.firma);
    END LOOP;
END;
$$;

GRANT EXECUTE ON FUNCTION public.portafolio_parametros_publicos() TO anon;

-- 3. Objetos futuros creados por postgres (migraciones).
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON TABLES FROM anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

-- 4. Smoke
DO $$
DECLARE
    v_lista TEXT;
BEGIN
    SELECT string_agg(c.relname, ', ')
      INTO v_lista
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public'
       AND c.relkind IN ('r', 'p', 'v', 'm', 'S')
       AND (has_table_privilege('anon', c.oid, 'SELECT')
            OR has_table_privilege('anon', c.oid, 'INSERT')
            OR has_table_privilege('anon', c.oid, 'UPDATE')
            OR has_table_privilege('anon', c.oid, 'DELETE'));
    IF v_lista IS NOT NULL THEN
        RAISE EXCEPTION 'SEC-09c smoke: anon aún tiene permisos en: %', v_lista;
    END IF;

    SELECT string_agg(p.proname, ', ')
      INTO v_lista
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public'
       AND has_function_privilege('anon', p.oid, 'EXECUTE')
       AND p.proname <> 'portafolio_parametros_publicos'
       AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e');
    IF v_lista IS NOT NULL THEN
        RAISE EXCEPTION 'SEC-09c smoke: anon aún ejecuta: %', v_lista;
    END IF;

    -- CALC-SRV-03 intacto: authenticated no ejecuta las funciones reservadas al servidor.
    IF has_function_privilege('authenticated', 'public.erp_iniciar_calculo_servidor(jsonb)', 'EXECUTE') THEN
        RAISE EXCEPTION 'SEC-09c smoke: authenticated recuperó EXECUTE en erp_iniciar_calculo_servidor';
    END IF;
END;
$$;

COMMIT;
