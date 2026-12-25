-- =============================================================================
-- FIN-01 — Comprobación de Finiquitos. Crea datos ficticios y revierte todo.
-- Uso: psql -v ON_ERROR_STOP=1 -f bd/scripts/validar-finiquitos.sql
-- No ejecutar contra producción: aunque revierte, bloquea filas mientras corre.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '10s';

-- -----------------------------------------------------------------------------
-- Ayudas de la sesión
-- -----------------------------------------------------------------------------
CREATE FUNCTION pg_temp.verificar(p_ok BOOLEAN, p_caso TEXT) RETURNS VOID
LANGUAGE plpgsql AS $$
BEGIN
    IF p_ok IS NOT TRUE THEN
        RAISE EXCEPTION 'FIN-01 falló: %', p_caso;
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
            RAISE EXCEPTION 'FIN-01 falló: se esperaba % «%» y llegó % «%» en: %',
                p_estado, p_mensaje, SQLSTATE, SQLERRM, p_sql;
        END IF;
        RETURN;
    END;
    RAISE EXCEPTION 'FIN-01 falló: no dio error: %', p_sql;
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

-- Datos de partida: término hace 5 días y pago previsto hoy.
CREATE FUNCTION pg_temp.datos(p_cambios JSONB DEFAULT '{}') RETURNS JSONB
LANGUAGE sql AS $$
    SELECT JSONB_BUILD_OBJECT(
        'causal', 4, 'termino', pg_temp.hoy() - 5, 'aviso_anticipado', FALSE,
        'fecha_pago_prevista', pg_temp.hoy(), 'saldo_vacaciones', 0,
        'remuneracion_vacaciones', NULL, 'base_indemnizacion', NULL, 'base_manual', FALSE,
        'aporte_cesantia', 0, 'prestamos', 0, 'otro_pago', 100000,
        'otro_pago_glosa', 'Bono ficticio', 'id_liquidacion_trabajador', NULL) || p_cambios;
$$;

CREATE FUNCTION pg_temp.guardar(p_id BIGINT, p_contrato INTEGER, p_datos JSONB, p_total NUMERIC)
RETURNS TEXT LANGUAGE sql AS $$
    SELECT FORMAT('SELECT public.finiquito_guardar(%L, %s, %L, %L)', p_id, p_contrato, p_datos, p_total);
$$;

-- Aprueba con el total que se ve hoy, como la pantalla.
CREATE FUNCTION pg_temp.aprobar(p_id BIGINT) RETURNS public.finiquito_contrato
LANGUAGE sql AS $$
    -- En el FROM: con (f()).* la función se ejecutaría una vez por columna.
    SELECT * FROM public.finiquito_aprobar(p_id,
        (SELECT total FROM public.finiquito_contrato WHERE id_finiquito = p_id));
$$;

CREATE FUNCTION pg_temp.sql_aprobar(p_id BIGINT, p_total NUMERIC DEFAULT NULL) RETURNS TEXT
LANGUAGE sql AS $$
    SELECT FORMAT('SELECT public.finiquito_aprobar(%s, %L)', p_id,
        COALESCE(p_total, (SELECT total FROM public.finiquito_contrato WHERE id_finiquito = p_id)));
$$;

-- Días corridos de un saldo entero desde el término (art. 73).
CREATE FUNCTION pg_temp.corridos(p_habiles INTEGER, p_termino DATE) RETURNS INTEGER
-- Los feriados legales son internos: la app no los ejecuta.
LANGUAGE sql SECURITY DEFINER AS $$
    SELECT (d - p_termino)::INTEGER
      FROM (SELECT p_termino + n AS d FROM GENERATE_SERIES(1, 60) AS n) AS x
     WHERE EXTRACT(ISODOW FROM d) < 6
       AND d NOT IN (SELECT public.feriados_legales_chile(EXTRACT(YEAR FROM d)::INTEGER))
     ORDER BY d OFFSET p_habiles - 1 LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION pg_temp.corridos(INTEGER, DATE), pg_temp.aprobar(BIGINT), pg_temp.sql_aprobar(BIGINT, NUMERIC),
    pg_temp.verificar(BOOLEAN, TEXT),
    pg_temp.falla(TEXT, TEXT, TEXT), pg_temp.sesion(INTEGER), pg_temp.hoy(), pg_temp.datos(JSONB),
    pg_temp.guardar(BIGINT, INTEGER, JSONB, NUMERIC) TO authenticated, anon;

-- -----------------------------------------------------------------------------
-- Datos ficticios: empresa 990001 (la que se prueba) y 990002 (ajena)
-- -----------------------------------------------------------------------------
INSERT INTO public.empresa (id_empresa, rut, dv, razon_social) VALUES
    (990001, '99000001', '1', 'Empresa Ficticia Finiquitos'),
    (990002, '99000002', '2', 'Empresa Ficticia Ajena');

-- Perfil que edita trabajadores pero no liquidaciones.
INSERT INTO public.perfil_acceso (id_perfil, id_empresa, nombre, rol_base, permisos) VALUES
    (990001, 990001, 'Solo trabajadores', 'operador_remuneraciones',
     '{"liquidaciones":{"ver":true,"editar":false}}');

-- 990001 administra; 990002 consulta; 990003 otra empresa; 990004 sin liquidaciones.
INSERT INTO auth.users (id, email, raw_app_meta_data) VALUES
    ('00000000-0000-4000-8000-000000990001', 'admin.fin@ejemplo.test',
     '{"id_empresa":990001,"role":"admin_remuneraciones"}'),
    ('00000000-0000-4000-8000-000000990002', 'consulta.fin@ejemplo.test',
     '{"id_empresa":990001,"role":"consulta"}'),
    ('00000000-0000-4000-8000-000000990003', 'ajeno.fin@ejemplo.test',
     '{"id_empresa":990002,"role":"admin_remuneraciones"}'),
    ('00000000-0000-4000-8000-000000990004', 'parcial.fin@ejemplo.test',
     '{"id_empresa":990001,"role":"operador_remuneraciones","id_perfil":990001}');

