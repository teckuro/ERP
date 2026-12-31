-- =============================================================================
-- USO-01: qué usa cada empresa, para ocultar en la pantalla lo que no le sirve
-- Fecha: 2027-01-10
--
-- Cambio:
--   - empresa_uso: una fila por empresa con sus respuestas (sí o no por tema). Un tema sin
--     respuesta no oculta nada, y una empresa sin fila todavía no responde.
--   - La app solo lee su empresa. Escribe por empresa_uso_guardar(), con permiso para editar
--     Parámetros.
--
-- No cambia ningún cálculo ni permiso: solo guarda lo que la pantalla muestra u oculta.
-- Depende de SEC-11 (20261218120000).
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '10s';
SET LOCAL search_path = public;
SELECT pg_advisory_xact_lock(hashtext('USO-01'));

DO $$
BEGIN
    IF TO_REGPROCEDURE('public.sec_permiso_modulo(text, text)') IS NULL THEN
        RAISE EXCEPTION 'USO-01 necesita SEC-11: aplique primero 20261218120000_sec11_una_sola_fuente_de_permisos.sql.';
    END IF;
END;
$$;

-- Los mismos temas que TEMAS_USO en uso-empresa.rules.ts.
CREATE OR REPLACE FUNCTION public.empresa_uso_valido(p_respuestas JSONB)
RETURNS BOOLEAN
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
    SELECT CASE WHEN JSONB_TYPEOF(p_respuestas) = 'object' THEN
        NOT EXISTS (
            SELECT 1
              FROM JSONB_EACH(p_respuestas) r
             WHERE r.key NOT IN ('variables', 'trabajo_pesado', 'zona_extrema', 'casa_particular',
                                 'tecnico_extranjero', 'honorarios')
                OR JSONB_TYPEOF(r.value) <> 'boolean')
        ELSE FALSE END;
$$;

CREATE TABLE IF NOT EXISTS public.empresa_uso (
    id_empresa     INTEGER PRIMARY KEY REFERENCES public.empresa (id_empresa),
    respuestas     JSONB NOT NULL CHECK (public.empresa_uso_valido(respuestas)),
    respondido_en  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    respondido_por UUID
);

COMMENT ON TABLE public.empresa_uso IS
    'USO-01: qué usa la empresa. Solo oculta opciones en la pantalla. No es un permiso.';

ALTER TABLE public.empresa_uso ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.empresa_uso FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.empresa_uso FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.empresa_uso TO service_role;
GRANT SELECT (id_empresa, respuestas) ON TABLE public.empresa_uso TO authenticated;

DROP POLICY IF EXISTS empresa_uso_select_empresa ON public.empresa_uso;
CREATE POLICY empresa_uso_select_empresa ON public.empresa_uso
    FOR SELECT TO authenticated
    USING (id_empresa = (SELECT public.current_user_empresa_id()));

-- Sin módulo: basta ser un usuario activo de la empresa.
DROP POLICY IF EXISTS empresa_uso_usuario_activo ON public.empresa_uso;
CREATE POLICY empresa_uso_usuario_activo ON public.empresa_uso
    AS RESTRICTIVE FOR SELECT TO authenticated
    USING ((SELECT EXISTS (SELECT 1 FROM public.sec_acceso_actual() a WHERE a.rol IS NOT NULL)));

CREATE OR REPLACE FUNCTION public.empresa_uso_guardar(p_respuestas JSONB)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_empresa INTEGER := public.current_user_empresa_id();
BEGIN
    IF v_empresa IS NULL OR NOT public.sec_permiso_modulo('parametros', 'editar') THEN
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

REVOKE ALL ON FUNCTION public.empresa_uso_valido(JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.empresa_uso_valido(JSONB) TO service_role;
REVOKE ALL ON FUNCTION public.empresa_uso_guardar(JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.empresa_uso_guardar(JSONB) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';

COMMIT;
