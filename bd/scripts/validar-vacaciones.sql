-- =============================================================================
-- VAC-01 — Comprobación de Vacaciones. Crea datos ficticios y revierte todo.
-- Uso: psql -v ON_ERROR_STOP=1 -f bd/scripts/validar-vacaciones.sql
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
        RAISE EXCEPTION 'VAC-01 falló: %', p_caso;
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
            RAISE EXCEPTION 'VAC-01 falló: se esperaba % «%» y llegó % «%» en: %',
                p_estado, p_mensaje, SQLSTATE, SQLERRM, p_sql;
        END IF;
        RETURN;
    END;
    RAISE EXCEPTION 'VAC-01 falló: no dio error: %', p_sql;
END;
$$;

CREATE FUNCTION pg_temp.sesion(p_usuario INTEGER) RETURNS VOID
LANGUAGE sql AS $$
    SELECT set_config('request.jwt.claims', JSONB_BUILD_OBJECT(
        'sub', u.id, 'role', 'authenticated', 'app_metadata', u.raw_app_meta_data)::TEXT, TRUE)
      FROM auth.users u
     WHERE u.id = ('00000000-0000-4000-8000-000000' || p_usuario)::UUID;
$$;

GRANT EXECUTE ON FUNCTION pg_temp.verificar(BOOLEAN, TEXT),
    pg_temp.falla(TEXT, TEXT, TEXT), pg_temp.sesion(INTEGER) TO authenticated;

-- -----------------------------------------------------------------------------
-- Datos ficticios: empresa 990001 (la que se prueba) y 990002 (ajena)
-- -----------------------------------------------------------------------------
INSERT INTO public.empresa (id_empresa, rut, dv, razon_social) VALUES
    (990001, '99000001', '1', 'Empresa Ficticia Vacaciones'),
    (990002, '99000002', '2', 'Empresa Ficticia Ajena');

INSERT INTO public.sucursal (id_sucursal, id_empresa, codigo, nombre) VALUES
    (990001, 990001, 'V1', 'Sucursal uno'),
    (990002, 990001, 'V2', 'Sucursal dos'),
    (990003, 990002, 'V3', 'Sucursal ajena');

-- Usuarios: 990001 administra remuneraciones; 990002 solo consulta.
INSERT INTO auth.users (id, email, raw_app_meta_data) VALUES
    ('00000000-0000-4000-8000-000000990001', 'admin.vac@ejemplo.test',
     '{"id_empresa":990001,"role":"admin_remuneraciones"}'),
    ('00000000-0000-4000-8000-000000990002', 'consulta.vac@ejemplo.test',
     '{"id_empresa":990001,"role":"consulta"}');

INSERT INTO public.persona (id_persona, rut, dv, nombres, apellido_paterno, fecha_nacimiento,
                            id_empresa_registro)
SELECT 990000 + n, (99100000 + n)::TEXT, '0', 'Persona', 'Ficticia ' || n, DATE '1990-01-01',
       CASE WHEN n = 5 THEN 990002 ELSE 990001 END
  FROM GENERATE_SERIES(1, 6) AS n;

-- 990004 es a honorarios, 990005 de otra empresa, 990006 en la sucursal dos.
INSERT INTO public.contrato (id_contrato, id_persona, id_empresa, id_sucursal, fecha_inicio,
                             relacion_laboral)
SELECT 990000 + n, 990000 + n,
       CASE WHEN n = 5 THEN 990002 ELSE 990001 END,
       CASE WHEN n = 5 THEN 990003 WHEN n = 6 THEN 990002 ELSE 990001 END,
       DATE '2020-01-01',
       CASE WHEN n = 4 THEN 'HONORARIOS' ELSE 'CONTRATO' END
  FROM GENERATE_SERIES(1, 6) AS n;

-- Licencia ya registrada (contrato 990002) y una rechazada, que no cuenta (990003).
INSERT INTO public.licencia_medica (id_persona, id_contrato, id_empresa, fecha_inicio, dias, estado)
VALUES (990002, NULL, 990001, DATE '2027-03-03', 2, 'registrada'),
       (990003, 990003, 990001, DATE '2027-03-01', 5, 'rechazada');

