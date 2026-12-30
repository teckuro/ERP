-- =============================================================================
-- DOC-01: prueba de permisos de los documentos del trabajador.
-- Corre en una transacción y termina en ROLLBACK.
--   npm run db:dev -- scripts/sql/prueba-doc01-documentos.sql
-- =============================================================================
BEGIN;

-- Supabase impide borrar archivos por SQL; aquí solo se prueba quién podría.
SELECT SET_CONFIG('storage.allow_delete_query', 'true', TRUE);

CREATE TEMP TABLE doc01_ctx ON COMMIT DROP AS
SELECT c.id_empresa AS empresa, c.id_persona AS persona,
       (SELECT MIN(e.id_empresa) FROM public.empresa e WHERE e.id_empresa <> c.id_empresa) AS otra,
       GEN_RANDOM_UUID() AS editor, GEN_RANDOM_UUID() AS consulta,
       GEN_RANDOM_UUID() AS sin_licencias, GEN_RANDOM_UUID() AS ajeno,
       NULL::INTEGER AS perfil
  FROM public.contrato c JOIN public.persona p USING (id_persona)
 WHERE p.estado::TEXT = 'ACTIVO'
 LIMIT 1;
GRANT SELECT ON doc01_ctx TO authenticated;

WITH nuevo AS (
    INSERT INTO public.perfil_acceso (id_empresa, nombre, rol_base, permisos, activo)
    SELECT empresa, 'Prueba DOC-01', 'operador_remuneraciones',
           '{"licencias":{"ver":false,"editar":false}}'::JSONB, TRUE FROM doc01_ctx
    RETURNING id_perfil)
UPDATE doc01_ctx SET perfil = (SELECT id_perfil FROM nuevo);

INSERT INTO auth.users (id, email, raw_app_meta_data)
SELECT u.id, u.correo, u.meta
  FROM doc01_ctx x, LATERAL (VALUES
    (x.editor, 'doc01-editor@prueba.test',
     JSONB_BUILD_OBJECT('id_empresa', x.empresa, 'role', 'operador_remuneraciones')),
    (x.consulta, 'doc01-consulta@prueba.test',
     JSONB_BUILD_OBJECT('id_empresa', x.empresa, 'role', 'consulta_remuneraciones')),
    (x.sin_licencias, 'doc01-perfil@prueba.test',
     JSONB_BUILD_OBJECT('id_empresa', x.empresa, 'id_perfil', x.perfil)),
    (x.ajeno, 'doc01-ajeno@prueba.test',
     JSONB_BUILD_OBJECT('id_empresa', x.otra, 'role', 'admin_sistema'))
  ) AS u (id, correo, meta);

CREATE FUNCTION pg_temp.entrar(p_usuario UUID, p_empresa INTEGER) RETURNS VOID LANGUAGE sql AS $$
    SELECT SET_CONFIG('request.jwt.claims', JSONB_BUILD_OBJECT('sub', p_usuario,
        'role', 'authenticated',
        'app_metadata', JSONB_BUILD_OBJECT('id_empresa', p_empresa))::TEXT, TRUE);
$$;
-- Lo mismo que hace la API de archivos: insertar con el usuario como dueño.
CREATE FUNCTION pg_temp.subir(p_ruta TEXT, p_usuario UUID) RETURNS VOID LANGUAGE sql AS $$
    INSERT INTO storage.objects (bucket_id, name, owner_id, metadata)
    VALUES ('documentos-trabajador', p_ruta, p_usuario::TEXT,
            '{"size": 1234, "mimetype": "application/pdf"}');
$$;
-- Mensaje del error, o NULL si no falló.
CREATE FUNCTION pg_temp.falla(p_sql TEXT) RETURNS TEXT LANGUAGE plpgsql AS $$
BEGIN
    EXECUTE p_sql;
    RETURN NULL;
EXCEPTION WHEN OTHERS THEN
    RETURN SQLSTATE || ' ' || SQLERRM;
END;
$$;

-- En Supabase, lo que crea postgres no queda disponible para los demás roles.
GRANT EXECUTE ON FUNCTION pg_temp.entrar(UUID, INTEGER), pg_temp.subir(TEXT, UUID),
    pg_temp.falla(TEXT) TO authenticated;

SET LOCAL ROLE authenticated;

