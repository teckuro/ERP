-- =============================================================================
-- PAG-01 — Comprobación de Pagos. Crea datos ficticios y revierte todo.
-- Uso: psql -v ON_ERROR_STOP=1 -f bd/scripts/validar-pagos.sql
-- No ejecutar contra producción: aunque revierte, bloquea filas mientras corre.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '10s';

CREATE FUNCTION pg_temp.verificar(p_ok BOOLEAN, p_caso TEXT) RETURNS VOID
LANGUAGE plpgsql AS $$
BEGIN
    IF p_ok IS NOT TRUE THEN
        RAISE EXCEPTION 'PAG-01 falló: %', p_caso;
    END IF;
END;
$$;

CREATE FUNCTION pg_temp.falla(p_sql TEXT, p_estado TEXT, p_mensaje TEXT) RETURNS VOID
LANGUAGE plpgsql AS $$
BEGIN
    BEGIN
        EXECUTE p_sql;
    EXCEPTION WHEN OTHERS THEN
        IF SQLSTATE <> p_estado OR (p_mensaje IS NOT NULL AND SQLERRM <> p_mensaje) THEN
            RAISE EXCEPTION 'PAG-01 falló: se esperaba % «%» y llegó % «%» en: %',
                p_estado, p_mensaje, SQLSTATE, SQLERRM, p_sql;
        END IF;
        RETURN;
    END;
    RAISE EXCEPTION 'PAG-01 falló: no dio error: %', p_sql;
END;
$$;

CREATE FUNCTION pg_temp.sesion(p_usuario INTEGER) RETURNS VOID
LANGUAGE sql AS $$
    SELECT set_config('request.jwt.claims', JSONB_BUILD_OBJECT(
        'sub', u.id, 'role', 'authenticated', 'app_metadata', u.raw_app_meta_data)::TEXT, TRUE)
      FROM auth.users u
     WHERE u.id = ('00000000-0000-4000-8000-000000' || p_usuario)::UUID;
$$;

CREATE FUNCTION pg_temp.hoy() RETURNS DATE
LANGUAGE sql AS $$ SELECT (NOW() AT TIME ZONE 'America/Santiago')::DATE; $$;

-- Pendiente de la persona n (y, si se indica, con ese concepto inicial).
CREATE FUNCTION pg_temp.p(n INTEGER, p_concepto TEXT DEFAULT '') RETURNS TABLE (
    origen TEXT, id_origen BIGINT, concepto TEXT, monto NUMERIC, estado TEXT, motivo TEXT)
LANGUAGE sql AS $$
    SELECT origen, id_origen, concepto, monto, estado, motivo_rechazo
      FROM public.pago_pendientes()
     WHERE id_persona = 991000 + n AND concepto LIKE p_concepto || '%';
$$;

CREATE FUNCTION pg_temp.es(n INTEGER, p_monto NUMERIC, p_estado TEXT, p_concepto TEXT DEFAULT '')
RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE v TEXT;
BEGIN
    SELECT STRING_AGG(FORMAT('%s %s %s %s', origen, concepto, monto, estado), ' | ')
      INTO v FROM pg_temp.p(n, p_concepto);
    PERFORM pg_temp.verificar(
        (SELECT COUNT(*) = 1 AND BOOL_AND(monto = p_monto AND estado = p_estado)
           FROM pg_temp.p(n, p_concepto)),
        FORMAT('persona %s: se esperaba %s %s y llegó %s', n, p_monto, p_estado, v));
END;
$$;

CREATE FUNCTION pg_temp.no_esta(n INTEGER) RETURNS VOID LANGUAGE sql AS $$
    SELECT pg_temp.verificar(NOT EXISTS (SELECT 1 FROM pg_temp.p(n)), 'persona ' || n || ' no debe aparecer');
$$;

CREATE FUNCTION pg_temp.origenes(VARIADIC p INTEGER[]) RETURNS JSONB LANGUAGE sql AS $$
    SELECT JSONB_AGG(JSONB_BUILD_OBJECT('origen', origen, 'id', id_origen))
      FROM public.pago_pendientes() WHERE id_persona - 991000 = ANY (p);
$$;

CREATE FUNCTION pg_temp.suma(VARIADIC p INTEGER[]) RETURNS NUMERIC LANGUAGE sql AS $$
    SELECT SUM(monto) FROM public.pago_pendientes() WHERE id_persona - 991000 = ANY (p);
$$;

CREATE FUNCTION pg_temp.cuenta() RETURNS BIGINT LANGUAGE sql AS $$
    SELECT id_cuenta_empresa FROM public.pago_cuenta_empresa WHERE activa LIMIT 1;
$$;

CREATE FUNCTION pg_temp.crear(p_fecha DATE, VARIADIC p INTEGER[]) RETURNS BIGINT LANGUAGE sql AS $$
    SELECT public.pago_archivo_crear(pg_temp.cuenta(), p_fecha, 'Ficticio',
                                     pg_temp.origenes(VARIADIC p), pg_temp.suma(VARIADIC p));
$$;

CREATE FUNCTION pg_temp.sql_crear(p_fecha DATE, p_glosa TEXT, p_origenes JSONB, p_total NUMERIC)
RETURNS TEXT LANGUAGE sql AS $$
    SELECT FORMAT('SELECT public.pago_archivo_crear(%s, %L, %L, %L, %L)',
                  pg_temp.cuenta(), p_fecha, p_glosa, p_origenes, p_total);
$$;

CREATE FUNCTION pg_temp.detalle(p_archivo BIGINT, n INTEGER) RETURNS BIGINT LANGUAGE sql AS $$
    SELECT id_detalle FROM public.pago_archivo_detalle
     WHERE id_archivo = p_archivo AND id_persona = 991000 + n;
$$;

