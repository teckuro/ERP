-- =============================================================================
-- PAG-02 — Cuenta de origen del archivo de pagos
-- Fecha: 2026-12-29
--
-- Cambio: la planilla de Santander pide el número de la cuenta de la empresa, que la
-- app no puede leer. pago_archivo_origen() lo entrega solo para armar el archivo, con
-- los mismos permisos que descargar su contenido.
--
-- Depende de PAG-01 (20261227120000_pag01_pagos.sql).
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '10s';

DO $$
BEGIN
    IF TO_REGPROCEDURE('public.pago_archivo_bloquear(bigint)') IS NULL THEN
        RAISE EXCEPTION 'PAG-02 necesita PAG-01: aplique primero 20261227120000_pag01_pagos.sql.';
    END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.pago_archivo_origen(p_id BIGINT)
RETURNS TABLE (banco_codigo TEXT, numero_cuenta TEXT)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v public.pago_archivo%ROWTYPE;
BEGIN
    v := public.pago_archivo_bloquear(p_id);
    IF v.estado = 'anulado' THEN
        RAISE EXCEPTION 'El archivo está anulado.';
    END IF;
    RETURN QUERY
    SELECT b.codigo_sbif::TEXT, c.numero
      FROM public.pago_cuenta_empresa c
      JOIN public.banco b ON b.id_banco = c.id_banco
     WHERE c.id_cuenta_empresa = v.id_cuenta_empresa AND c.id_empresa = v.id_empresa;
END;
$$;

REVOKE ALL ON FUNCTION public.pago_archivo_origen(BIGINT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pago_archivo_origen(BIGINT) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';

COMMIT;
