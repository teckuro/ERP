-- =============================================================================
-- SEC-13: administración de usuarios con registro, contraseña temporal que caduca
-- al primer ingreso y documento de liquidación validado en la base.
--
--   1. `auditoria_administracion`: quién cambió qué usuario o perfil y cuándo. Solo
--      ids internos: ni correos ni nombres.
--   2. Una cuenta con contraseña temporal no accede a ningún dato hasta cambiarla.
--   3. Límite de operaciones persistido (antes, en memoria de la Edge Function).
--   4. Listado completo de usuarios por empresa, sin el tope de 2.000 cuentas.
--   5. Al desactivar un usuario se cierran sus sesiones.
--   6. Logo y textos del documento: tamaño, tipo, origen y largo.
--   7. Mensajes de las RPC de nómina en trato de usted.
--
-- Requiere SEC-11. Se puede volver a aplicar.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Registro de la administración
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.auditoria_administracion (
  id_auditoria BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_empresa INTEGER NOT NULL REFERENCES public.empresa (id_empresa) ON DELETE CASCADE,
  -- Sin clave foránea: el registro sobrevive a la cuenta.
  id_actor UUID,
  accion TEXT NOT NULL CHECK (accion IN (
    'usuario_crear',
    'usuario_editar',
    'usuario_desactivar',
    'usuario_reactivar',
    'usuario_enviar_recuperacion',
    'usuario_cambiar_password_inicial',
    'perfil_crear',
    'perfil_editar'
  )),
  id_usuario_objetivo UUID,
  id_perfil INTEGER,
  detalle JSONB NOT NULL DEFAULT '{}'::JSONB CHECK (JSONB_TYPEOF(detalle) = 'object'),
  -- «pendiente» que no avanza = la operación se interrumpió: hay que revisarla.
  resultado TEXT NOT NULL DEFAULT 'ok' CHECK (resultado IN ('pendiente', 'ok', 'error')),
  fecha TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.auditoria_administracion IS
  'SEC-13: cambios sobre usuarios y perfiles. Solo ids internos; sin correos, nombres ni contraseñas.';

CREATE INDEX IF NOT EXISTS ix_auditoria_administracion_empresa_fecha
  ON public.auditoria_administracion (id_empresa, fecha DESC);

ALTER TABLE public.auditoria_administracion ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS auditoria_administracion_select_admin ON public.auditoria_administracion;
CREATE POLICY auditoria_administracion_select_admin ON public.auditoria_administracion
  FOR SELECT TO authenticated
  USING (
    (SELECT public.erp_es_admin_sistema())
    AND id_empresa = (SELECT public.current_user_empresa_id())
  );

-- Nadie la borra ni reescribe; la Edge Function solo agrega y cierra el resultado.
REVOKE ALL ON public.auditoria_administracion FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.auditoria_administracion TO authenticated, service_role;
GRANT INSERT ON public.auditoria_administracion TO service_role;
GRANT UPDATE (resultado, id_usuario_objetivo) ON public.auditoria_administracion TO service_role;

CREATE OR REPLACE FUNCTION public.trg_auditar_perfil_acceso()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_antes JSONB;
  v_despues JSONB := JSONB_BUILD_OBJECT(
    'nombre', NEW.nombre, 'rol_base', NEW.rol_base, 'permisos', NEW.permisos, 'activo', NEW.activo
  );
BEGIN
  IF TG_OP = 'UPDATE' THEN
    v_antes := JSONB_BUILD_OBJECT(
      'nombre', OLD.nombre, 'rol_base', OLD.rol_base, 'permisos', OLD.permisos, 'activo', OLD.activo
    );
    IF v_antes = v_despues AND OLD.descripcion IS NOT DISTINCT FROM NEW.descripcion THEN
      RETURN NULL;
    END IF;
  END IF;

  INSERT INTO public.auditoria_administracion (id_empresa, id_actor, accion, id_perfil, detalle)
  VALUES (
    NEW.id_empresa,
    auth.uid(),
    CASE TG_OP WHEN 'INSERT' THEN 'perfil_crear' ELSE 'perfil_editar' END,
    NEW.id_perfil,
    JSONB_STRIP_NULLS(JSONB_BUILD_OBJECT('antes', v_antes, 'despues', v_despues))
  );
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_auditar_perfil_acceso ON public.perfil_acceso;
CREATE TRIGGER trg_auditar_perfil_acceso
  AFTER INSERT OR UPDATE ON public.perfil_acceso
  FOR EACH ROW EXECUTE FUNCTION public.trg_auditar_perfil_acceso();

-- -----------------------------------------------------------------------------
-- 2. Contraseña temporal: sin acceso hasta cambiarla
-- -----------------------------------------------------------------------------
-- Igual que en SEC-11, más la condición de `debe_cambiar_password`.
CREATE OR REPLACE FUNCTION public.sec_acceso_actual()
RETURNS TABLE (id_perfil INTEGER, rol TEXT, permisos JSONB)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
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
      AND COALESCE(u.raw_app_meta_data ->> 'debe_cambiar_password', 'false') <> 'true'
      AND u.raw_app_meta_data ->> 'id_empresa' = public.current_user_empresa_id()::TEXT
  ) a
  LEFT JOIN public.perfil_acceso p
    ON p.id_perfil::TEXT = a.id_perfil
    AND p.id_empresa::TEXT = a.id_empresa
    AND p.activo
  WHERE a.id_perfil IS NULL OR p.id_perfil IS NOT NULL;