-- Liquidación ficticia id 991000 + n de la persona p en la nómina m.
CREATE FUNCTION pg_temp.liq(n INTEGER, p INTEGER, m INTEGER, p_liquido NUMERIC,
                            p_estado TEXT DEFAULT 'autorizada', p_pagada BOOLEAN DEFAULT FALSE)
RETURNS VOID LANGUAGE sql AS $$
    INSERT INTO public.nomina_liquidacion_trabajador (id_liquidacion_trabajador,
        id_liquidacion_periodo, id_calculo_periodo, id_persona, nombre_trabajador,
        liquido_pagar, estado_revision, dias_trabajados, fecha_pago, forma_pago)
    VALUES (991000 + n, 991000 + m, 991000 + m, 991000 + p, 'Persona Ficticia', p_liquido, p_estado, 1,
            CASE WHEN p_pagada THEN pg_temp.hoy() - 30 END, CASE WHEN p_pagada THEN 'cheque' END);
$$;

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA pg_temp TO authenticated, anon;

-- -----------------------------------------------------------------------------
-- Datos ficticios: empresa 991001 (la que se prueba) y 991002 (ajena)
-- -----------------------------------------------------------------------------
INSERT INTO public.empresa (id_empresa, rut, dv, razon_social) VALUES
    (991001, '99100101', '1', 'Empresa Ficticia Pagos'),
    (991002, '99100202', '2', 'Empresa Ficticia Ajena');

-- Edita liquidaciones pero no trabajadores.
INSERT INTO public.perfil_acceso (id_perfil, id_empresa, nombre, rol_base, permisos) VALUES
    (991001, 991001, 'Solo liquidaciones', 'operador_remuneraciones',
     '{"empleados":{"ver":true,"editar":false}}');

INSERT INTO auth.users (id, email, raw_app_meta_data) VALUES
    ('00000000-0000-4000-8000-000000991001', 'admin.pag@ejemplo.test',
     '{"id_empresa":991001,"role":"admin_remuneraciones"}'),
    ('00000000-0000-4000-8000-000000991002', 'consulta.pag@ejemplo.test',
     '{"id_empresa":991001,"role":"consulta"}'),
    ('00000000-0000-4000-8000-000000991003', 'ajeno.pag@ejemplo.test',
     '{"id_empresa":991002,"role":"admin_remuneraciones"}'),
    ('00000000-0000-4000-8000-000000991004', 'parcial.pag@ejemplo.test',
     '{"id_empresa":991001,"role":"operador_remuneraciones","id_perfil":991001}');

INSERT INTO public.persona (id_persona, rut, dv, nombres, apellido_paterno, fecha_nacimiento,
                            email, id_empresa_registro)
SELECT 991000 + n, (99110000 + n)::TEXT, '0', 'Persona', 'Ficticia ' || n, DATE '1990-01-01',
       'persona' || n || '@ejemplo.test', 991001
  FROM GENERATE_SERIES(1, 18) AS n;

INSERT INTO public.contrato (id_contrato, id_persona, id_empresa, fecha_inicio, relacion_laboral)
SELECT 991000 + n, 991000 + n, 991001, pg_temp.hoy() - 800, 'CONTRATO'
  FROM GENERATE_SERIES(1, 16) AS n;

-- La persona 17 fue recontratada: el contrato 991117 terminó antes de las nóminas.
INSERT INTO public.contrato (id_contrato, id_persona, id_empresa, fecha_inicio, fecha_termino,
                             relacion_laboral)
VALUES (991117, 991017, 991001, pg_temp.hoy() - 800, pg_temp.hoy() - 400, 'CONTRATO'),
       (991017, 991017, 991001, pg_temp.hoy() - 300, NULL, 'CONTRATO');
-- La 18 falleció (finiquito con causal 5).
INSERT INTO public.contrato (id_contrato, id_persona, id_empresa, fecha_inicio, relacion_laboral)
VALUES (991018, 991018, 991001, pg_temp.hoy() - 800, 'CONTRATO');

-- La persona 3 no tiene cuenta.
INSERT INTO public.cuenta_bancaria (id_persona, id_banco, id_tipo_cuenta_bancaria, numero_cuenta)
SELECT 991000 + n, 1, 1, '00099100' || LPAD(n::TEXT, 4, '0')
  FROM GENERATE_SERIES(1, 18) AS n WHERE n <> 3;

INSERT INTO public.nomina_plantilla_ciclo (id, id_empresa, codigo, nombre, tipo, naturaleza,
                                           regla_fecha_pago)
VALUES ('99100000-0000-4000-8000-000000000001', 991001, 'MES', 'Mensual', 'mensual',
        'liquidacion_legal', '{"tipo":"ultimo_dia_habil"}');

-- Nóminas de hace dos meses: 1 legal, 2 y 3 rectificaciones, 4 anticipo. 5: mes del término.
INSERT INTO public.nomina_periodo (id, id_empresa, periodo, tipo, naturaleza, nomina_origen_id,
                                   codigo_ciclo, fecha_inicio, fecha_fin, plantilla_ciclo_id, created_at)
SELECT ('99100000-0000-4000-8000-00000000010' || n)::UUID, 991001, TO_CHAR(mes, 'YYYY-MM'),
       CASE WHEN n = 4 THEN 'quincenal' ELSE 'mensual' END,
       CASE WHEN n IN (2, 3) THEN 'rectificacion' WHEN n = 4 THEN 'anticipo'
            ELSE 'liquidacion_legal' END,
       CASE WHEN n IN (2, 3) THEN '99100000-0000-4000-8000-000000000101'::UUID END,
       'FICT-' || n, DATE_TRUNC('month', mes)::DATE,
       (DATE_TRUNC('month', mes) + INTERVAL '1 month - 1 day')::DATE,
       CASE WHEN n <> 4 THEN '99100000-0000-4000-8000-000000000001'::UUID END,
       NOW() - INTERVAL '10 days' + n * INTERVAL '1 hour'
  FROM GENERATE_SERIES(1, 5) AS n
  CROSS JOIN LATERAL (SELECT CASE WHEN n = 5 THEN pg_temp.hoy() - 5
                                  ELSE (pg_temp.hoy() - INTERVAL '2 months')::DATE END AS mes) AS m
 ORDER BY n;