INSERT INTO public.persona (id_persona, rut, dv, nombres, apellido_paterno, fecha_nacimiento,
                            id_empresa_registro)
SELECT 990000 + n, (99100000 + n)::TEXT, '0', 'Persona', 'Ficticia ' || n, DATE '1990-01-01',
       CASE WHEN n = 5 THEN 990002 ELSE 990001 END
  FROM GENERATE_SERIES(1, 16) AS n;

-- Tres años exactos al término. 990004 es a honorarios; 990005 de otra empresa.
INSERT INTO public.contrato (id_contrato, id_persona, id_empresa, fecha_inicio, fecha_termino,
                             causal_termino_lre, relacion_laboral)
SELECT 990000 + n, 990000 + n,
       CASE WHEN n = 5 THEN 990002 ELSE 990001 END,
       (pg_temp.hoy() - 4 - INTERVAL '3 years')::DATE,
       CASE WHEN n = 2 THEN pg_temp.hoy() + 200 END,
       CASE WHEN n = 2 THEN 5 END,
       CASE WHEN n = 4 THEN 'HONORARIOS' ELSE 'CONTRATO' END
  FROM GENERATE_SERIES(1, 16) AS n;

-- UF ficticia del mes anterior al pago previsto; ninguna posterior.
DELETE FROM public.parametros_generales WHERE periodo > TO_CHAR(pg_temp.hoy() - INTERVAL '1 month', 'YYYY-MM');
INSERT INTO public.parametros_generales (periodo, uf)
VALUES (TO_CHAR(pg_temp.hoy() - INTERVAL '1 month', 'YYYY-MM'), 40000)
ON CONFLICT (periodo) DO UPDATE SET uf = 40000;

-- Licencia vigente el día del término (990003).
INSERT INTO public.licencia_medica (id_persona, id_contrato, id_empresa, fecha_inicio, dias, estado)
VALUES (990003, 990003, 990001, pg_temp.hoy() - 6, 3, 'registrada');

-- Liquidaciones del mes del término: 990006 (autorizada), 990007 (pendiente).
INSERT INTO public.nomina_calculo_periodo (id_calculo_periodo, periodo, id_empresa, version_motor,
                                           id_preparacion_nomina, activo)
VALUES (990001, TO_CHAR(pg_temp.hoy() - 5, 'YYYY-MM'), 990001, 'FICTICIA', NULL, FALSE);
INSERT INTO public.nomina_liquidacion_periodo (id_liquidacion_periodo, id_empresa, periodo,
                                               id_calculo_periodo)
VALUES (990001, 990001, TO_CHAR(pg_temp.hoy() - 5, 'YYYY-MM'), 990001);
INSERT INTO public.nomina_liquidacion_trabajador (id_liquidacion_trabajador,
    id_liquidacion_periodo, id_calculo_periodo, id_persona, id_contrato, nombre_trabajador,
    liquido_pagar, estado_revision, dias_trabajados)
VALUES (990006, 990001, 990001, 990006, 990006, 'Persona Ficticia 6', 500000, 'autorizada', 1),
       (990007, 990001, 990001, 990007, 990007, 'Persona Ficticia 7', 400000, 'pendiente_autorizar', 1);

-- Mes completo (dos meses atrás) para un término el día 10: 30 días, 10 días y sin dato.
INSERT INTO public.nomina_calculo_periodo (id_calculo_periodo, periodo, id_empresa, version_motor,
                                           id_preparacion_nomina, activo)
VALUES (990002, TO_CHAR(pg_temp.hoy() - INTERVAL '2 months', 'YYYY-MM'), 990001, 'FICTICIA', NULL, FALSE);
INSERT INTO public.nomina_liquidacion_periodo (id_liquidacion_periodo, id_empresa, periodo,
                                               id_calculo_periodo)
VALUES (990002, 990001, TO_CHAR(pg_temp.hoy() - INTERVAL '2 months', 'YYYY-MM'), 990002);
INSERT INTO public.nomina_liquidacion_trabajador (id_liquidacion_trabajador,
    id_liquidacion_periodo, id_calculo_periodo, id_persona, id_contrato, nombre_trabajador,
    liquido_pagar, estado_revision, dias_trabajados)
VALUES (990009, 990002, 990002, 990009, 990009, 'Persona Ficticia 9', 300000, 'autorizada', 30);

-- Sin contrato guardado, como las deja la nómina. 990017 fue recontratada: el contrato
-- 990017 terminó hace 14 meses y el 990027 sigue vigente.
INSERT INTO public.persona (id_persona, rut, dv, nombres, apellido_paterno, fecha_nacimiento,
                            id_empresa_registro)
VALUES (990017, '99100017', '0', 'Persona', 'Ficticia 17', DATE '1990-01-01', 990001),
       (990018, '99100018', '0', 'Persona', 'Ficticia 18', DATE '1990-01-01', 990001);
INSERT INTO public.contrato (id_contrato, id_persona, id_empresa, fecha_inicio, fecha_termino,
                             relacion_laboral)
VALUES (990017, 990017, 990001, (pg_temp.hoy() - INTERVAL '4 years')::DATE,
        (pg_temp.hoy() - INTERVAL '14 months')::DATE, 'CONTRATO'),
       (990027, 990017, 990001, (pg_temp.hoy() - INTERVAL '1 year')::DATE, NULL, 'CONTRATO'),
       (990018, 990018, 990001, (pg_temp.hoy() - INTERVAL '3 years')::DATE, NULL, 'CONTRATO');
INSERT INTO public.nomina_liquidacion_trabajador (id_liquidacion_trabajador,
    id_liquidacion_periodo, id_calculo_periodo, id_persona, nombre_trabajador,
    liquido_pagar, estado_revision, dias_trabajados)