$$;

-- -----------------------------------------------------------------------------
-- 3. Límite de operaciones de administración por usuario
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.administracion_uso (
  id_usuario UUID PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  ventana_inicio TIMESTAMPTZ NOT NULL,
  cantidad INTEGER NOT NULL CHECK (cantidad >= 0)
);

ALTER TABLE public.administracion_uso ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.administracion_uso FROM PUBLIC, anon, authenticated;

-- Devuelve los segundos que faltan para poder seguir; 0 = adelante.
CREATE OR REPLACE FUNCTION public.administracion_consumir_operacion()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  c_limite CONSTANT INTEGER := 30;
  c_ventana CONSTANT INTERVAL := INTERVAL '60 seconds';
  v_ahora TIMESTAMPTZ := CLOCK_TIMESTAMP();
  v_inicio TIMESTAMPTZ;
  v_cantidad INTEGER;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'administracion_consumir_operacion: sesión requerida' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.administracion_uso AS u (id_usuario, ventana_inicio, cantidad)
  VALUES (auth.uid(), v_ahora, 1)
  ON CONFLICT (id_usuario) DO UPDATE
  SET
    cantidad = CASE
      WHEN u.ventana_inicio <= v_ahora - c_ventana THEN 1
      ELSE LEAST(u.cantidad + 1, c_limite + 1)
    END,
    ventana_inicio = CASE
      WHEN u.ventana_inicio <= v_ahora - c_ventana THEN v_ahora
      ELSE u.ventana_inicio
    END
  RETURNING u.ventana_inicio, u.cantidad INTO v_inicio, v_cantidad;

  IF v_cantidad <= c_limite THEN
    RETURN 0;
  END IF;
  RETURN GREATEST(1, CEIL(EXTRACT(EPOCH FROM (v_inicio + c_ventana - v_ahora)))::INTEGER);
END;
$$;

-- -----------------------------------------------------------------------------
-- 4 y 5. Solo para la Edge Function (service_role)
-- -----------------------------------------------------------------------------
-- JSONB y no filas: la API corta las respuestas de filas en 1.000.
CREATE OR REPLACE FUNCTION public.erp_usuarios_empresa(p_id_empresa INTEGER)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $$
  SELECT COALESCE(
    JSONB_AGG(
      JSONB_BUILD_OBJECT(
        'id', u.id,
        'email', u.email,
        'user_metadata', JSONB_BUILD_OBJECT('full_name', u.raw_user_meta_data -> 'full_name'),
        'app_metadata', JSONB_BUILD_OBJECT(
          'role', u.raw_app_meta_data -> 'role',
          'id_perfil', u.raw_app_meta_data -> 'id_perfil',
          'debe_cambiar_password', u.raw_app_meta_data -> 'debe_cambiar_password'
        ),
        'banned_until', u.banned_until,
        'last_sign_in_at', u.last_sign_in_at,
        'created_at', u.created_at
      )
      ORDER BY u.email
    ),
    '[]'::JSONB
  )
  FROM auth.users u
  WHERE u.raw_app_meta_data ->> 'id_empresa' = p_id_empresa::TEXT
    AND u.deleted_at IS NULL;
