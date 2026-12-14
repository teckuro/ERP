-- =============================================================================
-- SEC-13: prueba de regresión. Corre en una transacción y termina en ROLLBACK.
--   npm run db:dev -- scripts/sql/prueba-sec13-administracion.sql
-- =============================================================================
BEGIN;

CREATE TEMP TABLE sec13_ctx ON COMMIT DROP AS
SELECT u.id AS usuario, (u.raw_app_meta_data ->> 'id_empresa')::INTEGER AS empresa
FROM auth.users u
JOIN public.perfil_acceso p ON p.id_perfil::TEXT = u.raw_app_meta_data ->> 'id_perfil'
WHERE p.rol_base = 'admin_sistema' AND p.activo
LIMIT 1;

DO $$
DECLARE
  v sec13_ctx;
  v_base TEXT := 'https://proyecto.example/storage/v1/object/public/logos-empresa/';
  v_perfil INTEGER;
  v_n INTEGER;
  v_espera INTEGER;
BEGIN
  SELECT * INTO STRICT v FROM sec13_ctx;
  PERFORM SET_CONFIG('request.jwt.claims', JSONB_BUILD_OBJECT(
    'sub', v.usuario, 'role', 'authenticated', 'iss', 'https://proyecto.example/auth/v1',
    'app_metadata', JSONB_BUILD_OBJECT('id_empresa', v.empresa, 'role', 'admin_sistema')
  )::TEXT, TRUE);

  -- Perfiles: crear y editar dejan registro con el autor.
  SELECT id_perfil INTO v_perfil FROM public.guardar_perfil_acceso(
    NULL, 'Prueba SEC-13', NULL, 'consulta_remuneraciones', '{}'::JSONB, TRUE);
  PERFORM public.guardar_perfil_acceso(v_perfil, NULL, NULL, NULL, '{"nominas":{"ver":false}}'::JSONB, NULL);
  PERFORM public.guardar_perfil_acceso(v_perfil, NULL, NULL, NULL, '{"nominas":{"ver":false}}'::JSONB, NULL);
  SELECT COUNT(*) INTO v_n FROM public.auditoria_administracion
  WHERE id_perfil = v_perfil AND id_actor = v.usuario;
  ASSERT v_n = 2, FORMAT('auditoría de perfiles: %s registros en vez de 2', v_n);

  -- Documento: largo, servidor, empresa y existencia del archivo.
  BEGIN
    PERFORM public.guardar_config_documento_liquidacion(p_texto_pie => REPEAT('a', 401));
    ASSERT FALSE, 'aceptó un pie de 401 caracteres';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    PERFORM public.guardar_config_documento_liquidacion(
      p_logo_url => 'https://otro.example/storage/v1/object/public/logos-empresa/' || v.empresa || '/a.png');
    ASSERT FALSE, 'aceptó un logo de otro servidor';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    PERFORM public.guardar_config_documento_liquidacion(p_logo_url => v_base || v.empresa || '/no-existe.png');
    ASSERT FALSE, 'aceptó un logo que no existe';
  EXCEPTION WHEN check_violation THEN NULL; END;
  INSERT INTO storage.objects (bucket_id, name) VALUES ('logos-empresa', v.empresa || '/prueba-sec13.png');
  PERFORM public.guardar_config_documento_liquidacion(
    p_logo_url => v_base || v.empresa || '/prueba-sec13.png', p_texto_pie => REPEAT('a', 400));
  ASSERT (SELECT file_size_limit = 1048576 AND 'image/svg+xml' <> ALL (allowed_mime_types)
    FROM storage.buckets WHERE id = 'logos-empresa'), 'el bucket no limita tamaño o tipo';

  -- Límite persistido: 30 por minuto.
  DELETE FROM public.administracion_uso WHERE id_usuario = v.usuario;
  FOR i IN 1..30 LOOP
    v_espera := public.administracion_consumir_operacion();
    ASSERT v_espera = 0, FORMAT('cortó en la operación %s', i);
  END LOOP;
  v_espera := public.administracion_consumir_operacion();
  ASSERT v_espera BETWEEN 1 AND 60, 'no cortó en la operación 31';

  -- Listado: todas las cuentas de la empresa y ninguna de otra.
  ASSERT JSONB_ARRAY_LENGTH(public.erp_usuarios_empresa(v.empresa)) = (
    SELECT COUNT(*) FROM auth.users
    WHERE raw_app_meta_data ->> 'id_empresa' = v.empresa::TEXT AND deleted_at IS NULL
  ), 'el listado no calza con las cuentas de la empresa';

  -- Cerrar sesiones: no alcanza a un usuario de otra empresa.
  INSERT INTO auth.sessions (id, user_id, created_at, updated_at)
  VALUES (GEN_RANDOM_UUID(), v.usuario, NOW(), NOW());
  ASSERT public.erp_cerrar_sesiones_usuario(-1, v.usuario) = 0, 'cerró sesiones de otra empresa';
  ASSERT public.erp_cerrar_sesiones_usuario(v.empresa, v.usuario) >= 1, 'no cerró las sesiones';

  -- Contraseña temporal: sin acceso hasta cambiarla.
  ASSERT public.erp_es_admin_sistema(), 'el administrador debía tener acceso';
  UPDATE auth.users SET raw_app_meta_data = raw_app_meta_data || '{"debe_cambiar_password":true}'
  WHERE id = v.usuario;
  ASSERT NOT public.erp_es_admin_sistema(), 'entró con la contraseña temporal';
  ASSERT NOT public.sec_puede_ver('empleados'), 'vio empleados con la contraseña temporal';
  UPDATE auth.users SET raw_app_meta_data = raw_app_meta_data || '{"debe_cambiar_password":false}'
  WHERE id = v.usuario;
  ASSERT public.erp_es_admin_sistema(), 'no recuperó el acceso tras cambiarla';

  ASSERT NOT EXISTS (
    SELECT 1 FROM pg_proc
    WHERE pronamespace = 'public'::REGNAMESPACE AND prosrc ~ '([Nn]o tienes permiso|recarga e intenta)'
  ), 'quedan mensajes en trato de tú';
END;
$$;

-- El registro no se escribe ni se borra desde una sesión, y consulta no lo ve.
SET LOCAL ROLE authenticated;
DO $$
BEGIN
  ASSERT (SELECT COUNT(*) FROM public.auditoria_administracion) >= 2, 'el administrador no ve el registro';
  BEGIN
    DELETE FROM public.auditoria_administracion;
    ASSERT FALSE, 'pudo borrar el registro';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    PERFORM public.erp_usuarios_empresa(1);
    ASSERT FALSE, 'pudo listar usuarios sin la Edge Function';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  PERFORM SET_CONFIG('request.jwt.claims',
    JSONB_SET(CURRENT_SETTING('request.jwt.claims')::JSONB, '{app_metadata,id_empresa}', '-1')::TEXT, TRUE);
  ASSERT (SELECT COUNT(*) FROM public.auditoria_administracion) = 0, 'vio el registro de otra empresa';
  RAISE NOTICE 'SEC-13: OK';
END;
$$;
ROLLBACK;