INSERT INTO public.nomina_calculo_periodo (id_calculo_periodo, periodo, id_empresa, version_motor,
                                           id_preparacion_nomina, activo)
SELECT 991000 + n, np.periodo, 991001, 'FICTICIA', NULL, FALSE
  FROM GENERATE_SERIES(1, 5) AS n
  JOIN public.nomina_periodo np ON np.id = ('99100000-0000-4000-8000-00000000010' || n)::UUID;
INSERT INTO public.nomina_liquidacion_periodo (id_liquidacion_periodo, id_empresa, periodo,
                                               id_calculo_periodo, id_nomina_periodo)
SELECT 991000 + n, 991001, np.periodo, 991000 + n, np.id
  FROM GENERATE_SERIES(1, 5) AS n
  JOIN public.nomina_periodo np ON np.id = ('99100000-0000-4000-8000-00000000010' || n)::UUID;

SELECT pg_temp.liq(1, 1, 1, 500000);
SELECT pg_temp.liq(2, 2, 1, 400000, 'pendiente_autorizar');
SELECT pg_temp.liq(3, 3, 1, 300000);
SELECT pg_temp.liq(4, 4, 1, 300000, 'pago_registrado', TRUE);
SELECT pg_temp.liq(104, 4, 2, 50000);
SELECT pg_temp.liq(5, 5, 1, 300000, 'rectificacion_solicitada');
SELECT pg_temp.liq(105, 5, 2, 40000);
SELECT pg_temp.liq(6, 6, 1, 300000, 'pago_registrado', TRUE);
SELECT pg_temp.liq(106, 6, 2, -20000);
SELECT pg_temp.liq(7, 7, 1, 300000, 'rectificacion_solicitada');
SELECT pg_temp.liq(8, 8, 1, 200000);
SELECT pg_temp.liq(108, 8, 4, 100000);
SELECT pg_temp.liq(9, 9, 5, 500000);
SELECT pg_temp.liq(10, 10, 1, 300000, 'documento_enviado', TRUE);
SELECT pg_temp.liq(11, 11, 1, 110000);
SELECT pg_temp.liq(12, 12, 1, 0);
SELECT pg_temp.liq(13, 13, 1, 130000);
SELECT pg_temp.liq(15, 15, 1, 100000);
SELECT pg_temp.liq(115, 15, 2, 10000);
SELECT pg_temp.liq(17, 17, 1, 170000);
UPDATE public.nomina_liquidacion_trabajador SET id_contrato = 991009
 WHERE id_liquidacion_trabajador = 991009;

-- -----------------------------------------------------------------------------
-- Finiquitos firmados (9 incluye su liquidación; 14 no) y cuentas de la empresa
-- -----------------------------------------------------------------------------
SELECT pg_temp.sesion(991001);
SET LOCAL ROLE authenticated;

DO $$
DECLARE
    f public.finiquito_contrato%ROWTYPE;
    n INTEGER;
    v_hoy DATE := pg_temp.hoy();
BEGIN
    FOREACH n IN ARRAY ARRAY[9, 14] LOOP
        f := public.finiquito_guardar(NULL, 991000 + n, JSONB_BUILD_OBJECT(
            'causal', 4, 'termino', v_hoy - 5, 'fecha_pago_prevista', v_hoy, 'otro_pago', 100000,
            'otro_pago_glosa', 'Bono ficticio',
            'id_liquidacion_trabajador', CASE WHEN n = 9 THEN 991009 END),
            CASE WHEN n = 9 THEN 600000 ELSE 100000 END);
        PERFORM public.finiquito_comprobar(f.id_finiquito, TRUE, TRUE, TRUE);
        PERFORM public.finiquito_aprobar(f.id_finiquito, f.total);
        PERFORM public.finiquito_firmar(f.id_finiquito, v_hoy, 'notario');
    END LOOP;

    f := public.finiquito_guardar(NULL, 991018, JSONB_BUILD_OBJECT(
        'causal', 5, 'termino', v_hoy - 5, 'fecha_pago_prevista', v_hoy, 'otro_pago', 100000,
        'otro_pago_glosa', 'Bono ficticio'), 100000);
    PERFORM public.finiquito_comprobar(f.id_finiquito, TRUE, TRUE, TRUE);
    PERFORM public.finiquito_aprobar(f.id_finiquito, f.total);
    PERFORM public.finiquito_firmar(f.id_finiquito, v_hoy, 'recibo', NULL, 'Familiar Ficticio');
    PERFORM set_config('pag.fallecido', f.id_finiquito::TEXT, TRUE);

    PERFORM pg_temp.falla('SELECT public.pago_cuenta_guardar(1, 1, ''12a'')', 'P0001',
        'El número de cuenta admite hasta 30 dígitos o guiones.');
    PERFORM pg_temp.falla('SELECT public.pago_cuenta_guardar(999999, 1, ''1'')', 'P0001',
        'Elija un banco válido.');
    PERFORM pg_temp.verificar(
        public.pago_cuenta_guardar(1, 1, '00-12344410') = public.pago_cuenta_guardar(1, 1, '00-12344410'),
        'cuenta idempotente');
    PERFORM public.pago_cuenta_quitar(public.pago_cuenta_guardar(3, NULL, '7782'));
    PERFORM pg_temp.verificar(
        (SELECT COUNT(*) = 2 AND COUNT(*) FILTER (WHERE activa) = 1
                AND BOOL_OR(cuenta_final = '4410') FROM public.pago_cuenta_empresa),
        'cuentas de la empresa');

    -- Cada estado de pendientes.
    PERFORM pg_temp.es(1, 500000, 'listo', 'Sueldo de ');
    PERFORM pg_temp.es(2, 400000, 'por_autorizar');
    PERFORM pg_temp.es(3, 300000, 'sin_cuenta');
    PERFORM pg_temp.es(4, 50000, 'listo', 'Diferencia de rectificación de ');
    PERFORM pg_temp.es(5, 340000, 'listo', 'Sueldo de ');
    PERFORM pg_temp.no_esta(6);
    PERFORM pg_temp.no_esta(7);
    PERFORM pg_temp.es(8, 200000, 'listo', 'Sueldo de ');
    PERFORM pg_temp.es(8, 100000, 'listo', 'Anticipo de ');
    PERFORM pg_temp.es(9, 600000, 'listo', 'Finiquito');
    PERFORM pg_temp.no_esta(10);
    PERFORM pg_temp.no_esta(12);
    PERFORM pg_temp.es(14, 100000, 'listo', 'Finiquito');
    PERFORM pg_temp.verificar(
        (SELECT id_contrato = 991001 AND cuenta_final = '0001' AND rut = '99110001'
           FROM public.pago_pendientes() WHERE id_persona = 991001), 'contrato derivado y cuenta');
    PERFORM pg_temp.es(17, 170000, 'listo', 'Sueldo de ');
    PERFORM pg_temp.verificar(
        (SELECT id_contrato = 991017 FROM public.pago_pendientes() WHERE id_persona = 991017),
        'recontratada: contrato vigente');
    -- Fallecimiento: no está en Pagos ni se puede forzar en un archivo.
    PERFORM pg_temp.no_esta(18);
    PERFORM pg_temp.falla(pg_temp.sql_crear(v_hoy, 'x', JSONB_BUILD_ARRAY(JSONB_BUILD_OBJECT(
        'origen', 'finiquito', 'id', current_setting('pag.fallecido')::BIGINT)), 100000),
        'P0001', 'Hay pagos que cambiaron. Actualice la lista e inténtelo de nuevo.');