$$;

CREATE OR REPLACE FUNCTION public.erp_cerrar_sesiones_usuario(p_id_empresa INTEGER, p_id_usuario UUID)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_cerradas INTEGER;
BEGIN
  DELETE FROM auth.sessions s
  USING auth.users u
  WHERE s.user_id = p_id_usuario
    AND u.id = s.user_id
    AND u.raw_app_meta_data ->> 'id_empresa' = p_id_empresa::TEXT;
  GET DIAGNOSTICS v_cerradas = ROW_COUNT;
  RETURN v_cerradas;
END;
$$;

-- -----------------------------------------------------------------------------
-- 6. Documento de liquidación
-- -----------------------------------------------------------------------------
UPDATE storage.buckets
SET file_size_limit = 1048576, allowed_mime_types = ARRAY['image/png', 'image/jpeg']
WHERE id = 'logos-empresa';

-- El logo se ve por su URL pública, que no pasa por esta política. Con la anterior,
-- cualquiera (incluso sin sesión) podía listar los archivos de todas las empresas.
DROP POLICY IF EXISTS logos_empresa_select_public ON storage.objects;
DROP POLICY IF EXISTS logos_empresa_select_admin ON storage.objects;
CREATE POLICY logos_empresa_select_admin ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'logos-empresa'
    AND (SELECT public.erp_es_admin_sistema())
    AND (storage.foldername(name))[1] = (SELECT public.current_user_empresa_id())::TEXT
  );

-- NOT VALID: rige para lo que se guarde desde ahora sin frenar la migración por datos antiguos.
ALTER TABLE public.empresa_config_documento
  DROP CONSTRAINT IF EXISTS empresa_config_documento_logo_propio,
  DROP CONSTRAINT IF EXISTS empresa_config_documento_textos_largo;
ALTER TABLE public.empresa_config_documento
  ADD CONSTRAINT empresa_config_documento_logo_propio CHECK (
    logo_url IS NULL
    OR logo_url ~ (
      '^https://[a-z0-9.-]+/storage/v1/object/public/logos-empresa/' || id_empresa::TEXT
      || '/[A-Za-z0-9._-]+$'
    )
  ) NOT VALID,
  ADD CONSTRAINT empresa_config_documento_textos_largo CHECK (
    CHAR_LENGTH(COALESCE(texto_pie, '')) <= 400
    AND CHAR_LENGTH(COALESCE(nombre_firma_empleador, '')) <= 120
  ) NOT VALID;

CREATE OR REPLACE FUNCTION public.guardar_config_documento_liquidacion(
  p_logo_url TEXT DEFAULT NULL,
  p_mostrar_rut BOOLEAN DEFAULT NULL,
  p_mostrar_direccion BOOLEAN DEFAULT NULL,
  p_mostrar_representante BOOLEAN DEFAULT NULL,
  p_texto_pie TEXT DEFAULT NULL,
  p_nombre_firma_empleador TEXT DEFAULT NULL
)
RETURNS public.empresa_config_documento
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_id_empresa INTEGER := public.current_user_empresa_id();
  v_logo TEXT := NULLIF(BTRIM(COALESCE(p_logo_url, '')), '');
  v_pie TEXT := NULLIF(BTRIM(COALESCE(p_texto_pie, '')), '');
  v_firma TEXT := NULLIF(BTRIM(COALESCE(p_nombre_firma_empleador, '')), '');
  v_base TEXT;
  v_row public.empresa_config_documento;