VALUES (990017, 990001, 990001, 990017, 'Persona Ficticia 17', 250000, 'autorizada', 1),
       (990018, 990001, 990001, 990018, 'Persona Ficticia 18', 200000, 'autorizada', 1);

SELECT pg_temp.verificar(
    public.liquidacion_contrato(990017) = 990027
    AND public.liquidacion_contrato(990018) = 990018
    AND public.liquidacion_contrato(990006) = 990006
    AND public.liquidacion_contrato(-1) IS NULL, 'contrato de la liquidación');

-- -----------------------------------------------------------------------------
-- Como la app, con perfil de administración
-- -----------------------------------------------------------------------------
SELECT pg_temp.sesion(990001);
SET LOCAL ROLE authenticated;

DO $$
DECLARE
    f public.finiquito_contrato%ROWTYPE;
    v_hoy DATE := pg_temp.hoy();
    v_termino DATE := pg_temp.hoy() - 5;
    v_id BIGINT;
    k TEXT;
BEGIN
    -- Validaciones.
    PERFORM pg_temp.falla(pg_temp.guardar(NULL, 990005, pg_temp.datos(), 100000),
        'P0001', 'Trabajador no encontrado.');
    PERFORM pg_temp.falla(pg_temp.guardar(NULL, 990004, pg_temp.datos(), 100000),
        'P0001', 'El finiquito es solo para trabajadores con contrato de trabajo.');
    PERFORM pg_temp.falla(pg_temp.guardar(NULL, 990001, pg_temp.datos('{"total":1}'), 100000),
        'P0001', 'Los datos del finiquito no son válidos.');
    PERFORM pg_temp.falla(pg_temp.guardar(NULL, 990001, pg_temp.datos('{"prestamos":"1"}'), 100000),
        'P0001', 'Los datos del finiquito no son válidos.');
    PERFORM pg_temp.falla(pg_temp.guardar(NULL, 990001, pg_temp.datos('{"prestamos":-1}'), 100000),
        'P0001', 'Revise los montos: hay valores negativos o no válidos.');
    PERFORM pg_temp.falla(pg_temp.guardar(NULL, 990001, pg_temp.datos('{"causal":1}'), 100000),
        'P0001', 'Elija una causal de término válida.');
    PERFORM pg_temp.falla(pg_temp.guardar(NULL, 990001, pg_temp.datos('{"termino":"2026-02-30"}'), 100000),
        'P0001', 'Indique el último día de trabajo.');
    PERFORM pg_temp.falla(pg_temp.guardar(NULL, 990001,
        pg_temp.datos('{"termino":"2000-01-01"}'), 100000),
        'P0001', 'El término es anterior al inicio del contrato.');
    PERFORM pg_temp.falla(pg_temp.guardar(NULL, 990001,
        pg_temp.datos(JSONB_BUILD_OBJECT('termino', v_hoy + 400)), 100000),
        'P0001', 'El término no puede ser posterior a un año desde hoy.');
    PERFORM pg_temp.falla(pg_temp.guardar(NULL, 990001,
        pg_temp.datos('{"prestamos":200000}'), -100000),
        'P0001', 'Los descuentos superan a los haberes.');
    PERFORM pg_temp.falla(pg_temp.guardar(NULL, 990001, pg_temp.datos(), 100002),
        'P0001', 'Los datos cambiaron. Revise el cálculo y guarde de nuevo.');
    PERFORM pg_temp.falla(pg_temp.guardar(NULL, 990001, pg_temp.datos(), NULL),
        'P0001', 'Los datos cambiaron. Revise el cálculo y guarde de nuevo.');
    PERFORM pg_temp.falla(pg_temp.guardar(NULL, 990003,
        pg_temp.datos('{"causal":18,"base_indemnizacion":1000000}'), 0),
        'P0001', 'Esta causal no se puede usar: hay una ausencia protegida ese día.');
    PERFORM pg_temp.falla(pg_temp.guardar(NULL, 990001,
        pg_temp.datos('{"causal":18}'), 0),
        'P0001', 'Falta la base de las indemnizaciones.');

    -- Alta calculada por el servidor, con 1 peso de tolerancia.
    f := public.finiquito_guardar(NULL, 990001, pg_temp.datos(
        '{"causal":18,"base_indemnizacion":1000000,"otro_pago":0,"aporte_cesantia":500000}'), 3500001);
    PERFORM pg_temp.verificar(f.estado = 'revision' AND f.total = 3500000
        AND f.total_haberes = 4000000 AND f.total_descuentos = 500000 AND f.uf = 40000
        AND f.uf_periodo = TO_CHAR(v_hoy - INTERVAL '1 month', 'YYYY-MM')
        AND f.plazo_pago > v_termino AND f.otro_pago_glosa IS NULL
        AND f.lineas -> 'haberes' -> 0 ->> 'clave' = 'anios-servicio', 'alta art. 161');
    v_id := f.id_finiquito;

    -- Dos finiquitos del mismo contrato.
    PERFORM pg_temp.falla(pg_temp.guardar(NULL, 990001, pg_temp.datos(), 100000),
        'P0001', 'Este contrato ya tiene un finiquito.');
    PERFORM pg_temp.falla(pg_temp.guardar(v_id, 990002, pg_temp.datos(), 100000),
        'P0001', 'Finiquito no encontrado.');

    -- Comprobaciones: se reinician al cambiar causal o término.
    PERFORM public.finiquito_comprobar(v_id, TRUE, TRUE, TRUE);
    f := public.finiquito_guardar(v_id, 990001, pg_temp.datos(
        '{"causal":18,"base_indemnizacion":1000000,"otro_pago":0,"aporte_cesantia":500000}'), 3500000);
    PERFORM pg_temp.verificar(f.aviso_enviado AND f.total = 3500000, 'editar conserva comprobaciones');
    f := public.finiquito_guardar(v_id, 990001, pg_temp.datos(
        '{"causal":18,"base_indemnizacion":1000000,"otro_pago":0}'), 4000000);
    PERFORM pg_temp.verificar(NOT (f.aviso_enviado OR f.cotizaciones_pagadas OR f.alimentos_revisado),
        'cambiar el total reinicia comprobaciones');
    PERFORM public.finiquito_comprobar(v_id, TRUE, TRUE, TRUE);
    f := public.finiquito_guardar(v_id, 990001, pg_temp.datos(), 100000);
    PERFORM pg_temp.verificar(NOT (f.aviso_enviado OR f.cotizaciones_pagadas OR f.alimentos_revisado),
        'cambiar causal reinicia comprobaciones');
    PERFORM pg_temp.falla(pg_temp.sql_aprobar(v_id),
        'P0001', 'Complete las comprobaciones antes de aprobar.');
    PERFORM pg_temp.falla(FORMAT('SELECT public.finiquito_firmar(%s, %L, ''notario'')', v_id, v_hoy),
        'P0001', 'Solo se puede registrar la firma de un finiquito aprobado.');
    PERFORM public.finiquito_comprobar(v_id, TRUE, TRUE, TRUE);

    -- Vacaciones posteriores al término impiden aprobar.
    SELECT r.id_solicitud::TEXT INTO k
      FROM public.vacacion_registrar(ARRAY[990001], v_hoy + 20, v_hoy + 30) r;
    PERFORM pg_temp.falla(pg_temp.sql_aprobar(v_id), 'P0001',
        'Hay vacaciones pendientes o aprobadas que terminan después del término. Anúlelas o corríjalas antes de aprobar.');
    PERFORM public.vacacion_anular(k::BIGINT, 'Término del contrato');
    -- C: las vacaciones cambiaron después de guardar.
    PERFORM pg_temp.falla(pg_temp.sql_aprobar(v_id), 'P0001',
        'Las vacaciones de esta persona cambiaron. Edite el finiquito para actualizar el saldo.');
    -- Una tomada y otra pendiente, anteriores al término, ya consideradas al guardar.
    PERFORM public.vacacion_registrar(ARRAY[990001], v_hoy - 70, v_hoy - 64, NULL, TRUE);
    PERFORM public.vacacion_registrar(ARRAY[990001], v_hoy - 50, v_hoy - 44);
    f := public.finiquito_guardar(v_id, 990001, pg_temp.datos(), 100000);
    PERFORM public.finiquito_comprobar(v_id, TRUE, TRUE, TRUE);
    -- B: el total que vio quien aprueba debe ser el guardado.
    PERFORM pg_temp.falla(pg_temp.sql_aprobar(v_id, 100002), 'P0001',
        'El finiquito cambió. Revise el cálculo antes de aprobar.');
    PERFORM pg_temp.falla(FORMAT('SELECT public.finiquito_aprobar(%s, NULL)', v_id), 'P0001',
        'El finiquito cambió. Revise el cálculo antes de aprobar.');

    -- Aprobar escribe el contrato; devolver lo restaura.
    f := pg_temp.aprobar(v_id);
    PERFORM pg_temp.verificar(f.estado = 'aprobado' AND f.termino_anterior IS NULL
        AND (SELECT fecha_termino = v_termino AND causal_termino_lre = 4
               FROM public.contrato WHERE id_contrato = 990001), 'aprobar');
    PERFORM pg_temp.falla(pg_temp.guardar(v_id, 990001, pg_temp.datos(), 100000),
        'P0001', 'Solo se puede editar un finiquito en revisión.');
    PERFORM pg_temp.falla(FORMAT('SELECT public.finiquito_eliminar(%s)', v_id),
        'P0001', 'Solo se puede eliminar un finiquito en revisión.');
    -- C: con el finiquito aprobado las vacaciones quedan fijas.
    PERFORM pg_temp.falla(q, 'P0001',
        'Este contrato tiene un finiquito aprobado. Vuélvalo a revisión para cambiar sus vacaciones.')
       FROM UNNEST(ARRAY[
            FORMAT('SELECT * FROM public.vacacion_registrar(ARRAY[990001], %L, %L)', v_hoy - 30, v_hoy - 24),
            'SELECT public.vacacion_guardar_datos(990001, NULL, 15, NULL, NULL, 0, 0, NULL)',
            (SELECT FORMAT('SELECT public.vacacion_responder(%s, TRUE)', s.id_solicitud)
               FROM public.vacacion_solicitud s
              WHERE s.id_contrato = 990001 AND s.estado = 'pendiente')
       ]) AS q;
    -- Firmar un comprobante, rechazar y anular siguen permitidos.
    PERFORM public.vacacion_firmar_comprobante(s.id_solicitud, v_hoy)
       FROM public.vacacion_solicitud s WHERE s.id_contrato = 990001 AND s.estado = 'aprobada';
    PERFORM public.vacacion_responder(s.id_solicitud, FALSE, 'Ficticio')
       FROM public.vacacion_solicitud s WHERE s.id_contrato = 990001 AND s.estado = 'pendiente';
    PERFORM public.vacacion_anular(s.id_solicitud, 'Ficticio')
       FROM public.vacacion_solicitud s WHERE s.id_contrato = 990001 AND s.estado = 'aprobada';

    PERFORM public.finiquito_devolver(v_id);
    PERFORM pg_temp.verificar(
        (SELECT fecha_termino IS NULL AND causal_termino_lre IS NULL
           FROM public.contrato WHERE id_contrato = 990001), 'devolver restaura');

    -- Firma. Antes hay que volver a guardar: se anularon vacaciones.
    PERFORM public.finiquito_guardar(v_id, 990001, pg_temp.datos(), 100000);
    PERFORM pg_temp.aprobar(v_id);
    PERFORM pg_temp.falla(FORMAT('SELECT public.finiquito_firmar(%s, %L, ''notario'')', v_id, v_termino - 1),
        'P0001', 'La fecha de la firma no puede ser anterior al término.');
    PERFORM pg_temp.falla(FORMAT('SELECT public.finiquito_firmar(%s, %L, ''notario'')', v_id, v_hoy + 1),
        'P0001', 'La fecha de la firma no puede ser futura.');
    PERFORM pg_temp.falla(FORMAT('SELECT public.finiquito_firmar(%s, %L, ''otro'')', v_id, v_hoy),
        'P0001', 'Indique ante quién se firmó.');
    PERFORM pg_temp.falla(FORMAT('SELECT public.finiquito_pagar(%s, %L, ''cheque'')', v_id, v_hoy),
        'P0001', 'Solo se puede registrar el pago de un finiquito firmado.');
    PERFORM public.finiquito_firmar(v_id, v_hoy, 'notario');
    f := public.finiquito_firmar(v_id, v_termino, 'inspeccion', ' Reserva ficticia ');
    PERFORM pg_temp.verificar(f.estado = 'firmado' AND f.firmado_ante = 'inspeccion'
        AND f.reserva_derechos = 'Reserva ficticia', 'corregir firma');

    -- Anular restaura y permite hacer otro.
    PERFORM pg_temp.falla(FORMAT('SELECT public.finiquito_anular(%s, ''  '')', v_id),
        'P0001', 'Indique el motivo de la anulación.');
    f := public.finiquito_anular(v_id, 'Error ficticio');
    PERFORM pg_temp.verificar(f.estado = 'anulado'
        AND (SELECT fecha_termino IS NULL FROM public.contrato WHERE id_contrato = 990001),
        'anular restaura');
    f := public.finiquito_guardar(NULL, 990001, pg_temp.datos(), 100000);
    PERFORM public.finiquito_eliminar(f.id_finiquito);
    PERFORM pg_temp.verificar(
        NOT EXISTS (SELECT 1 FROM public.finiquito_contrato WHERE id_finiquito = f.id_finiquito)
        AND EXISTS (SELECT 1 FROM public.finiquito_historial
                     WHERE id_finiquito = f.id_finiquito AND accion = 'eliminado'), 'eliminar');

    -- Contrato a plazo: se guarda lo anterior; un cambio posterior no se pisa.
    f := public.finiquito_guardar(NULL, 990002, pg_temp.datos(), 100000);
    PERFORM public.finiquito_comprobar(f.id_finiquito, TRUE, TRUE, TRUE);
    f := pg_temp.aprobar(f.id_finiquito);
    PERFORM pg_temp.verificar(f.termino_anterior = v_hoy + 200 AND f.causal_anterior = 5,
        'guarda lo anterior');
    PERFORM public.finiquito_devolver(f.id_finiquito);
    PERFORM pg_temp.verificar(
        (SELECT fecha_termino = v_hoy + 200 AND causal_termino_lre = 5
           FROM public.contrato WHERE id_contrato = 990002), 'restaura lo anterior');
    PERFORM pg_temp.aprobar(f.id_finiquito);
    UPDATE public.contrato SET fecha_termino = v_hoy + 10 WHERE id_contrato = 990002;
    PERFORM public.finiquito_anular(f.id_finiquito, 'Cambio manual ficticio');
    PERFORM pg_temp.verificar(
        (SELECT fecha_termino = v_hoy + 10 FROM public.contrato WHERE id_contrato = 990002),
        'no pisa cambios posteriores');

    -- Liquidación incluida.
    PERFORM pg_temp.falla(pg_temp.guardar(NULL, 990008,
        pg_temp.datos('{"id_liquidacion_trabajador":990006}'), 600000),
        'P0001', 'La liquidación elegida no se puede incluir. Revise que sea del mes del término y que no esté pagada.');
    f := public.finiquito_guardar(NULL, 990007,
        pg_temp.datos('{"id_liquidacion_trabajador":990007}'), 500000);
    PERFORM public.finiquito_comprobar(f.id_finiquito, TRUE, TRUE, TRUE);
    PERFORM pg_temp.falla(pg_temp.sql_aprobar(f.id_finiquito),
        'P0001', 'La liquidación incluida debe estar autorizada.');

    f := public.finiquito_guardar(NULL, 990006,
        pg_temp.datos('{"id_liquidacion_trabajador":990006}'), 600000);
    PERFORM pg_temp.verificar(f.liquido_ultimo_mes = 500000, 'líquido leído de la liquidación');
    PERFORM public.finiquito_comprobar(f.id_finiquito, TRUE, TRUE, TRUE);
    PERFORM pg_temp.aprobar(f.id_finiquito);
    PERFORM public.finiquito_firmar(f.id_finiquito, v_hoy, 'mi_dt');
    PERFORM set_config('fin.pago', f.id_finiquito::TEXT, TRUE);

    -- Liquidación sin contrato guardado: no sirve para el contrato anterior.
    PERFORM pg_temp.falla(pg_temp.guardar(NULL, 990017,
        pg_temp.datos('{"id_liquidacion_trabajador":990017}'), 350000),
        'P0001', 'La liquidación elegida no se puede incluir. Revise que sea del mes del término y que no esté pagada.');
    f := public.finiquito_guardar(NULL, 990027,
        pg_temp.datos('{"id_liquidacion_trabajador":990017}'), 350000);
    PERFORM pg_temp.verificar(f.liquido_ultimo_mes = 250000, 'recontratada: contrato vigente');

    -- Aprobar pone fecha de término: la liquidación sigue siendo del mismo contrato.
    f := public.finiquito_guardar(NULL, 990018,
        pg_temp.datos('{"id_liquidacion_trabajador":990018}'), 300000);
    PERFORM public.finiquito_comprobar(f.id_finiquito, TRUE, TRUE, TRUE);
    PERFORM pg_temp.aprobar(f.id_finiquito);
    PERFORM public.finiquito_firmar(f.id_finiquito, v_hoy, 'notario');
    f := public.finiquito_pagar(f.id_finiquito, v_hoy, 'transferencia');
    PERFORM pg_temp.verificar(f.estado = 'pagado', 'pago con liquidación sin contrato');

    -- Escritura directa y auxiliares denegadas, incluida la tabla antigua.
    PERFORM pg_temp.falla(q, '42501', NULL)
       FROM UNNEST(ARRAY[
            'INSERT INTO public.finiquito_historial (id_empresa, accion) VALUES (990001, ''creado'')',
            'UPDATE public.finiquito_contrato SET total = 0',
            'DELETE FROM public.finiquito_contrato',
            'DELETE FROM public.finiquito_historial',
            'DELETE FROM public.finiquito',
            'UPDATE public.finiquito SET total = 1',
            'SELECT public.finiquito_calculo(''{}'')',
            'SELECT public.liquidacion_contrato(990018)',
            'SELECT public.finiquito_preparar(NULL::public.finiquito_contrato)',
            'SELECT public.finiquito_restaurar_contrato(NULL::public.finiquito_contrato)',
            'SELECT public.finiquito_exigir_contrato(NULL::public.finiquito_contrato)'
       ]) AS q;
