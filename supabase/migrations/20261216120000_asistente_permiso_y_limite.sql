-- =============================================================================
-- ASIS-01 — Asistente (Preguntor): permiso propio y límite de uso persistido
-- Fecha: 2026-12-16
--
-- Problema: el Preguntor no tenía permiso propio, y su límite de uso vivía en la
-- memoria de cada instancia de la Edge Function, así que se reiniciaba con ella.
--
-- Solución: la Edge Function llama, con el token de quien pregunta, a
-- asistente_consumir_consulta(). La función revisa el permiso «asistente» del
-- perfil y descuenta la consulta en una sola sentencia atómica.
--   - Límite: 10 consultas por minuto y usuario (el mismo de antes).
--   - Permiso: «ver» del módulo «asistente». Sin ajuste en el perfil, se permite,
--     como hasta ahora.
--   - No guarda la pregunta ni la respuesta: solo el usuario y el contador.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '10s';
SELECT pg_advisory_xact_lock(hashtext('ASIS-01'));

CREATE TABLE IF NOT EXISTS public.asistente_uso (
  id_usuario UUID PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  ventana_inicio TIMESTAMPTZ NOT NULL,
  cantidad INTEGER NOT NULL CHECK (cantidad > 0)
);

COMMENT ON TABLE public.asistente_uso IS
  'ASIS-01: contador de consultas al asistente por usuario. Solo lo escribe asistente_consumir_consulta().';

-- Sin políticas a propósito: nadie lee ni reinicia su contador desde la aplicación.
ALTER TABLE public.asistente_uso ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.asistente_uso FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.asistente_consumir_consulta()
RETURNS TABLE (estado TEXT, reintentar_en_segundos INTEGER)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  c_limite CONSTANT INTEGER := 10;
  c_ventana CONSTANT INTERVAL := INTERVAL '60 seconds';
  v_usuario UUID := auth.uid();
  v_empresa INTEGER := public.current_user_empresa_id();
  v_id_perfil INTEGER;
  v_ajuste JSONB;
  v_ahora TIMESTAMPTZ := CLOCK_TIMESTAMP();
  v_inicio TIMESTAMPTZ;
  v_cantidad INTEGER;
BEGIN
  IF v_usuario IS NULL OR v_empresa IS NULL THEN
    RETURN QUERY SELECT 'sin_permiso'::TEXT, 0;
    RETURN;
  END IF;

  v_id_perfil := NULLIF(auth.jwt() -> 'app_metadata' ->> 'id_perfil', '')::INTEGER;
  IF v_id_perfil IS NOT NULL THEN
    SELECT p.permisos -> 'asistente'
    INTO v_ajuste
    FROM public.perfil_acceso p
    WHERE p.id_perfil = v_id_perfil
      AND p.id_empresa = v_empresa
      AND p.activo;

    IF v_ajuste IS NOT NULL
      AND NOT COALESCE((v_ajuste ->> 'ver')::BOOLEAN, TRUE)
      AND NOT COALESCE((v_ajuste ->> 'editar')::BOOLEAN, FALSE)
    THEN
      RETURN QUERY SELECT 'sin_permiso'::TEXT, 0;
      RETURN;
    END IF;
  END IF;

  INSERT INTO public.asistente_uso AS u (id_usuario, ventana_inicio, cantidad)
  VALUES (v_usuario, v_ahora, 1)
  ON CONFLICT (id_usuario) DO UPDATE
  SET
    cantidad = CASE
      WHEN u.ventana_inicio <= v_ahora - c_ventana THEN 1
      -- Tope en límite + 1: insistir no alarga la espera ni desborda el contador.
      ELSE LEAST(u.cantidad + 1, c_limite + 1)
    END,
    ventana_inicio = CASE
      WHEN u.ventana_inicio <= v_ahora - c_ventana THEN v_ahora
      ELSE u.ventana_inicio
    END
  RETURNING u.ventana_inicio, u.cantidad INTO v_inicio, v_cantidad;

  IF v_cantidad > c_limite THEN
    RETURN QUERY SELECT
      'limite'::TEXT,
      GREATEST(1, CEIL(EXTRACT(EPOCH FROM (v_inicio + c_ventana - v_ahora)))::INTEGER);
    RETURN;
  END IF;

  RETURN QUERY SELECT 'ok'::TEXT, 0;
END;
$$;

COMMENT ON FUNCTION public.asistente_consumir_consulta() IS
  'ASIS-01: revisa el permiso «asistente» de quien llama y descuenta una consulta. Estados: ok, sin_permiso, limite.';

REVOKE ALL ON FUNCTION public.asistente_consumir_consulta() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.asistente_consumir_consulta() TO authenticated;

DO $$
BEGIN
  IF HAS_TABLE_PRIVILEGE('authenticated', 'public.asistente_uso', 'SELECT')
    OR HAS_TABLE_PRIVILEGE('authenticated', 'public.asistente_uso', 'UPDATE')
    OR HAS_TABLE_PRIVILEGE('anon', 'public.asistente_uso', 'SELECT')
  THEN
    RAISE EXCEPTION 'SMOKE ASIS-01: la aplicación no debe acceder a asistente_uso';
  END IF;
  IF HAS_FUNCTION_PRIVILEGE('anon', 'public.asistente_consumir_consulta()', 'EXECUTE') THEN
    RAISE EXCEPTION 'SMOKE ASIS-01: anon no debe ejecutar asistente_consumir_consulta';
  END IF;
END $$;

COMMIT;