-- -----------------------------------------------------------------------------
-- Como la app, con perfil de administración
-- -----------------------------------------------------------------------------
SELECT pg_temp.sesion(990001);
SET LOCAL ROLE authenticated;

DO $$
DECLARE
    r RECORD;
    s public.vacacion_solicitud%ROWTYPE;
    d public.vacacion_contrato%ROWTYPE;
    v_id BIGINT;
    v_feriado public.vacacion_feriado%ROWTYPE;
    v_hoy DATE := (NOW() AT TIME ZONE 'America/Santiago')::DATE;
BEGIN
    -- Revisar: días hábiles y aviso neutro de otra ausencia.
    SELECT * INTO r FROM public.vacacion_revisar(ARRAY[990001], '2027-03-01', '2027-03-07');
    PERFORM pg_temp.verificar(r.dias_habiles = 5 AND NOT r.otra_ausencia, 'revisar 990001');
    SELECT * INTO r FROM public.vacacion_revisar(ARRAY[990002], '2027-03-01', '2027-03-05');
    PERFORM pg_temp.verificar(r.otra_ausencia, 'revisar con licencia sin contrato');
    SELECT * INTO r FROM public.vacacion_revisar(ARRAY[990003], '2027-03-01', '2027-03-05');
    PERFORM pg_temp.verificar(NOT r.otra_ausencia, 'licencia rechazada no cuenta');

    -- Alta y aprobación.
    SELECT * INTO r FROM public.vacacion_registrar(ARRAY[990001, 990001], '2027-03-01', '2027-03-05');
    PERFORM pg_temp.verificar(r.error IS NULL AND r.id_solicitud IS NOT NULL, 'alta');
    v_id := r.id_solicitud;
    PERFORM pg_temp.verificar(
        (SELECT estado = 'pendiente' AND dias_habiles = 5
           FROM public.vacacion_solicitud WHERE id_solicitud = v_id), 'queda pendiente');
    s := public.vacacion_responder(v_id, TRUE);
    PERFORM pg_temp.verificar(s.estado = 'aprobada' AND s.respondida_en IS NOT NULL
        AND s.respondida_por_nombre = 'admin.vac@ejemplo.test', 'aprobación');
    PERFORM pg_temp.falla(FORMAT('SELECT public.vacacion_responder(%s, TRUE)', v_id),
        'P0001', 'Solo se puede responder una solicitud pendiente.');

    -- Cruces.
    SELECT * INTO r FROM public.vacacion_registrar(ARRAY[990001], '2027-03-05', '2027-03-10');
    PERFORM pg_temp.verificar(
        r.error = 'Las fechas se cruzan con otra solicitud pendiente o aprobada.'
        AND r.id_solicitud IS NULL, 'cruce con otra solicitud');
    SELECT * INTO r FROM public.vacacion_registrar(ARRAY[990002], '2027-03-04', '2027-03-10');
    PERFORM pg_temp.verificar(r.error = 'Tiene otra ausencia registrada en esas fechas.',
        'cruce con licencia: mensaje neutro');

    -- Comprobante.
    PERFORM pg_temp.falla(FORMAT('SELECT public.vacacion_firmar_comprobante(%s, %L)', v_id, v_hoy + 1),
        'P0001', 'La fecha de la firma no puede ser futura.');
    PERFORM pg_temp.falla(FORMAT('SELECT public.vacacion_firmar_comprobante(%s, %L)', v_id, v_hoy - 1),
        'P0001', 'La fecha de la firma no puede ser anterior a la solicitud.');
    PERFORM pg_temp.falla(FORMAT('SELECT public.vacacion_firmar_comprobante(%s, %L)', v_id, f),
        'P0001', 'Indique la fecha de la firma.')
       FROM UNNEST(ARRAY['infinity', '-infinity']) AS f;
    s := public.vacacion_firmar_comprobante(v_id, v_hoy);
    PERFORM pg_temp.verificar(s.comprobante_firmado_el = v_hoy, 'comprobante firmado');

    -- Anular y volver a pedir las mismas fechas.
    PERFORM pg_temp.falla(FORMAT('SELECT public.vacacion_anular(%s, %L)', v_id, '  '),
        'P0001', 'Indique el motivo de la anulación.');
    s := public.vacacion_anular(v_id, 'Cambio de fechas');
    PERFORM pg_temp.verificar(s.estado = 'anulada', 'anulación');
    SELECT * INTO r FROM public.vacacion_registrar(ARRAY[990001], '2027-03-01', '2027-03-05');
    PERFORM pg_temp.verificar(r.error IS NULL, 'volver a pedir tras anular');
    v_id := r.id_solicitud;

    -- Rechazo sin motivo y con motivo.
    PERFORM pg_temp.falla(FORMAT('SELECT public.vacacion_responder(%s, FALSE)', v_id),
        'P0001', 'Indique el motivo del rechazo.');
    s := public.vacacion_responder(v_id, FALSE, 'Temporada alta');
    PERFORM pg_temp.verificar(s.estado = 'rechazada' AND s.motivo = 'Temporada alta', 'rechazo');
    PERFORM pg_temp.falla(FORMAT('SELECT public.vacacion_anular(%s, %L)', v_id, 'x'),
        'P0001', 'Solo se puede anular una solicitud pendiente o aprobada.');

    -- Feriado propio: descuenta en la empresa; el de una sucursal, solo en ella.
    v_feriado := public.vacacion_guardar_feriado('2027-03-02', 'Aniversario ficticio');
    PERFORM public.vacacion_guardar_feriado('2027-03-02', 'Aniversario ficticio 2');
    PERFORM public.vacacion_guardar_feriado('2027-03-03', 'Fiesta de sucursal', 990002);
    PERFORM pg_temp.verificar(
        (SELECT COUNT(*) = 2 FROM public.vacacion_feriado), 'upsert de feriado sin duplicar');
    SELECT * INTO r FROM public.vacacion_revisar(ARRAY[990001], '2027-03-01', '2027-03-05');
    PERFORM pg_temp.verificar(r.dias_habiles = 4, 'feriado de empresa');
    SELECT * INTO r FROM public.vacacion_revisar(ARRAY[990006], '2027-03-01', '2027-03-05');
    PERFORM pg_temp.verificar(r.dias_habiles = 3, 'feriado de sucursal');
    PERFORM pg_temp.falla('SELECT public.vacacion_guardar_feriado(''2027-05-21'', ''x'')',
        'P0001', 'Esa fecha ya es feriado legal.');
    PERFORM pg_temp.falla('SELECT public.vacacion_guardar_feriado(''2027-03-06'', ''x'')',
        'P0001', 'La fecha cae en sábado o domingo: esos días ya no se cuentan.');
    PERFORM pg_temp.falla('SELECT public.vacacion_guardar_feriado(''2027-03-04'', ''x'', 990003)',
        'P0001', 'Sucursal no encontrada.');
    PERFORM public.vacacion_eliminar_feriado(v_feriado.id_feriado);
    PERFORM pg_temp.falla(
        FORMAT('SELECT public.vacacion_eliminar_feriado(%s)', v_feriado.id_feriado),
        'P0001', 'Feriado no encontrado.');

    -- Anticipo sin acuerdo, con acuerdo y sobre dos períodos.
    SELECT * INTO r FROM public.vacacion_registrar(ARRAY[990001], '2027-04-05', '2027-04-09',
        p_anticipos => '{"990001": 3}');
    PERFORM pg_temp.verificar(r.error = 'El anticipo requiere acuerdo por escrito.',
        'anticipo sin acuerdo');
    SELECT * INTO r FROM public.vacacion_registrar(ARRAY[990001], '2027-04-05', '2027-04-09',
        p_anticipos => '{"990001": 31}', p_acuerdo_anticipo => TRUE);
    PERFORM pg_temp.verificar(r.error = 'El anticipo supera dos períodos (30 días hábiles).',
        'anticipo sobre el máximo');
    SELECT * INTO r FROM public.vacacion_registrar(ARRAY[990001], '2027-04-05', '2027-04-09',
        p_aprobar => TRUE, p_anticipos => '{"990001": 3}', p_acuerdo_anticipo => TRUE);
    PERFORM pg_temp.verificar(r.error IS NULL, 'anticipo con acuerdo');
    PERFORM pg_temp.verificar(
        (SELECT detalle ->> 'dias_anticipo' = '3.00' AND (detalle ->> 'acuerdo_anticipo')::BOOLEAN
           FROM public.vacacion_historial
          WHERE id_solicitud = r.id_solicitud AND accion = 'aprobada'),
        'historial guarda anticipo y acuerdo');

    -- Cierre colectivo: menos de 15 días hábiles no; 15 sí.
    SELECT * INTO r FROM public.vacacion_registrar(ARRAY[990003], '2027-07-05', '2027-07-15',
        p_cierre_colectivo => TRUE);
    PERFORM pg_temp.verificar(r.error = 'El cierre colectivo debe tener al menos 15 días hábiles.',
        'cierre corto');
    SELECT * INTO r FROM public.vacacion_registrar(ARRAY[990003], '2027-07-05', '2027-07-30',
        p_aprobar => TRUE, p_cierre_colectivo => TRUE);
    PERFORM pg_temp.verificar(r.error IS NULL, 'cierre suficiente');

    -- Art. 76 inc. 2: en el cierre colectivo el anticipo no pide acuerdo; el tope se mantiene.
    SELECT * INTO r FROM public.vacacion_registrar(ARRAY[990003], '2027-11-02', '2027-11-30',
        p_cierre_colectivo => TRUE, p_anticipos => '{"990003": 31}');
    PERFORM pg_temp.verificar(r.error = 'El anticipo supera dos períodos (30 días hábiles).',
        'cierre sobre el máximo');
    SELECT * INTO r FROM public.vacacion_registrar(ARRAY[990003], '2027-11-02', '2027-11-30',
        p_cierre_colectivo => TRUE, p_anticipos => '{"990003": 10}');
    PERFORM pg_temp.verificar(r.error IS NULL, 'cierre con anticipo sin acuerdo');
    s := public.vacacion_responder(r.id_solicitud, TRUE, p_dias_anticipo => 10);
    PERFORM pg_temp.verificar(
        s.estado = 'aprobada' AND s.dias_anticipo = 10 AND NOT s.acuerdo_anticipo,
        'aprobar cierre con anticipo sin acuerdo');

    -- Varios contratos: los malos no impiden los buenos.
    PERFORM pg_temp.verificar(
        (SELECT JSONB_OBJECT_AGG(x.id_contrato, COALESCE(x.error, 'ok'))
           FROM public.vacacion_registrar(
                    ARRAY[990006, 990004, 990005, 990002, 123456789, 990006],
                    '2027-03-01', '2027-03-05') x)
        = JSONB_BUILD_OBJECT(
            '990006', 'ok',
            '990004', 'Las vacaciones solo se registran para trabajadores con contrato de trabajo.',
            '990005', 'Trabajador no encontrado.',
            '990002', 'Tiene otra ausencia registrada en esas fechas.',
            '123456789', 'Trabajador no encontrado.'),
        'varios contratos');

    -- Otra empresa.
    PERFORM pg_temp.falla(
        'SELECT * FROM public.vacacion_revisar(ARRAY[990005], ''2027-03-01'', ''2027-03-05'')',
        'P0001', 'Trabajador no encontrado.');
    PERFORM pg_temp.falla(
        'SELECT public.vacacion_guardar_datos(990005, NULL, 15, NULL, NULL, 0, 0, NULL)',
        'P0001', 'Trabajador no encontrado.');

    -- Datos de partida.
    PERFORM pg_temp.falla(
        'SELECT public.vacacion_guardar_datos(990001, NULL, 15, NULL, NULL, 12, 0, NULL)',
        'P0001', 'Indique la fecha en que se acreditaron los años con otros empleadores.');
    PERFORM pg_temp.falla(FORMAT(
        'SELECT public.vacacion_guardar_datos(990001, %L, 15, NULL, NULL, 0, 0, NULL)', v_hoy + 1),
        'P0001', 'La fecha desde la que se cuenta no puede ser futura.');
    PERFORM pg_temp.falla(FORMAT(
        'SELECT public.vacacion_guardar_datos(990001, NULL, 15, %L, 1, 0, 0, NULL)', v_hoy + 1),
        'P0001', 'La fecha del saldo inicial no puede ser futura.');
    PERFORM pg_temp.falla(
        'SELECT public.vacacion_guardar_datos(990001, NULL, 15, ''2026-01-01'', 401, 0, 0, NULL)',
        'P0001', 'El saldo inicial debe estar entre -60 y 400 días.');
    d := public.vacacion_guardar_datos(990001, '2020-01-01', 20, '2026-01-01', 12.5, 0, 0, NULL);
    d := public.vacacion_guardar_datos(990001, '2020-01-01', 15, '2026-01-01', 10, 24, 0, '2026-02-01');
    PERFORM pg_temp.verificar(d.dias_anuales = 15 AND d.saldo_inicial_dias = 10, 'upsert de datos');
    PERFORM pg_temp.verificar(
        (SELECT detalle -> 'antes' ->> 'dias_anuales' = '20'
                AND detalle -> 'despues' ->> 'dias_anuales' = '15'
           FROM public.vacacion_historial
          WHERE accion = 'datos_actualizados' ORDER BY id_historial DESC LIMIT 1),
        'historial antes y después');
    SELECT * INTO r FROM public.vacacion_registrar(ARRAY[990001], '2025-12-01', '2025-12-05');
    PERFORM pg_temp.verificar(r.error LIKE 'Las vacaciones empiezan antes de la fecha del saldo%',
        'antes del saldo inicial');

    -- El saldo inicial no puede partir a la mitad de unas vacaciones.
    SELECT * INTO r FROM public.vacacion_registrar(ARRAY[990001], '2026-03-02', '2026-03-06',
        p_aprobar => TRUE);
    PERFORM pg_temp.verificar(r.error IS NULL, 'alta ya tomada');
    PERFORM pg_temp.falla(FORMAT(
        'SELECT public.vacacion_guardar_datos(990001, NULL, 15, %L, 10, 0, 0, NULL)', f),
        'P0001', 'Esa fecha cae dentro de unas vacaciones registradas. Use la fecha en que empiezan u otra anterior.')
       FROM UNNEST(ARRAY[DATE '2026-03-03', DATE '2026-03-06']) AS f;
    d := public.vacacion_guardar_datos(990001, NULL, 15, '2026-03-07', 10, 0, 0, NULL);
    d := public.vacacion_guardar_datos(990001, NULL, 15, '2026-03-02', 10, 0, 0, NULL);
    PERFORM pg_temp.verificar(d.saldo_inicial_fecha = '2026-03-02', 'saldo al empezar las vacaciones');

    -- Una aprobada ya tomada se puede anular para corregir un registro equivocado.
    s := public.vacacion_anular(r.id_solicitud, 'Registro equivocado');
    PERFORM pg_temp.verificar(s.estado = 'anulada', 'anular una ya tomada');
    d := public.vacacion_guardar_datos(990001, NULL, 15, '2026-03-03', 10, 0, 0, NULL);
    PERFORM pg_temp.verificar(d.saldo_inicial_fecha = '2026-03-03', 'las anuladas no bloquean el saldo');

    -- Fechas no finitas o futuras.
    FOR r IN SELECT UNNEST(ARRAY['infinity', '-infinity']) AS f LOOP
        PERFORM pg_temp.falla(FORMAT(
            'SELECT * FROM public.vacacion_revisar(ARRAY[990001], %L, ''2027-03-05'')', r.f),
            'P0001', 'Ingrese fechas de inicio y término válidas.');
        PERFORM pg_temp.falla(FORMAT(
            'SELECT * FROM public.vacacion_revisar(ARRAY[990001], ''2027-03-01'', %L)', r.f),
            'P0001', 'Ingrese fechas de inicio y término válidas.');
        PERFORM pg_temp.verificar(
            (SELECT x.error = 'Ingrese fechas de inicio y término válidas.' AND x.id_solicitud IS NULL
               FROM public.vacacion_registrar(ARRAY[990001], r.f::DATE, r.f::DATE) x),
            'registrar fecha no finita');
        PERFORM pg_temp.falla(FORMAT(
            'SELECT * FROM public.vacacion_dias_por_mes(%L, ''2027-03-05'')', r.f),
            'P0001', 'Ingrese un período válido.');
        PERFORM pg_temp.falla(FORMAT(
            'SELECT * FROM public.vacacion_dias_por_mes(''2027-03-01'', %L)', r.f),
            'P0001', 'Ingrese un período válido.');
        PERFORM pg_temp.falla(FORMAT(
            'SELECT public.vacacion_guardar_datos(990001, %L, 15, NULL, NULL, 0, 0, NULL)', r.f),
            'P0001', 'La fecha desde la que se cuenta no es válida.');
        PERFORM pg_temp.falla(FORMAT(
            'SELECT public.vacacion_guardar_datos(990001, NULL, 15, %L, 1, 0, 0, NULL)', r.f),
            'P0001', 'La fecha del saldo inicial no es válida.');
        PERFORM pg_temp.falla(FORMAT(
            'SELECT public.vacacion_guardar_datos(990001, NULL, 15, NULL, NULL, 12, 0, %L)', r.f),
            'P0001', 'La fecha de acreditación no es válida.');
        PERFORM pg_temp.falla(FORMAT('SELECT public.vacacion_guardar_feriado(%L, ''x'')', r.f),
            'P0001', 'Indique una fecha válida.');
    END LOOP;
    PERFORM pg_temp.falla(FORMAT(
        'SELECT public.vacacion_guardar_datos(990001, NULL, 15, NULL, NULL, 12, 0, %L)', v_hoy + 1),
        'P0001', 'La fecha de acreditación no puede ser futura.');

    -- Escritura directa denegada, incluidas las tablas antiguas y las auxiliares.
    PERFORM pg_temp.falla(q, '42501', NULL)
       FROM UNNEST(ARRAY[
            'INSERT INTO public.vacacion_feriado (id_empresa, fecha, nombre) VALUES (990001, ''2027-03-04'', ''x'')',
            'UPDATE public.vacacion_solicitud SET estado = ''aprobada''',
            'DELETE FROM public.vacacion_contrato',
            'UPDATE public.vacacion_historial SET usuario_nombre = ''otro''',
            'DELETE FROM public.vacacion_historial',
            'DELETE FROM public.vacacion_movimiento',
            'UPDATE public.vacacion_saldo SET saldo_dias = 1',
            'SELECT * FROM public.vacacion_licencias(990002)',
            'SELECT public.vacacion_fechas_habiles(990005, ''2027-03-01'', ''2027-03-05'')',
            'SELECT public.vacacion_anotar(990001, NULL, NULL, ''anulada'', ''{}'')'
       ]) AS q;

    -- Nada en el historial habla de licencias.
    PERFORM pg_temp.verificar(
        NOT EXISTS (SELECT 1 FROM public.vacacion_historial h
                     WHERE h.detalle::TEXT ~* 'licencia|ausencia'), 'historial sin datos de salud');

    -- Días por mes: una licencia registrada después de aprobar suspende esos días.
    SELECT * INTO r FROM public.vacacion_registrar(ARRAY[990006], '2027-08-30', '2027-09-03',
        p_aprobar => TRUE);
    PERFORM pg_temp.verificar(r.error IS NULL, 'alta entre dos meses');
    PERFORM set_config('vac.solicitud', r.id_solicitud::TEXT, TRUE);
