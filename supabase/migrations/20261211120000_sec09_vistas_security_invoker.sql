-- SEC-09 (AUDIT-SEC-2026-12) — Vistas que saltaban RLS
--
-- Problema (verificado 2026-12-11 en staging, transacción READ ONLY con ROLLBACK):
--   - vw_persona_factores y v_nomina_estado_periodo son de `postgres`, que tiene BYPASSRLS,
--     y no tenían security_invoker. La vista se ejecutaba con los privilegios del dueño, así
--     que las políticas de persona, contrato, remuneración, previsión y salud no se aplicaban.
--   - Como `anon` (solo la clave publicable del bundle, sin iniciar sesión): persona devolvía 0
--     filas y vw_persona_factores 19, con RUT, nombre, contacto, sueldo base, AFP y salud.
--   - Como `authenticated`, la vista mostraba filas de otras empresas.
--
-- Cambio:
--   - security_invoker = true: la vista se evalúa con el rol de quien consulta y aplica el RLS
--     de cada tabla base. Todas las tablas base ya tienen política SELECT para authenticated
--     (por empresa o de catálogo), por eso la app sigue viendo lo mismo de su empresa.
--   - Solo SELECT para authenticated; nada para anon.
--
-- service_role (scripts de seed y diagnóstico) no cambia: salta RLS igual que antes.

BEGIN;

SET search_path = public;

ALTER VIEW public.vw_persona_factores SET (security_invoker = TRUE);
ALTER VIEW public.v_nomina_estado_periodo SET (security_invoker = TRUE);

REVOKE ALL ON public.vw_persona_factores FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.v_nomina_estado_periodo FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.vw_persona_factores TO authenticated;
GRANT SELECT ON public.v_nomina_estado_periodo TO authenticated;
GRANT SELECT ON public.vw_persona_factores TO service_role;
GRANT SELECT ON public.v_nomina_estado_periodo TO service_role;

-- Smoke: ninguna vista de public queda sin security_invoker ni legible por anon.
DO $$
DECLARE
    v_vista TEXT;
BEGIN
    SELECT string_agg(c.relname, ', ')
      INTO v_vista
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public'
       AND c.relkind = 'v'
       AND NOT (COALESCE(c.reloptions, '{}') && ARRAY['security_invoker=true', 'security_invoker=on']);
    IF v_vista IS NOT NULL THEN
        RAISE EXCEPTION 'SEC-09 smoke: vistas sin security_invoker: %', v_vista;
    END IF;

    SELECT string_agg(c.relname, ', ')
      INTO v_vista
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public'
       AND c.relkind IN ('v', 'm')
       AND has_table_privilege('anon', c.oid, 'SELECT');
    IF v_vista IS NOT NULL THEN
        RAISE EXCEPTION 'SEC-09 smoke: anon aún lee las vistas: %', v_vista;
    END IF;
END;
$$;

COMMIT;
