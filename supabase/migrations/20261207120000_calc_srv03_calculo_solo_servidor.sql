-- CALC-SRV-03: el cálculo de la nómina lo hace siempre el servidor.
--
-- Hasta CALC-SRV-02 el navegador calculaba y guardaba los montos; el servidor solo
-- recalculaba para comparar. Desde aquí la Edge Function calcular-nomina calcula y
-- guarda (modo «calcular»), y la base rechaza un cálculo que no venga de ella en las
-- empresas con nomina_politica_calculo.calculo_solo_servidor.
--
-- Cómo distingue la base a la función del navegador:
--   - La función llama a *_servidor con service_role (el navegador no tiene esa clave).
--   - Esas RPC marcan la transacción con erp.calculo_servidor = 'si', toman la identidad
--     del usuario (request.jwt.claims del token que validó la función) y bajan a
--     authenticated con SET LOCAL ROLE: todo corre como el usuario, con su RLS, sus
--     permisos y su empresa.
--   - Ni PostgREST ni ninguna RPC permiten a un cliente fijar erp.calculo_servidor.
--
-- Qué queda bloqueado sin esa marca (solo en empresas con calculo_solo_servidor):
--   - INSERT/UPDATE de nomina_calculo_trabajador y nomina_calculo_concepto (los montos),
--     por RPC (guardar_nomina_calculo_snapshot) o directo.
--   - En nomina_periodo: apuntar a un cálculo vigente, marcarlo vigente o cambiar sus
--     totales. Dejarlo sin cálculo (en_revision, reabierta, invalidar) sigue permitido.

SET search_path = public;

-- ---------------------------------------------------------------------------
-- 1. Política por empresa
-- ---------------------------------------------------------------------------

ALTER TABLE public.nomina_politica_calculo
  ADD COLUMN IF NOT EXISTS calculo_solo_servidor BOOLEAN NOT NULL DEFAULT FALSE;

COMMENT ON COLUMN public.nomina_politica_calculo.calculo_solo_servidor IS
  'CALC-SRV-03: solo la Edge Function calcular-nomina puede guardar cálculos y totales de nómina de esta empresa.';

CREATE OR REPLACE FUNCTION public.nomina_calculo_solo_servidor(p_id_empresa INTEGER)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT p.calculo_solo_servidor
       FROM public.nomina_politica_calculo p
      WHERE p.id_empresa = p_id_empresa),
    FALSE
  );
$$;

CREATE OR REPLACE FUNCTION public.erp_es_calculo_servidor()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT COALESCE(current_setting('erp.calculo_servidor', TRUE), '') = 'si';
$$;

REVOKE ALL ON FUNCTION public.nomina_calculo_solo_servidor(INTEGER) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.erp_es_calculo_servidor() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.nomina_calculo_solo_servidor(INTEGER) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.erp_es_calculo_servidor() TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. RPC para la Edge Function (solo service_role)
-- ---------------------------------------------------------------------------

-- Toma la identidad del usuario y marca la transacción como cálculo del servidor.
-- SECURITY INVOKER y sin cláusula SET a propósito: SET ROLE no se permite en funciones
-- SECURITY DEFINER, y con una cláusula SET los cambios de configuración se revierten al
-- salir de la función. Solo usa pg_catalog.
CREATE OR REPLACE FUNCTION public.erp_iniciar_calculo_servidor(p_claims JSONB)
RETURNS VOID
LANGUAGE plpgsql
AS $$
BEGIN
  IF COALESCE(p_claims ->> 'sub', '') = '' OR COALESCE(p_claims ->> 'role', '') <> 'authenticated' THEN
    RAISE EXCEPTION 'Identidad de usuario no válida para el cálculo en el servidor.'
      USING ERRCODE = '42501';
  END IF;
  PERFORM pg_catalog.set_config('request.jwt.claims', p_claims::TEXT, TRUE);
  PERFORM pg_catalog.set_config('request.jwt.claim.sub', p_claims ->> 'sub', TRUE);
  PERFORM pg_catalog.set_config('request.jwt.claim.role', 'authenticated', TRUE);
  PERFORM pg_catalog.set_config('erp.calculo_servidor', 'si', TRUE);
  SET LOCAL ROLE authenticated;
