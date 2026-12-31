-- =============================================================================
-- PLAN-01 — Plan contratado por cada empresa
-- Fecha: 2027-01-11
--
-- empresa.plan: 'esencial', 'completo' o 'avanzado'. Vacío: sin plan, la empresa usa todo,
-- como hasta ahora. Solo lo cambia el dueño del ERP: la escritura de empresa ya exige el
-- módulo Empresas (EMP-02).
--
-- Cada plan suma al anterior (mismo reparto en core/plan-empresa/plan-empresa.rules.ts):
--   completo: pagos con archivo para el banco, reportes y certificados, documentos del
--             trabajador y plantillas de contrato propias.
--   avanzado: asistente, licencias por correo, nóminas quincenales, semanales y
--             extraordinarias, perfiles de acceso a medida e historial de cambios.
-- Lo que exige la ley está en todos los planes.
--
-- Bajar de plan no borra nada: se impide crear lo nuevo y lo guardado se conserva. Por eso
-- los contratos, anexos y finiquitos firmados se siguen guardando en cualquier plan.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '10s';

ALTER TABLE public.empresa ADD COLUMN IF NOT EXISTS plan TEXT;
ALTER TABLE public.empresa DROP CONSTRAINT IF EXISTS chk_empresa_plan;
ALTER TABLE public.empresa ADD CONSTRAINT chk_empresa_plan
    CHECK (plan IN ('esencial', 'completo', 'avanzado'));
COMMENT ON COLUMN public.empresa.plan IS
    'PLAN-01: plan contratado. NULL: sin plan, usa todo. Lo fija el dueño del ERP.';

