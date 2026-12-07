-- CALC-SRV-02: aprobar una nómina exige que el servidor haya verificado su cálculo.
--
-- Problema (CALC-SRV-01 solo avisaba):
--   El navegador calcula y guarda los montos (RPC guardar_nomina_calculo_snapshot e
--   INSERT/UPDATE directos con RLS por empresa). Un usuario de la empresa podía guardar
--   o modificar montos y aprobar igual: la verificación del servidor mostraba el aviso,
--   pero no impedía nada.
--
-- Cambios:
--   1. nomina_politica_calculo: por empresa, si la verificación es obligatoria. Solo
--      service_role (y quien administra la base) la escribe; authenticated solo lee la
--      suya. No va en empresa.feature_gates porque authenticated puede editar empresa.
--   2. Trigger en nomina_periodo: al entrar a aprobada, liquidada o cerrada, o al cambiar
--      el cálculo vigente estando en esos estados, exige que la última verificación de
--      ese cálculo coincida. Corre en cualquier camino (aprobar_nomina,
--      transicionar_nomina_periodo o UPDATE directo).
--   3. Cálculo verificado congelado: si un cálculo ya tiene verificación, nadie puede
--      agregar ni modificar sus trabajadores o conceptos, ni los totales y la nómina de
--      su cabecera. Para corregir se recalcula, lo que crea otro id_calculo_periodo.
--      DELETE ya no está permitido a authenticated en estas tablas (solo
--      eliminar_nomina_completa, que borra el cálculo entero).
--
-- La obligación parte apagada: se activa por empresa insertando en
-- nomina_politica_calculo (ver scripts/apply-calc-srv02-bd.mjs).

SET search_path = public;

-- ---------------------------------------------------------------------------
-- 1. Política por empresa
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.nomina_politica_calculo (
  id_empresa                       INTEGER PRIMARY KEY REFERENCES public.empresa(id_empresa) ON DELETE CASCADE,
  verificacion_servidor_obligatoria BOOLEAN NOT NULL DEFAULT FALSE,
  actualizado_at                   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.nomina_politica_calculo IS
  'CALC-SRV-02: por empresa, si aprobar una nómina exige que el servidor haya verificado su cálculo. Escribe solo service_role.';

ALTER TABLE public.nomina_politica_calculo ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS nomina_politica_calculo_select_tenant ON public.nomina_politica_calculo;

CREATE POLICY nomina_politica_calculo_select_tenant
  ON public.nomina_politica_calculo
  FOR SELECT TO authenticated
  USING (id_empresa = public.current_user_empresa_id());

REVOKE ALL ON TABLE public.nomina_politica_calculo FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.nomina_politica_calculo TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.nomina_politica_calculo TO service_role;

-- ---------------------------------------------------------------------------
-- 2. Helpers (SECURITY DEFINER: leen sin depender del RLS de quien llama)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.nomina_verificacion_servidor_obligatoria(p_id_empresa INTEGER)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT p.verificacion_servidor_obligatoria
       FROM public.nomina_politica_calculo p
      WHERE p.id_empresa = p_id_empresa),
    FALSE
  );
$$;

CREATE OR REPLACE FUNCTION public.nomina_calculo_tiene_verificacion(p_id_calculo_periodo INTEGER)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p_id_calculo_periodo IS NOT NULL AND EXISTS (
    SELECT 1
      FROM public.nomina_calculo_verificacion v
     WHERE v.id_calculo_periodo = p_id_calculo_periodo
  );
$$;

