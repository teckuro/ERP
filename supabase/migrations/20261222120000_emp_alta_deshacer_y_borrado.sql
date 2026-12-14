-- =============================================================================
-- EMP-ALTA-01 (backlog K-G) — Un alta que falla se deshace; un trabajador no se borra
-- Fecha: 2026-12-22
--
-- Problema (verificado en staging):
--   - Si el alta de un empleado fallaba a medias, la app borraba el contrato y la persona, pero
--     el trigger del historial anotaba el borrado apuntando a la fila ya eliminada y la FK lo
--     rechazaba. Quedaba una ficha incompleta.
--   - Ese error era, por accidente, lo único que impedía borrar a un trabajador activo con su
--     contrato y su historial. Corregir solo el trigger habría abierto ese borrado.
--
-- Cambio:
--   - El historial no referencia filas eliminadas: sin contrato, guarda el id en id_registro y
--     datos_antes; sin persona, no anota nada (su historial se elimina con ella).
--   - Desde la app solo se borra a quien nunca se activó, y sus contratos. A los demás se los
--     desactiva. service_role no cambia.
--   - El historial solo lo escribe el trigger. Cualquier usuario con permiso de Empleados podía
--     modificarlo o borrarlo.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '10s';
SET LOCAL search_path = public;
SELECT pg_advisory_xact_lock(hashtext('EMP-ALTA-01'));

-- -----------------------------------------------------------------------------
-- 1. Historial: al borrar, no apuntar a filas que ya no existen
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.empleado_historial_registrar_cambio()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    old_data JSONB := CASE WHEN TG_OP IN ('UPDATE', 'DELETE') THEN to_jsonb(OLD) ELSE NULL END;
    new_data JSONB := CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN to_jsonb(NEW) ELSE NULL END;
    row_data JSONB := COALESCE(new_data, old_data);
    changed_fields TEXT[] := ARRAY[]::TEXT[];
    resolved_persona_id INTEGER;
    resolved_contrato_id INTEGER;
    resolved_record_id INTEGER;
    resolved_seccion TEXT;
    resolved_usuario TEXT;
BEGIN
    IF TG_OP = 'UPDATE' THEN
        changed_fields := public.empleado_historial_changed_fields(old_data, new_data);

        IF cardinality(changed_fields) = 0 THEN
            RETURN NEW;
        END IF;
    ELSIF TG_OP = 'INSERT' THEN
        changed_fields := public.empleado_historial_changed_fields('{}'::JSONB, new_data);
    ELSE
        changed_fields := public.empleado_historial_changed_fields(old_data, '{}'::JSONB);
    END IF;

    resolved_contrato_id := NULLIF(row_data ->> 'id_contrato', '')::INTEGER;
    resolved_persona_id := NULLIF(row_data ->> 'id_persona', '')::INTEGER;

    IF resolved_persona_id IS NULL AND resolved_contrato_id IS NOT NULL THEN
        SELECT c.id_persona
        INTO resolved_persona_id
        FROM public.contrato c
        WHERE c.id_contrato = resolved_contrato_id
        LIMIT 1;
    END IF;

    IF TG_OP = 'DELETE' THEN
        IF NOT EXISTS (SELECT 1 FROM public.persona p WHERE p.id_persona = resolved_persona_id) THEN
            RETURN OLD;
        END IF;
        IF NOT EXISTS (SELECT 1 FROM public.contrato c WHERE c.id_contrato = resolved_contrato_id) THEN
            resolved_contrato_id := NULL;
        END IF;
    END IF;

    IF resolved_persona_id IS NULL THEN
        RETURN NEW;
    END IF;

    resolved_record_id := public.empleado_historial_tabla_pk(TG_TABLE_NAME, row_data);
    resolved_seccion := public.empleado_historial_tabla_seccion(TG_TABLE_NAME);
    resolved_usuario := COALESCE(
        NULLIF(current_setting('request.jwt.claim.email', TRUE), ''),
        NULLIF(current_setting('request.jwt.claim.sub', TRUE), ''),
        current_user
    );

    INSERT INTO public.empleado_historial (
        id_persona,
        id_contrato,
        seccion,
        evento,
        tabla_origen,
        id_registro,
        operacion,
        campos_modificados,
        datos_antes,
        datos_despues,
        usuario
    )
    VALUES (
        resolved_persona_id,
        resolved_contrato_id,
        resolved_seccion,
        CASE TG_OP
            WHEN 'INSERT' THEN 'Registro creado'
            WHEN 'UPDATE' THEN 'Registro actualizado'
            WHEN 'DELETE' THEN 'Registro eliminado'
        END,
        TG_TABLE_NAME,
        resolved_record_id,
        TG_OP,
        changed_fields,
        old_data,
        new_data,
        resolved_usuario
    );

    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;

    RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- 2. Solo se borra a quien nunca se activó
