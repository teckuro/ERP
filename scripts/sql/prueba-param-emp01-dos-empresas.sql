-- PARAM-EMP01: los datos del mes de una empresa no se ven ni se cambian desde otra.
-- Uso (solo staging): npm run db:dev -- scripts/sql/prueba-param-emp01-dos-empresas.sql
-- Todo es ficticio y la transacción termina en ROLLBACK. Falla con un error si algo no se cumple.

BEGIN;
SET LOCAL search_path = public;

INSERT INTO empresa
SELECT (jsonb_populate_record(NULL::empresa, to_jsonb(e) || jsonb_build_object('id_empresa', 999990 + n, 'rut', '9999999' || n, 'dv', '9',
        'razon_social', 'Empresa ficticia ' || n))).*
  FROM (SELECT * FROM empresa ORDER BY id_empresa LIMIT 1) e, generate_series(1, 2) n;
INSERT INTO perfil_acceso
SELECT (jsonb_populate_record(NULL::perfil_acceso, to_jsonb(p) || jsonb_build_object('id_perfil', 999990 + n, 'id_empresa', 999990 + LEAST(n, 2),
        'nombre', 'Ficticio ' || n, 'activo', TRUE,
        'rol_base', CASE n WHEN 3 THEN 'consulta_remuneraciones' ELSE 'admin_remuneraciones' END, 'permisos', '{}'::JSONB))).*
  FROM (SELECT * FROM perfil_acceso ORDER BY id_perfil LIMIT 1) p, generate_series(1, 3) n;
INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data)
SELECT ('00000000-0000-0000-0000-00000099999' || n)::UUID, 'authenticated', 'authenticated',
       'param' || n || '@erp-staging.test',
       jsonb_build_object('id_empresa', 999990 + LEAST(n, 2), 'id_perfil', 999990 + n,
                          'role', CASE n WHEN 3 THEN 'consulta_remuneraciones' ELSE 'admin_remuneraciones' END), '{}'
  FROM generate_series(1, 3) n;

-- 1 y 2: administran cada empresa. 3: solo consulta, en la segunda.
CREATE FUNCTION pg_temp.entrar(n INTEGER) RETURNS VOID LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims', jsonb_build_object('role', 'authenticated', 'sub', u.id,
         'app_metadata', u.raw_app_meta_data)::TEXT, TRUE)
    FROM auth.users u WHERE u.email = 'param' || n || '@erp-staging.test' $$;
CREATE FUNCTION pg_temp.igual(que TEXT, real_ TEXT, esperado TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  IF real_ IS DISTINCT FROM esperado THEN RAISE EXCEPTION 'Falla: %: se esperaba % y fue %', que, esperado, real_; END IF;
END $$;

GRANT EXECUTE ON FUNCTION pg_temp.igual(TEXT, TEXT, TEXT) TO authenticated;

SELECT pg_temp.entrar(1);
SET LOCAL ROLE authenticated;
DO $$
BEGIN
  PERFORM pg_temp.igual('la primera puede editar Parámetros', sec_permiso_modulo_escritura_ok('parametros')::TEXT, 'true');
  PERFORM pg_temp.igual('parte en blanco', (SELECT COUNT(*)::TEXT FROM parametros_empresa_mes), '0');
  INSERT INTO parametros_empresa_mes (periodo, gratificacion) VALUES ('2026-11', FALSE);
  PERFORM pg_temp.igual('la empresa sale del token', (SELECT id_empresa::TEXT FROM parametros_empresa_mes), '999991');
END $$;
RESET ROLE;

SELECT pg_temp.entrar(2);
SET LOCAL ROLE authenticated;
DO $$
DECLARE n INTEGER;
BEGIN
  PERFORM pg_temp.igual('la segunda no ve el mes de la primera', (SELECT COUNT(*)::TEXT FROM parametros_empresa_mes), '0');
  -- Confirmar el mismo mes no pisa el de la otra: así guarda la app.
  INSERT INTO parametros_empresa_mes (periodo, gratificacion) VALUES ('2026-11', TRUE)
    ON CONFLICT (id_empresa, periodo) DO UPDATE SET gratificacion = EXCLUDED.gratificacion;
  INSERT INTO parametros_empresa_mes (periodo, gratificacion, observacion_reconciliacion) VALUES ('2026-11', TRUE, 'x')
    ON CONFLICT (id_empresa, periodo) DO UPDATE SET observacion_reconciliacion = EXCLUDED.observacion_reconciliacion;
  PERFORM pg_temp.igual('guardar otra vez no duplica', (SELECT COUNT(*)::TEXT FROM parametros_empresa_mes), '1');
  UPDATE parametros_empresa_mes SET gratificacion = TRUE WHERE id_empresa = 999991;
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM pg_temp.igual('no cambia la fila ajena', n::TEXT, '0');
  DELETE FROM parametros_empresa_mes WHERE id_empresa = 999991;
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM pg_temp.igual('no borra la fila ajena', n::TEXT, '0');
  BEGIN
    INSERT INTO parametros_empresa_mes (id_empresa, periodo) VALUES (999991, '2026-10');
    RAISE EXCEPTION 'Falla: escribió en otra empresa';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;
RESET ROLE;

SELECT pg_temp.entrar(3);
SET LOCAL ROLE authenticated;
DO $$
DECLARE n INTEGER;
BEGIN
  PERFORM pg_temp.igual('consulta lee su empresa', (SELECT STRING_AGG(id_empresa::TEXT, ',') FROM parametros_empresa_mes), '999992');
  UPDATE parametros_empresa_mes SET gratificacion = FALSE;
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM pg_temp.igual('consulta no cambia nada', n::TEXT, '0');
  BEGIN
    INSERT INTO parametros_empresa_mes (periodo) VALUES ('2026-10');
    RAISE EXCEPTION 'Falla: el perfil de consulta escribió';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;
RESET ROLE;

DO $$
BEGIN
  PERFORM pg_temp.igual('la primera conserva lo suyo',
    (SELECT gratificacion::TEXT FROM parametros_empresa_mes WHERE id_empresa = 999991 AND periodo = '2026-11'), 'false');
  PERFORM pg_temp.igual('el historial queda en cada empresa',
    (SELECT STRING_AGG(DISTINCT id_empresa::TEXT, ',' ORDER BY id_empresa::TEXT) FROM historial_cambio
      WHERE tabla = 'parametros_empresa_mes' AND id_empresa > 999990), '999991,999992');
  PERFORM pg_temp.igual('y ninguno queda para todas',
    (SELECT COUNT(*)::TEXT FROM historial_cambio WHERE tabla = 'parametros_empresa_mes' AND id_empresa IS NULL), '0');
  PERFORM pg_temp.igual('sin sesión no hay acceso',
    has_table_privilege('anon', 'public.parametros_empresa_mes', 'SELECT, INSERT, UPDATE, DELETE')::TEXT, 'false');
END $$;

SELECT 'PARAM-EMP01: todas las comprobaciones pasaron' AS resultado;
ROLLBACK;
