-- =============================================================================
-- CON-03: prueba de los anexos de contrato.
-- Corre en una transacción y termina en ROLLBACK.
--   npm run db:dev -- scripts/sql/prueba-con03-anexos.sql
-- =============================================================================
BEGIN;

-- Una persona activa con contrato indefinido y sueldo en pesos; aquí se completa lo que falte.
CREATE TEMP TABLE con03_ctx ON COMMIT DROP AS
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
GRANT SELECT ON con03_ctx TO authenticated;

DELETE FROM public.contrato_anexo WHERE id_contrato = (SELECT contrato FROM con03_ctx);
DELETE FROM public.contrato_documento WHERE id_contrato = (SELECT contrato FROM con03_ctx);
DELETE FROM public.contrato_plantilla WHERE id_empresa = (SELECT empresa FROM con03_ctx);
DELETE FROM public.contrato_ajuste WHERE id_empresa = (SELECT empresa FROM con03_ctx);
UPDATE public.persona SET direccion = 'Los Tilos', numero_direccion = '482',
       id_pais = (SELECT id_pais FROM public.pais WHERE codigo_iso2 = 'CL')
 WHERE id_persona = (SELECT persona FROM con03_ctx);
UPDATE public.contrato SET cargo = 'Ejecutiva Comercial', codigo_tipo_contrato = 'INDEFINIDO'
 WHERE id_contrato = (SELECT contrato FROM con03_ctx);
UPDATE public.remuneracion SET sueldo_base = 900000, horas_semanales = 42, dias_semanales = 5,
       sueldo_variable = FALSE, tiempo_colacion_minutos = 60,
       id_moneda = (SELECT id_moneda FROM public.moneda WHERE codigo = 'CLP')
 WHERE id_contrato = (SELECT contrato FROM con03_ctx);
UPDATE public.empresa SET representante_legal_nombre = 'Rosa Soto Leiva',
       representante_legal_rut = '25050010', representante_legal_dv = '6',
       direccion_linea_1 = 'Av. Los Aromos 1250'
 WHERE id_empresa = (SELECT empresa FROM con03_ctx);

-- Haberes de prueba: fijo, en porcentaje, en UF, uno que ya terminó, uno de una vez y un descuento.
DELETE FROM public.haberdescuento_persona WHERE id_contrato = (SELECT contrato FROM con03_ctx);
CREATE TEMP TABLE con03_concepto ON COMMIT DROP AS
SELECT (SELECT MIN(id_concepto) FROM public.concepto WHERE UPPER(tipo) = 'HABER') AS haber,
       (SELECT MIN(id_concepto) FROM public.concepto WHERE UPPER(tipo) = 'DESCUENTO') AS descuento;
UPDATE public.concepto SET nombre = 'BONO DE PRUEBA' WHERE id_concepto = (SELECT haber FROM con03_concepto);
CREATE FUNCTION pg_temp.haberes(p_si BOOLEAN) RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
    DELETE FROM public.haberdescuento_persona WHERE id_contrato = (SELECT contrato FROM con03_ctx);
    IF p_si THEN
        INSERT INTO public.haberdescuento_persona
            (id_concepto, id_contrato, id_persona, tipo, monto, porcentaje, valor_moneda, periodicidad, vigencia_inicio, vigencia_fin)
        SELECT CASE WHEN h.haber THEN k.haber ELSE k.descuento END, x.contrato, x.persona,
               h.tipo, h.monto, h.porcentaje, h.moneda, h.periodicidad, h.desde, h.hasta
          FROM con03_ctx x, con03_concepto k, (VALUES
            (TRUE, 'FIJO', 40000, NULL::NUMERIC, NULL::NUMERIC, 'MENSUAL', CURRENT_DATE - 60, NULL::DATE),
            (TRUE, 'PORCENTAJE', NULL, 7.5, NULL, 'MENSUAL', CURRENT_DATE - 60, NULL),
            (TRUE, 'UF', NULL, NULL, 2.5, 'QUINCENAL', CURRENT_DATE - 60, NULL),
            (TRUE, 'FIJO', 11111, NULL, NULL, 'MENSUAL', CURRENT_DATE - 60, CURRENT_DATE - 30),
            (TRUE, 'FIJO', 22222, NULL, NULL, 'UNICA', CURRENT_DATE - 60, NULL),
            (FALSE, 'FIJO', 33333, NULL, NULL, 'MENSUAL', CURRENT_DATE - 60, NULL)
          ) AS h (haber, tipo, monto, porcentaje, moneda, periodicidad, desde, hasta);
    END IF;
