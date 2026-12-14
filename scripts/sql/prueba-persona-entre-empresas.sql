-- SEC-14: una empresa no ve ni se apropia de personas de otra.
-- Uso (solo staging): npm run db:dev -- scripts/sql/prueba-persona-entre-empresas.sql
-- Crea una empresa, un perfil y una cuenta ficticios dentro de una transacción que termina en
-- ROLLBACK: no deja datos. Falla con un error si alguna comprobación no se cumple.

BEGIN;
SET LOCAL search_path = public;

CREATE TEMP TABLE caso AS
SELECT (SELECT c.id_persona FROM contrato c ORDER BY c.id_contrato LIMIT 1) AS con_contrato,
       NULL::INTEGER AS sin_contrato;

INSERT INTO persona (rut, dv, nombres, apellido_paterno, fecha_nacimiento, id_empresa_registro)
SELECT '99999998', 'K', 'Ficticia', 'Prueba', '2000-01-01', MIN(id_empresa) FROM empresa;
UPDATE caso SET sin_contrato = (SELECT id_persona FROM persona WHERE rut = '99999998');
GRANT SELECT ON caso TO authenticated;

INSERT INTO empresa
SELECT (jsonb_populate_record(e, '{"id_empresa":999999,"rut":"99999999","dv":"9","razon_social":"Empresa ficticia"}'::JSONB)).*
  FROM empresa e ORDER BY e.id_empresa LIMIT 1;
INSERT INTO perfil_acceso
SELECT (jsonb_populate_record(p, '{"id_perfil":999999,"id_empresa":999999,"activo":true,"rol_base":"admin_remuneraciones","permisos":{}}'::JSONB)).*
  FROM perfil_acceso p ORDER BY p.id_perfil LIMIT 1;
INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data)
VALUES ('00000000-0000-0000-0000-000000999999', 'authenticated', 'authenticated', 'sec14@erp-staging.test',
        '{"id_empresa":999999,"id_perfil":999999,"role":"admin_remuneraciones"}', '{}');

SELECT set_config('request.jwt.claims',
    '{"role":"authenticated","sub":"00000000-0000-0000-0000-000000999999","app_metadata":{"id_empresa":999999,"id_perfil":999999,"role":"admin_remuneraciones"}}',
    TRUE) IS NOT NULL AS sesion_simulada;
SET LOCAL ROLE authenticated;

DO $$
DECLARE
    v_persona INTEGER;
    v_propia INTEGER;
BEGIN
    -- Control: sin permisos, todo lo demás pasaría por la razón equivocada.
    IF NOT sec_permiso_modulo_escritura_ok('empleados') THEN
        RAISE EXCEPTION 'Prueba inválida: la cuenta simulada no puede editar Empleados';
    END IF;

    FOR v_persona IN SELECT UNNEST(ARRAY[con_contrato, sin_contrato]) FROM caso LOOP
        IF EXISTS (SELECT 1 FROM persona WHERE id_persona = v_persona) THEN
            RAISE EXCEPTION 'Falla: otra empresa ve a la persona %', v_persona;
        END IF;
        BEGIN
            INSERT INTO contrato (id_persona, id_empresa, fecha_inicio) VALUES (v_persona, 999999, CURRENT_DATE);
            RAISE EXCEPTION 'Falla: otra empresa creó un contrato sobre la persona %', v_persona;
        EXCEPTION WHEN insufficient_privilege THEN
            NULL;
        END;
    END LOOP;

    -- El alta normal sigue funcionando y la empresa sale del token, no del cliente.
    INSERT INTO persona (rut, dv, nombres, apellido_paterno, fecha_nacimiento, id_empresa_registro)
    VALUES ('99999997', '1', 'Ficticia', 'Propia', '2000-01-01', 1)
    RETURNING id_persona INTO v_propia;
    IF (SELECT id_empresa_registro FROM persona WHERE id_persona = v_propia) IS DISTINCT FROM 999999 THEN
        RAISE EXCEPTION 'Falla: id_empresa_registro se tomó del cliente';
    END IF;
    INSERT INTO contrato (id_persona, id_empresa, fecha_inicio) VALUES (v_propia, 999999, CURRENT_DATE);

    RAISE NOTICE 'SEC-14: todas las comprobaciones pasaron';
END;
$$;

ROLLBACK;
