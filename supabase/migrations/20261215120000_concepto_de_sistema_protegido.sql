-- =============================================================================
-- CONC-SIS-01 — Conceptos de sistema: marca y protección en la base
-- Fecha: 2026-12-15
--
-- Problema: «Sueldo base», «Horas extra» y «Gratificación» figuraban como
-- conceptos de usuario. Quien tenga permiso de escritura en Conceptos podía
-- cambiarles el tipo, la imponibilidad o el código LRE, o borrarlos. Solo la
-- pantalla lo evitaba.
--
-- Solución:
--   1. Marca los tres conceptos con es_sistema = TRUE (por código).
--   2. Un trigger rechaza, para los roles de la aplicación, modificar o borrar
--      un concepto de sistema y crear o marcar conceptos como de sistema.
--      Las migraciones (dueño de la tabla) sí pueden cambiarlos.
--
-- No cambia el cálculo. «Horas extra» se sigue cargando como movimiento del mes:
-- lo protegido es la definición del concepto, no su uso.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '10s';
SELECT pg_advisory_xact_lock(hashtext('CONC-SIS-01'));

DO $$
BEGIN
  IF (
    SELECT COUNT(*) FROM public.concepto
    WHERE codigo IN ('SUELDO_BASE', 'HORAS_EXTRAS', 'GRATIFICACION')
  ) <> 3 THEN
    RAISE EXCEPTION 'CONC-SIS-01: faltan conceptos base (SUELDO_BASE, HORAS_EXTRAS, GRATIFICACION). No se cambió nada.';
  END IF;
END $$;

UPDATE public.concepto
SET es_sistema = TRUE
WHERE codigo IN ('SUELDO_BASE', 'HORAS_EXTRAS', 'GRATIFICACION')
  AND es_sistema IS DISTINCT FROM TRUE;

-- SECURITY INVOKER a propósito: CURRENT_USER debe ser quien escribe. Con
-- SECURITY DEFINER sería siempre el dueño y el control no rechazaría a nadie.
CREATE OR REPLACE FUNCTION public.trg_concepto_proteger_sistema()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF CURRENT_USER IN ('postgres', 'supabase_admin') THEN
    RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.es_sistema THEN
      RAISE EXCEPTION 'CONCEPTO_SISTEMA_PROTEGIDO: no se pueden crear conceptos de sistema.'
        USING ERRCODE = 'P0001';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    IF OLD.es_sistema THEN
      RAISE EXCEPTION 'CONCEPTO_SISTEMA_PROTEGIDO: no se puede eliminar un concepto de sistema.'
        USING ERRCODE = 'P0001';
    END IF;
    RETURN OLD;
  END IF;

  IF (OLD.es_sistema OR NEW.es_sistema) AND NEW IS DISTINCT FROM OLD THEN
    RAISE EXCEPTION 'CONCEPTO_SISTEMA_PROTEGIDO: no se puede modificar un concepto de sistema.'
      USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.trg_concepto_proteger_sistema() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_concepto_proteger_sistema ON public.concepto;
CREATE TRIGGER trg_concepto_proteger_sistema
  BEFORE INSERT OR UPDATE OR DELETE ON public.concepto
  FOR EACH ROW EXECUTE FUNCTION public.trg_concepto_proteger_sistema();

COMMENT ON COLUMN public.concepto.es_sistema IS
  'CONC-SIS-01: concepto base del ERP. La aplicación no puede modificarlo ni eliminarlo; solo una migración.';

DO $$
BEGIN
  IF (SELECT COUNT(*) FROM public.concepto WHERE es_sistema) < 3 THEN
    RAISE EXCEPTION 'SMOKE CONC-SIS-01: los conceptos base no quedaron marcados';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_trigger
    WHERE tgrelid = 'public.concepto'::REGCLASS
      AND tgname = 'trg_concepto_proteger_sistema'
      AND tgenabled = 'O'
  ) THEN
    RAISE EXCEPTION 'SMOKE CONC-SIS-01: falta el trigger de protección';
  END IF;
END $$;

COMMIT;
