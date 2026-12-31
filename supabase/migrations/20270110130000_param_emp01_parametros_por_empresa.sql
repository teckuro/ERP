-- =============================================================================
-- PARAM-EMP01: los datos del mes que confirma la empresa, separados por empresa.
--
-- `parametros_generales_cliente` tiene una fila por mes para toda la base: la caja de
-- compensación, la gratificación y la confirmación del mes de una empresa regían para las demás.
-- `parametros_empresa_mes` tiene una por empresa y mes, y cada empresa ve y cambia solo la suya.
--
-- Parte vacía a propósito (decisión de la dueña, 31-12-2026): cada empresa confirma sus meses.
-- La tabla anterior queda igual y sin uso, como respaldo. No modifica datos y se puede repetir.
-- Los valores oficiales (`parametros_generales`) siguen siendo comunes.
-- =============================================================================
BEGIN;

SET LOCAL lock_timeout = '10s';

DO $$
BEGIN
    IF TO_REGCLASS('public.parametros_generales_cliente') IS NULL
       OR TO_REGPROCEDURE('public.current_user_empresa_id()') IS NULL
       OR TO_REGPROCEDURE('public.sec_permiso_modulo_escritura_ok(text)') IS NULL
       OR TO_REGPROCEDURE('public.historial_cambio_registrar()') IS NULL THEN
        RAISE EXCEPTION 'PARAM-EMP01: faltan objetos de los que depende.';
    END IF;
END;
$$;

-- -----------------------------------------------------------------------------
-- 1. Tabla
-- -----------------------------------------------------------------------------
DO $$
BEGIN
    IF TO_REGCLASS('public.parametros_empresa_mes') IS NULL THEN
        CREATE TABLE public.parametros_empresa_mes (
            -- La empresa sale del token (SEC-07): la app no la envía.
            id_empresa INTEGER NOT NULL DEFAULT public.current_user_empresa_id()
                REFERENCES public.empresa (id_empresa),
            LIKE public.parametros_generales_cliente INCLUDING DEFAULTS INCLUDING CONSTRAINTS,
            PRIMARY KEY (id_empresa, periodo),
            FOREIGN KEY (id_ccaf_entidad)
                REFERENCES public.ccaf_entidad (id_ccaf_entidad) ON DELETE SET NULL,
            FOREIGN KEY (id_organismo_administrador_ley_16744)
                REFERENCES public.organismo_administrador_ley_16744 (id_organismo_administrador_ley_16744)
                ON DELETE SET NULL
        );
    END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_parametros_empresa_mes_ccaf
    ON public.parametros_empresa_mes (id_ccaf_entidad);
CREATE INDEX IF NOT EXISTS idx_parametros_empresa_mes_mutual
    ON public.parametros_empresa_mes (id_organismo_administrador_ley_16744);

COMMENT ON TABLE public.parametros_empresa_mes IS
    'Lo que cada empresa confirma en el mes: caja, gratificación y los valores oficiales vigentes al confirmar.';
COMMENT ON TABLE public.parametros_generales_cliente IS
    'Sin uso desde PARAM-EMP01: era común a todas las empresas. La reemplaza parametros_empresa_mes.';

DROP TRIGGER IF EXISTS trg_parametros_empresa_mes_update_timestamp ON public.parametros_empresa_mes;
CREATE TRIGGER trg_parametros_empresa_mes_update_timestamp
    BEFORE UPDATE ON public.parametros_empresa_mes
    FOR EACH ROW EXECUTE FUNCTION public.fn_set_timestamp();

-- -----------------------------------------------------------------------------
-- 2. Permisos: leer, la propia empresa (el cálculo lo necesita con cualquier perfil);
--    escribir, además, con edición en Parámetros
-- -----------------------------------------------------------------------------
ALTER TABLE public.parametros_empresa_mes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.parametros_empresa_mes FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.parametros_empresa_mes TO authenticated;
GRANT ALL ON TABLE public.parametros_empresa_mes TO service_role;

DROP POLICY IF EXISTS parametros_empresa_mes_select_empresa ON public.parametros_empresa_mes;
CREATE POLICY parametros_empresa_mes_select_empresa ON public.parametros_empresa_mes
    FOR SELECT TO authenticated
    USING (id_empresa = (SELECT public.current_user_empresa_id()));

DROP POLICY IF EXISTS parametros_empresa_mes_insert_modulo ON public.parametros_empresa_mes;
CREATE POLICY parametros_empresa_mes_insert_modulo ON public.parametros_empresa_mes
    FOR INSERT TO authenticated
    WITH CHECK (id_empresa = (SELECT public.current_user_empresa_id())
                AND (SELECT public.sec_permiso_modulo_escritura_ok('parametros')));

DROP POLICY IF EXISTS parametros_empresa_mes_update_modulo ON public.parametros_empresa_mes;
CREATE POLICY parametros_empresa_mes_update_modulo ON public.parametros_empresa_mes
    FOR UPDATE TO authenticated
    USING (id_empresa = (SELECT public.current_user_empresa_id())
           AND (SELECT public.sec_permiso_modulo_escritura_ok('parametros')))
    WITH CHECK (id_empresa = (SELECT public.current_user_empresa_id())
                AND (SELECT public.sec_permiso_modulo_escritura_ok('parametros')));

DROP POLICY IF EXISTS parametros_empresa_mes_delete_modulo ON public.parametros_empresa_mes;
CREATE POLICY parametros_empresa_mes_delete_modulo ON public.parametros_empresa_mes
    FOR DELETE TO authenticated
    USING (id_empresa = (SELECT public.current_user_empresa_id())
           AND (SELECT public.sec_permiso_modulo_escritura_ok('parametros')));