END;
$$;

-- Perfil sin edición de trabajadores: no incluye finiquitos.
RESET ROLE;
SELECT pg_temp.sesion(991004);
SET LOCAL ROLE authenticated;
SELECT pg_temp.falla(pg_temp.sql_crear(pg_temp.hoy(), 'x', pg_temp.origenes(14), 100000),
    '42501', 'Hay finiquitos y su perfil no puede modificarlos.');

RESET ROLE;
SELECT pg_temp.sesion(991001);
SET LOCAL ROLE authenticated;

DO $$
DECLARE
    v_hoy DATE := pg_temp.hoy();
    v_a BIGINT;
    v_b BIGINT;
    v_origenes JSONB;
    v_fin BIGINT;
    c_cambio CONSTANT TEXT := 'Hay pagos que cambiaron. Actualice la lista e inténtelo de nuevo.';
    c_archivo CONSTANT TEXT := 'Este pago está en un archivo del banco. Registre su resultado o anule el archivo.';
    c_fecha CONSTANT TEXT := 'La fecha de pago debe estar entre hoy y 60 días más.';
BEGIN
    v_origenes := pg_temp.origenes(1);
    PERFORM pg_temp.falla(pg_temp.sql_crear(v_hoy - 1, 'x', v_origenes, 500000), 'P0001', c_fecha);
    PERFORM pg_temp.falla(pg_temp.sql_crear(v_hoy + 61, 'x', v_origenes, 500000), 'P0001', c_fecha);
    PERFORM pg_temp.falla(pg_temp.sql_crear(v_hoy, ' ', v_origenes, 500000), 'P0001',
        'El texto en la cartola admite de 1 a 40 caracteres.');
    PERFORM pg_temp.falla(pg_temp.sql_crear(v_hoy, 'x', v_origenes || v_origenes, 1000000), 'P0001',
        'Los pagos elegidos no son válidos.');
    PERFORM pg_temp.falla(pg_temp.sql_crear(v_hoy, 'x', v_origenes, 499999), 'P0001', c_cambio);
    PERFORM pg_temp.falla(pg_temp.sql_crear(v_hoy, 'x', v_origenes, NULL), 'P0001', c_cambio);
    PERFORM pg_temp.falla(pg_temp.sql_crear(v_hoy, 'x', pg_temp.origenes(1, 2), 900000), 'P0001', c_cambio);
    PERFORM pg_temp.falla(pg_temp.sql_crear(v_hoy, 'x', pg_temp.origenes(3), 300000), 'P0001', c_cambio);

    -- Archivo futuro, anulado: libera.
    v_a := pg_temp.crear(v_hoy + 3, 1, 5);
    PERFORM pg_temp.no_esta(1);
    PERFORM pg_temp.no_esta(5);
    PERFORM pg_temp.falla(pg_temp.sql_crear(v_hoy, 'x', v_origenes, 500000), 'P0001', c_cambio);
    PERFORM pg_temp.falla(FORMAT('SELECT public.pago_archivo_resultado(%s, ''[]'')', v_a), 'P0001',
        FORMAT('Podrá registrarlo desde el %s.', TO_CHAR(v_hoy + 3, 'DD-MM-YYYY')));
    -- Pago a mano bloqueado, también la versión original que este pago salda.
    PERFORM pg_temp.falla(q, 'P0001', c_archivo)
       FROM UNNEST(ARRAY[
            'SELECT public.actualizar_estado_revision_liquidacion_trabajador(991001, ''pago_registrado'', ''registrar_pago'', ''cheque'', CURRENT_DATE - 1)',
            'SELECT public.actualizar_estado_revision_liquidacion_trabajador(991001, ''rectificacion_solicitada'', ''solicitar_rectificacion'')',
            'SELECT public.actualizar_estado_revision_liquidacion_trabajador(991105, ''rectificacion_solicitada'', ''solicitar_rectificacion'')'
       ]) AS q;
    PERFORM public.pago_archivo_anular(v_a);
    PERFORM pg_temp.es(1, 500000, 'listo');
    PERFORM pg_temp.es(5, 340000, 'listo');
    PERFORM pg_temp.falla(FORMAT('SELECT public.pago_archivo_anular(%s)', v_a), 'P0001',
        'Solo se puede anular un archivo sin resultado.');
    PERFORM pg_temp.falla(FORMAT('SELECT * FROM public.pago_archivo_contenido(%s)', v_a), 'P0001',
        'El archivo está anulado.');

    -- Archivo de hoy con liquidaciones y finiquitos.
    v_a := pg_temp.crear(v_hoy, 1, 5, 9, 11, 14, 15);
    PERFORM pg_temp.verificar(
        (SELECT total = 1760000 AND cantidad = 6 AND estado = 'generado'
           FROM public.pago_archivo WHERE id_archivo = v_a), 'total del archivo');
    PERFORM pg_temp.verificar(
        (SELECT COUNT(*) = 6 AND SUM(monto) = 1760000 AND BOOL_AND(glosa = 'Ficticio')
                AND BOOL_OR(numero_cuenta = '000991000001' AND banco_codigo = '001'
                            AND email = 'persona1@ejemplo.test')
           FROM public.pago_archivo_contenido(v_a)), 'contenido');
    PERFORM pg_temp.verificar(
        (SELECT descargado_en IS NOT NULL AND descargado_por_nombre = 'admin.pag@ejemplo.test'
           FROM public.pago_archivo WHERE id_archivo = v_a), 'descarga registrada');
    SELECT id_finiquito INTO v_fin FROM public.finiquito_contrato WHERE id_contrato = 991014;
    PERFORM pg_temp.falla(FORMAT('SELECT public.finiquito_pagar(%s, %L, ''cheque'')', v_fin, v_hoy),
        'P0001', c_archivo);
    PERFORM pg_temp.falla(FORMAT('SELECT public.finiquito_anular(%s, ''x'')', v_fin), 'P0001', c_archivo);

    -- Rechazos mal formados o de otro archivo.
    PERFORM pg_temp.falla(FORMAT('SELECT public.pago_archivo_resultado(%s, %L)', v_a, q), 'P0001',
        'Los rechazos indicados no son válidos.')
       FROM UNNEST(ARRAY['{}', '[{"id_detalle":1}]', '[{"id_detalle":999999999,"motivo":"x"}]']) AS q;

    -- Con rechazo (persona 11).
    PERFORM public.pago_archivo_resultado(v_a, JSONB_BUILD_ARRAY(JSONB_BUILD_OBJECT(
        'id_detalle', pg_temp.detalle(v_a, 11), 'motivo', 'Cuenta inexistente')));
    PERFORM pg_temp.verificar(
        (SELECT estado = 'conciliado' AND conciliado_por_nombre IS NOT NULL
           FROM public.pago_archivo WHERE id_archivo = v_a), 'conciliado');
    PERFORM pg_temp.verificar(
        (SELECT COUNT(*) = 5 FROM public.nomina_liquidacion_trabajador
          WHERE id_liquidacion_trabajador IN (991001, 991105, 991009, 991015, 991115)
            AND estado_revision = 'pago_registrado' AND forma_pago = 'transferencia'
            AND fecha_pago = v_hoy), 'liquidaciones pagadas, con la original saldada');
    -- La original con rectificación solicitada no se marca, pero tampoco se vuelve a deber.
    PERFORM pg_temp.verificar(
        (SELECT estado_revision = 'rectificacion_solicitada' AND fecha_pago IS NULL
           FROM public.nomina_liquidacion_trabajador WHERE id_liquidacion_trabajador = 991005),
        'original con rectificación solicitada');
    PERFORM pg_temp.no_esta(15);
    PERFORM pg_temp.verificar(
        (SELECT COUNT(*) = 2 FROM public.finiquito_contrato
          WHERE id_contrato IN (991009, 991014) AND estado = 'pagado' AND pagado_el = v_hoy
            AND forma_pago = 'transferencia'), 'finiquitos pagados');
    PERFORM pg_temp.no_esta(1);
    PERFORM pg_temp.no_esta(5);
    PERFORM pg_temp.no_esta(9);
    PERFORM pg_temp.no_esta(14);
    PERFORM pg_temp.es(11, 110000, 'rechazado');
    PERFORM pg_temp.verificar((SELECT motivo = 'Cuenta inexistente' FROM pg_temp.p(11)), 'motivo');
    PERFORM pg_temp.falla(FORMAT('SELECT public.pago_archivo_resultado(%s, ''[]'')', v_a), 'P0001',
        'Este archivo ya no espera resultado.');

    -- Rechazado con cuenta se puede reenviar; anularlo no borra el rechazo.
    v_b := pg_temp.crear(v_hoy, 11);
    PERFORM public.pago_archivo_anular(v_b);
    PERFORM pg_temp.es(11, 110000, 'rechazado');
    UPDATE public.cuenta_bancaria SET numero_cuenta = '000991009999' WHERE id_persona = 991011;
    PERFORM pg_temp.es(11, 110000, 'listo');
    -- Resultado sin rechazos.
    v_b := pg_temp.crear(v_hoy, 11, 4);
    PERFORM public.pago_archivo_resultado(v_b, '[]');
    PERFORM pg_temp.no_esta(11);
    PERFORM pg_temp.no_esta(4);
    PERFORM pg_temp.verificar(
        (SELECT BOOL_AND(estado_revision = 'pago_registrado') FROM public.nomina_liquidacion_trabajador
          WHERE id_liquidacion_trabajador IN (991011, 991104)), 'sin rechazos quedan pagados');
    PERFORM set_config('pag.cerrado', v_b::TEXT, TRUE);

    -- Queda un archivo generado para las pruebas de permisos y protección.
    PERFORM set_config('pag.abierto', pg_temp.crear(v_hoy, 13)::TEXT, TRUE);
    PERFORM set_config('pag.origenes', pg_temp.origenes(8)::TEXT, TRUE);

    -- Escritura directa, columnas sensibles y auxiliares.
    PERFORM pg_temp.falla(q, '42501', NULL)
       FROM UNNEST(ARRAY[
            'UPDATE public.pago_archivo SET estado = ''anulado''',
            'DELETE FROM public.pago_archivo_detalle',
            'INSERT INTO public.pago_cuenta_empresa (id_empresa, id_banco, numero) VALUES (991001, 1, ''1'')',
            'SELECT numero FROM public.pago_cuenta_empresa',
            'SELECT numero_cuenta FROM public.pago_archivo_detalle',
            'SELECT rut FROM public.pago_archivo_detalle',
            'SELECT email FROM public.pago_archivo_detalle',
            'SELECT * FROM public.pago_archivo_detalle',
            'SELECT * FROM public.pago_pendientes_base(991001, TRUE)',
            'SELECT public.pago_en_archivo(1)',
            'SELECT public.pago_archivo_bloquear(1)'
       ]) AS q;
