-- =============================================================================
-- CON-01: prueba de las plantillas y los contratos en papel.
-- Corre en una transacción y termina en ROLLBACK.
--   npm run db:dev -- scripts/sql/prueba-con01-contratos.sql
-- =============================================================================
BEGIN;

-- Una persona activa con contrato indefinido y sueldo en pesos; aquí se completa lo que falte.
CREATE TEMP TABLE con01_ctx ON COMMIT DROP AS
SELECT c.id_empresa AS empresa, c.id_contrato AS contrato, c.id_persona AS persona,
       (SELECT MIN(e.id_empresa) FROM public.empresa e WHERE e.id_empresa <> c.id_empresa) AS otra,
       GEN_RANDOM_UUID() AS admin, GEN_RANDOM_UUID() AS editor, GEN_RANDOM_UUID() AS consulta,
       GEN_RANDOM_UUID() AS ajeno
  FROM public.contrato c
  JOIN public.persona p USING (id_persona)
  JOIN public.remuneracion r USING (id_contrato)
 WHERE p.estado::TEXT = 'ACTIVO' AND p.paso_alta_avanzada IS NULL
   AND c.relacion_laboral = 'CONTRATO' AND c.codigo_tipo_contrato::TEXT = 'INDEFINIDO'
   AND c.estado IS DISTINCT FROM 'TERMINADO' AND r.sueldo_base > 0
   AND NOT c.excluido_limite_jornada AND p.fecha_nacimiento < DATE '2000-01-01'
 ORDER BY c.id_contrato
 LIMIT 1;
GRANT SELECT ON con01_ctx TO authenticated;

DELETE FROM public.contrato_documento WHERE id_contrato = (SELECT contrato FROM con01_ctx);
DELETE FROM public.contrato_plantilla WHERE id_empresa = (SELECT empresa FROM con01_ctx);
DELETE FROM public.contrato_ajuste WHERE id_empresa = (SELECT empresa FROM con01_ctx);
UPDATE public.persona SET direccion = 'Los Tilos', numero_direccion = '482',
       id_pais = (SELECT id_pais FROM public.pais WHERE codigo_iso2 = 'CL')
 WHERE id_persona = (SELECT persona FROM con01_ctx);
UPDATE public.contrato SET cargo = 'Ejecutiva Comercial', codigo_tipo_contrato = 'INDEFINIDO'
 WHERE id_contrato = (SELECT contrato FROM con01_ctx);
UPDATE public.remuneracion SET sueldo_base = 900000, horas_semanales = 42, dias_semanales = 5,
       sueldo_variable = FALSE, tiempo_colacion_minutos = 60,
       id_moneda = (SELECT id_moneda FROM public.moneda WHERE codigo = 'CLP')
 WHERE id_contrato = (SELECT contrato FROM con01_ctx);
UPDATE public.empresa SET representante_legal_nombre = 'Rosa Soto Leiva',
       representante_legal_rut = '25050010', representante_legal_dv = '6',
       direccion_linea_1 = 'Av. Los Aromos 1250'
 WHERE id_empresa = (SELECT empresa FROM con01_ctx);

INSERT INTO auth.users (id, email, raw_app_meta_data)
SELECT u.id, u.correo, u.meta
  FROM con01_ctx x, LATERAL (VALUES
    (x.admin, 'con01-admin@prueba.test',
     JSONB_BUILD_OBJECT('id_empresa', x.empresa, 'role', 'admin_sistema')),
    (x.editor, 'con01-editor@prueba.test',
     JSONB_BUILD_OBJECT('id_empresa', x.empresa, 'role', 'operador_remuneraciones')),
    (x.consulta, 'con01-consulta@prueba.test',
     JSONB_BUILD_OBJECT('id_empresa', x.empresa, 'role', 'consulta_remuneraciones')),
    (x.ajeno, 'con01-ajeno@prueba.test',
     JSONB_BUILD_OBJECT('id_empresa', x.otra, 'role', 'admin_sistema'))
  ) AS u (id, correo, meta);

CREATE FUNCTION pg_temp.entrar(p_usuario UUID, p_empresa INTEGER) RETURNS VOID LANGUAGE sql AS $$
    SELECT SET_CONFIG('request.jwt.claims', JSONB_BUILD_OBJECT('sub', p_usuario,
        'role', 'authenticated',
        'app_metadata', JSONB_BUILD_OBJECT('id_empresa', p_empresa))::TEXT, TRUE);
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
-- Hace de API de archivos: deja una copia ya registrada.
CREATE FUNCTION pg_temp.copia(p_empresa INTEGER, p_persona INTEGER, p_tipo TEXT) RETURNS BIGINT
LANGUAGE sql SECURITY DEFINER AS $$
    INSERT INTO public.documento_trabajador (id_empresa, id_persona, tipo, ruta, formato, bytes)
    VALUES (p_empresa, p_persona, p_tipo, GEN_RANDOM_UUID() || '.pdf', 'application/pdf', 1)
    RETURNING id_documento;