END;
$$;

-- -----------------------------------------------------------------------------
-- Otro usuario edita antes de aprobar (B), liquidación de más días (D), UF provisional (E),
-- remuneración escrita (F), fallecimiento (G) y contrato modificado (H)
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    f public.finiquito_contrato%ROWTYPE;
    v_id BIGINT;
BEGIN
    f := public.finiquito_guardar(NULL, 990010, pg_temp.datos(), 100000);
    v_id := f.id_finiquito;
    PERFORM public.finiquito_comprobar(v_id, TRUE, TRUE, TRUE);
    PERFORM set_config('fin.editado', v_id::TEXT, TRUE);
END;
$$;

RESET ROLE;
SELECT pg_temp.sesion(990004);
SET LOCAL ROLE authenticated;
SELECT public.finiquito_guardar(current_setting('fin.editado')::BIGINT, 990010,
    pg_temp.datos('{"otro_pago":150000}'), 150000) IS NOT NULL AS editado_por_otro;
SELECT public.finiquito_comprobar(current_setting('fin.editado')::BIGINT, TRUE, TRUE, TRUE)
    IS NOT NULL AS comprobado_por_otro;

RESET ROLE;
SELECT pg_temp.sesion(990001);
SET LOCAL ROLE authenticated;

DO $$
DECLARE
    f public.finiquito_contrato%ROWTYPE;
    v_hoy DATE := pg_temp.hoy();
    v_dia10 DATE := DATE_TRUNC('month', pg_temp.hoy() - INTERVAL '2 months')::DATE + 9;
    v_fin DATE := DATE_TRUNC('month', pg_temp.hoy() - INTERVAL '1 month')::DATE - 1;
    v_futura DATE := (pg_temp.hoy() + INTERVAL '4 months')::DATE;
    v_mes_uf DATE := (pg_temp.hoy() + INTERVAL '3 months')::DATE;
    v_datos JSONB;
    v_id BIGINT;
    c_dias CONSTANT TEXT := 'La liquidación de ese mes paga más días que los trabajados. Recalcule la nómina con la fecha de término e inténtelo de nuevo.';
    c_cambio CONSTANT TEXT := 'El finiquito cambió. Revise el cálculo antes de aprobar.';
    c_contrato CONSTANT TEXT := 'La fecha de término del contrato cambió. Vuelva el finiquito a revisión.';
