-- =============================================================================
-- USO-02: quien abre una demo también dice qué usa su empresa
-- Fecha: 2027-01-12
--
-- Cambio: empresa_uso_guardar() acepta, además de quien edita Parámetros, al usuario de una demo
-- (DEMO-01) con la cuenta activa. La demo no edita Parámetros porque son comunes a toda la base,
-- pero estas respuestas son solo de su empresa ficticia y no cambian ningún cálculo.
--
-- `demo_vence` va en app_metadata: lo escribe solo el servidor al crear la demo (SEC-07). En
-- producción nadie lo tiene, así que ahí no cambia nada.
-- Depende de USO-01 (20270110120000).
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '10s';
SET LOCAL search_path = public;
SELECT pg_advisory_xact_lock(hashtext('USO-01'));

DO $$
BEGIN
    IF TO_REGCLASS('public.empresa_uso') IS NULL THEN
        RAISE EXCEPTION 'USO-02 necesita USO-01: aplique primero 20270110120000_uso01_preguntas_empresa.sql.';
    END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.empresa_uso_guardar(p_respuestas JSONB)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_empresa INTEGER := public.current_user_empresa_id();
    v_demo    BOOLEAN := COALESCE(auth.jwt() -> 'app_metadata' ->> 'demo_vence', '') <> ''
        AND EXISTS (SELECT 1 FROM public.sec_acceso_actual() a WHERE a.rol IS NOT NULL);
BEGIN
    IF v_empresa IS NULL
       OR NOT (v_demo OR COALESCE(public.sec_permiso_modulo('parametros', 'editar'), FALSE)) THEN
        RAISE EXCEPTION 'No tiene permiso para cambiar estos datos.' USING ERRCODE = '42501';
    END IF;
    IF public.empresa_uso_valido(p_respuestas) IS NOT TRUE THEN
        RAISE EXCEPTION 'Las respuestas no son válidas.' USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.empresa_uso AS u (id_empresa, respuestas, respondido_por)
    VALUES (v_empresa, p_respuestas, auth.uid())
    ON CONFLICT (id_empresa) DO UPDATE
       SET respuestas = EXCLUDED.respuestas,
           respondido_en = NOW(),
           respondido_por = EXCLUDED.respondido_por;
END;
$$;

COMMIT;
