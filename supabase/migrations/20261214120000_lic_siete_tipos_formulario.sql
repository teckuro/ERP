-- LIC-TIPOS-01 (backlog I4) — Los 7 tipos del formulario de licencia médica
--
-- Problema:
--   - licencia_medica.tipo aceptaba 4 valores, uno de ellos 'paternal'. El permiso paternal
--     (art. 195 del Código del Trabajo) no es una licencia médica, y faltaban 4 tipos.
--
-- Cambio: el CHECK acepta los 7 tipos del formulario, en su orden:
--   1 comun               Enfermedad o accidente común
--   2 prorroga_preventiva Prórroga de medicina preventiva
--   3 maternal            Licencia maternal pre y postnatal
--   4 hijo_menor          Enfermedad grave de hijo menor de un año
--   5 accidente           Accidente del trabajo o del trayecto
--   6 enf_profesional     Enfermedad profesional
--   7 patologia_embarazo  Patología del embarazo
--   Los valores 'comun', 'accidente' y 'maternal' conservan su código.
--   El motivo LICENCIA_ACCIDENTE cubre también la enfermedad profesional (Ley 16.744).
--
-- Si alguna licencia usa 'paternal', la migración se detiene sin cambiar nada: hay que decidir
-- caso a caso. Verificado 2026-12-13: 0 licencias en staging y en producción.

BEGIN;

SET search_path = public;

SELECT pg_advisory_xact_lock(hashtext('LIC-TIPOS-01'));

DO $$
DECLARE
    v_total INTEGER;
BEGIN
    SELECT COUNT(*) INTO v_total FROM public.licencia_medica WHERE tipo = 'paternal';
    IF v_total > 0 THEN
        RAISE EXCEPTION 'LIC-TIPOS-01: hay % licencias de tipo paternal; reclasifíquelas antes', v_total;
    END IF;
END;
$$;

ALTER TABLE public.licencia_medica DROP CONSTRAINT IF EXISTS licencia_medica_tipo_check;

ALTER TABLE public.licencia_medica
    ADD CONSTRAINT licencia_medica_tipo_check CHECK (
        tipo IN (
            'comun',
            'prorroga_preventiva',
            'maternal',
            'hijo_menor',
            'accidente',
            'enf_profesional',
            'patologia_embarazo'
        )
    );

UPDATE public.motivo_ausencia
   SET nombre = 'Licencia por accidente del trabajo o enfermedad profesional'
 WHERE codigo = 'LICENCIA_ACCIDENTE';

-- Smoke
DO $$
DECLARE
    v_def TEXT;
BEGIN
    SELECT pg_get_constraintdef(oid)
      INTO v_def
      FROM pg_constraint
     WHERE conrelid = 'public.licencia_medica'::REGCLASS
       AND conname = 'licencia_medica_tipo_check';

    IF v_def IS NULL OR v_def LIKE '%paternal%' OR v_def NOT LIKE '%enf_profesional%' THEN
        RAISE EXCEPTION 'LIC-TIPOS-01 smoke: el CHECK de tipo no quedó con los 7 tipos';
    END IF;
END;
$$;

COMMIT;