END;
$$;

-- Como dueño: ni la reapertura ni el borrado tocan lo que está en un archivo.
RESET ROLE;
SELECT pg_temp.falla(q, 'P0001',
    'Este pago está en un archivo del banco. Registre su resultado o anule el archivo.')
  FROM UNNEST(ARRAY[
        'UPDATE public.nomina_liquidacion_periodo SET activo = FALSE WHERE id_liquidacion_periodo = 991001',
        'UPDATE public.nomina_liquidacion_trabajador SET liquido_pagar = 1 WHERE id_liquidacion_trabajador = 991013',
        'DELETE FROM public.nomina_liquidacion_trabajador WHERE id_liquidacion_trabajador = 991013'
  ]) AS q;

-- Una segunda rectificación tras el pago: solo la diferencia nueva (90.000 - 40.000).
SELECT pg_temp.liq(205, 5, 3, 90000);
SELECT pg_temp.sesion(991001);
SET LOCAL ROLE authenticated;
SELECT pg_temp.es(5, 50000, 'listo', 'Diferencia de rectificación de ');

-- -----------------------------------------------------------------------------
-- Consulta: lee, no escribe
-- -----------------------------------------------------------------------------
RESET ROLE;
SELECT pg_temp.sesion(991002);
SET LOCAL ROLE authenticated;

