-- SEC-09e (AUDIT-SEC-2026-12) — authenticated sin TRUNCATE, y mismos permisos en staging y producción
--
-- Problema (verificado 2026-12-13 en staging y producción, solo lectura):
--   - authenticated tenía TRUNCATE en 91 tablas de public. RLS no se aplica a TRUNCATE: lo único
--     que lo controla es el GRANT. PostgREST no lo ofrece, así que no era explotable desde la
--     app; se quita como defensa en profundidad. SEC-09b ya lo había quitado en sus 17 tablas.
--   - Los default privileges de postgres se lo daban también a cada tabla nueva.
--   - Staging tenía 10 permisos de escritura que producción no tiene. Ninguna política RLS los
--     respalda, así que no permitían escribir, pero ocultaban el 42501 que sí da producción.
--
-- Cambio:
--   1. REVOKE TRUNCATE a authenticated en todas las tablas de public.
--   2. ALTER DEFAULT PRIVILEGES: las tablas nuevas de postgres nacen sin TRUNCATE para él.
--   3. REVOKE de los 10 permisos sobrantes (en producción no cambia nada: ya no están).
--
-- No cambia: SELECT/INSERT/UPDATE/DELETE del resto de las tablas ni service_role.
-- guardar_nomina_calculo_snapshot_impl hace TRUNCATE solo de una tabla temporal que crea quien
-- la ejecuta (es su dueño), por eso no necesita este permiso.

BEGIN;

SET search_path = public;

SELECT pg_advisory_xact_lock(hashtext('SEC-09e-revoke-truncate'));

-- 1. Tablas existentes
REVOKE TRUNCATE ON ALL TABLES IN SCHEMA public FROM authenticated;

-- 2. Tablas futuras creadas por postgres (migraciones)
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE TRUNCATE ON TABLES FROM authenticated;

-- 3. Permisos que solo tenía staging
REVOKE INSERT, UPDATE, DELETE
    ON public.catalogo_previred, public.motivo_ausencia, public.regla_concepto_calculo
    FROM authenticated;
REVOKE DELETE ON public.novedad_remuneracion_periodo FROM authenticated;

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
       AND c.relkind IN ('r', 'p')
       AND has_table_privilege('authenticated', c.oid, 'TRUNCATE');
    IF v_lista IS NOT NULL THEN
        RAISE EXCEPTION 'SEC-09e smoke: authenticated aún tiene TRUNCATE en: %', v_lista;
    END IF;

    IF EXISTS (
        SELECT 1
          FROM pg_default_acl d, aclexplode(d.defaclacl) a
         WHERE d.defaclrole = 'postgres'::REGROLE
           AND d.defaclnamespace IN (0, 'public'::REGNAMESPACE)
           AND d.defaclobjtype = 'r'
           AND a.grantee = 'authenticated'::REGROLE
           AND a.privilege_type = 'TRUNCATE'
    ) THEN
        RAISE EXCEPTION 'SEC-09e smoke: las tablas nuevas aún nacen con TRUNCATE para authenticated';
    END IF;

    SELECT string_agg(t || '.' || p, ', ')
      INTO v_lista
      FROM (VALUES
               ('catalogo_previred', 'INSERT'), ('catalogo_previred', 'UPDATE'), ('catalogo_previred', 'DELETE'),
               ('motivo_ausencia', 'INSERT'), ('motivo_ausencia', 'UPDATE'), ('motivo_ausencia', 'DELETE'),
               ('regla_concepto_calculo', 'INSERT'), ('regla_concepto_calculo', 'UPDATE'), ('regla_concepto_calculo', 'DELETE'),
               ('novedad_remuneracion_periodo', 'DELETE')
           ) AS sobrantes (t, p)
     WHERE has_table_privilege('authenticated', format('public.%I', t), p);
    IF v_lista IS NOT NULL THEN
        RAISE EXCEPTION 'SEC-09e smoke: authenticated conserva permisos sobrantes: %', v_lista;
    END IF;

    -- La app sigue leyendo los catálogos y creando y editando novedades.
    IF NOT (has_table_privilege('authenticated', 'public.catalogo_previred', 'SELECT')
            AND has_table_privilege('authenticated', 'public.motivo_ausencia', 'SELECT')
            AND has_table_privilege('authenticated', 'public.regla_concepto_calculo', 'SELECT')
            AND has_table_privilege('authenticated', 'public.novedad_remuneracion_periodo', 'SELECT')
            AND has_table_privilege('authenticated', 'public.novedad_remuneracion_periodo', 'INSERT')
            AND has_table_privilege('authenticated', 'public.novedad_remuneracion_periodo', 'UPDATE')) THEN
        RAISE EXCEPTION 'SEC-09e smoke: authenticated perdió un permiso que la app usa';
    END IF;
END;
$$;

COMMIT;