BEGIN
    -- B: quien veía 100.000 no aprueba lo que otro dejó en 150.000.
    PERFORM pg_temp.falla(pg_temp.sql_aprobar(current_setting('fin.editado')::BIGINT, 100000),
        'P0001', c_cambio);

    -- D: término el día 10 con una liquidación de 30 días.
    v_datos := pg_temp.datos(JSONB_BUILD_OBJECT(
        'termino', v_dia10, 'id_liquidacion_trabajador', 990009));
    PERFORM pg_temp.falla(pg_temp.guardar(NULL, 990009, v_datos, 400000), 'P0001', c_dias);
    UPDATE public.nomina_liquidacion_trabajador SET dias_trabajados = NULL
     WHERE id_liquidacion_trabajador = 990009;
    PERFORM pg_temp.falla(pg_temp.guardar(NULL, 990009, v_datos, 400000), 'P0001', c_dias);
    UPDATE public.nomina_liquidacion_trabajador SET dias_trabajados = 10
     WHERE id_liquidacion_trabajador = 990009;
    f := public.finiquito_guardar(NULL, 990009, v_datos, 400000);
    PERFORM public.finiquito_comprobar(f.id_finiquito, TRUE, TRUE, TRUE);
    UPDATE public.nomina_liquidacion_trabajador SET dias_trabajados = 30
     WHERE id_liquidacion_trabajador = 990009;
    PERFORM pg_temp.falla(pg_temp.sql_aprobar(f.id_finiquito), 'P0001', c_dias);
    -- Con término a fin de mes la liquidación completa sirve.
    f := public.finiquito_guardar(f.id_finiquito, 990009, v_datos
        || JSONB_BUILD_OBJECT('termino', (DATE_TRUNC('month', v_dia10) + INTERVAL '1 month')::DATE - 1),
        400000);
    PERFORM pg_temp.verificar(f.liquido_ultimo_mes = 300000, 'término a fin de mes');

    -- E: sin la UF del mes anterior al pago se usa la última.
    v_datos := pg_temp.datos(JSONB_BUILD_OBJECT('causal', 18, 'otro_pago', 0,
        'base_indemnizacion', 3500000, 'fecha_pago_prevista', v_futura));
    f := public.finiquito_guardar(NULL, 990011, v_datos, 14000000);
    v_id := f.id_finiquito;
    PERFORM pg_temp.verificar(f.uf = 40000
        AND f.uf_periodo = TO_CHAR(v_hoy - INTERVAL '1 month', 'YYYY-MM'), 'UF provisional');
    PERFORM public.finiquito_comprobar(v_id, TRUE, TRUE, TRUE);
    PERFORM pg_temp.falla(pg_temp.sql_aprobar(v_id), 'P0001', FORMAT(
        'Falta la UF de %s. Cárguela en Parámetros antes de aprobar.', TO_CHAR(v_mes_uf, 'MM-YYYY')));
    -- Con la base bajo 80 UF la provisional basta.
    f := public.finiquito_guardar(NULL, 990012,
        v_datos || '{"base_indemnizacion":1000000}', 4000000);
    PERFORM public.finiquito_comprobar(f.id_finiquito, TRUE, TRUE, TRUE);
    f := pg_temp.aprobar(f.id_finiquito);
    PERFORM pg_temp.verificar(f.estado = 'aprobado', 'aprobar con UF provisional');
    PERFORM set_config('fin.uf', v_id::TEXT, TRUE);
    PERFORM set_config('fin.mes_uf', TO_CHAR(v_mes_uf, 'YYYY-MM'), TRUE);

    -- F: la remuneración escrita por la persona queda marcada. 1 día hábil desde el
    -- término: los corridos dependen del calendario, así que el total sale del cálculo.
    v_datos := pg_temp.datos(
        '{"saldo_vacaciones":1,"remuneracion_vacaciones":900000,"remuneracion_vacaciones_manual":true}');
    f := public.finiquito_guardar(NULL, 990013, v_datos,
        100000 + 30000 * pg_temp.corridos(1, v_hoy - 5));
    PERFORM pg_temp.verificar(f.remuneracion_vacaciones_manual
        AND f.remuneracion_vacaciones = 900000, 'remuneración escrita');

    -- G: fallecimiento.
    f := public.finiquito_guardar(NULL, 990015, pg_temp.datos('{"causal":5}'), 100000);
    v_id := f.id_finiquito;
    PERFORM public.finiquito_comprobar(v_id, TRUE, TRUE, TRUE);
    PERFORM pg_temp.aprobar(v_id);
    PERFORM pg_temp.falla(FORMAT('SELECT public.finiquito_firmar(%s, %L, ''notario'')', v_id, v_hoy),
        'P0001', 'Por fallecimiento se registra un recibo de pago.');
    PERFORM pg_temp.falla(FORMAT('SELECT public.finiquito_firmar(%s, %L, ''recibo'', NULL, ''  '')', v_id, v_hoy),
        'P0001', 'Indique quién recibe el pago.');
    f := public.finiquito_firmar(v_id, v_hoy, 'recibo', NULL, ' Familiar Ficticio ');
    PERFORM pg_temp.verificar(f.estado = 'firmado' AND f.firmado_ante = 'recibo'
        AND f.recibe = 'Familiar Ficticio', 'recibo por fallecimiento');

    -- H: contrato modificado tras aprobar.
    f := public.finiquito_guardar(NULL, 990016, pg_temp.datos(), 100000);
    v_id := f.id_finiquito;
    PERFORM public.finiquito_comprobar(v_id, TRUE, TRUE, TRUE);
    PERFORM pg_temp.aprobar(v_id);
    PERFORM pg_temp.falla(FORMAT('SELECT public.finiquito_firmar(%s, %L, ''recibo'', NULL, ''X'')', v_id, v_hoy),
        'P0001', 'Indique ante quién se firmó.');
    UPDATE public.contrato SET fecha_termino = v_hoy - 4 WHERE id_contrato = 990016;
    PERFORM pg_temp.falla(FORMAT('SELECT public.finiquito_firmar(%s, %L, ''notario'')', v_id, v_hoy),
        'P0001', c_contrato);
    UPDATE public.contrato SET fecha_termino = v_hoy - 5 WHERE id_contrato = 990016;
    f := public.finiquito_firmar(v_id, v_hoy, 'notario', NULL, 'No corresponde');
    PERFORM pg_temp.verificar(f.recibe IS NULL, 'recibe solo en fallecimiento');
    UPDATE public.contrato SET causal_termino_lre = 3 WHERE id_contrato = 990016;
    PERFORM pg_temp.falla(FORMAT('SELECT public.finiquito_pagar(%s, %L, ''cheque'')', v_id, v_hoy),
        'P0001', c_contrato);