DO $$
BEGIN
    PERFORM pg_temp.verificar((SELECT COUNT(*) > 0 FROM public.pago_pendientes())
        AND (SELECT COUNT(cuenta_final) > 0 FROM public.pago_archivo_detalle)
        AND (SELECT COUNT(id_archivo) > 0 FROM public.pago_archivo), 'consulta puede leer');
    PERFORM pg_temp.falla(q, '42501', 'Su perfil no puede modificar Pagos.')
       FROM UNNEST(ARRAY[
            'SELECT public.pago_cuenta_guardar(1, 1, ''1'')',
            'SELECT public.pago_cuenta_quitar(1)',
            'SELECT public.pago_archivo_crear(1, CURRENT_DATE, ''x'', ''[]'', 0)',
            FORMAT('SELECT * FROM public.pago_archivo_contenido(%s)', current_setting('pag.abierto')),
            FORMAT('SELECT public.pago_archivo_resultado(%s, ''[]'')', current_setting('pag.abierto')),
            FORMAT('SELECT public.pago_archivo_anular(%s)', current_setting('pag.abierto'))
       ]) AS q;
END;
$$;

-- -----------------------------------------------------------------------------
-- Otra empresa: no ve ni toca
-- -----------------------------------------------------------------------------
RESET ROLE;
SELECT pg_temp.sesion(991003);
SET LOCAL ROLE authenticated;

DO $$
DECLARE
    v_id BIGINT := current_setting('pag.abierto')::BIGINT;
    v_cuenta BIGINT;
BEGIN
    PERFORM pg_temp.verificar(NOT EXISTS (SELECT 1 FROM public.pago_pendientes())
        AND (SELECT COUNT(id_archivo) = 0 FROM public.pago_archivo)
        AND (SELECT COUNT(id_detalle) = 0 FROM public.pago_archivo_detalle)
        AND (SELECT COUNT(id_cuenta_empresa) = 0 FROM public.pago_cuenta_empresa), 'otra empresa no lee');
    PERFORM pg_temp.falla(FORMAT(q, v_id), 'P0001', 'Archivo no encontrado.')
       FROM UNNEST(ARRAY[
            'SELECT * FROM public.pago_archivo_contenido(%s)',
            'SELECT public.pago_archivo_resultado(%s, ''[]'')',
            'SELECT public.pago_archivo_anular(%s)'
       ]) AS q;
    v_cuenta := public.pago_cuenta_guardar(1, 1, '999');
    PERFORM pg_temp.falla(FORMAT('SELECT public.pago_archivo_crear(%s, %L, ''x'', %L, 300000)',
        v_cuenta, pg_temp.hoy(), current_setting('pag.origenes')), 'P0001',
        'Hay pagos que cambiaron. Actualice la lista e inténtelo de nuevo.');
END;
$$;

-- Sin sesión válida y anónimo.
RESET ROLE;
SELECT set_config('request.jwt.claims', '{}', TRUE) AS sin_sesion;
SET LOCAL ROLE authenticated;
SELECT pg_temp.falla('SELECT * FROM public.pago_pendientes()', '42501', 'Su perfil no puede ver Pagos.');