-- -----------------------------------------------------------------------------
-- 1. Qué incluye cada plan
-- -----------------------------------------------------------------------------
-- Una función que no está en la lista no la da ningún plan bajo Avanzado: se falla cerrado.
CREATE OR REPLACE FUNCTION public.plan_empresa_incluye(p_empresa INTEGER, p_funcion TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT COALESCE((
        SELECT e.plan IS NULL
            OR e.plan = 'avanzado'
            OR (e.plan = 'completo'
                AND p_funcion IN ('pagos', 'reportes', 'documentos', 'plantillas'))
          FROM public.empresa e
         WHERE e.id_empresa = p_empresa
    ), FALSE);
$$;

-- La de quien llama.
CREATE OR REPLACE FUNCTION public.plan_incluye(p_funcion TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT public.plan_empresa_incluye(public.current_user_empresa_id(), p_funcion);
$$;

CREATE OR REPLACE FUNCTION public.plan_actual()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT e.plan FROM public.empresa e WHERE e.id_empresa = public.current_user_empresa_id();
$$;

-- -----------------------------------------------------------------------------
-- 2. Reportes y Asistente: el plan limita el permiso del perfil
-- -----------------------------------------------------------------------------
-- Igual que en EMP-02, más la condición del plan.
CREATE OR REPLACE FUNCTION public.sec_permiso_modulo(p_modulo TEXT, p_accion TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
  v_modulo TEXT := LOWER(BTRIM(COALESCE(p_modulo, '')));
  v_rol TEXT;
  v_ajuste JSONB;
  v_ver BOOLEAN;
  v_editar BOOLEAN;
BEGIN
  SELECT a.rol, a.permisos -> v_modulo
  INTO v_rol, v_ajuste
  FROM public.sec_acceso_actual() a;

  IF v_rol IS NULL OR v_modulo NOT IN (
    'parametros', 'movimientos', 'nominas', 'liquidaciones', 'empleados', 'licencias',
    'conceptos', 'empresas', 'reportes', 'asistente', 'administracion'
  ) THEN
    RETURN FALSE;
  END IF;

  -- La administración de seguridad no se otorga ni se quita con ajustes.
  IF v_modulo = 'administracion' THEN
    RETURN v_rol = 'admin_sistema';
  END IF;

  -- Empresas es solo del dueño del ERP: ningún nivel ni perfil la otorga.
  IF v_modulo = 'empresas' THEN
    RETURN LOWER(BTRIM(COALESCE(p_accion, ''))) IN ('ver', 'editar')
      AND COALESCE((SELECT auth.jwt()) -> 'app_metadata' -> 'dueno_erp' = 'true'::JSONB, FALSE);
  END IF;

  IF v_modulo IN ('reportes', 'asistente') AND public.plan_incluye(v_modulo) IS NOT TRUE THEN
    RETURN FALSE;
  END IF;

  v_ver := TRUE;
  v_editar := CASE
    WHEN v_modulo = 'asistente' THEN FALSE
    WHEN v_rol IN ('admin_sistema', 'admin_remuneraciones') THEN TRUE
    WHEN v_rol = 'operador_remuneraciones' THEN
      v_modulo IN ('empleados', 'nominas', 'liquidaciones', 'movimientos', 'licencias')
    ELSE FALSE
  END;

  IF v_ajuste IS NOT NULL THEN
    v_ver := COALESCE((v_ajuste ->> 'ver')::BOOLEAN, v_ver);
    v_editar := COALESCE((v_ajuste ->> 'editar')::BOOLEAN, v_editar AND v_ver);
    v_ver := v_ver OR v_editar;
  END IF;

  RETURN CASE LOWER(BTRIM(COALESCE(p_accion, '')))
    WHEN 'ver' THEN v_ver
    WHEN 'editar' THEN v_editar
    ELSE FALSE
  END;
END;
$$;

-- -----------------------------------------------------------------------------
-- 3. Tipos de nómina: con plan manda el plan; sin plan, el ajuste de siempre
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.erp_nomina_feature_habilitado(p_gate TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
    SELECT COALESCE((
        SELECT CASE
                 WHEN e.plan IS NOT NULL
                  AND p_gate IN ('nomina.anticipos.enabled', 'nomina.extraordinaria.enabled')
                 THEN e.plan = 'avanzado'
                 ELSE (e.feature_gates ->> p_gate)::BOOLEAN
               END
          FROM public.empresa e
         WHERE e.id_empresa = public.current_user_empresa_id()
    ), FALSE);
$$;

-- -----------------------------------------------------------------------------
-- 4. Lo demás: no se crea nada nuevo fuera del plan
-- -----------------------------------------------------------------------------
-- Argumentos: función del plan y su nombre para el mensaje. Se mira la empresa de la fila,
-- no la de la sesión: también vale para lo que escriben las Edge Functions.
CREATE OR REPLACE FUNCTION public.plan_exigir()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF public.plan_empresa_incluye(NEW.id_empresa, TG_ARGV[0]) IS NOT TRUE THEN
        RAISE EXCEPTION 'El plan de su empresa no incluye %.', TG_ARGV[1];
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_plan_exigir ON public.pago_archivo;
CREATE TRIGGER trg_plan_exigir BEFORE INSERT ON public.pago_archivo
    FOR EACH ROW EXECUTE FUNCTION public.plan_exigir('pagos', 'los archivos de pago para el banco');

DROP TRIGGER IF EXISTS trg_plan_exigir ON public.certificado_trabajador;
CREATE TRIGGER trg_plan_exigir BEFORE INSERT ON public.certificado_trabajador
    FOR EACH ROW EXECUTE FUNCTION public.plan_exigir('reportes', 'los certificados');

DROP TRIGGER IF EXISTS trg_plan_exigir ON public.documento_trabajador;
CREATE TRIGGER trg_plan_exigir BEFORE INSERT ON public.documento_trabajador
    FOR EACH ROW WHEN (NEW.tipo NOT IN ('contrato', 'anexo', 'finiquito'))
    EXECUTE FUNCTION public.plan_exigir('documentos', 'guardar otros documentos del trabajador');

-- Revisar el texto base también guarda una fila: solo cuenta como propia si cambia el texto.
DROP TRIGGER IF EXISTS trg_plan_exigir_crear ON public.contrato_plantilla;
CREATE TRIGGER trg_plan_exigir_crear BEFORE INSERT ON public.contrato_plantilla
    FOR EACH ROW WHEN (NEW.clausulas IS DISTINCT FROM public.contrato_plantilla_base(NEW.tipo))
    EXECUTE FUNCTION public.plan_exigir('plantillas', 'cambiar el texto de los contratos');
DROP TRIGGER IF EXISTS trg_plan_exigir_cambiar ON public.contrato_plantilla;
CREATE TRIGGER trg_plan_exigir_cambiar BEFORE UPDATE ON public.contrato_plantilla
    FOR EACH ROW WHEN (NEW.clausulas IS DISTINCT FROM OLD.clausulas
                       AND NEW.clausulas IS DISTINCT FROM public.contrato_plantilla_base(NEW.tipo))
    EXECUTE FUNCTION public.plan_exigir('plantillas', 'cambiar el texto de los contratos');

DROP TRIGGER IF EXISTS trg_plan_exigir ON public.perfil_acceso;
CREATE TRIGGER trg_plan_exigir BEFORE INSERT OR UPDATE ON public.perfil_acceso
    FOR EACH ROW EXECUTE FUNCTION public.plan_exigir('perfiles', 'cambiar los perfiles de acceso');

DROP TRIGGER IF EXISTS trg_plan_exigir ON public.licencia_medica_ingreso_correo;
CREATE TRIGGER trg_plan_exigir BEFORE INSERT ON public.licencia_medica_ingreso_correo
    FOR EACH ROW EXECUTE FUNCTION public.plan_exigir('licencias_correo', 'recibir licencias por correo');

-- El registro se sigue escribiendo: al subir de plan, el historial está completo.
DO $$
DECLARE
    v_definicion TEXT := pg_get_functiondef('public.historial_cambios(integer)'::REGPROCEDURE);
    c_ancla CONSTANT TEXT := 'RETURN QUERY';
BEGIN
    IF POSITION('plan_incluye' IN v_definicion) > 0 THEN
        RETURN;
    END IF;
    IF (LENGTH(v_definicion) - LENGTH(REPLACE(v_definicion, c_ancla, ''))) <> LENGTH(c_ancla) THEN
        RAISE EXCEPTION 'PLAN-01: historial_cambios no es la versión esperada (HIST-01).';
    END IF;
    EXECUTE REPLACE(v_definicion, c_ancla,
        E'IF public.plan_incluye(''historial'') IS NOT TRUE THEN\n'
        || E'        RAISE EXCEPTION ''El plan de su empresa no incluye el historial de cambios.'';\n'
        || E'    END IF;\n    ' || c_ancla);
END;
$$;

-- -----------------------------------------------------------------------------
-- 5. Bajar de plan sin dejar pagos a medias
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.plan_cambiar_proteger()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF NEW.plan = 'esencial' AND EXISTS (
        SELECT 1 FROM public.pago_archivo a
         WHERE a.id_empresa = NEW.id_empresa AND a.estado = 'generado'
    ) THEN
        RAISE EXCEPTION 'Hay archivos de pago sin resultado. Regístrelo o anúlelos en Pagos antes de pasar a Esencial.';
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_plan_cambiar_proteger ON public.empresa;
CREATE TRIGGER trg_plan_cambiar_proteger BEFORE UPDATE OF plan ON public.empresa
    FOR EACH ROW WHEN (NEW.plan IS DISTINCT FROM OLD.plan)
    EXECUTE FUNCTION public.plan_cambiar_proteger();

-- -----------------------------------------------------------------------------
-- 6. Privilegios
-- -----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.plan_empresa_incluye(INTEGER, TEXT), public.plan_exigir(),
    public.plan_cambiar_proteger() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.plan_incluye(TEXT), public.plan_actual() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.plan_incluye(TEXT), public.plan_actual()
    TO authenticated, service_role;

COMMIT;

-- Reversión: quitar los trigger trg_plan_* y las funciones plan_*, reponer
-- sec_permiso_modulo (EMP-02), erp_nomina_feature_habilitado (F10) e historial_cambios
-- (HIST-01), y ALTER TABLE public.empresa DROP COLUMN plan.