END;
$$;

CREATE OR REPLACE FUNCTION public.guardar_nomina_calculo_snapshot_servidor(
  p_claims JSONB,
  p_periodo TEXT,
  p_id_empresa INTEGER,
  p_cabecera JSONB,
  p_trabajadores JSONB,
  p_conceptos JSONB DEFAULT '[]'::JSONB,
  p_observaciones JSONB DEFAULT '[]'::JSONB,
  p_trazabilidad JSONB DEFAULT '[]'::JSONB,
  p_parametros JSONB DEFAULT '[]'::JSONB,
  p_id_preparacion_nomina BIGINT DEFAULT NULL,
  p_id_nomina_periodo UUID DEFAULT NULL
)
RETURNS INTEGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  PERFORM public.erp_iniciar_calculo_servidor(p_claims);
  RETURN public.guardar_nomina_calculo_snapshot(
    p_periodo,
    p_id_empresa,
    p_cabecera,
    p_trabajadores,
    p_conceptos,
    p_observaciones,
    p_trazabilidad,
    p_parametros,
    p_id_preparacion_nomina,
    p_id_nomina_periodo
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.transicionar_nomina_periodo_servidor(
  p_claims JSONB,
  p_nomina_id UUID,
  p_estado_esperado TEXT,
  p_estado_destino TEXT,
  p_motivo TEXT DEFAULT NULL,
  p_id_calculo_periodo BIGINT DEFAULT NULL,
  p_total_trabajadores INTEGER DEFAULT NULL,
  p_total_haberes NUMERIC DEFAULT NULL,
  p_total_descuentos NUMERIC DEFAULT NULL,
  p_total_liquido NUMERIC DEFAULT NULL,
  p_version_estado_esperada INTEGER DEFAULT NULL
)
RETURNS public.nomina_periodo
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  PERFORM public.erp_iniciar_calculo_servidor(p_claims);
  RETURN public.transicionar_nomina_periodo(
    p_nomina_id,
    p_estado_esperado,
    p_estado_destino,
    p_motivo,
    p_id_calculo_periodo,
    p_total_trabajadores,
    p_total_haberes,
    p_total_descuentos,
    p_total_liquido,
    p_version_estado_esperada
  );
END;
$$;

REVOKE ALL ON FUNCTION public.erp_iniciar_calculo_servidor(JSONB) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guardar_nomina_calculo_snapshot_servidor(
  JSONB, TEXT, INTEGER, JSONB, JSONB, JSONB, JSONB, JSONB, JSONB, BIGINT, UUID
) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.transicionar_nomina_periodo_servidor(
  JSONB, UUID, TEXT, TEXT, TEXT, BIGINT, INTEGER, NUMERIC, NUMERIC, NUMERIC, INTEGER
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.erp_iniciar_calculo_servidor(JSONB) TO service_role;
GRANT EXECUTE ON FUNCTION public.guardar_nomina_calculo_snapshot_servidor(
  JSONB, TEXT, INTEGER, JSONB, JSONB, JSONB, JSONB, JSONB, JSONB, BIGINT, UUID
) TO service_role;
GRANT EXECUTE ON FUNCTION public.transicionar_nomina_periodo_servidor(
  JSONB, UUID, TEXT, TEXT, TEXT, BIGINT, INTEGER, NUMERIC, NUMERIC, NUMERIC, INTEGER
) TO service_role;

-- ---------------------------------------------------------------------------
-- 3. Montos: solo el servidor
-- ---------------------------------------------------------------------------

-- Empresa del cálculo: la de su cabecera o, si no la tiene, la de su nómina.
-- SECURITY INVOKER: quien escribe la fila siempre puede leer su cabecera (si no, RLS
-- ya rechaza la escritura).
CREATE OR REPLACE FUNCTION public.nomina_calculo_empresa(p_id_calculo_periodo INTEGER)
RETURNS INTEGER
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT COALESCE(c.id_empresa, np.id_empresa)
    FROM public.nomina_calculo_periodo c
    LEFT JOIN public.nomina_periodo np ON np.id = c.id_nomina_periodo
   WHERE c.id_calculo_periodo = p_id_calculo_periodo;
$$;

REVOKE ALL ON FUNCTION public.nomina_calculo_empresa(INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.nomina_calculo_empresa(INTEGER) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.trg_nomina_calculo_trabajador_solo_servidor()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF public.erp_es_calculo_servidor() THEN
    RETURN NEW;
  END IF;
  IF public.nomina_calculo_solo_servidor(public.nomina_calculo_empresa(NEW.id_calculo_periodo))
     OR (TG_OP = 'UPDATE'
         AND public.nomina_calculo_solo_servidor(public.nomina_calculo_empresa(OLD.id_calculo_periodo))) THEN
    RAISE EXCEPTION 'El cálculo de la nómina lo hace el servidor. Use «Calcular nómina» en el paso Cálculo.'
      USING ERRCODE = 'P0001', HINT = 'CALCULO_SOLO_SERVIDOR';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.trg_nomina_calculo_concepto_solo_servidor()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_nuevo INTEGER;
  v_anterior INTEGER;
BEGIN
  IF public.erp_es_calculo_servidor() THEN
    RETURN NEW;
  END IF;

  SELECT t.id_calculo_periodo INTO v_nuevo
    FROM public.nomina_calculo_trabajador t
   WHERE t.id_calculo_trabajador = NEW.id_calculo_trabajador;

  IF TG_OP = 'UPDATE' THEN
    SELECT t.id_calculo_periodo INTO v_anterior
      FROM public.nomina_calculo_trabajador t
     WHERE t.id_calculo_trabajador = OLD.id_calculo_trabajador;
  END IF;

  IF public.nomina_calculo_solo_servidor(public.nomina_calculo_empresa(v_nuevo))
     OR public.nomina_calculo_solo_servidor(public.nomina_calculo_empresa(v_anterior)) THEN
    RAISE EXCEPTION 'El cálculo de la nómina lo hace el servidor. Use «Calcular nómina» en el paso Cálculo.'
      USING ERRCODE = 'P0001', HINT = 'CALCULO_SOLO_SERVIDOR';
  END IF;
  RETURN NEW;
END;
$$;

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
      OR NEW.total_trabajadores IS DISTINCT FROM OLD.total_trabajadores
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

REVOKE ALL ON FUNCTION public.trg_nomina_calculo_trabajador_solo_servidor() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.trg_nomina_calculo_concepto_solo_servidor() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.trg_nomina_periodo_calculo_solo_servidor() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS nomina_calculo_trabajador_solo_servidor ON public.nomina_calculo_trabajador;
CREATE TRIGGER nomina_calculo_trabajador_solo_servidor
  BEFORE INSERT OR UPDATE ON public.nomina_calculo_trabajador
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_nomina_calculo_trabajador_solo_servidor();

DROP TRIGGER IF EXISTS nomina_calculo_concepto_solo_servidor ON public.nomina_calculo_concepto;
CREATE TRIGGER nomina_calculo_concepto_solo_servidor
  BEFORE INSERT OR UPDATE ON public.nomina_calculo_concepto
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_nomina_calculo_concepto_solo_servidor();

DROP TRIGGER IF EXISTS nomina_periodo_calculo_solo_servidor ON public.nomina_periodo;
CREATE TRIGGER nomina_periodo_calculo_solo_servidor
  BEFORE INSERT OR UPDATE ON public.nomina_periodo
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_nomina_periodo_calculo_solo_servidor();

NOTIFY pgrst, 'reload schema';