RESET ROLE;
SET LOCAL ROLE anon;
SELECT pg_temp.falla(q, '42501', NULL)
  FROM UNNEST(ARRAY[
        'SELECT id_archivo FROM public.pago_archivo',
        'SELECT id_detalle FROM public.pago_archivo_detalle',
        'SELECT id_cuenta_empresa FROM public.pago_cuenta_empresa',
        'SELECT * FROM public.pago_pendientes()',
        'SELECT public.pago_cuenta_guardar(1, 1, ''1'')',
        'SELECT public.pago_archivo_crear(1, CURRENT_DATE, ''x'', ''[]'', 0)',
        'SELECT * FROM public.pago_archivo_contenido(1)',
        'SELECT public.pago_archivo_resultado(1, ''[]'')',
        'SELECT public.pago_archivo_anular(1)'
  ]) AS q;

-- -----------------------------------------------------------------------------
-- Correcciones: grupo, versión por documento, anulada y recreada, DRAFT, extraordinaria
-- -----------------------------------------------------------------------------
RESET ROLE;
INSERT INTO public.persona (id_persona, rut, dv, nombres, apellido_paterno, fecha_nacimiento,
                            id_empresa_registro)
SELECT 991000 + n, (99110000 + n)::TEXT, '0', 'Persona', 'Ficticia ' || n, DATE '1990-01-01', 991001
  FROM GENERATE_SERIES(19, 30) AS n;
INSERT INTO public.contrato (id_contrato, id_persona, id_empresa, fecha_inicio, relacion_laboral)
SELECT 991000 + n, 991000 + n, 991001, pg_temp.hoy() - 800, 'CONTRATO'
  FROM GENERATE_SERIES(19, 30) AS n;
INSERT INTO public.cuenta_bancaria (id_persona, id_banco, id_tipo_cuenta_bancaria, numero_cuenta)
SELECT 991000 + n, 1, 1, CASE WHEN n = 26 THEN 'DRAFT-' || n ELSE '000992' || n END
  FROM GENERATE_SERIES(19, 30) AS n;

-- Nómina m (id 991000 + m) de hace "atras" meses, con su cálculo y su documento.
CREATE FUNCTION pg_temp.nomina(m INTEGER, atras INTEGER, p_naturaleza TEXT DEFAULT 'liquidacion_legal',
                               p_origen INTEGER DEFAULT NULL, p_estado TEXT DEFAULT 'borrador')
RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE
    v_mes DATE := DATE_TRUNC('month', pg_temp.hoy() - MAKE_INTERVAL(months => atras))::DATE;
    v_id UUID := ('99100000-0000-4000-8000-000000001' || LPAD(m::TEXT, 3, '0'))::UUID;
BEGIN
    INSERT INTO public.nomina_periodo (id, id_empresa, periodo, tipo, naturaleza, nomina_origen_id,
        codigo_ciclo, fecha_inicio, fecha_fin, plantilla_ciclo_id, created_at, estado)
    VALUES (v_id, 991001, TO_CHAR(v_mes, 'YYYY-MM'),
        CASE WHEN p_naturaleza = 'pago_extraordinario' THEN 'extraordinaria' ELSE 'mensual' END,
        p_naturaleza,
        ('99100000-0000-4000-8000-000000001' || LPAD(p_origen::TEXT, 3, '0'))::UUID,
        'FICT-V-' || m, v_mes, (v_mes + INTERVAL '1 month - 1 day')::DATE,
        CASE WHEN p_naturaleza <> 'pago_extraordinario'
             THEN '99100000-0000-4000-8000-000000000001'::UUID END,
        NOW() + m * INTERVAL '1 second', p_estado);
    PERFORM pg_temp.documento(m, m);
END;
$$;

CREATE FUNCTION pg_temp.documento(d INTEGER, m INTEGER) RETURNS VOID LANGUAGE sql AS $$
    INSERT INTO public.nomina_calculo_periodo (id_calculo_periodo, periodo, id_empresa,
        version_motor, activo)
    SELECT 991000 + d, periodo, 991001, 'FICTICIA', FALSE FROM public.nomina_periodo
     WHERE id = ('99100000-0000-4000-8000-000000001' || LPAD(m::TEXT, 3, '0'))::UUID;
    INSERT INTO public.nomina_liquidacion_periodo (id_liquidacion_periodo, id_empresa, periodo,
        id_calculo_periodo, id_nomina_periodo)
    SELECT 991000 + d, 991001, periodo, 991000 + d, id FROM public.nomina_periodo
     WHERE id = ('99100000-0000-4000-8000-000000001' || LPAD(m::TEXT, 3, '0'))::UUID;
$$;

-- Versión por documento: el 14 es más nuevo que el 11 y no trae a la persona 20.
SELECT pg_temp.nomina(11, 3);
SELECT pg_temp.liq(319, 19, 11, 100000);
SELECT pg_temp.liq(320, 20, 11, 100000);
SELECT pg_temp.liq(321, 21, 11, 300000);
SELECT pg_temp.liq(322, 22, 11, 300000);
SELECT pg_temp.liq(323, 23, 11, 100000);
SELECT pg_temp.liq(328, 28, 11, 300000);
SELECT pg_temp.liq(329, 29, 11, 300000, 'pago_registrado', TRUE);
SELECT pg_temp.documento(14, 11);
SELECT pg_temp.liq(419, 19, 14, 120000);
SELECT pg_temp.liq(421, 21, 14, 300000);
SELECT pg_temp.liq(422, 22, 14, 300000);
SELECT pg_temp.liq(423, 23, 14, 100000);
SELECT pg_temp.liq(428, 28, 14, 300000);
SELECT pg_temp.liq(429, 29, 14, 300000);

-- Rectificaciones: la 13 tiene a la 21 en el cálculo sin liquidación y no incluye a la 22.
SELECT pg_temp.nomina(12, 3, 'rectificacion', 11);
SELECT pg_temp.liq(521, 21, 12, 50000);
SELECT pg_temp.liq(522, 22, 12, 50000);
SELECT pg_temp.liq(528, 28, 12, -20000, 'pago_registrado', TRUE);
SELECT pg_temp.liq(529, 29, 12, -20000, 'pago_registrado', TRUE);
SELECT pg_temp.nomina(13, 3, 'rectificacion', 11);
SELECT pg_temp.liq(623, 23, 13, 10000);
SELECT pg_temp.liq(629, 29, 13, 10000);
INSERT INTO public.nomina_calculo_trabajador (id_calculo_periodo, id_persona, rut,
    nombre_completo_snapshot, estado)