DO $$
DECLARE
    x doc01_ctx;
    v_base TEXT;
    v_contrato TEXT;
    v_salud TEXT;
    v_id BIGINT;
    v_id_salud BIGINT;
    v_n INTEGER;
    v_error TEXT;
BEGIN
    SELECT * INTO STRICT x FROM doc01_ctx;
    v_base := x.empresa || '/' || x.persona || '/';
    v_contrato := v_base || GEN_RANDOM_UUID() || '.pdf';
    v_salud := v_base || GEN_RANDOM_UUID() || '.pdf';

    -- Quien edita: sube, y mientras no lo registra solo lo ve esa persona.
    PERFORM pg_temp.entrar(x.editor, x.empresa);
    PERFORM pg_temp.subir(v_contrato, x.editor);
    PERFORM pg_temp.subir(v_salud, x.editor);
    SELECT COUNT(*) INTO v_n FROM storage.objects WHERE name IN (v_contrato, v_salud);
    ASSERT v_n = 2, 'quien subió no ve su archivo sin registrar';
    PERFORM pg_temp.entrar(x.consulta, x.empresa);
    SELECT COUNT(*) INTO v_n FROM storage.objects WHERE name IN (v_contrato, v_salud);
    ASSERT v_n = 0, 'otra persona ve un archivo sin registrar';

    PERFORM pg_temp.entrar(x.editor, x.empresa);
    ASSERT pg_temp.falla(FORMAT('SELECT pg_temp.subir(%L, %L)', v_base || 'contrato de ana.pdf', x.editor)) LIKE '42501%',
        'aceptó una ruta con nombre';
    ASSERT pg_temp.falla(FORMAT('SELECT pg_temp.subir(%L, %L)', x.otra || '/' || x.persona || '/' || GEN_RANDOM_UUID() || '.pdf', x.editor)) LIKE '42501%',
        'aceptó la carpeta de otra empresa';
    ASSERT pg_temp.falla(FORMAT('SELECT pg_temp.subir(%L, %L)', x.empresa || '/999999999/' || GEN_RANDOM_UUID() || '.pdf', x.editor)) LIKE '42501%',
        'aceptó a una persona que no existe';
    ASSERT pg_temp.falla(FORMAT('SELECT public.documento_trabajador_registrar(%L, %L, NULL, NULL)', v_contrato, 'licencia')) LIKE 'P0001%',
        'aceptó un tipo desconocido';
    ASSERT pg_temp.falla(FORMAT('SELECT public.documento_trabajador_registrar(%L, %L, NULL, NULL)', v_base || GEN_RANDOM_UUID() || '.pdf', 'otro')) LIKE 'P0001%no se terminó de subir%',
        'registró un archivo que no está';
    ASSERT pg_temp.falla(FORMAT('SELECT public.documento_trabajador_registrar(%L, %L, %L, NULL)', v_contrato, 'otro', REPEAT('a', 121))) LIKE 'P0001%',
        'aceptó un detalle largo';

    v_id := public.documento_trabajador_registrar(v_contrato, 'contrato', '  Indefinido ', NULL);
    v_id_salud := public.documento_trabajador_registrar(v_salud, 'salud', 'Reposo', DATE '2027-03-01');
    SELECT COUNT(*) INTO v_n FROM public.documento_trabajador
     WHERE id_documento = v_id AND detalle = 'Indefinido' AND bytes = 1234
       AND formato = 'application/pdf' AND creado_por = x.editor AND id_persona = x.persona;
    ASSERT v_n = 1, 'el registro no quedó como se esperaba';
    SELECT COUNT(*) INTO v_n FROM public.empleado_historial
     WHERE tabla_origen = 'documento_trabajador' AND id_registro IN (v_id, v_id_salud);
    ASSERT v_n = 2, 'faltan registros en el historial';
    SELECT COUNT(*) INTO v_n FROM public.empleado_historial
     WHERE tabla_origen = 'documento_trabajador' AND datos_despues::TEXT LIKE '%Reposo%';
    ASSERT v_n = 0, 'el historial copió el detalle de salud';

    -- La app no escribe la tabla ni reemplaza un archivo.
    ASSERT pg_temp.falla('DELETE FROM public.documento_trabajador') LIKE '42501%', 'la app borra la tabla';
    UPDATE storage.objects SET metadata = '{}' WHERE name = v_contrato;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    ASSERT v_n = 0, 'se pudo reemplazar un archivo';

    -- Solo consulta: ve todo, no sube, no registra, no elimina.
    PERFORM pg_temp.entrar(x.consulta, x.empresa);
    SELECT COUNT(*) INTO v_n FROM storage.objects WHERE name IN (v_contrato, v_salud);
    ASSERT v_n = 2, 'consulta no ve los archivos registrados';
    ASSERT pg_temp.falla(FORMAT('SELECT pg_temp.subir(%L, %L)', v_base || GEN_RANDOM_UUID() || '.pdf', x.consulta)) LIKE '42501%',
        'consulta pudo subir';
    ASSERT pg_temp.falla(FORMAT('SELECT public.documento_trabajador_eliminar(%s)', v_id)) LIKE '42501%',
        'consulta pudo eliminar';
    ASSERT pg_temp.falla(FORMAT('SELECT public.documento_trabajador_registrar(%L, %L, NULL, NULL)', v_contrato, 'otro')) LIKE '42501%',
        'consulta pudo registrar';
    DELETE FROM storage.objects WHERE name = v_contrato;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    ASSERT v_n = 0, 'consulta pudo borrar un archivo';

    -- Sin permiso para ver Licencias: no ve ni toca los de salud.
    PERFORM pg_temp.entrar(x.sin_licencias, x.empresa);
    SELECT COUNT(*) INTO v_n FROM public.documento_trabajador WHERE id_documento IN (v_id, v_id_salud);
    ASSERT v_n = 1, 'el registro de salud no está protegido';
    SELECT COUNT(*) INTO v_n FROM storage.objects WHERE name IN (v_contrato, v_salud);
    ASSERT v_n = 1, 'el archivo de salud no está protegido';
    DELETE FROM storage.objects WHERE name = v_salud;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    ASSERT v_n = 0, 'borró un archivo de salud sin verlo';
    ASSERT pg_temp.falla(FORMAT('SELECT public.documento_trabajador_eliminar(%s)', v_id_salud)) LIKE 'P0001%no encontrado%',
        'eliminó un documento de salud sin verlo';
    v_salud := v_base || GEN_RANDOM_UUID() || '.pdf';
    PERFORM pg_temp.subir(v_salud, x.sin_licencias);
    ASSERT pg_temp.falla(FORMAT('SELECT public.documento_trabajador_registrar(%L, %L, NULL, NULL)', v_salud, 'salud')) LIKE '42501%',
        'guardó un documento de salud sin permiso';
    -- El que no llegó a registrarse lo puede borrar quien lo subió.
    DELETE FROM storage.objects WHERE name = v_salud;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    ASSERT v_n = 1, 'no pudo borrar su archivo sin registrar';

    -- Otra empresa: nada.
    PERFORM pg_temp.entrar(x.ajeno, x.otra);
    SELECT COUNT(*) INTO v_n FROM public.documento_trabajador WHERE id_documento IN (v_id, v_id_salud);
    ASSERT v_n = 0, 'otra empresa ve los registros';
    SELECT COUNT(*) INTO v_n FROM storage.objects WHERE name = v_contrato;
    ASSERT v_n = 0, 'otra empresa ve los archivos';
    ASSERT pg_temp.falla(FORMAT('SELECT public.documento_trabajador_eliminar(%s)', v_id)) LIKE 'P0001%no encontrado%',
        'otra empresa eliminó';

    -- Eliminar: exige que el archivo ya no esté y deja historial.
    PERFORM pg_temp.entrar(x.editor, x.empresa);
    ASSERT pg_temp.falla(FORMAT('SELECT public.documento_trabajador_eliminar(%s)', v_id)) LIKE 'P0001%No se pudo borrar%',
        'eliminó el registro con el archivo guardado';
    DELETE FROM storage.objects WHERE name = v_contrato;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    ASSERT v_n = 1, 'quien edita no pudo borrar el archivo';
    PERFORM public.documento_trabajador_eliminar(v_id);
    SELECT COUNT(*) INTO v_n FROM public.documento_trabajador WHERE id_documento = v_id;
    ASSERT v_n = 0, 'el registro sigue';
    SELECT COUNT(*) INTO v_n FROM public.empleado_historial
     WHERE tabla_origen = 'documento_trabajador' AND operacion = 'DELETE' AND id_registro = v_id;
    ASSERT v_n = 1, 'la eliminación no quedó en el historial';

    RAISE NOTICE 'DOC-01: permisos correctos';
END;
$$;

ROLLBACK;
