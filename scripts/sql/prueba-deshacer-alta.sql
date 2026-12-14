-- EMP-ALTA-01: el alta fallida se deshace y un trabajador que estuvo activo no se borra.
-- Uso (solo staging): npm run db:dev -- scripts/sql/prueba-deshacer-alta.sql
-- Usa la cuenta admin@erp-staging.test con datos ficticios y termina en ROLLBACK.

BEGIN;
SET LOCAL search_path = public;

SELECT set_config('request.jwt.claims',
    json_build_object('role', 'authenticated', 'sub', id, 'app_metadata', raw_app_meta_data)::TEXT,
    TRUE) IS NOT NULL AS sesion_simulada
  FROM auth.users WHERE email = 'admin@erp-staging.test';
SET LOCAL ROLE authenticated;

DO $$
DECLARE
    v_persona INTEGER;
    v_contrato INTEGER;
    v_otra INTEGER;
    n INTEGER;
BEGIN
    IF NOT sec_permiso_modulo_escritura_ok('empleados') THEN
        RAISE EXCEPTION 'Prueba inválida: la cuenta no puede editar Empleados';
    END IF;

    -- 1. Alta a medias: persona, contrato, remuneración y cuenta bancaria.
    INSERT INTO persona (rut, dv, nombres, apellido_paterno, fecha_nacimiento, estado)
    VALUES ('99999998', 'K', 'Ficticia', 'Prueba', '2000-01-01', 'EN_PROCESO') RETURNING id_persona INTO v_persona;
    INSERT INTO contrato (id_persona, id_empresa, fecha_inicio)
    VALUES (v_persona, current_user_empresa_id(), CURRENT_DATE) RETURNING id_contrato INTO v_contrato;
    INSERT INTO remuneracion (id_contrato, sueldo_base, vigencia_inicio) VALUES (v_contrato, 500000, CURRENT_DATE);
    INSERT INTO cuenta_bancaria (id_persona, id_banco, id_tipo_cuenta_bancaria, numero_cuenta)
    SELECT v_persona, b.id_banco, t.id_tipo_cuenta_bancaria, '999000111'
      FROM banco b CROSS JOIN tipo_cuenta_bancaria t LIMIT 1;

    DELETE FROM contrato WHERE id_contrato = v_contrato;
    GET DIAGNOSTICS n = ROW_COUNT;
    IF n <> 1 THEN RAISE EXCEPTION 'Falla: el contrato del alta fallida no se borró'; END IF;
    IF NOT EXISTS (SELECT 1 FROM empleado_historial WHERE id_persona = v_persona
                    AND tabla_origen = 'contrato' AND operacion = 'DELETE' AND id_registro = v_contrato) THEN
        RAISE EXCEPTION 'Falla: el borrado del contrato no quedó en el historial';
    END IF;
    DELETE FROM persona WHERE id_persona = v_persona;
    GET DIAGNOSTICS n = ROW_COUNT;
    IF n <> 1 THEN RAISE EXCEPTION 'Falla: la persona del alta fallida no se borró'; END IF;

    -- 2. Quien estuvo activo no se borra, aunque se devuelva el estado a BORRADOR.
    INSERT INTO persona (rut, dv, nombres, apellido_paterno, fecha_nacimiento, estado, fecha_activacion)
    VALUES ('99999997', '1', 'Ficticia', 'Activa', '2000-01-01', 'ACTIVO', NOW()) RETURNING id_persona INTO v_otra;
    INSERT INTO contrato (id_persona, id_empresa, fecha_inicio)
    VALUES (v_otra, current_user_empresa_id(), CURRENT_DATE);
    UPDATE persona SET estado = 'BORRADOR', fecha_activacion = NULL WHERE id_persona = v_otra;

    -- El rastro de que estuvo activo no se puede borrar desde la app.
    BEGIN
        DELETE FROM empleado_historial WHERE id_persona = v_otra;
        RAISE EXCEPTION 'Falla: se pudo borrar el historial';
    EXCEPTION WHEN insufficient_privilege THEN
        NULL;
    END;

    DELETE FROM contrato WHERE id_persona = v_otra;
    GET DIAGNOSTICS n = ROW_COUNT;
    IF n <> 0 THEN RAISE EXCEPTION 'Falla: se borró el contrato de un trabajador que estuvo activo'; END IF;
    DELETE FROM persona WHERE id_persona = v_otra;
    GET DIAGNOSTICS n = ROW_COUNT;
    IF n <> 0 THEN RAISE EXCEPTION 'Falla: se borró a un trabajador que estuvo activo'; END IF;

    RAISE NOTICE 'EMP-ALTA-01: todas las comprobaciones pasaron';
END;
$$;

ROLLBACK;
