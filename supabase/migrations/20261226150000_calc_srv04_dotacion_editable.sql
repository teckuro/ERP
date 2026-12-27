-- =============================================================================
-- CALC-SRV-04 — Crear nóminas y cambiar su dotación con el cálculo solo en el servidor
-- Fecha: 2026-12-26
--
-- Falla que corrige: en una empresa con calculo_solo_servidor (CALC-SRV-03), crear una nómina
-- o agregar o quitar personas se rechazaba con «El cálculo de la nómina lo hace el servidor».
-- El disparador trataba total_trabajadores como un resultado del cálculo, pero es el conteo de
-- la dotación, que la app ya escribe en segmento_nomina.
--
-- Los montos y el cálculo vigente siguen protegidos. No modifica datos y se puede repetir.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '10s';

CREATE OR REPLACE FUNCTION public.trg_nomina_periodo_calculo_solo_servidor()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_cambia BOOLEAN;
BEGIN
  IF public.erp_es_calculo_servidor() THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    v_cambia := NEW.id_calculo_periodo_vigente IS NOT NULL OR NEW.calculo_vigente;
  ELSE
    v_cambia :=
      (NEW.id_calculo_periodo_vigente IS NOT NULL
        AND NEW.id_calculo_periodo_vigente IS DISTINCT FROM OLD.id_calculo_periodo_vigente)
      OR (NEW.calculo_vigente AND NOT OLD.calculo_vigente)
      OR NEW.total_haberes IS DISTINCT FROM OLD.total_haberes
      OR NEW.total_descuentos IS DISTINCT FROM OLD.total_descuentos
      OR NEW.total_liquido IS DISTINCT FROM OLD.total_liquido;
  END IF;

  IF v_cambia AND public.nomina_calculo_solo_servidor(NEW.id_empresa) THEN
    RAISE EXCEPTION 'El cálculo de la nómina lo hace el servidor. Use «Calcular nómina» en el paso Cálculo.'
      USING ERRCODE = 'P0001', HINT = 'CALCULO_SOLO_SERVIDOR';
  END IF;
  RETURN NEW;
END;
$$;

COMMIT;