-- -----------------------------------------------------------------------------
-- 3. Historial: el cambio queda en la empresa que lo hizo. Es la función de HIST-01 con esta
--    tabla en sus dos condiciones; sin eso el cambio se vería en todas las empresas.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.historial_cambio_registrar()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    -- Técnicos o derivados: no los decide quien guarda.
    c_omitidos CONSTANT TEXT[] := ARRAY[
        'updated_at', 'created_at', 'fecha_actualizacion', 'fecha_creacion', 'fecha_activacion',
        'id_usuario_activacion', 'paso_alta_avanzada', 'apto_para_remuneraciones', 'feature_gates',
        'id_empresa', 'id_empresa_registro', 'id_persona', 'id_contrato', 'id_tramo_carga'];
    c_sin_terminar CONSTANT TEXT[] := ARRAY['BORRADOR', 'EN_PROCESO'];
    v_pantalla CONSTANT TEXT := TG_ARGV[0];
    v_clave    CONSTANT TEXT := TG_ARGV[1];
    v_viejo    JSONB := CASE WHEN TG_OP <> 'INSERT' THEN TO_JSONB(OLD) ELSE '{}'::JSONB END;
    v_nuevo    JSONB := CASE WHEN TG_OP <> 'DELETE' THEN TO_JSONB(NEW) ELSE '{}'::JSONB END;
    v_fila     JSONB := CASE WHEN TG_OP = 'DELETE' THEN v_viejo ELSE v_nuevo END;
    v_operacion TEXT := CASE TG_OP WHEN 'INSERT' THEN 'crear' WHEN 'UPDATE' THEN 'editar'
                                   ELSE 'eliminar' END;
    v_empresa  INTEGER;
    v_persona  INTEGER;
    v_estado   TEXT;
    v_antes    JSONB;
    v_despues  JSONB;
    v_cambios  INTEGER;
BEGIN
    IF v_pantalla = 'Empleados' THEN
        v_persona := (v_fila ->> 'id_persona')::INTEGER;
        v_empresa := (v_fila ->> 'id_empresa')::INTEGER;
        IF v_persona IS NULL THEN
            SELECT c.id_persona, c.id_empresa INTO v_persona, v_empresa
              FROM public.contrato c WHERE c.id_contrato = (v_fila ->> 'id_contrato')::INTEGER;
        END IF;
        IF TG_TABLE_NAME = 'persona' THEN
            v_estado := v_fila ->> 'estado';
            v_empresa := (v_fila ->> 'id_empresa_registro')::INTEGER;
            IF TG_OP = 'UPDATE' AND v_viejo ->> 'estado' = ANY (c_sin_terminar)
               AND v_estado <> ALL (c_sin_terminar) THEN
                v_operacion := 'crear';
                v_viejo := '{}'::JSONB;
            END IF;
        ELSE
            SELECT p.estado::TEXT, COALESCE(v_empresa, p.id_empresa_registro)
              INTO v_estado, v_empresa
              FROM public.persona p WHERE p.id_persona = v_persona;
        END IF;
        -- Un alta sin terminar, o el resto de una ficha que se está borrando.
        IF v_estado IS NULL OR v_estado = ANY (c_sin_terminar) THEN
            RETURN NULL;
        END IF;
        v_empresa := COALESCE(v_empresa,
            (SELECT c.id_empresa FROM public.contrato c WHERE c.id_persona = v_persona
              ORDER BY c.id_contrato DESC LIMIT 1),
            public.current_user_empresa_id());
        IF v_empresa IS NULL THEN
            RETURN NULL;
        END IF;
    ELSIF v_pantalla IN ('Empresas', 'Administrador') OR TG_TABLE_NAME = 'parametros_empresa_mes' THEN
        v_empresa := (v_fila ->> 'id_empresa')::INTEGER;
    END IF;

    -- Compara el dato real; guarda el legible.
    SELECT COUNT(*),
           COALESCE(JSONB_OBJECT_AGG(k.campo, public.historial_valor(k.campo, v_viejo -> k.campo)), '{}'),
           COALESCE(JSONB_OBJECT_AGG(k.campo, public.historial_valor(k.campo, v_nuevo -> k.campo)), '{}')
      INTO v_cambios, v_antes, v_despues
      FROM JSONB_OBJECT_KEYS(v_viejo || v_nuevo) AS k (campo)
     WHERE NOT (k.campo = ANY (c_omitidos)) AND k.campo IS DISTINCT FROM v_clave
       AND COALESCE(v_viejo -> k.campo, 'null') IS DISTINCT FROM COALESCE(v_nuevo -> k.campo, 'null');

    IF v_operacion = 'editar' THEN
        IF v_cambios = 0 THEN
            RETURN NULL;
        END IF;
    ELSIF TG_TABLE_NAME IN ('persona', 'parametros_generales_cliente', 'parametros_empresa_mes') THEN
        -- Copiar todo no aporta: la pantalla ya lo muestra.
        v_antes := '{}';
        v_despues := '{}';
    END IF;

    INSERT INTO public.historial_cambio
        (id_empresa, id_actor, pantalla, tabla, operacion, id_registro, id_persona, sobre, antes, despues)
    VALUES (v_empresa, auth.uid(), v_pantalla, TG_TABLE_NAME, v_operacion, v_fila ->> v_clave, v_persona,
            LEFT(v_fila ->> TG_ARGV[2], 200), JSONB_STRIP_NULLS(v_antes), JSONB_STRIP_NULLS(v_despues));
    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_historial_cambio ON public.parametros_empresa_mes;
CREATE TRIGGER trg_historial_cambio AFTER INSERT OR UPDATE OR DELETE ON public.parametros_empresa_mes
    FOR EACH ROW EXECUTE FUNCTION public.historial_cambio_registrar('Parámetros', 'periodo', 'periodo');

COMMIT;
