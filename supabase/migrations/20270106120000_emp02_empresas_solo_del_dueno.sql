-- =============================================================================
-- EMP-02 — Empresas es solo del dueño del ERP
-- Fecha: 2027-01-06
--
-- Antes, cualquier administrador podía cambiar los datos de su empresa. Desde ahora
-- Empresas exige `dueno_erp: true` en app_metadata, que solo se asigna desde el servidor.
-- Alcanza a empresa, sucursal y departamento_empresa: sus políticas ya exigen este módulo.
-- Leer la propia empresa no cambia: lo usa toda la aplicación.
--
-- Después de aplicarla hay que marcar la cuenta del dueño, que debe volver a ingresar
-- (guias/crear-empresa.md § Dueño del ERP). Sin eso, nadie puede editar Empresas.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '10s';

-- Misma matriz que permisosPorDefectoDesdeRol() y permisosDueno() en la aplicación.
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

COMMIT;