END;
$$;

RESET ROLE;
INSERT INTO public.licencia_medica (id_persona, id_contrato, id_empresa, fecha_inicio,
                                    fecha_termino, estado)
VALUES (990006, 990006, 990001, DATE '2027-08-31', DATE '2027-09-01', 'registrada');

-- La restricción de exclusión frena un cruce aunque alguien se salte las RPC.
SELECT pg_temp.falla($q$
    INSERT INTO public.vacacion_solicitud (id_empresa, id_contrato, desde, hasta, fechas_habiles)
    VALUES (990001, 990006, '2027-09-03', '2027-09-06', ARRAY[DATE '2027-09-03'])
$q$, '23P01', NULL);

-- El CHECK exige acuerdo para el anticipo, salvo en el cierre colectivo.
SELECT pg_temp.falla($q$
    INSERT INTO public.vacacion_solicitud (id_empresa, id_contrato, desde, hasta, fechas_habiles,
                                           dias_anticipo)
    VALUES (990001, 990006, '2027-10-04', '2027-10-04', ARRAY[DATE '2027-10-04'], 1)
$q$, '23514', NULL);
INSERT INTO public.vacacion_solicitud (id_empresa, id_contrato, desde, hasta, fechas_habiles,
                                       dias_anticipo, cierre_colectivo)
