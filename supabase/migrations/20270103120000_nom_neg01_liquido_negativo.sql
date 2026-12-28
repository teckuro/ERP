-- =============================================================================
-- NOM-NEG-01 — Una nómina con líquido negativo no se valida, aprueba ni cierra
--
-- Falla que corrige (M6): si los descuentos superaban los haberes, el líquido quedaba negativo
-- y la nómina se podía aprobar, liquidar y cerrar igual.
--
-- Cambio: al pasar a validada, aprobada, liquidada o cerrada, la base revisa el cálculo vigente.
-- En una rectificación el líquido es una diferencia y puede ser negativo: ahí se mira la
-- advertencia LIQUIDO_NEGATIVO del motor, que se calcula sobre el sueldo completo corregido.
--
-- No modifica datos. Las nóminas ya cerradas no se tocan. Se puede repetir.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '10s';

CREATE OR REPLACE FUNCTION public.nomina_exigir_liquido_no_negativo()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_personas INTEGER;
BEGIN
    SELECT COUNT(*)
      INTO v_personas
      FROM public.nomina_calculo_trabajador ct
     WHERE ct.id_calculo_periodo = NEW.id_calculo_periodo_vigente
       AND ((NEW.naturaleza <> 'rectificacion' AND ct.liquido_preliminar < 0)
         OR EXISTS (SELECT 1 FROM public.nomina_calculo_issue i
                     WHERE i.id_calculo_trabajador = ct.id_calculo_trabajador
                       AND i.codigo = 'LIQUIDO_NEGATIVO'));

    IF v_personas > 0 THEN
        RAISE EXCEPTION 'Hay personas con líquido negativo en esta nómina (personas: %). Reduzca sus descuentos y vuelva a calcular antes de cerrar.', v_personas
            USING ERRCODE = 'P0001', HINT = 'NOMINA_LIQUIDO_NEGATIVO';
    END IF;
    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.nomina_exigir_liquido_no_negativo() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_nomina_liquido_negativo ON public.nomina_periodo;
CREATE TRIGGER trg_nomina_liquido_negativo
    BEFORE UPDATE OF estado, id_calculo_periodo_vigente ON public.nomina_periodo
    FOR EACH ROW
    WHEN (NEW.estado IN ('validada', 'aprobada', 'liquidada', 'cerrada')
          AND (NEW.estado IS DISTINCT FROM OLD.estado
            OR NEW.id_calculo_periodo_vigente IS DISTINCT FROM OLD.id_calculo_periodo_vigente))
    EXECUTE FUNCTION public.nomina_exigir_liquido_no_negativo();

COMMIT;