END;
$$;
RESET ROLE;
SELECT pg_temp.verificar(public.liquidacion_contrato(990018) = 990018
    AND (SELECT id_contrato IS NULL FROM public.nomina_liquidacion_trabajador
          WHERE id_liquidacion_trabajador = 990018), 'mismo contrato y sin escribir la nómina');
INSERT INTO public.parametros_generales (periodo, uf)
VALUES (current_setting('fin.mes_uf'), 38000);
SET LOCAL ROLE authenticated;

DO $$
DECLARE
    f public.finiquito_contrato%ROWTYPE;
    v_id BIGINT := current_setting('fin.uf')::BIGINT;
BEGIN
    -- Con la definitiva (38.000) el tope baja el total: hay que revisarlo y guardar.
    PERFORM pg_temp.falla(pg_temp.sql_aprobar(v_id), 'P0001',
        'El finiquito cambió. Revise el cálculo antes de aprobar.');
    SELECT * INTO f FROM public.finiquito_contrato WHERE id_finiquito = v_id;
    f := public.finiquito_guardar(v_id, 990011, pg_temp.datos(JSONB_BUILD_OBJECT(
        'causal', 18, 'otro_pago', 0, 'base_indemnizacion', 3500000,
        'fecha_pago_prevista', f.fecha_pago_prevista)), 13680000);
    PERFORM pg_temp.verificar(f.uf = 38000 AND f.uf_periodo = current_setting('fin.mes_uf')
        AND NOT f.aviso_enviado, 'UF definitiva');
    PERFORM public.finiquito_comprobar(v_id, TRUE, TRUE, TRUE);
    f := pg_temp.aprobar(v_id);
    PERFORM pg_temp.verificar(f.estado = 'aprobado', 'aprobar con UF definitiva');
