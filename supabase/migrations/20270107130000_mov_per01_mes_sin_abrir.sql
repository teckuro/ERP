-- =============================================================================
-- MOV-PER-01 — Registrar movimientos en un mes que todavía no se carga
-- Fecha: 2027-01-07
--
-- `novedad_remuneracion_periodo.periodo` apunta a `periodo_remuneracion`, y la fila del mes la
-- crea la carga de parámetros, que corre desde el día 15. Hasta entonces nadie podía registrar
-- un bono ni una ausencia del mes: la base respondía 23503. Ahora el primer movimiento abre el
-- mes como `pendiente`, y la carga lo completa después (hace upsert por `codigo`).
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '10s';

-- SECURITY DEFINER: nadie escribe periodo_remuneracion desde la aplicación. Si la política de
-- novedad_remuneracion_periodo rechaza el movimiento, el mes tampoco queda creado.
CREATE OR REPLACE FUNCTION public.tg_novedad_abrir_periodo()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_inicio DATE;
BEGIN
  -- Un mes mal escrito o muy lejano no se crea: lo rechaza la clave foránea.
  IF NEW.periodo IS NULL OR NEW.periodo !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' THEN
    RETURN NEW;
  END IF;
  v_inicio := (NEW.periodo || '-01')::DATE;
  IF v_inicio > (NOW() AT TIME ZONE 'America/Santiago')::DATE + INTERVAL '1 year' THEN
    RETURN NEW;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.periodo_remuneracion p WHERE p.codigo = NEW.periodo) THEN
    INSERT INTO public.periodo_remuneracion (codigo, anio, mes, fecha_inicio, fecha_fin, estado)
    VALUES (NEW.periodo, EXTRACT(YEAR FROM v_inicio)::INTEGER, EXTRACT(MONTH FROM v_inicio)::INTEGER,
            v_inicio, (v_inicio + INTERVAL '1 month - 1 day')::DATE, 'pendiente')
    ON CONFLICT (codigo) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.tg_novedad_abrir_periodo() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_novedad_abrir_periodo ON public.novedad_remuneracion_periodo;
CREATE TRIGGER trg_novedad_abrir_periodo
  BEFORE INSERT OR UPDATE OF periodo ON public.novedad_remuneracion_periodo
  FOR EACH ROW EXECUTE FUNCTION public.tg_novedad_abrir_periodo();

COMMIT;