BEGIN
  IF v_id_empresa IS NULL THEN
    RAISE EXCEPTION 'guardar_config_documento_liquidacion: empresa no identificada' USING ERRCODE = '42501';
  END IF;
  IF NOT public.erp_es_admin_sistema() THEN
    RAISE EXCEPTION 'guardar_config_documento_liquidacion: requiere administrador del sistema' USING ERRCODE = '42501';
  END IF;
  IF CHAR_LENGTH(v_pie) > 400 THEN
    RAISE EXCEPTION 'El texto del pie no puede superar 400 caracteres.' USING ERRCODE = '23514';
  END IF;
  IF CHAR_LENGTH(v_firma) > 120 THEN
    RAISE EXCEPTION 'El nombre de la firma no puede superar 120 caracteres.' USING ERRCODE = '23514';
  END IF;

  IF v_logo IS NOT NULL THEN
    -- El emisor del token es este mismo proyecto: de ahí sale el único servidor aceptado.
    v_base := REGEXP_REPLACE(COALESCE(auth.jwt() ->> 'iss', ''), '/auth/v1/?$', '')
      || '/storage/v1/object/public/logos-empresa/';
    IF NOT STARTS_WITH(v_logo, v_base || v_id_empresa::TEXT || '/')
      OR NOT EXISTS (
        SELECT 1 FROM storage.objects o
        WHERE o.bucket_id = 'logos-empresa' AND o.name = SUBSTR(v_logo, CHAR_LENGTH(v_base) + 1)
      )
    THEN
      RAISE EXCEPTION 'El logo debe ser un archivo subido desde esta pantalla. Vuelva a cargarlo.'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  INSERT INTO public.empresa_config_documento (
    id_empresa, logo_url, mostrar_rut, mostrar_direccion, mostrar_representante,
    texto_pie, nombre_firma_empleador
  ) VALUES (
    v_id_empresa,
    v_logo,
    COALESCE(p_mostrar_rut, TRUE),
    COALESCE(p_mostrar_direccion, TRUE),
    COALESCE(p_mostrar_representante, FALSE),
    v_pie,
    v_firma
  )
  ON CONFLICT (id_empresa) DO UPDATE
  SET
    logo_url = CASE WHEN p_logo_url IS NULL THEN empresa_config_documento.logo_url ELSE v_logo END,
    mostrar_rut = COALESCE(p_mostrar_rut, empresa_config_documento.mostrar_rut),
    mostrar_direccion = COALESCE(p_mostrar_direccion, empresa_config_documento.mostrar_direccion),
    mostrar_representante = COALESCE(p_mostrar_representante, empresa_config_documento.mostrar_representante),
    texto_pie = CASE WHEN p_texto_pie IS NULL THEN empresa_config_documento.texto_pie ELSE v_pie END,
    nombre_firma_empleador = CASE
      WHEN p_nombre_firma_empleador IS NULL THEN empresa_config_documento.nombre_firma_empleador
      ELSE v_firma
    END,
    updated_at = NOW()
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

-- -----------------------------------------------------------------------------
-- 7. Trato de usted en los mensajes de nómina
-- -----------------------------------------------------------------------------
-- Solo cambia el texto: CREATE OR REPLACE conserva dueño y privilegios.
DO $$
DECLARE
  v_funcion OID;
BEGIN
  FOR v_funcion IN
    SELECT p.oid
    FROM pg_proc p
    WHERE p.pronamespace = 'public'::REGNAMESPACE
      AND p.prokind = 'f'
      AND p.prosrc ~ '([Nn]o tienes permiso|recarga e intenta otra vez)'
  LOOP
    EXECUTE REPLACE(
      REPLACE(
        REPLACE(PG_GET_FUNCTIONDEF(v_funcion), 'No tienes permiso', 'No tiene permiso'),
        'no tienes permiso', 'no tiene permiso'
      ),
      'recarga e intenta otra vez', 'recargue e intente otra vez'
    );
  END LOOP;
END;
$$;

-- -----------------------------------------------------------------------------
-- 8. Privilegios
-- -----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION
  public.trg_auditar_perfil_acceso(),
  public.sec_acceso_actual(),
  public.administracion_consumir_operacion(),
  public.erp_usuarios_empresa(INTEGER),
  public.erp_cerrar_sesiones_usuario(INTEGER, UUID),
  public.guardar_config_documento_liquidacion(TEXT, BOOLEAN, BOOLEAN, BOOLEAN, TEXT, TEXT)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
  public.sec_acceso_actual(),
  public.administracion_consumir_operacion(),
  public.guardar_config_documento_liquidacion(TEXT, BOOLEAN, BOOLEAN, BOOLEAN, TEXT, TEXT)
TO authenticated, service_role;

GRANT EXECUTE ON FUNCTION
  public.erp_usuarios_empresa(INTEGER),
  public.erp_cerrar_sesiones_usuario(INTEGER, UUID)
TO service_role;

COMMIT;
