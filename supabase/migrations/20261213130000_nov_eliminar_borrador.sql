-- NOV-DEL-01 — Eliminar una novedad del mes en borrador
--
-- Problema (verificado 2026-12-13 en staging y producción, solo lectura):
--   - La app tiene la operación eliminarSoloBorrador, pero novedad_remuneracion_periodo no tiene
--     política de DELETE ni, desde SEC-09e, el permiso. El borrado nunca funcionó en la base.
--
-- Cambio:
--   - GRANT DELETE a authenticated y política de DELETE: solo filas en 'borrador', de la empresa
--     del usuario y con permiso de escritura en 'movimientos' (la misma regla que INSERT y
--     UPDATE de SEC-08). Las demás se anulan, no se borran: conservan su historial.
--
-- Requiere SEC-09e (20261213120000), que quita este permiso: si se aplicara después, lo desharía.
-- Por eso esta migración se niega a correr si SEC-09e falta.

BEGIN;

SET search_path = public;

SELECT pg_advisory_xact_lock(hashtext('NOV-DEL-01-eliminar-borrador'));

DO $$
BEGIN
    IF has_table_privilege('authenticated', 'public.novedad_remuneracion_periodo', 'TRUNCATE') THEN
        RAISE EXCEPTION 'NOV-DEL-01: aplique antes SEC-09e (20261213120000)';
    END IF;
END;
$$;

DROP POLICY IF EXISTS novedades_mensuales_delete_borrador ON public.novedad_remuneracion_periodo;

CREATE POLICY novedades_mensuales_delete_borrador
    ON public.novedad_remuneracion_periodo
    FOR DELETE TO authenticated
    USING (
        estado = 'borrador'
        AND (
            public.sec_contrato_tenant_ok(id_contrato)
            OR (id_contrato IS NULL AND public.sec_persona_tenant_ok(id_persona))
        )
        AND public.sec_permiso_modulo_escritura_ok('movimientos')
    );

GRANT DELETE ON public.novedad_remuneracion_periodo TO authenticated;

-- Smoke
DO $$
BEGIN
    IF (SELECT COUNT(*)
          FROM pg_policies
         WHERE schemaname = 'public'
           AND tablename = 'novedad_remuneracion_periodo'
           AND cmd IN ('DELETE', 'ALL')) <> 1 THEN
        RAISE EXCEPTION 'NOV-DEL-01 smoke: se esperaba una sola política de DELETE';
    END IF;

    IF NOT has_table_privilege('authenticated', 'public.novedad_remuneracion_periodo', 'DELETE')
       OR has_table_privilege('anon', 'public.novedad_remuneracion_periodo', 'DELETE') THEN
        RAISE EXCEPTION 'NOV-DEL-01 smoke: permisos de DELETE incorrectos';
    END IF;
END;
$$;

COMMIT;
