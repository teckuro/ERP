-- DEMO-01: prueba completa de la demo. Corre en una transacción que siempre se revierte.
--   psql "$STAGING_DB_URL" -f supabase/demo/prueba-demo.sql
\set ON_ERROR_STOP on
BEGIN;

CREATE TEMP TABLE conteo (tabla TEXT, momento TEXT, filas BIGINT);

CREATE FUNCTION pg_temp.contar(p_momento TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE t RECORD; n BIGINT;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename NOT LIKE 'demo\_%' LOOP
    EXECUTE FORMAT('SELECT COUNT(*) FROM public.%I', t.tablename) INTO n;
    INSERT INTO conteo VALUES (t.tablename, p_momento, n);
  END LOOP;
END $$;

CREATE FUNCTION pg_temp.igual(p_que TEXT, p_real TEXT, p_esperado TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  IF p_real IS DISTINCT FROM p_esperado THEN
    RAISE EXCEPTION '✗ %: se esperaba % y fue %', p_que, p_esperado, p_real;
  END IF;
  RAISE NOTICE '✓ %', p_que;
END $$;

CREATE FUNCTION pg_temp.huella(p TEXT) RETURNS TEXT LANGUAGE sql AS $$
  SELECT ENCODE(SHA256(CONVERT_TO(p, 'UTF8')), 'hex') $$;

CREATE FUNCTION pg_temp.pedir(p_correo TEXT, p_ip TEXT, p_token TEXT) RETURNS TEXT LANGUAGE sql AS $$
  SELECT public.demo_solicitar(p_correo, 'Persona Ficticia', 'Empresa Ficticia', '', p_ip, pg_temp.huella(p_token)) $$;

CREATE FUNCTION pg_temp.entrar(p_correo TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  PERFORM SET_CONFIG('request.jwt.claims', (SELECT JSONB_BUILD_OBJECT('sub', id, 'role', 'authenticated',
    'email', email, 'app_metadata', raw_app_meta_data)::TEXT FROM auth.users WHERE email = p_correo), TRUE);
END $$;

GRANT EXECUTE ON FUNCTION pg_temp.igual(TEXT, TEXT, TEXT) TO authenticated;

SELECT pg_temp.contar('antes');

-- 1. Solicitudes y límites
DO $$
BEGIN
  PERFORM pg_temp.igual('primera solicitud', pg_temp.pedir('Ana@prueba.invalid', 'ip1', 'a1'), 'enviar');
  PERFORM pg_temp.igual('reenvío', pg_temp.pedir('ana@prueba.invalid', 'ip1', 'a2'), 'enviar');
  PERFORM pg_temp.igual('solo vale el último enlace',
    (SELECT estado FROM public.demo_abrir(pg_temp.huella('a1'))), 'no_valido');
  PERFORM pg_temp.igual('tercer envío', pg_temp.pedir('ana@prueba.invalid', 'ip1', 'a3'), 'enviar');
  PERFORM pg_temp.igual('límite de reenvíos', pg_temp.pedir('ana@prueba.invalid', 'ip2', 'a4'), 'sin_envio');
  PERFORM pg_temp.igual('otro correo', pg_temp.pedir('beto@prueba.invalid', 'ip1', 'b1'), 'enviar');
  PERFORM pg_temp.igual('quinta de la IP', pg_temp.pedir('caro@prueba.invalid', 'ip1', 'c1'), 'enviar');
  PERFORM pg_temp.igual('límite por IP', pg_temp.pedir('dani@prueba.invalid', 'ip1', 'd1'), 'limite_ip');
  PERFORM public.demo_envio_fallido(pg_temp.huella('c1'));
  PERFORM pg_temp.igual('un envío fallido devuelve el cupo', pg_temp.pedir('caro@prueba.invalid', 'ip1', 'c2'), 'enviar');
  PERFORM pg_temp.igual('nada se crea antes de abrir', (SELECT COUNT(*)::TEXT FROM auth.users WHERE email LIKE '%@prueba.invalid'), '0');

  UPDATE public.demo_solicitud SET enlace_vence_en = NOW() WHERE correo = 'caro@prueba.invalid';
  PERFORM pg_temp.igual('enlace vencido', (SELECT estado FROM public.demo_abrir(pg_temp.huella('c2'))), 'vencida');
END $$;

-- 2. Dos demos a la vez
DO $$
BEGIN
  PERFORM pg_temp.igual('abre la demo de Ana', (SELECT estado FROM public.demo_abrir(pg_temp.huella('a3'))), 'ok');
  PERFORM pg_temp.igual('volver a abrir no crea otra', (SELECT estado FROM public.demo_abrir(pg_temp.huella('a3'))), 'ok');
  PERFORM pg_temp.igual('abre la demo de Beto', (SELECT estado FROM public.demo_abrir(pg_temp.huella('b1'))), 'ok');
  PERFORM pg_temp.igual('dos empresas de demo',
    (SELECT COUNT(DISTINCT id_demo_empresa)::TEXT FROM public.demo_solicitud WHERE estado = 'activa'), '2');
  PERFORM pg_temp.igual('todos los RUT con dígito verificador', (SELECT COUNT(*)::TEXT FROM public.persona p
    WHERE p.rut LIKE '4%' AND p.dv <> public.demo_dv(p.rut)), '0');
  PERFORM pg_temp.igual('dígito verificador conocido', public.demo_dv('12345678') || public.demo_dv('11111111') || public.demo_dv('10000013'), '51K');
END $$;

-- 2b. Código personal
DO $$
DECLARE v_estado TEXT;
BEGIN
  v_estado := public.demo_solicitar('eva@prueba.invalid', 'Persona Ficticia', 'Empresa Ficticia', '', 'ip9', pg_temp.huella('e1'), 'ABCD2345');
  PERFORM pg_temp.igual('demo con código', v_estado, 'enviar');
  PERFORM pg_temp.igual('antes de abrirla no se vuelve', public.demo_volver('eva@prueba.invalid', 'ABCD2345', 'ip10'), 'no_coincide');
  PERFORM public.demo_abrir(pg_temp.huella('e1'));
  v_estado := public.demo_solicitar('eva@prueba.invalid', 'Persona Ficticia', 'Empresa Ficticia', '', 'ip9', pg_temp.huella('e2'), 'ZZZZ9999');
  PERFORM pg_temp.igual('con solo el correo no entrega otro enlace', v_estado, 'con_codigo');
  PERFORM pg_temp.igual('el enlace nuevo no sirve', (SELECT estado FROM public.demo_abrir(pg_temp.huella('e2'))), 'no_valido');
  PERFORM pg_temp.igual('el original sí', (SELECT estado FROM public.demo_abrir(pg_temp.huella('e1'))), 'ok');
  PERFORM pg_temp.igual('no cambia el código', public.demo_volver('eva@prueba.invalid', 'ZZZZ9999', 'ip11'), 'no_coincide');
  PERFORM pg_temp.igual('vuelve con el suyo', public.demo_volver(' Eva@prueba.invalid', 'ABCD2345', 'ip11'), 'ok');
  PERFORM pg_temp.igual('demo sin código: no se vuelve con nada', public.demo_volver('ana@prueba.invalid', 'ABCD2345', 'ip11'), 'no_coincide');
  FOR i IN 1..3 LOOP PERFORM public.demo_volver('eva@prueba.invalid', 'MAL22222', 'ip11'); END LOOP;
  PERFORM pg_temp.igual('cinco errores bloquean la conexión', public.demo_volver('eva@prueba.invalid', 'ABCD2345', 'ip11'), 'limite_ip');
  PERFORM public.demo_borrar((SELECT id_solicitud FROM public.demo_solicitud WHERE correo = 'eva@prueba.invalid'));
END $$;

-- 3. Como usuario de Ana: qué ve y qué puede cambiar
SELECT pg_temp.entrar('ana@prueba.invalid');
CREATE TEMP TABLE ajena AS SELECT id_demo_empresa AS id FROM public.demo_solicitud WHERE correo = 'beto@prueba.invalid';
CREATE TEMP TABLE hallazgo (tabla TEXT, que TEXT, filas BIGINT);
SELECT public.demo_reunir_filas((SELECT id FROM ajena));
CREATE TEMP TABLE filas_beto AS SELECT * FROM demo_fila;
SELECT public.demo_reunir_filas((SELECT id_demo_empresa FROM public.demo_solicitud WHERE correo = 'ana@prueba.invalid'));
CREATE TEMP TABLE filas_ana AS SELECT * FROM demo_fila;
GRANT SELECT ON ajena, filas_beto, filas_ana TO authenticated;
CREATE TEMP TABLE propias (tabla TEXT);
GRANT INSERT ON hallazgo, propias TO authenticated;

SET LOCAL ROLE authenticated;
DO $$
DECLARE t RECORD; n BIGINT; c TEXT;
BEGIN
  FOR t IN SELECT tablename, ('public.' || QUOTE_IDENT(tablename))::REGCLASS::OID AS id
             FROM pg_tables WHERE schemaname = 'public' LOOP
    BEGIN
      EXECUTE FORMAT('SELECT COUNT(*) FROM public.%I WHERE ctid IN (SELECT fila FROM filas_beto WHERE tabla = %s)', t.tablename, t.id) INTO n;
      IF n > 0 THEN INSERT INTO hallazgo VALUES (t.tablename, 've filas de otra demo', n); END IF;
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    -- Un UPDATE que no cambia nada dice si la fila es modificable. Se deshace enseguida.
    SELECT attname INTO c FROM pg_attribute
     WHERE attrelid = t.id AND attnum > 0 AND NOT attisdropped AND attidentity = '' AND attgenerated = '' ORDER BY attnum LIMIT 1;
    n := 0;
    BEGIN
      EXECUTE FORMAT('UPDATE public.%1$I SET %2$I = %2$I WHERE ctid NOT IN (SELECT fila FROM filas_ana WHERE tabla = %3$s)', t.tablename, c, t.id);
      GET DIAGNOSTICS n = ROW_COUNT;
      RAISE EXCEPTION 'deshacer' USING ERRCODE = 'ZZ001';
    EXCEPTION WHEN SQLSTATE 'ZZ001' THEN NULL; WHEN OTHERS THEN n := 0;
    END;
    IF n > 0 THEN INSERT INTO hallazgo VALUES (t.tablename, 'cambia filas comunes o ajenas', n); END IF;
    -- Lo mismo sobre lo propio: comprueba que la sonda sí detecta una fila modificable.
    n := 0;
    BEGIN
      EXECUTE FORMAT('UPDATE public.%1$I SET %2$I = %2$I WHERE ctid IN (SELECT fila FROM filas_ana WHERE tabla = %3$s)', t.tablename, c, t.id);
      GET DIAGNOSTICS n = ROW_COUNT;
      RAISE EXCEPTION 'deshacer' USING ERRCODE = 'ZZ001';
    EXCEPTION WHEN SQLSTATE 'ZZ001' THEN NULL; WHEN OTHERS THEN n := 0;
    END;
    IF n > 0 THEN INSERT INTO propias VALUES (t.tablename); END IF;
  END LOOP;
END $$;
RESET ROLE;
DO $$
BEGIN
  PERFORM pg_temp.igual('aislamiento: lo que ve o cambia fuera de su demo',
    (SELECT STRING_AGG(tabla || ' ' || que || ' (' || filas || ')', '; ') FROM hallazgo), NULL);
  PERFORM pg_temp.igual('la sonda detecta lo que sí puede cambiar',
    (SELECT STRING_AGG(tabla, ', ' ORDER BY tabla) FROM propias WHERE tabla IN ('contrato', 'persona', 'remuneracion')),
    'contrato, persona, remuneracion');
END $$;

SET LOCAL ROLE authenticated;
DO $$
DECLARE v_error TEXT;
BEGIN
  PERFORM pg_temp.igual('tiene confirmados todos los meses oficiales, y ve solo los suyos',
    (SELECT COUNT(*)::TEXT FROM public.parametros_empresa_mes),
    (SELECT COUNT(*)::TEXT FROM public.parametros_generales));
  PERFORM pg_temp.igual('ve sus 12 trabajadores', (SELECT COUNT(*)::TEXT FROM public.persona), '12');
  INSERT INTO public.persona (rut, dv, nombres, apellido_paterno, fecha_nacimiento, id_empresa_registro)
  SELECT p.n::TEXT, '0', 'Nueva', 'Persona', '1990-01-01', public.current_user_empresa_id() FROM GENERATE_SERIES(20000001, 20000018) p (n);
  BEGIN
    INSERT INTO public.persona (rut, dv, nombres, apellido_paterno, fecha_nacimiento, id_empresa_registro)
    VALUES ('20000099', '0', 'Una', 'Más', '1990-01-01', public.current_user_empresa_id());
  EXCEPTION WHEN raise_exception THEN GET STACKED DIAGNOSTICS v_error = PG_EXCEPTION_HINT;
  END;
  PERFORM pg_temp.igual('límite de trabajadores', v_error, 'DEMO_LIMITE_TRABAJADORES');
  BEGIN
    v_error := 'permitido';
    PERFORM public.demo_borrar_vencidas();
  EXCEPTION WHEN insufficient_privilege THEN v_error := 'negado';
  END;
  PERFORM pg_temp.igual('el usuario no ejecuta funciones de la demo', v_error, 'negado');
  BEGIN
    v_error := 'permitido';
    PERFORM 1 FROM public.demo_solicitud;
  EXCEPTION WHEN insufficient_privilege THEN v_error := 'negado';
  END;
  PERFORM pg_temp.igual('el usuario no lee las solicitudes', v_error, 'negado');
END $$;
RESET ROLE;

SELECT pg_temp.entrar('beto@prueba.invalid');
SET LOCAL ROLE authenticated;
DO $$
BEGIN
  INSERT INTO public.persona (rut, dv, nombres, apellido_paterno, fecha_nacimiento, id_empresa_registro)
  VALUES ('20000199', '0', 'Otra', 'Persona', '1990-01-01', public.current_user_empresa_id());
  PERFORM public.empresa_uso_guardar('{"honorarios": false}');
  PERFORM pg_temp.igual('Beto dice qué usa su empresa', (SELECT respuestas::TEXT FROM public.empresa_uso), '{"honorarios": false}');
  PERFORM pg_temp.igual('Beto ve solo sus trabajadores', (SELECT COUNT(*)::TEXT FROM public.persona), '13');
END $$;
RESET ROLE;

-- 4. Cálculos, vencimiento y borrado
SELECT SET_CONFIG('request.jwt.claims', '', TRUE);
DO $$
DECLARE v_error TEXT; v_ana INTEGER := (SELECT id_demo_empresa FROM public.demo_solicitud WHERE correo = 'ana@prueba.invalid');
        v_liq INTEGER;
BEGIN
  INSERT INTO public.nomina_calculo_periodo (periodo, id_empresa, version_motor, activo)
  SELECT '2026-01', v_ana, 'prueba', FALSE FROM GENERATE_SERIES(1, 50);
  BEGIN
    INSERT INTO public.nomina_calculo_periodo (periodo, id_empresa, version_motor, activo) VALUES ('2026-01', v_ana, 'prueba', FALSE);
  EXCEPTION WHEN raise_exception THEN GET STACKED DIAGNOSTICS v_error = PG_EXCEPTION_HINT;
  END;
  PERFORM pg_temp.igual('límite de cálculos', v_error, 'DEMO_LIMITE_CALCULOS');

  PERFORM pg_temp.igual('nada vencido, nada se borra', public.demo_borrar_vencidas()::TEXT, '0');
  UPDATE public.demo_solicitud SET vence_en = NOW() WHERE correo = 'ana@prueba.invalid';
  PERFORM pg_temp.igual('vencida no vuelve a abrir', (SELECT estado FROM public.demo_abrir(pg_temp.huella('a3'))), 'vencida');
  PERFORM pg_temp.igual('borra solo la vencida', public.demo_borrar_vencidas()::TEXT, '1');
  PERFORM pg_temp.igual('la de Beto sigue entera', (SELECT COUNT(*)::TEXT FROM public.persona WHERE id_empresa_registro =
    (SELECT id_demo_empresa FROM public.demo_solicitud WHERE correo = 'beto@prueba.invalid')), '13');
  PERFORM pg_temp.igual('las reglas quedan activas', CURRENT_SETTING('session_replication_role'), 'origin');
  PERFORM pg_temp.igual('una segunda demo con el mismo correo', pg_temp.pedir('ana@prueba.invalid', 'ip3', 'a9'), 'sin_envio');
  PERFORM public.demo_borrar(id_solicitud, 'cortada') FROM public.demo_solicitud WHERE correo = 'beto@prueba.invalid';
  PERFORM pg_temp.igual('no quedan usuarios', (SELECT COUNT(*)::TEXT FROM auth.users WHERE email LIKE '%@prueba.invalid'), '0');
END $$;

SELECT pg_temp.contar('despues');
DO $$
BEGIN
  PERFORM pg_temp.igual('la base queda como antes', (SELECT STRING_AGG(a.tabla || ' ' || a.filas || '→' || d.filas, ', ')
    FROM conteo a JOIN conteo d USING (tabla) WHERE a.momento = 'antes' AND d.momento = 'despues' AND a.filas <> d.filas), NULL);
END $$;

ROLLBACK;