SELECT 991013, 991000 + n, '99110000-0', 'Persona Ficticia', 'calculado_preliminar'
  FROM UNNEST(ARRAY[21, 23, 29]) AS n;

-- Anulada y creada de nuevo.
SELECT pg_temp.nomina(21, 4, p_estado => 'anulada');
SELECT pg_temp.liq(724, 24, 21, 200000, 'pago_registrado', TRUE);
SELECT pg_temp.liq(725, 25, 21, 200000);
SELECT pg_temp.nomina(22, 4);
SELECT pg_temp.liq(824, 24, 22, 250000);
SELECT pg_temp.liq(825, 25, 22, 200000);
SELECT pg_temp.liq(826, 26, 22, 100000);
SELECT pg_temp.nomina(31, 5, 'pago_extraordinario');
SELECT pg_temp.liq(927, 27, 31, 100000);

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA pg_temp TO authenticated, anon;
SELECT pg_temp.sesion(991001);
SET LOCAL ROLE authenticated;

DO $$
DECLARE
    v_hoy DATE := pg_temp.hoy();
    v_a BIGINT;
    c_nomina CONSTANT TEXT := 'Esta nómina tiene pagos en un archivo del banco. Registre su resultado o anule el archivo.';
BEGIN
    PERFORM pg_temp.es(19, 120000, 'listo');
    PERFORM pg_temp.no_esta(20);
    PERFORM pg_temp.es(21, 300000, 'listo');
    PERFORM pg_temp.es(22, 350000, 'listo');
    PERFORM pg_temp.es(23, 110000, 'listo');
    PERFORM pg_temp.es(24, 50000, 'listo', 'Diferencia de rectificación de ');
    PERFORM pg_temp.es(25, 200000, 'listo', 'Sueldo de ');
    PERFORM pg_temp.es(26, 100000, 'sin_cuenta');
    PERFORM pg_temp.falla(pg_temp.sql_crear(v_hoy, 'x', pg_temp.origenes(26), 100000), 'P0001',
        'Hay pagos que cambiaron. Actualice la lista e inténtelo de nuevo.');
    PERFORM pg_temp.no_esta(27);
    PERFORM pg_temp.es(28, 300000, 'listo');
    PERFORM pg_temp.es(29, 30000, 'listo', 'Diferencia de rectificación de ');
    PERFORM pg_temp.verificar(
        (SELECT BOOL_AND(anticipo = CASE WHEN concepto LIKE 'Anticipo%' THEN 0 ELSE 100000 END)
                AND COUNT(*) = 2 FROM public.pago_pendientes() WHERE id_persona = 991008),
        'anticipo del mes');

    v_a := pg_temp.crear(v_hoy, 22, 23);
    PERFORM set_config('pag.grupo', v_a::TEXT, TRUE);
    -- Otra liquidación del grupo (superada, fuera del archivo): no se paga a mano.
    PERFORM pg_temp.falla(
        'SELECT public.actualizar_estado_revision_liquidacion_trabajador(991322, ''pago_registrado'', ''registrar_pago'', ''cheque'', CURRENT_DATE - 1)',
        'P0001', 'Este pago está en un archivo del banco. Registre su resultado o anule el archivo.');
END;
$$;

-- La nómina y sus rectificaciones no se reabren ni se anulan.
RESET ROLE;
SELECT pg_temp.falla(FORMAT(
        'UPDATE public.nomina_periodo SET estado = %L WHERE id = %L', e, n), 'P0001',
        'Esta nómina tiene pagos en un archivo del banco. Registre su resultado o anule el archivo.')
  FROM UNNEST(ARRAY['reabierta', 'en_revision', 'anulada']) AS e
 CROSS JOIN UNNEST(ARRAY['99100000-0000-4000-8000-000000001011',
                         '99100000-0000-4000-8000-000000001012']) AS n;
UPDATE public.nomina_periodo SET estado = 'en_revision'
 WHERE id = '99100000-0000-4000-8000-000000001031';

-- Pagada por fuera (sin la protección, solo aquí): el resultado se rechaza.
ALTER TABLE public.nomina_liquidacion_trabajador DISABLE TRIGGER trg_pago_proteger;
UPDATE public.nomina_liquidacion_trabajador SET fecha_pago = pg_temp.hoy(), forma_pago = 'cheque'
 WHERE id_liquidacion_trabajador = 991322;
ALTER TABLE public.nomina_liquidacion_trabajador ENABLE TRIGGER trg_pago_proteger;
SELECT pg_temp.sesion(991001);
SET LOCAL ROLE authenticated;
SELECT pg_temp.falla(
    FORMAT('SELECT public.pago_archivo_resultado(%s, ''[]'')', current_setting('pag.grupo')), 'P0001',
    'Pagos de este archivo ya registrados como pagados: 1. Revíselos antes de continuar.');

-- Cuenta provisoria dentro del archivo (forzada aquí): no se entrega.
RESET ROLE;
UPDATE public.pago_archivo_detalle SET numero_cuenta = 'DRAFT-1'
 WHERE id_archivo = current_setting('pag.grupo')::BIGINT;
SELECT pg_temp.sesion(991001);
SET LOCAL ROLE authenticated;
SELECT pg_temp.falla(
    FORMAT('SELECT * FROM public.pago_archivo_contenido(%s)', current_setting('pag.grupo')), 'P0001',
    'Hay cuentas provisorias en el archivo. Anúlelo y créelo de nuevo.');

RESET ROLE;
ROLLBACK;

\echo 'PAG-01: comprobación completa'
