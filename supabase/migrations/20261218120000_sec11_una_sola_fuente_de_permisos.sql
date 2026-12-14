-- =============================================================================
-- SEC-11 — Una sola fuente de permisos
-- Fecha: 2026-12-18
--
-- Problema (verificado con sesiones simuladas, en transacción revertida): el nivel de
-- acceso vivía en el token y en perfil_acceso, y cada función leía uno distinto.
--   - Un administrador cuyo perfil bajaba de nivel seguía siendo administrador, y podía
--     devolverse el nivel.
--   - Desactivar un perfil quitaba sus restricciones y volvía al rol del token.
--   - Aprobar o cerrar una nómina miraba el rol, sin los ajustes del perfil.
--   - Se podía dejar a la empresa sin ningún administrador.
--
-- Cambio: sec_acceso_actual() resuelve nivel y ajustes desde la asignación vigente en
-- auth.users. Todas las funciones de permiso se apoyan en ella.
--   - Perfil asignado y vigente: manda el perfil.
--   - Perfil asignado pero inactivo o inexistente: sin acceso.
--   - Sin perfil asignado: el rol de app_metadata, como hasta ahora.
--   - Cuenta desactivada, eliminada o de otra empresa que la del token: sin acceso.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '10s';
SELECT pg_advisory_xact_lock(hashtext('SEC-11'));