END;
$$;
CREATE FUNCTION pg_temp.sueldo(p_monto NUMERIC, p_horas NUMERIC) RETURNS VOID LANGUAGE sql SECURITY DEFINER AS $$
    UPDATE public.remuneracion SET sueldo_base = p_monto, horas_semanales = p_horas
     WHERE id_contrato = (SELECT contrato FROM con03_ctx);
$$;
CREATE FUNCTION pg_temp.ficha(p_tipo TEXT, p_termino DATE, p_cargo TEXT) RETURNS VOID LANGUAGE sql SECURITY DEFINER AS $$
    UPDATE public.contrato SET codigo_tipo_contrato = p_tipo::public.tipo_contrato_enum, fecha_termino = p_termino, cargo = p_cargo
     WHERE id_contrato = (SELECT contrato FROM con03_ctx);
$$;

INSERT INTO auth.users (id, email, raw_app_meta_data)
SELECT u.id, u.correo, u.meta
  FROM con03_ctx x, LATERAL (VALUES
    (x.admin, 'con03-admin@prueba.test',
     JSONB_BUILD_OBJECT('id_empresa', x.empresa, 'role', 'admin_sistema')),
    (x.editor, 'con03-editor@prueba.test',
     JSONB_BUILD_OBJECT('id_empresa', x.empresa, 'role', 'operador_remuneraciones')),
    (x.consulta, 'con03-consulta@prueba.test',
     JSONB_BUILD_OBJECT('id_empresa', x.empresa, 'role', 'consulta_remuneraciones')),
    (x.ajeno, 'con03-ajeno@prueba.test',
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
    pg_temp.copia(INTEGER, INTEGER, TEXT), pg_temp.borrar_copia(BIGINT),
    pg_temp.haberes(BOOLEAN), pg_temp.sueldo(NUMERIC, NUMERIC),
    pg_temp.ficha(TEXT, DATE, TEXT) TO authenticated;

SET LOCAL ROLE authenticated;

DO $$
DECLARE
    x con03_ctx;
    c_datos CONSTANT JSONB := '{"funciones": "Atender clientes.", "diaPago": "ultimo_habil",
        "lugar": "Casa matriz", "colacion": 60,
        "horarios": [{"dias": [1, 2, 3, 4], "entra": "09:00", "sale": "18:30"},
                     {"dias": [5], "entra": "09:00", "sale": "18:00"}]}';
    v_hoy DATE := (NOW() AT TIME ZONE 'America/Santiago')::DATE;
    v JSONB;
    v_contrato BIGINT;
    v_id BIGINT;
    v_otro BIGINT;
    v_copia BIGINT;
    v_n INTEGER;
BEGIN
    SELECT * INTO STRICT x FROM con03_ctx;

    -- Permisos.
    PERFORM pg_temp.entrar(x.consulta, x.empresa);
    ASSERT pg_temp.falla(FORMAT('SELECT public.contrato_anexo_vista(%s, NULL)', x.contrato)) LIKE '42501%', 'consulta: vista';
    ASSERT pg_temp.falla(FORMAT('SELECT public.contrato_anexo_emitir(%s, NULL)', x.contrato)) LIKE '42501%', 'consulta: emitir';
    PERFORM pg_temp.entrar(x.ajeno, x.otra);
    ASSERT pg_temp.falla(FORMAT('SELECT public.contrato_anexo_vista(%s, NULL)', x.contrato)) LIKE 'P0001 Trabajador no%', 'otra empresa: vista';
    PERFORM pg_temp.entrar(x.editor, x.empresa);
    ASSERT pg_temp.falla(FORMAT('SELECT public.contrato_anexo_armar(%s, %s, NULL)', x.empresa, x.contrato)) LIKE '42501%', 'usa la función interna';
    ASSERT pg_temp.falla('DELETE FROM public.contrato_anexo') LIKE '42501%', 'borró la tabla';

    -- Contrato firmado fuera del sistema: se escribe su fecha y no se adivina qué decía.
    v := public.contrato_anexo_vista(x.contrato, NULL);
    ASSERT v -> 'contrato' = 'null' AND v -> 'propuestos' = '[]' AND v -> 'faltan' = '[{"campo": "temas", "en": "datos", "texto": "Elija qué cambia"}]', 'sin contrato emitido: ' || (v ->> 'faltan');
    v := public.contrato_anexo_vista(x.contrato, '{"temas": ["sueldo"], "contratoFecha": "2019-03-04"}');
    ASSERT v -> 'faltan' = '[]' AND v::TEXT LIKE '%"4 de marzo de 2019"%' AND v::TEXT LIKE '%"$900.000"%', 'contrato de fuera: ' || (v ->> 'faltan');
    ASSERT public.contrato_anexo_vista(x.contrato, JSONB_BUILD_OBJECT('temas', '["sueldo"]'::JSONB, 'contratoFecha', v_hoy + 1)) ->> 'faltan' LIKE '%no puede ser futura%', 'contrato futuro';
    ASSERT public.contrato_anexo_vista(x.contrato, '{"temas": ["sueldo"], "contratoFecha": "2019-02-31"}') -> 'faltan' = '[]', 'falló con una fecha que no existe';

    -- Art. 11: primero el contrato firmado.
    v_contrato := public.contrato_documento_emitir(x.contrato, c_datos);
    ASSERT pg_temp.falla(FORMAT('SELECT public.contrato_anexo_vista(%s, NULL)', x.contrato)) LIKE 'P0001 El contrato N° % todavía no está firmado%', 'anexo de un contrato sin firmar';
    v_copia := pg_temp.copia(x.empresa, x.persona, 'contrato');
    PERFORM public.contrato_documento_firmar(v_contrato, v_copia);

    -- Lo firmado antes de CON-04 lleva «;» en las listas. La puntuación nueva no es un cambio.
    RESET ROLE;
    UPDATE public.contrato_documento
       SET contenido = REPLACE(REPLACE(contenido::TEXT, 'a) De lunes', 'a) de lunes'), 'horas.\nb) El', 'horas;\nb) el')::JSONB
     WHERE id_contrato_documento = v_contrato;
    ASSERT (SELECT contenido::TEXT LIKE '%a) de lunes%;\\nb) el%' FROM public.contrato_documento
             WHERE id_contrato_documento = v_contrato), 'no quedó con la forma antigua';
    SET LOCAL ROLE authenticated;
    PERFORM pg_temp.entrar(x.editor, x.empresa);
    -- Nada cambió en la ficha: no propone, y no deja emitir un anexo que no cambia nada.
    v := public.contrato_anexo_vista(x.contrato, NULL);
    ASSERT v -> 'propuestos' = '[]', 'propuso sin cambios: ' || (v ->> 'propuestos');
    v := public.contrato_anexo_vista(x.contrato, '{"temas": ["cargo", "lugar", "jornada", "sueldo", "pago", "plazo"]}');
    ASSERT JSONB_ARRAY_LENGTH(v -> 'faltan') = 6, 'aceptó un anexo sin cambios: ' || (v ->> 'faltan');
    ASSERT pg_temp.falla(FORMAT('SELECT public.contrato_anexo_emitir(%s, %L)', x.contrato, '{"temas": ["sueldo"]}')) LIKE 'P0001 La ficha tiene el mismo sueldo%', 'emitió el mismo sueldo';

    -- Sube el sueldo en la ficha: se propone solo, con lo de antes y lo de ahora.
    PERFORM pg_temp.sueldo(950000, 42);
    v := public.contrato_anexo_vista(x.contrato, NULL);
    ASSERT v -> 'propuestos' = '["sueldo"]' AND v -> 'faltan' = '[]' AND v ->> 'avisos' = '["Un abogado todavía no revisa estos textos."]', 'no propuso el sueldo: ' || v::TEXT;
    ASSERT v -> 'cambios' @> '[{"tema": "sueldo", "antes": "$900.000", "ahora": "$950.000"}]', 'antes y ahora';
    ASSERT JSONB_ARRAY_LENGTH(v #> '{documento,clausulas}') = 3 AND v::TEXT LIKE '%novecientos cincuenta mil pesos%', 'cláusulas del anexo';
    ASSERT v #>> '{documento,titulo}' = 'Anexo de contrato de trabajo', 'título';
    -- Lo que se escribe para un tema sin elegir no entra.
    v := public.contrato_anexo_vista(x.contrato, '{"temas": ["sueldo"], "lugar": "Bodega norte"}');
    ASSERT v #>> '{datos,lugar}' = 'Casa matriz' AND v::TEXT NOT LIKE '%Bodega norte%', 'entró un tema sin elegir';
    PERFORM pg_temp.sueldo(800000, 42);
    ASSERT public.contrato_anexo_vista(x.contrato, NULL) ->> 'avisos' LIKE '%baja de $900.000 a $800.000%', 'no avisa que baja';
    PERFORM pg_temp.sueldo(950000, 42);

    -- Otra jornada en la ficha: se propone y pide el horario nuevo.
    PERFORM pg_temp.sueldo(900000, 40);
    v := public.contrato_anexo_vista(x.contrato, NULL);
    ASSERT v -> 'propuestos' = '["jornada"]' AND v -> 'faltan' @> '[{"campo": "horario"}]', 'no propuso la jornada: ' || (v ->> 'propuestos');
    v := public.contrato_anexo_vista(x.contrato, '{"temas": ["jornada"], "horarios": [{"dias": [1,2,3,4,5], "entra": "09:00", "sale": "18:00"}]}');
    ASSERT v -> 'faltan' = '[]' AND v::TEXT LIKE '%jornada ordinaria de 40 horas%', 'jornada nueva: ' || (v ->> 'faltan');
    PERFORM pg_temp.sueldo(950000, 42);

    -- Haberes, cargo, lugar y otros acuerdos.
    ASSERT public.contrato_anexo_vista(x.contrato, '{"temas": ["haberes"]}') ->> 'faltan' LIKE '%no tiene haberes fijos%', 'haberes vacíos';
    PERFORM pg_temp.haberes(TRUE);
    PERFORM pg_temp.ficha('INDEFINIDO', NULL, 'Jefa de Ventas');
    v := public.contrato_anexo_vista(x.contrato, NULL);
    ASSERT v -> 'propuestos' = '["cargo", "sueldo", "haberes"]' AND v -> 'faltan' = '[]', 'propuestos: ' || (v ->> 'propuestos');
    v := public.contrato_anexo_vista(x.contrato, '{"temas": ["otro"]}');
    ASSERT v ->> 'faltan' LIKE '%Escriba lo que se acuerda%', 'otro vacío';
    v := public.contrato_anexo_vista(x.contrato, '{"temas": ["variable"], "variable": "una comisión"}');
    ASSERT v ->> 'faltan' LIKE '%no tiene remuneración variable%', 'variable sin ficha';
    v := public.contrato_anexo_vista(x.contrato, JSONB_BUILD_OBJECT('temas', '["otro", "lugar", "raro"]'::JSONB, 'lugar', 'Bodega norte',
        'otro', E'Usar uniforme\nEntregar el teléfono [Sueldo base]'));
    ASSERT v -> 'faltan' = '[]' AND v::TEXT LIKE '%a) Usar uniforme.\\nb) Entregar el teléfono [Sueldo base]%', 'otros acuerdos: ' || (v ->> 'faltan');
    ASSERT pg_temp.falla(FORMAT('SELECT public.contrato_anexo_vista(%s, %L)', x.contrato,
        JSONB_BUILD_OBJECT('temas', '["otro"]'::JSONB, 'otro', REPEAT('a', 3001)))) LIKE 'P0001 Uno de los textos%', 'texto largo';

    -- Fechas.
    ASSERT public.contrato_anexo_vista(x.contrato, '{"temas": ["sueldo"], "rige": "2001-01-01"}') ->> 'faltan' LIKE '%antes del ingreso%', 'rige antes del ingreso';
    ASSERT public.contrato_anexo_vista(x.contrato, JSONB_BUILD_OBJECT('temas', '["sueldo"]'::JSONB, 'rige', v_hoy + 400)) ->> 'faltan' LIKE '%dentro de un año%', 'rige muy lejos';
    ASSERT public.contrato_anexo_vista(x.contrato, JSONB_BUILD_OBJECT('temas', '["sueldo"]'::JSONB, 'fecha', v_hoy + 90)) ->> 'faltan' LIKE '%La fecha del anexo no puede pasar%', 'fecha lejana';
    ASSERT (public.contrato_anexo_vista(x.contrato, '{"temas": ["sueldo"], "rige": "2027-02-31"}') #>> '{datos,rige}')::DATE = v_hoy, 'fecha que no existe';

    -- Emitir: uno por firmar a la vez; con anexos, el contrato no se anula.
    v_id := public.contrato_anexo_emitir(x.contrato, '{"temas": ["cargo", "sueldo"], "funciones": "Dirigir al equipo"}');
    ASSERT pg_temp.falla(FORMAT('SELECT public.contrato_anexo_vista(%s, NULL)', x.contrato)) LIKE 'P0001 Esta persona tiene un anexo por firmar%', 'dos por firmar';
    ASSERT pg_temp.falla(FORMAT('SELECT public.contrato_anexo_registrar(%s, TRUE)', v_id)) LIKE 'P0001 Guarde primero%', 'registró sin firmar';
    ASSERT pg_temp.falla(FORMAT('SELECT public.contrato_anexo_firmar(%s, %s)', v_id, pg_temp.copia(x.empresa, x.persona, 'contrato'))) LIKE 'P0001 No se encontró%', 'firmó con un contrato';
    PERFORM pg_temp.entrar(x.consulta, x.empresa);
    SELECT COUNT(*) INTO v_n FROM public.contrato_anexo WHERE id_contrato_anexo = v_id;
    ASSERT v_n = 1, 'consulta no ve el anexo';
    ASSERT pg_temp.falla(FORMAT('SELECT public.contrato_anexo_anular(%s)', v_id)) LIKE '42501%', 'consulta anuló';
    ASSERT pg_temp.falla(FORMAT('SELECT public.contrato_anexo_firmar(%s, 1)', v_id)) LIKE '42501%', 'consulta firmó';
    PERFORM pg_temp.entrar(x.ajeno, x.otra);
    SELECT COUNT(*) INTO v_n FROM public.contrato_anexo WHERE id_contrato_anexo = v_id;
    ASSERT v_n = 0, 'otra empresa ve el anexo';
    ASSERT pg_temp.falla(FORMAT('SELECT public.contrato_anexo_anular(%s)', v_id)) LIKE 'P0001 Anexo no encontrado%', 'otra empresa anuló';

    -- Anular conserva lo escrito y no repite el número.
    PERFORM pg_temp.entrar(x.editor, x.empresa);
    PERFORM public.contrato_anexo_anular(v_id);
    v := public.contrato_anexo_vista(x.contrato, NULL);
    ASSERT v #> '{datos,temas}' = '["cargo", "sueldo"]' AND v #>> '{datos,funciones}' = 'Dirigir al equipo', 'perdió lo escrito';
    v_id := public.contrato_anexo_emitir(x.contrato, v -> 'datos');
    SELECT numero INTO v_n FROM public.contrato_anexo WHERE id_contrato_anexo = v_id;
    ASSERT v_n = 2, 'repitió el número';
    v_otro := pg_temp.copia(x.empresa, x.persona, 'anexo');
    PERFORM public.contrato_anexo_firmar(v_id, v_otro);
    PERFORM public.contrato_anexo_registrar(v_id, TRUE);
    ASSERT pg_temp.falla(FORMAT('SELECT public.contrato_anexo_anular(%s)', v_id)) LIKE 'P0001 Un anexo firmado%', 'anuló un firmado';
    PERFORM pg_temp.borrar_copia(v_copia);
    ASSERT pg_temp.falla(FORMAT('SELECT public.contrato_documento_anular(%s, %L)', v_contrato, 'x')) LIKE 'P0001 Este contrato tiene anexos%', 'anuló un contrato con anexos';
    PERFORM public.contrato_documento_firmar(v_contrato, pg_temp.copia(x.empresa, x.persona, 'contrato'));

    -- El siguiente parte de lo que dejó este: el cargo y el sueldo ya están, quedan los haberes.
    v := public.contrato_anexo_vista(x.contrato, NULL);
    ASSERT v -> 'propuestos' = '["haberes"]' AND v #>> '{datos,funciones}' = 'Dirigir al equipo'
       AND v -> 'cambios' @> '[{"tema": "sueldo", "antes": "$950.000"}]', 'no parte del anexo anterior: ' || (v ->> 'propuestos');
    PERFORM pg_temp.haberes(FALSE);

    -- Plazo: a plazo fijo avisa; una renovación sí, la segunda no (art. 159 N° 4).
    PERFORM pg_temp.ficha('PLAZO_FIJO', v_hoy + 30, 'Jefa de Ventas');
    ASSERT public.contrato_anexo_vista(x.contrato, '{"temas": ["plazo"]}') ->> 'avisos' LIKE '%ya es indefinido%', 'de indefinido a plazo fijo';
    ASSERT public.contrato_anexo_vista(x.contrato, '{"temas": ["plazo"]}')::TEXT LIKE '%"a plazo fijo, hasta el %', 'texto del plazo';
    v_id := public.contrato_anexo_emitir(x.contrato, '{"temas": ["plazo"]}');
    PERFORM public.contrato_anexo_firmar(v_id, pg_temp.copia(x.empresa, x.persona, 'anexo'));
    PERFORM pg_temp.ficha('PLAZO_FIJO', v_hoy + 60, 'Jefa de Ventas');
    v := public.contrato_anexo_vista(x.contrato, NULL);
    ASSERT v -> 'propuestos' = '["plazo"]' AND v ->> 'faltan' LIKE '%segunda renovación%', 'segunda renovación: ' || (v ->> 'faltan');
    PERFORM pg_temp.ficha('INDEFINIDO', NULL, 'Jefa de Ventas');
    v := public.contrato_anexo_vista(x.contrato, NULL);
    ASSERT v -> 'propuestos' = '["plazo"]' AND v -> 'faltan' = '[]' AND v::TEXT LIKE '%"de duración indefinida"%', 'paso a indefinido: ' || (v ->> 'faltan');
    PERFORM pg_temp.ficha('OBRA_SERVICIO', NULL, 'Jefa de Ventas');
    ASSERT public.contrato_anexo_vista(x.contrato, '{"temas": ["plazo"]}') ->> 'faltan' LIKE '%pasa a plazo fijo o a indefinido%', 'obra';
    PERFORM pg_temp.ficha('INDEFINIDO', NULL, 'Jefa de Ventas');

    -- Se borra la copia de uno anterior: no se anula por debajo de los que vinieron después.
    PERFORM pg_temp.borrar_copia(v_otro);
    SELECT id_contrato_anexo INTO v_id FROM public.contrato_anexo WHERE id_contrato = x.contrato AND numero = 2;
    ASSERT pg_temp.falla(FORMAT('SELECT public.contrato_anexo_anular(%s, %L)', v_id, 'x')) LIKE 'P0001 Un anexo registrado%', 'anuló un registrado';
    PERFORM public.contrato_anexo_registrar(v_id, FALSE);
    ASSERT pg_temp.falla(FORMAT('SELECT public.contrato_anexo_anular(%s, %L)', v_id, 'x')) LIKE 'P0001 Este anexo tiene otro posterior%', 'anuló uno intermedio';
    RAISE NOTICE 'CON-03: todo bien';
END;
$$;

ROLLBACK;