-- Última verificación del cálculo para esa nómina: NULL si no hay, TRUE/FALSE si coincide.
CREATE OR REPLACE FUNCTION public.nomina_calculo_verificacion_coincide(
  p_id_nomina_periodo UUID,
  p_id_calculo_periodo INTEGER
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT v.coincide
    FROM public.nomina_calculo_verificacion v
   WHERE v.id_nomina_periodo = p_id_nomina_periodo
     AND v.id_calculo_periodo = p_id_calculo_periodo
   ORDER BY v.verificado_at DESC, v.id DESC
   LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.nomina_verificacion_servidor_obligatoria(INTEGER) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.nomina_calculo_tiene_verificacion(INTEGER) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.nomina_calculo_verificacion_coincide(UUID, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.nomina_verificacion_servidor_obligatoria(INTEGER) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.nomina_calculo_tiene_verificacion(INTEGER) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.nomina_calculo_verificacion_coincide(UUID, INTEGER) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3. Aprobar exige verificación
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.trg_nomina_periodo_exige_calculo_verificado()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_estados_protegidos CONSTANT TEXT[] := ARRAY['aprobada', 'liquidada', 'cerrada'];
  v_entra BOOLEAN;
  v_cambia_calculo BOOLEAN;
  v_coincide BOOLEAN;
BEGIN
  IF NOT (NEW.estado = ANY (v_estados_protegidos)) THEN
    RETURN NEW;
  END IF;

  -- Entre estados protegidos (aprobada → liquidada → cerrada) no se vuelve a exigir:
  -- se exigió al aprobar y el cálculo verificado queda congelado.
  v_entra := TG_OP = 'INSERT' OR NOT (OLD.estado = ANY (v_estados_protegidos));
  v_cambia_calculo := TG_OP = 'UPDATE'
    AND NEW.id_calculo_periodo_vigente IS DISTINCT FROM OLD.id_calculo_periodo_vigente;

  IF NOT (v_entra OR v_cambia_calculo) THEN
    RETURN NEW;
  END IF;

  IF NOT public.nomina_verificacion_servidor_obligatoria(NEW.id_empresa) THEN
    RETURN NEW;
  END IF;

  IF NEW.id_calculo_periodo_vigente IS NULL THEN
    RAISE EXCEPTION 'La nómina no tiene un cálculo vigente. Calcule la nómina antes de aprobarla.'
      USING ERRCODE = 'P0001', HINT = 'CALCULO_SIN_VERIFICAR';
  END IF;

  v_coincide := public.nomina_calculo_verificacion_coincide(NEW.id, NEW.id_calculo_periodo_vigente);

  IF v_coincide IS NULL THEN
    RAISE EXCEPTION 'El servidor todavía no verifica el cálculo de esta nómina. Espere unos segundos o verifíquelo de nuevo en el paso Cálculo.'
      USING ERRCODE = 'P0001', HINT = 'CALCULO_SIN_VERIFICAR';
  END IF;

  IF NOT v_coincide THEN
    RAISE EXCEPTION 'El cálculo guardado no coincide con el del servidor. Revise las diferencias en el paso Cálculo y vuelva a calcular.'
      USING ERRCODE = 'P0001', HINT = 'CALCULO_CON_DIFERENCIAS';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.trg_nomina_periodo_exige_calculo_verificado() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS nomina_periodo_exige_calculo_verificado ON public.nomina_periodo;

CREATE TRIGGER nomina_periodo_exige_calculo_verificado
  BEFORE INSERT OR UPDATE OF estado, id_calculo_periodo_vigente ON public.nomina_periodo
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_nomina_periodo_exige_calculo_verificado();

-- ---------------------------------------------------------------------------
-- 4. Cálculo verificado congelado
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.trg_nomina_calculo_trabajador_congelado()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF public.nomina_calculo_tiene_verificacion(NEW.id_calculo_periodo)
     OR (TG_OP = 'UPDATE' AND public.nomina_calculo_tiene_verificacion(OLD.id_calculo_periodo)) THEN
    RAISE EXCEPTION 'Este cálculo ya fue verificado por el servidor y no se puede modificar. Vuelva a calcular la nómina.'
      USING ERRCODE = 'P0001', HINT = 'CALCULO_VERIFICADO_CONGELADO';
  END IF;
  RETURN NEW;
END;
$$;

-- SECURITY INVOKER a propósito: nomina_calculo_trabajador tiene FORCE ROW LEVEL SECURITY y
-- quien inserta o modifica el concepto siempre puede leer su trabajador (si no, RLS ya lo
-- rechaza). La consulta de la verificación sí va por la función SECURITY DEFINER.
CREATE OR REPLACE FUNCTION public.trg_nomina_calculo_concepto_congelado()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_nuevo INTEGER;
  v_anterior INTEGER;
BEGIN
  SELECT t.id_calculo_periodo INTO v_nuevo
    FROM public.nomina_calculo_trabajador t
   WHERE t.id_calculo_trabajador = NEW.id_calculo_trabajador;

  IF TG_OP = 'UPDATE' THEN
    SELECT t.id_calculo_periodo INTO v_anterior
      FROM public.nomina_calculo_trabajador t
     WHERE t.id_calculo_trabajador = OLD.id_calculo_trabajador;
  END IF;

  IF public.nomina_calculo_tiene_verificacion(v_nuevo)
     OR public.nomina_calculo_tiene_verificacion(v_anterior) THEN
    RAISE EXCEPTION 'Este cálculo ya fue verificado por el servidor y no se puede modificar. Vuelva a calcular la nómina.'
      USING ERRCODE = 'P0001', HINT = 'CALCULO_VERIFICADO_CONGELADO';
  END IF;
  RETURN NEW;
END;
$$;

-- En la cabecera solo se congela lo que define los montos: el resto (activo, estado,
-- aprobación y cierre operativos, metadatos) sigue cambiando con el flujo normal.
CREATE OR REPLACE FUNCTION public.trg_nomina_calculo_periodo_congelado()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF public.nomina_calculo_tiene_verificacion(OLD.id_calculo_periodo)
     AND (
       NEW.id_calculo_periodo IS DISTINCT FROM OLD.id_calculo_periodo
       OR NEW.id_empresa IS DISTINCT FROM OLD.id_empresa
       OR NEW.id_nomina_periodo IS DISTINCT FROM OLD.id_nomina_periodo
       OR NEW.periodo IS DISTINCT FROM OLD.periodo
       OR NEW.total_trabajadores IS DISTINCT FROM OLD.total_trabajadores
       OR NEW.total_haberes IS DISTINCT FROM OLD.total_haberes
       OR NEW.total_descuentos IS DISTINCT FROM OLD.total_descuentos
       OR NEW.total_liquido IS DISTINCT FROM OLD.total_liquido
     ) THEN
    RAISE EXCEPTION 'Este cálculo ya fue verificado por el servidor y no se puede modificar. Vuelva a calcular la nómina.'
      USING ERRCODE = 'P0001', HINT = 'CALCULO_VERIFICADO_CONGELADO';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.trg_nomina_calculo_trabajador_congelado() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.trg_nomina_calculo_concepto_congelado() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.trg_nomina_calculo_periodo_congelado() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS nomina_calculo_trabajador_congelado ON public.nomina_calculo_trabajador;
CREATE TRIGGER nomina_calculo_trabajador_congelado
  BEFORE INSERT OR UPDATE ON public.nomina_calculo_trabajador
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_nomina_calculo_trabajador_congelado();

DROP TRIGGER IF EXISTS nomina_calculo_concepto_congelado ON public.nomina_calculo_concepto;
CREATE TRIGGER nomina_calculo_concepto_congelado
  BEFORE INSERT OR UPDATE ON public.nomina_calculo_concepto
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_nomina_calculo_concepto_congelado();

DROP TRIGGER IF EXISTS nomina_calculo_periodo_congelado ON public.nomina_calculo_periodo;
CREATE TRIGGER nomina_calculo_periodo_congelado
  BEFORE UPDATE ON public.nomina_calculo_periodo
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_nomina_calculo_periodo_congelado();

NOTIFY pgrst, 'reload schema';
