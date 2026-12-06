-- CALC-SRV-01 (fase 1): verificación del cálculo de nómina en el servidor.
--
-- La Edge Function calcular-nomina recalcula cada nómina guardada con el mismo motor
-- de la app y compara su resultado con el snapshot que guardó el navegador. Esta
-- tabla guarda una fila por comparación, para mostrar en el paso Cálculo si el
-- servidor obtuvo lo mismo o en qué trabajadores difiere.
--
-- Seguridad:
--   - Solo la Edge Function escribe, con service_role. authenticated solo lee su
--     empresa: si pudiera insertar, alguien que altera montos también podría
--     marcar su cálculo como «verificado».
--   - diferencias guarda id de persona y montos; sin RUT ni nombres.

SET search_path = public;

CREATE TABLE IF NOT EXISTS public.nomina_calculo_verificacion (
  id                       BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_empresa               INTEGER NOT NULL REFERENCES public.empresa(id_empresa) ON DELETE RESTRICT,
  id_nomina_periodo        UUID NOT NULL REFERENCES public.nomina_periodo(id) ON DELETE CASCADE,
  -- Snapshot comparado (nomina_calculo_periodo.id_calculo_periodo). Sin FK: un
  -- recálculo reemplaza el snapshot y la verificación vieja queda como historial.
  id_calculo_periodo       INTEGER NULL,
  coincide                 BOOLEAN NOT NULL,
  trabajadores_comparados  INTEGER NOT NULL DEFAULT 0,
  trabajadores_con_diferencia INTEGER NOT NULL DEFAULT 0,
  diferencias              JSONB NOT NULL DEFAULT '[]'::JSONB,
  totales                  JSONB NOT NULL DEFAULT '{}'::JSONB,
  duracion_ms              INTEGER NULL,
  verificado_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  verificado_por           UUID NULL
);

COMMENT ON TABLE public.nomina_calculo_verificacion IS
  'CALC-SRV-01: resultado de recalcular en el servidor una nómina guardada y compararla con su snapshot. Escribe solo la Edge Function calcular-nomina (service_role).';

CREATE INDEX IF NOT EXISTS nomina_calculo_verificacion_nomina_idx
  ON public.nomina_calculo_verificacion (id_nomina_periodo, verificado_at DESC);

ALTER TABLE public.nomina_calculo_verificacion ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS nomina_calculo_verificacion_select_tenant ON public.nomina_calculo_verificacion;

CREATE POLICY nomina_calculo_verificacion_select_tenant
  ON public.nomina_calculo_verificacion
  FOR SELECT TO authenticated
  USING (id_empresa = public.current_user_empresa_id());

REVOKE ALL ON TABLE public.nomina_calculo_verificacion FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.nomina_calculo_verificacion TO authenticated;
GRANT SELECT, INSERT ON TABLE public.nomina_calculo_verificacion TO service_role;

NOTIFY pgrst, 'reload schema';
