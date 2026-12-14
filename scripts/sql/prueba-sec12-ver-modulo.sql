-- SEC-12: prueba de lectura por módulo. Uso: npm run db:dev -- scripts/sql/prueba-sec12-ver-modulo.sql
-- Simula perfiles en una transacción que siempre se revierte. Falla con el detalle del caso.
\set ON_ERROR_STOP on
BEGIN;

CREATE FUNCTION pg_temp.solo(p_modulo TEXT) RETURNS JSONB LANGUAGE sql AS $$
  SELECT JSONB_OBJECT_AGG(m, JSONB_BUILD_OBJECT('ver', m = p_modulo, 'editar', FALSE))
  FROM UNNEST(ARRAY['parametros', 'movimientos', 'nominas', 'liquidaciones', 'empleados',
                    'licencias', 'conceptos', 'empresas', 'reportes', 'asistente']) m;
$$;

DO $$
DECLARE
  v_usuario UUID;
  v_perfil INTEGER;
  v_empresa INTEGER;
  v_ajena INTEGER;
  v_visibles INTEGER;
  c RECORD;
BEGIN
  SELECT u.id, (u.raw_app_meta_data ->> 'id_perfil')::INTEGER, (u.raw_app_meta_data ->> 'id_empresa')::INTEGER
  INTO STRICT v_usuario, v_perfil, v_empresa
  FROM auth.users u
  WHERE u.email = 'consulta@erp-staging.test';

  PERFORM SET_CONFIG('request.jwt.claims', JSONB_BUILD_OBJECT(
    'sub', v_usuario, 'role', 'authenticated',
    'app_metadata', JSONB_BUILD_OBJECT('id_empresa', v_empresa)
  )::TEXT, TRUE);

  FOR c IN
    SELECT * FROM (VALUES
      ('nominas', 'persona', TRUE), ('nominas', 'remuneracion', TRUE),
      ('nominas', 'nomina_calculo_trabajador', TRUE), ('nominas', 'cuenta_bancaria', FALSE),
      ('nominas', 'empleado_historial', FALSE), ('nominas', 'nomina_liquidacion_emision', FALSE),
      ('empleados', 'cuenta_bancaria', TRUE), ('empleados', 'nomina_periodo', FALSE),
      ('licencias', 'persona', TRUE), ('licencias', 'remuneracion', FALSE),
      ('movimientos', 'nomina_periodo', TRUE), ('movimientos', 'nomina_calculo_trabajador', FALSE),
      ('liquidaciones', 'nomina_liquidacion_trabajador', TRUE), ('liquidaciones', 'cuenta_bancaria', FALSE),
      ('reportes', 'persona', FALSE), ('reportes', 'nomina_liquidacion_trabajador', FALSE),
      ('reportes', 'perfil_acceso', FALSE)
    ) AS t (modulo, tabla, debe_ver)
  LOOP
    UPDATE public.perfil_acceso
    SET rol_base = 'consulta_remuneraciones', permisos = pg_temp.solo(c.modulo)
    WHERE id_perfil = v_perfil;

    SET LOCAL ROLE authenticated;
    EXECUTE FORMAT('SELECT COUNT(*) FROM public.%I', c.tabla) INTO v_visibles;
    RESET ROLE;

    IF (v_visibles > 0) <> c.debe_ver THEN
      RAISE EXCEPTION 'Con solo «Ver %», la tabla % entregó % filas', c.modulo, c.tabla, v_visibles;
    END IF;
  END LOOP;

  -- Un trabajador cuyo único contrato es de otra empresa no se ve.
  SELECT ct.id_persona INTO STRICT v_ajena
  FROM public.contrato ct GROUP BY 1 HAVING COUNT(*) = 1 ORDER BY 1 LIMIT 1;
  INSERT INTO public.empresa
  SELECT (JSONB_POPULATE_RECORD(e, TO_JSONB(e) || '{"id_empresa": 9999, "rut": 11111111, "dv": "1"}'::JSONB)).*
  FROM public.empresa e WHERE e.id_empresa = v_empresa;
  UPDATE public.contrato SET id_empresa = 9999 WHERE id_persona = v_ajena;
  UPDATE public.perfil_acceso SET permisos = '{}' WHERE id_perfil = v_perfil;

  SET LOCAL ROLE authenticated;
  SELECT COUNT(*) INTO v_visibles FROM public.persona WHERE id_persona = v_ajena;
  RESET ROLE;
  IF v_visibles > 0 THEN
    RAISE EXCEPTION 'Se ve un trabajador de otra empresa';
  END IF;

  RAISE NOTICE 'SEC-12 OK: lectura por módulo y por empresa';
END;
$$;

ROLLBACK;