--    Se mira también el historial: volver el estado a BORRADOR no habilita el borrado.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.sec_persona_nunca_activada(p_id_persona INTEGER)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.persona p
         WHERE p.id_persona = p_id_persona
           AND p.estado::TEXT IN ('BORRADOR', 'EN_PROCESO')
           AND p.fecha_activacion IS NULL
    )
    AND NOT EXISTS (
        SELECT 1 FROM public.empleado_historial h
         WHERE h.id_persona = p_id_persona
           AND h.tabla_origen = 'persona'
           AND (h.datos_antes ->> 'estado' = 'ACTIVO'
                OR h.datos_despues ->> 'estado' = 'ACTIVO'
                OR h.datos_antes ->> 'fecha_activacion' IS NOT NULL
                OR h.datos_despues ->> 'fecha_activacion' IS NOT NULL)
    );
$$;

REVOKE ALL ON FUNCTION public.sec_persona_nunca_activada(INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sec_persona_nunca_activada(INTEGER) TO authenticated, service_role;

ALTER POLICY persona_delete_modulo ON public.persona
    USING (
        public.sec_persona_empresa_ok(id_persona, id_empresa_registro)
        AND (SELECT public.sec_permiso_modulo_escritura_ok('empleados'))
        AND public.sec_persona_nunca_activada(id_persona)
    );

ALTER POLICY contrato_delete_modulo ON public.contrato
    USING (
        id_empresa = (SELECT public.current_user_empresa_id())
        AND (SELECT public.sec_permiso_modulo_escritura_ok('empleados'))
        AND public.sec_persona_nunca_activada(id_persona)
    );

-- -----------------------------------------------------------------------------
-- 3. El historial es de solo lectura para la app (el trigger es SECURITY DEFINER)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS empleado_historial_insert_modulo ON public.empleado_historial;
DROP POLICY IF EXISTS empleado_historial_update_modulo ON public.empleado_historial;
DROP POLICY IF EXISTS empleado_historial_delete_modulo ON public.empleado_historial;
REVOKE INSERT, UPDATE, DELETE ON public.empleado_historial FROM authenticated;

-- -----------------------------------------------------------------------------
-- 4. Smoke
-- -----------------------------------------------------------------------------
DO $$
BEGIN
    IF (SELECT COUNT(*) FROM pg_policies
         WHERE schemaname = 'public'
           AND policyname IN ('persona_delete_modulo', 'contrato_delete_modulo')
           AND qual LIKE '%sec_persona_nunca_activada%') <> 2 THEN
        RAISE EXCEPTION 'EMP-ALTA-01 smoke: el borrado no quedó limitado';
    END IF;
    IF has_table_privilege('authenticated', 'public.empleado_historial', 'INSERT, UPDATE, DELETE') THEN
        RAISE EXCEPTION 'EMP-ALTA-01 smoke: la app aún puede escribir el historial';
    END IF;
    IF has_function_privilege('anon', 'public.sec_persona_nunca_activada(integer)', 'EXECUTE') THEN
        RAISE EXCEPTION 'EMP-ALTA-01 smoke: anon puede ejecutar sec_persona_nunca_activada';
    END IF;
END;
$$;

COMMIT;