VALUES (990001, 990006, '2027-10-05', '2027-10-05', ARRAY[DATE '2027-10-05'], 1, TRUE);

SET LOCAL ROLE authenticated;

DO $$
DECLARE
    v_id BIGINT := current_setting('vac.solicitud')::BIGINT;
BEGIN
    PERFORM pg_temp.verificar(
        (SELECT JSONB_AGG(JSONB_BUILD_ARRAY(mes, dias, suspendidos) ORDER BY mes)
           FROM public.vacacion_dias_por_mes('2027-08-01', '2027-09-30')
          WHERE id_solicitud = v_id)
        = '[["2027-08", 1, 1], ["2027-09", 2, 1]]'::JSONB, 'días y suspendidos por mes');

    -- Consultar día por día no dice más que consultar el mes completo.
    PERFORM pg_temp.verificar(
        (SELECT JSONB_AGG(TO_JSONB(x) ORDER BY x.id_solicitud, x.mes)
           FROM public.vacacion_dias_por_mes(dia, dia) x)
        = (SELECT JSONB_AGG(TO_JSONB(x) ORDER BY x.id_solicitud, x.mes)
             FROM public.vacacion_dias_por_mes('2027-08-01', '2027-08-31') x),
        'un día devuelve el mes completo: ' || dia)
       FROM UNNEST(ARRAY[DATE '2027-08-01', DATE '2027-08-30', DATE '2027-08-31']) AS dia;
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
    PERFORM pg_temp.verificar(
        (SELECT COUNT(*) > 0 FROM public.vacacion_solicitud)
        AND (SELECT COUNT(*) > 0 FROM public.vacacion_dias_por_mes('2027-01-01', '2027-12-31')),
        'consulta puede leer');
    PERFORM pg_temp.falla(q, '42501', 'Su perfil no puede modificar Vacaciones.')
       FROM UNNEST(ARRAY[
            'SELECT * FROM public.vacacion_revisar(ARRAY[990001], ''2027-03-01'', ''2027-03-05'')',
            'SELECT * FROM public.vacacion_registrar(ARRAY[990001], ''2027-10-04'', ''2027-10-08'')',
            'SELECT public.vacacion_responder(1, TRUE)',
            'SELECT public.vacacion_anular(1, ''x'')',
            'SELECT public.vacacion_firmar_comprobante(1, ''2026-01-01'')',
            'SELECT public.vacacion_guardar_datos(990001, NULL, 15, NULL, NULL, 0, 0, NULL)',
            'SELECT public.vacacion_guardar_feriado(''2027-03-04'', ''x'')',
            'SELECT public.vacacion_eliminar_feriado(1)'
       ]) AS q;
END;
$$;

-- Sin sesión válida no se lee ni se escribe.
RESET ROLE;
SELECT set_config('request.jwt.claims', '{}', TRUE) AS sin_sesion;
SET LOCAL ROLE authenticated;

DO $$
BEGIN
    PERFORM pg_temp.verificar((SELECT COUNT(*) = 0 FROM public.vacacion_solicitud),
        'sin empresa no se lee');
    PERFORM pg_temp.falla(
        'SELECT * FROM public.vacacion_registrar(ARRAY[990001], ''2027-10-04'', ''2027-10-08'')',
        '42501', 'Su perfil no puede modificar Vacaciones.');
    PERFORM pg_temp.falla(
        'SELECT * FROM public.vacacion_dias_por_mes(''2027-01-01'', ''2027-12-31'')',
        '42501', 'Su perfil no tiene acceso a Vacaciones.');
END;
$$;

RESET ROLE;
ROLLBACK;

\echo 'VAC-01: comprobación completa'