-- -----------------------------------------------------------------------------
-- 1. Nivel canónico
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.sec_rol_canonico(p_rol TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT CASE LOWER(REPLACE(BTRIM(COALESCE(p_rol, '')), '-', '_'))
    WHEN 'admin_sistema' THEN 'admin_sistema'
    WHEN 'admin' THEN 'admin_sistema'
    WHEN 'administrador' THEN 'admin_sistema'
    WHEN 'administrator' THEN 'admin_sistema'
    WHEN 'admin_remuneraciones' THEN 'admin_remuneraciones'
    WHEN 'operador_remuneraciones' THEN 'operador_remuneraciones'
    WHEN 'operador' THEN 'operador_remuneraciones'
    WHEN 'rrhh' THEN 'operador_remuneraciones'
    WHEN 'user' THEN 'operador_remuneraciones'
    WHEN 'consulta_remuneraciones' THEN 'consulta_remuneraciones'
    WHEN 'consulta' THEN 'consulta_remuneraciones'
    WHEN 'solo_lectura' THEN 'consulta_remuneraciones'
    WHEN 'readonly' THEN 'consulta_remuneraciones'
    WHEN 'viewer' THEN 'consulta_remuneraciones'
  END;
$$;

-- -----------------------------------------------------------------------------
-- 2. Acceso vigente de quien llama. Sin filas = sin acceso.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.sec_acceso_actual()
RETURNS TABLE (id_perfil INTEGER, rol TEXT, permisos JSONB)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    p.id_perfil,
    public.sec_rol_canonico(
      CASE WHEN a.id_perfil IS NULL THEN a.rol ELSE p.rol_base END
    ),
    COALESCE(p.permisos, '{}'::JSONB)
  FROM (
    SELECT
      NULLIF(u.raw_app_meta_data ->> 'id_perfil', '') AS id_perfil,
      u.raw_app_meta_data ->> 'role' AS rol,
      u.raw_app_meta_data ->> 'id_empresa' AS id_empresa
    FROM auth.users u
    WHERE u.id = auth.uid()
      AND u.deleted_at IS NULL
      AND (u.banned_until IS NULL OR u.banned_until <= NOW())
      AND u.raw_app_meta_data ->> 'id_empresa' = public.current_user_empresa_id()::TEXT
  ) a
  LEFT JOIN public.perfil_acceso p
    ON p.id_perfil::TEXT = a.id_perfil
    AND p.id_empresa::TEXT = a.id_empresa
    AND p.activo
  WHERE a.id_perfil IS NULL OR p.id_perfil IS NOT NULL;
$$;

COMMENT ON FUNCTION public.sec_acceso_actual() IS
  'SEC-11: única fuente del nivel y los ajustes de quien llama. Sin filas = sin acceso.';

-- -----------------------------------------------------------------------------
-- 3. Permiso por módulo. Misma matriz que permisosPorDefectoDesdeRol() y
--    combinarPermisosPerfil() en erp-permisos-modulos.rules.ts.
-- -----------------------------------------------------------------------------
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

CREATE OR REPLACE FUNCTION public.sec_permiso_modulo_escritura_ok(p_modulo TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT public.sec_permiso_modulo(p_modulo, 'editar');
$$;

CREATE OR REPLACE FUNCTION public.erp_es_admin_sistema()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT public.sec_permiso_modulo('administracion', 'editar');
$$;

-- Misma matriz que resolverPermisosNominaMensual() en erp-permisos-remuneraciones.rules.ts.
CREATE OR REPLACE FUNCTION public.erp_nomina_permiso_efectivo(p_permiso TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
  v_permiso TEXT := LOWER(BTRIM(COALESCE(p_permiso, '')));
BEGIN
  IF v_permiso IN ('movvar.escribir', 'movimientos.editar') THEN
    RETURN public.sec_permiso_modulo('movimientos', 'editar');
  END IF;

  IF NOT public.sec_permiso_modulo('nominas', 'editar') THEN
    RETURN FALSE;
  END IF;

  RETURN CASE
    WHEN v_permiso IN (
      'nomina.crear', 'nomina.editar', 'nomina.validar', 'nomina.aprobar',
      'nomina.consolidar', 'nomina.rectificacion'
    ) THEN TRUE
    WHEN v_permiso = 'nomina.liquidaciones' THEN
      public.sec_permiso_modulo('liquidaciones', 'editar')
    WHEN v_permiso IN ('nomina.eliminar', 'nomina.cerrar', 'nomina.reabrir') THEN EXISTS (
      SELECT 1 FROM public.sec_acceso_actual() a
      WHERE a.rol IN ('admin_sistema', 'admin_remuneraciones')
    )
    ELSE FALSE
  END;
END;
$$;

CREATE OR REPLACE FUNCTION public.obtener_perfil_acceso_actual()
RETURNS SETOF public.perfil_acceso
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p.*
  FROM public.sec_acceso_actual() a
  JOIN public.perfil_acceso p ON p.id_perfil = a.id_perfil;
$$;

-- -----------------------------------------------------------------------------
-- 4. Asistente: mismo permiso que el resto
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.asistente_consumir_consulta()
RETURNS TABLE (estado TEXT, reintentar_en_segundos INTEGER)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  c_limite CONSTANT INTEGER := 10;
  c_ventana CONSTANT INTERVAL := INTERVAL '60 seconds';
  v_usuario UUID := auth.uid();
  v_ahora TIMESTAMPTZ := CLOCK_TIMESTAMP();
  v_inicio TIMESTAMPTZ;
  v_cantidad INTEGER;
BEGIN
  IF v_usuario IS NULL OR NOT public.sec_permiso_modulo('asistente', 'ver') THEN
    RETURN QUERY SELECT 'sin_permiso'::TEXT, 0;
    RETURN;
  END IF;

  INSERT INTO public.asistente_uso AS u (id_usuario, ventana_inicio, cantidad)
  VALUES (v_usuario, v_ahora, 1)
  ON CONFLICT (id_usuario) DO UPDATE
  SET
    cantidad = CASE
      WHEN u.ventana_inicio <= v_ahora - c_ventana THEN 1
      -- Tope en límite + 1: insistir no alarga la espera ni desborda el contador.
      ELSE LEAST(u.cantidad + 1, c_limite + 1)
    END,
    ventana_inicio = CASE
      WHEN u.ventana_inicio <= v_ahora - c_ventana THEN v_ahora
      ELSE u.ventana_inicio
    END
  RETURNING u.ventana_inicio, u.cantidad INTO v_inicio, v_cantidad;

  IF v_cantidad > c_limite THEN
    RETURN QUERY SELECT
      'limite'::TEXT,
      GREATEST(1, CEIL(EXTRACT(EPOCH FROM (v_inicio + c_ventana - v_ahora)))::INTEGER);
    RETURN;
  END IF;

  RETURN QUERY SELECT 'ok'::TEXT, 0;
END;
$$;

-- -----------------------------------------------------------------------------
-- 5. La empresa siempre conserva un administrador del sistema con acceso
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.erp_admins_activos(p_id_empresa INTEGER, p_excluir UUID DEFAULT NULL)
RETURNS INTEGER
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COUNT(*)::INTEGER
  FROM auth.users u
  LEFT JOIN public.perfil_acceso p
    ON p.id_perfil::TEXT = u.raw_app_meta_data ->> 'id_perfil'
    AND p.id_empresa = p_id_empresa
    AND p.activo
  WHERE u.raw_app_meta_data ->> 'id_empresa' = p_id_empresa::TEXT
    AND u.deleted_at IS NULL
    AND (u.banned_until IS NULL OR u.banned_until <= NOW())
    AND u.id IS DISTINCT FROM p_excluir
    AND public.sec_rol_canonico(
      CASE
        WHEN NULLIF(u.raw_app_meta_data ->> 'id_perfil', '') IS NULL
          THEN u.raw_app_meta_data ->> 'role'
        ELSE p.rol_base
      END
    ) = 'admin_sistema';
$$;

CREATE OR REPLACE FUNCTION public.guardar_perfil_acceso(
  p_id_perfil INTEGER DEFAULT NULL,
  p_nombre TEXT DEFAULT NULL,
  p_descripcion TEXT DEFAULT NULL,
  p_rol_base TEXT DEFAULT NULL,
  p_permisos JSONB DEFAULT NULL,
  p_activo BOOLEAN DEFAULT NULL
)
RETURNS public.perfil_acceso
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_id_empresa INTEGER := public.current_user_empresa_id();
  v_row public.perfil_acceso;
  v_usuarios INTEGER;
BEGIN
  IF v_id_empresa IS NULL OR NOT public.erp_es_admin_sistema() THEN
    RAISE EXCEPTION 'guardar_perfil_acceso: requiere administrador del sistema' USING ERRCODE = '42501';
  END IF;

  IF p_rol_base IS NOT NULL AND p_rol_base NOT IN (
    'admin_sistema', 'admin_remuneraciones', 'operador_remuneraciones', 'consulta_remuneraciones'
  ) THEN
    RAISE EXCEPTION 'El nivel de acceso no es válido.' USING ERRCODE = '23514';
  END IF;
  IF p_permisos IS NOT NULL AND NOT public.perfil_permisos_validos(p_permisos) THEN
    RAISE EXCEPTION 'Los permisos por módulo no son válidos.' USING ERRCODE = '23514';
  END IF;

  -- Dos cambios a la vez no pueden dejar a la empresa sin administrador.
  PERFORM pg_advisory_xact_lock(hashtext('perfil_acceso'), v_id_empresa);

  IF p_id_perfil IS NULL THEN
    IF NULLIF(BTRIM(p_nombre), '') IS NULL THEN
      RAISE EXCEPTION 'Debe indicar el nombre del perfil.' USING ERRCODE = '23514';
    END IF;
    IF p_rol_base IS NULL THEN
      RAISE EXCEPTION 'Debe indicar el nivel de acceso.' USING ERRCODE = '23514';
    END IF;

    INSERT INTO public.perfil_acceso (id_empresa, nombre, descripcion, rol_base, permisos, activo)
    VALUES (
      v_id_empresa, BTRIM(p_nombre), NULLIF(BTRIM(p_descripcion), ''), p_rol_base,
      COALESCE(p_permisos, '{}'::JSONB), COALESCE(p_activo, TRUE)
    )
    RETURNING * INTO v_row;
    RETURN v_row;
  END IF;

  UPDATE public.perfil_acceso
  SET
    nombre = COALESCE(NULLIF(BTRIM(p_nombre), ''), nombre),
    -- NULL conserva la descripción; un texto vacío la borra.
    descripcion = CASE WHEN p_descripcion IS NULL THEN descripcion ELSE NULLIF(BTRIM(p_descripcion), '') END,
    rol_base = COALESCE(p_rol_base, rol_base),
    permisos = COALESCE(p_permisos, permisos),
    activo = COALESCE(p_activo, activo),
    updated_at = NOW()
  WHERE id_perfil = p_id_perfil
    AND id_empresa = v_id_empresa
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'El perfil no existe.' USING ERRCODE = 'P0002';
  END IF;

  IF NOT v_row.activo AND p_activo IS FALSE THEN
    SELECT COUNT(*) INTO v_usuarios
    FROM auth.users u
    WHERE u.raw_app_meta_data ->> 'id_empresa' = v_id_empresa::TEXT
      AND u.raw_app_meta_data ->> 'id_perfil' = p_id_perfil::TEXT
      AND u.deleted_at IS NULL
      AND (u.banned_until IS NULL OR u.banned_until <= NOW());
    IF v_usuarios > 0 THEN
      RAISE EXCEPTION 'El perfil tiene % con acceso vigente. Asígneles otro perfil antes de desactivarlo.',
        CASE WHEN v_usuarios = 1 THEN '1 usuario' ELSE v_usuarios || ' usuarios' END
        USING ERRCODE = '23503';
    END IF;
  END IF;

  IF public.erp_admins_activos(v_id_empresa) = 0 THEN
    RAISE EXCEPTION 'La empresa quedaría sin administrador del sistema. Asigne ese nivel a otro usuario antes de hacer este cambio.'
      USING ERRCODE = '23514';
  END IF;

  RETURN v_row;
END;
$$;

-- -----------------------------------------------------------------------------
-- 6. Privilegios
-- -----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION
  public.sec_rol_canonico(TEXT),
  public.sec_acceso_actual(),
  public.sec_permiso_modulo(TEXT, TEXT),
  public.sec_permiso_modulo_escritura_ok(TEXT),
  public.erp_es_admin_sistema(),
  public.erp_nomina_permiso_efectivo(TEXT),
  public.obtener_perfil_acceso_actual(),
  public.asistente_consumir_consulta(),
  public.guardar_perfil_acceso(INTEGER, TEXT, TEXT, TEXT, JSONB, BOOLEAN),
  public.erp_admins_activos(INTEGER, UUID)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
  public.sec_rol_canonico(TEXT),
  public.sec_acceso_actual(),
  public.sec_permiso_modulo(TEXT, TEXT),
  public.sec_permiso_modulo_escritura_ok(TEXT),
  public.erp_es_admin_sistema(),
  public.erp_nomina_permiso_efectivo(TEXT),
  public.obtener_perfil_acceso_actual(),
  public.asistente_consumir_consulta(),
  public.guardar_perfil_acceso(INTEGER, TEXT, TEXT, TEXT, JSONB, BOOLEAN)
TO authenticated, service_role;

-- Solo la usan guardar_perfil_acceso() y la Edge Function admin-usuarios.
REVOKE ALL ON FUNCTION public.erp_admins_activos(INTEGER, UUID) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.erp_admins_activos(INTEGER, UUID) TO service_role;

COMMIT;