$$;
CREATE FUNCTION pg_temp.borrar_copia(p_id BIGINT) RETURNS VOID LANGUAGE sql SECURITY DEFINER AS $$
    DELETE FROM public.documento_trabajador WHERE id_documento = p_id;
$$;
GRANT EXECUTE ON FUNCTION pg_temp.entrar(UUID, INTEGER), pg_temp.falla(TEXT),
    pg_temp.copia(INTEGER, INTEGER, TEXT), pg_temp.borrar_copia(BIGINT) TO authenticated;

SET LOCAL ROLE authenticated;

DO $$
DECLARE
    x con01_ctx;
    c_datos CONSTANT JSONB := '{"funciones": "Atender clientes.", "diaPago": "ultimo_habil",
        "lugar": "Casa matriz", "colacion": 60,
        "horarios": [{"dias": [1, 2, 3, 4], "entra": "09:00", "sale": "18:30"},
                     {"dias": [5], "entra": "09:00", "sale": "18:00"}]}';
    v JSONB;
    v_id BIGINT;
    v_otro BIGINT;
    v_copia BIGINT;
    v_n INTEGER;
    v_clausulas JSONB;
BEGIN
    SELECT * INTO STRICT x FROM con01_ctx;

    -- Permisos: solo consulta no crea; el editor no toca plantillas; otra empresa no ve nada.
    PERFORM pg_temp.entrar(x.consulta, x.empresa);
    ASSERT pg_temp.falla(FORMAT('SELECT public.contrato_documento_vista(%s, NULL)', x.contrato)) LIKE '42501%', 'consulta: vista';
    ASSERT pg_temp.falla(FORMAT('SELECT public.contrato_documento_emitir(%s, %L)', x.contrato, c_datos)) LIKE '42501%', 'consulta: emitir';
    PERFORM pg_temp.entrar(x.editor, x.empresa);
    ASSERT pg_temp.falla('SELECT public.contrato_plantilla_listar()') LIKE '42501%', 'editor: plantillas';
    ASSERT pg_temp.falla('SELECT public.contrato_plantilla_exigir(FALSE)') LIKE '42501%', 'editor: ajuste';
    ASSERT pg_temp.falla('SELECT * FROM public.contrato_plantilla') LIKE '42501%', 'lee la tabla de plantillas';
    ASSERT pg_temp.falla(FORMAT('SELECT public.contrato_documento_armar(%s, %s, NULL)', x.empresa, x.contrato)) LIKE '42501%', 'usa la función interna';
    PERFORM pg_temp.entrar(x.ajeno, x.otra);
    ASSERT pg_temp.falla(FORMAT('SELECT public.contrato_documento_vista(%s, NULL)', x.contrato)) LIKE 'P0001%', 'otra empresa: vista';

    -- Falta algo: dice qué y no deja emitir.
    PERFORM pg_temp.entrar(x.editor, x.empresa);
    v := public.contrato_documento_vista(x.contrato, NULL);
    ASSERT v -> 'faltan' @> '[{"campo": "funciones"}, {"campo": "diaPago"}]', 'no avisa lo que falta';
    ASSERT v #>> '{datos,horarios,0,sale}' = '18:24', 'horario de partida';
    ASSERT pg_temp.falla(FORMAT('SELECT public.contrato_documento_emitir(%s, NULL)', x.contrato)) LIKE 'P0001 Describa%', 'emitió incompleto';

    -- Jornada: tramos distintos, 42 horas, 10 al día, y lo mismo que la ficha.
    v := public.contrato_documento_vista(x.contrato, c_datos);
    ASSERT v ->> 'horas' = '42' AND v -> 'faltan' = '[]', 'jornada de dos tramos: ' || (v ->> 'faltan');
    ASSERT v::TEXT LIKE '%de lunes a jueves, de 09:00 a 18:30 horas; el día viernes, de 09:00 a 18:00 horas%', 'texto de la jornada';
    ASSERT v::TEXT LIKE '%"$900.000"%' AND v::TEXT LIKE '%novecientos mil pesos%', 'sueldo';
    v := public.contrato_documento_vista(x.contrato, c_datos || '{"horarios": [{"dias": [1,2,3,4,5], "entra": "09:00", "sale": "20:00"}]}');
    ASSERT v ->> 'faltan' LIKE '%máximo legal es%', 'aceptó 50 horas';
    v := public.contrato_documento_vista(x.contrato, c_datos || '{"horarios": [{"dias": [1,2,3], "entra": "08:00", "sale": "20:00"}]}');
    ASSERT v ->> 'faltan' LIKE '%10 horas al día%', 'aceptó 11 horas al día';
    v := public.contrato_documento_vista(x.contrato, c_datos || '{"horarios": [{"dias": [1,2,3,4,5], "entra": "09:00", "sale": "18:00"}]}');
    ASSERT v ->> 'faltan' LIKE '%la ficha dice 42%', 'aceptó horas distintas de la ficha';
    v := public.contrato_documento_vista(x.contrato, c_datos || '{"horarios": [{"dias": [1,2], "entra": "9", "sale": "x"}]}');
    ASSERT v ->> 'faltan' LIKE '%Revise los días y las horas%' AND v -> 'horas' = 'null', 'aceptó un horario malo';
    v := public.contrato_documento_vista(x.contrato, c_datos || '{"horarios": [{"dias": [1,2,3,4,5,6], "entra": "22:00", "sale": "06:00"}]}');
    ASSERT v ->> 'horas' = '42', 'turno de noche';
    v := public.contrato_documento_vista(x.contrato, c_datos || '{"colacion": 15}');
    ASSERT v ->> 'faltan' LIKE '%media hora%', 'aceptó una colación corta';
    v := public.contrato_documento_vista(x.contrato, c_datos || '{"colacion": 90, "horarios": [{"dias": [1,2,3], "entra": "09:00", "sale": "15:00"}]}');
    ASSERT v ->> 'faltan' LIKE '%una hora como máximo%', 'aceptó una colación larga en jornada parcial';
    v := public.contrato_documento_vista(x.contrato, c_datos || '{"colacion": 90, "horarios": [{"dias": [1,2,3,4,5], "entra": "09:00", "sale": "18:54"}]}');
    ASSERT v -> 'faltan' = '[]', 'rechazó una colación larga en jornada completa: ' || (v ->> 'faltan');
    v := public.contrato_documento_vista(x.contrato, c_datos || '{"turnos": true}');
    ASSERT v::TEXT LIKE '%en turnos según el reglamento interno%' AND v -> 'faltan' = '[]', 'turnos';
    -- Un corchete escrito a mano queda como texto.
    v := public.contrato_documento_vista(x.contrato, c_datos || '{"funciones": "Usar [Sueldo base]"}');
    ASSERT v::TEXT LIKE '%"Usar [Sueldo base]"%', 'interpretó lo escrito';

    -- Emitir: uno vigente, copia fija, anular y volver a crear con los mismos datos.
    v_id := public.contrato_documento_emitir(x.contrato, c_datos);
    ASSERT pg_temp.falla(FORMAT('SELECT public.contrato_documento_emitir(%s, %L)', x.contrato, c_datos)) LIKE 'P0001 Esta persona ya tiene%', 'dos vigentes';
    ASSERT pg_temp.falla(FORMAT('UPDATE public.contrato_documento SET numero = 99 WHERE id_contrato_documento = %s', v_id)) LIKE '42501%', 'editó la copia';
    PERFORM pg_temp.entrar(x.consulta, x.empresa);
    SELECT COUNT(*) INTO v_n FROM public.contrato_documento WHERE id_contrato_documento = v_id;
    ASSERT v_n = 1, 'consulta no ve el contrato';
    ASSERT pg_temp.falla(FORMAT('SELECT public.contrato_documento_anular(%s)', v_id)) LIKE '42501%', 'consulta anuló';
    PERFORM pg_temp.entrar(x.ajeno, x.otra);
    SELECT COUNT(*) INTO v_n FROM public.contrato_documento WHERE id_contrato_documento = v_id;
    ASSERT v_n = 0, 'otra empresa ve el contrato';
    ASSERT pg_temp.falla(FORMAT('SELECT public.contrato_documento_anular(%s)', v_id)) LIKE 'P0001%', 'otra empresa anuló';
    PERFORM pg_temp.entrar(x.editor, x.empresa);
    PERFORM public.contrato_documento_anular(v_id);
    ASSERT public.contrato_documento_vista(x.contrato, NULL) #>> '{datos,funciones}' = 'Atender clientes', 'perdió lo escrito';
    v_otro := public.contrato_documento_emitir(x.contrato, c_datos);
    SELECT COUNT(DISTINCT numero) INTO v_n FROM public.contrato_documento WHERE id_contrato_documento IN (v_id, v_otro);
    ASSERT v_n = 2, 'repitió el número';

    -- Firmar: solo con una copia de tipo contrato de la misma persona; si se borra, vuelve a faltar.
    ASSERT pg_temp.falla(FORMAT('SELECT public.contrato_documento_firmar(%s, 0)', v_otro)) LIKE 'P0001 No se encontró%', 'firmó sin copia';
    ASSERT pg_temp.falla(FORMAT('SELECT public.contrato_documento_firmar(%s, %s)', v_otro, pg_temp.copia(x.empresa, x.persona, 'anexo'))) LIKE 'P0001%', 'firmó con un anexo';
    v_copia := pg_temp.copia(x.empresa, x.persona, 'contrato');
    ASSERT pg_temp.falla(FORMAT('SELECT public.contrato_documento_firmar(%s, %s)', v_id, v_copia)) LIKE 'P0001 El contrato está anulado%', 'firmó un anulado';
    PERFORM public.contrato_documento_firmar(v_otro, v_copia);
    ASSERT pg_temp.falla(FORMAT('SELECT public.contrato_documento_anular(%s)', v_otro)) LIKE 'P0001 Un contrato firmado%', 'anuló un firmado';
    PERFORM pg_temp.borrar_copia(v_copia);
    SELECT COUNT(*) INTO v_n FROM public.contrato_documento WHERE id_contrato_documento = v_otro AND id_documento_firmado IS NULL;
    ASSERT v_n = 1, 'sigue firmado sin su copia';
    PERFORM public.contrato_documento_anular(v_otro);

    -- Plantillas: cambiar el texto quita la revisión; lo que pide la ley no se quita.
    PERFORM pg_temp.entrar(x.admin, x.empresa);
    v := public.contrato_plantilla_listar();
    v_clausulas := v #> '{plantillas,0,clausulas}';
    ASSERT JSONB_ARRAY_LENGTH(v -> 'plantillas') = 3 AND v ->> 'exigirRevision' = 'false', 'listar';
    ASSERT pg_temp.falla(FORMAT('SELECT public.contrato_plantilla_guardar(%L, 0, %L)', 'INDEFINIDO', v_clausulas - 4)) LIKE 'P0001 La plantilla debe incluir [%', 'dejó quitar el sueldo';
    ASSERT pg_temp.falla(FORMAT('SELECT public.contrato_plantilla_guardar(%L, 0, %L)', 'INDEFINIDO', JSONB_SET(v_clausulas, '{0,cuando}', '"opcional"'))) LIKE 'P0001 La plantilla debe incluir%', 'dejó opcional el cargo';
    ASSERT pg_temp.falla(FORMAT('SELECT public.contrato_plantilla_guardar(%L, 0, %L)', 'INDEFINIDO', JSONB_SET(v_clausulas, '{3,texto}', '"Hola [Fecha de término]"'))) LIKE 'P0001 El dato [Fecha de término]%', 'aceptó un dato de otro tipo';
    ASSERT pg_temp.falla(FORMAT('SELECT public.contrato_plantilla_guardar(%L, 0, %L)', 'INDEFINIDO', v_clausulas || v_clausulas -> 0)) LIKE 'P0001%', 'aceptó una cláusula repetida';
    PERFORM public.contrato_plantilla_revisar('INDEFINIDO', 0, 'Laura Pinto');
    PERFORM public.contrato_plantilla_exigir(TRUE);
    ASSERT public.contrato_documento_vista(x.contrato, c_datos) -> 'faltan' = '[]', 'revisada y no deja emitir';
    PERFORM public.contrato_plantilla_guardar('INDEFINIDO', 1, JSONB_SET(v_clausulas, '{3,texto}', '"Texto nuevo."'));
    ASSERT pg_temp.falla(FORMAT('SELECT public.contrato_plantilla_revisar(%L, 1, %L)', 'INDEFINIDO', 'Laura Pinto')) LIKE 'P0001 Otra persona cambió%', 'aprobó un texto que no leyó';
    ASSERT public.contrato_plantilla_listar() #> '{plantillas,0,revisadaEl}' = 'null', 'cambió el texto y sigue revisada';
    ASSERT pg_temp.falla(FORMAT('SELECT public.contrato_documento_emitir(%s, %L)', x.contrato, c_datos)) LIKE 'P0001 Falta que un abogado%', 'emitió sin revisión';
    PERFORM public.contrato_plantilla_exigir(FALSE);
    ASSERT public.contrato_documento_vista(x.contrato, c_datos)::TEXT LIKE '%Texto nuevo.%', 'no usa la plantilla guardada';
    RAISE NOTICE 'CON-01: todo bien';
END;
$$;

ROLLBACK;