END;
$$;

-- Sin permiso de liquidaciones no se paga un finiquito que incluye una.
RESET ROLE;
SELECT pg_temp.sesion(990004);
SET LOCAL ROLE authenticated;
SELECT pg_temp.falla(FORMAT('SELECT public.finiquito_pagar(%s, %L, ''cheque'')',
        current_setting('fin.pago'), pg_temp.hoy()),
    '42501', 'Este finiquito incluye una liquidación y su perfil no puede registrar su pago.');

RESET ROLE;
SELECT pg_temp.sesion(990001);
SET LOCAL ROLE authenticated;

DO $$
DECLARE
    f public.finiquito_contrato%ROWTYPE;
BEGIN
    f := public.finiquito_pagar(current_setting('fin.pago')::BIGINT, pg_temp.hoy(), 'transferencia');
    PERFORM pg_temp.verificar(f.estado = 'pagado' AND f.forma_pago = 'transferencia', 'pago');
    PERFORM pg_temp.verificar(
        (SELECT estado_revision = 'pago_registrado' AND forma_pago = 'transferencia'
                AND fecha_pago = pg_temp.hoy()
           FROM public.nomina_liquidacion_trabajador WHERE id_liquidacion_trabajador = 990006),
        'liquidación registrada como pagada');
    PERFORM pg_temp.falla(FORMAT('SELECT public.finiquito_anular(%s, ''x'')', f.id_finiquito),
        'P0001', 'Solo se puede anular un finiquito aprobado o firmado.');
END;
$$;

-- -----------------------------------------------------------------------------
-- Perfil consulta: lee, no escribe
-- -----------------------------------------------------------------------------
RESET ROLE;
SELECT pg_temp.sesion(990002);
SET LOCAL ROLE authenticated;

DO $$
BEGIN
    PERFORM pg_temp.verificar((SELECT COUNT(*) > 0 FROM public.finiquito_contrato)
        AND (SELECT COUNT(*) > 0 FROM public.finiquito_historial), 'consulta puede leer');
    PERFORM pg_temp.falla(q, '42501', 'Su perfil no puede modificar Finiquitos.')
       FROM UNNEST(ARRAY[
            'SELECT public.finiquito_guardar(NULL, 990008, ''{}'', 0)',
            'SELECT public.finiquito_comprobar(1, TRUE, TRUE, TRUE)',
            'SELECT public.finiquito_aprobar(1, 0)',
            'SELECT public.finiquito_devolver(1)',
            'SELECT public.finiquito_firmar(1, ''2026-01-01'', ''notario'')',
            'SELECT public.finiquito_pagar(1, ''2026-01-01'', ''cheque'')',
            'SELECT public.finiquito_anular(1, ''x'')',
            'SELECT public.finiquito_eliminar(1)'
       ]) AS q;
END;
$$;

-- -----------------------------------------------------------------------------
-- Otra empresa: no ve ni toca
-- -----------------------------------------------------------------------------
RESET ROLE;
SELECT pg_temp.sesion(990003);
SET LOCAL ROLE authenticated;

DO $$
DECLARE
    v_id BIGINT := current_setting('fin.pago')::BIGINT;
BEGIN
    PERFORM pg_temp.verificar((SELECT COUNT(*) = 0 FROM public.finiquito_contrato)
        AND (SELECT COUNT(*) = 0 FROM public.finiquito_historial), 'otra empresa no lee');
    PERFORM pg_temp.falla(pg_temp.guardar(NULL, 990008, pg_temp.datos(), 100000),
        'P0001', 'Trabajador no encontrado.');
    PERFORM pg_temp.falla(FORMAT(q, v_id), 'P0001', 'Finiquito no encontrado.')
       FROM UNNEST(ARRAY[
            'SELECT public.finiquito_comprobar(%s, TRUE, TRUE, TRUE)',
            'SELECT public.finiquito_aprobar(%s, 0)',
            'SELECT public.finiquito_devolver(%s)',
            'SELECT public.finiquito_anular(%s, ''x'')',
            'SELECT public.finiquito_eliminar(%s)'
       ]) AS q;
    PERFORM pg_temp.falla(pg_temp.guardar(v_id, 990005, pg_temp.datos(), 100000),
        'P0001', 'Finiquito no encontrado.');
END;
$$;

-- Sin sesión válida y anónimo.
RESET ROLE;
SELECT set_config('request.jwt.claims', '{}', TRUE) AS sin_sesion;
SET LOCAL ROLE authenticated;

DO $$
BEGIN
    PERFORM pg_temp.verificar((SELECT COUNT(*) = 0 FROM public.finiquito_contrato),
        'sin empresa no se lee');
    PERFORM pg_temp.falla('SELECT public.finiquito_aprobar(1, 0)',
        '42501', 'Su perfil no puede modificar Finiquitos.');
END;
$$;

RESET ROLE;
SET LOCAL ROLE anon;
SELECT pg_temp.falla(q, '42501', NULL)
  FROM UNNEST(ARRAY[
        'SELECT * FROM public.finiquito_contrato',
        'SELECT * FROM public.finiquito_historial',
        'SELECT public.finiquito_guardar(NULL, 990008, ''{}'', 0)',
        'SELECT public.finiquito_aprobar(1, 0)'
  ]) AS q;

RESET ROLE;
ROLLBACK;

\echo 'FIN-01: comprobación completa'
