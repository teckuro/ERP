-- =============================================================================
-- HIST-02 (L10) — El historial también registra los cambios de los parámetros oficiales
-- Fecha: 2026-12-31
--
-- HIST-01 cubría los datos de la empresa (parametros_generales_cliente), pero no los que son
-- iguales para todos: UF, UTM, topes, AFP, salud, cesantía, cargas, impuesto único y otros.
--
-- La carga mensual borra el mes y lo vuelve a escribir en una sola transacción. Por eso el
-- cambio se compara al final: la primera vez que se toca una fila se anota cómo estaba, y al
-- confirmar la transacción se registra solo lo que quedó distinto. Repetir una carga con los
-- mismos valores no deja registro. Las filas nuevas de un mes dejan una línea por tabla.
--
-- La espera va en una tabla aparte, no en triggers diferidos sobre los parámetros: con ellos
-- pendientes, los ALTER TABLE de la carga mensual fallarían.
--
-- Quién: el usuario de la sesión. La carga automática y lo que se escribe directo en la base
-- no tienen usuario; la pantalla los muestra como «Sistema».
--
-- Depende de HIST-01 (20261229120000_hist01_historial_cambios.sql).
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '10s';
SET LOCAL search_path = public;
SELECT pg_advisory_xact_lock(hashtext('HIST-02'));

DO $$
BEGIN
    IF TO_REGCLASS('public.historial_cambio') IS NULL THEN
        RAISE EXCEPTION 'HIST-02 necesita HIST-01: aplique primero 20261229120000_hist01_historial_cambios.sql.';
    END IF;
END;
$$;

-- -----------------------------------------------------------------------------
-- 1. Cómo estaba cada fila al empezar la transacción. Se vacía al confirmar.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.historial_oficial_pendiente (
    transaccion XID8 NOT NULL DEFAULT pg_current_xact_id(),
    tabla       TEXT NOT NULL,
    clave       JSONB NOT NULL,
    id_actor    UUID,
    -- Vacío si la fila no existía.
    antes       JSONB NOT NULL,
    PRIMARY KEY (transaccion, tabla, clave)
);
ALTER TABLE public.historial_oficial_pendiente ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.historial_oficial_pendiente FROM PUBLIC, anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 2. Anotar. Argumentos: los campos que identifican la fila (el id cambia en cada carga)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.historial_oficial_anotar()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_viejo JSONB := CASE WHEN TG_OP <> 'INSERT' THEN TO_JSONB(OLD) END;
    v_nuevo JSONB := CASE WHEN TG_OP <> 'DELETE' THEN TO_JSONB(NEW) END;
    v_clave JSONB;
BEGIN
    IF v_viejo IS NOT NULL THEN
        SELECT JSONB_OBJECT_AGG(c, v_viejo -> c) INTO v_clave FROM UNNEST(TG_ARGV) AS c;
        INSERT INTO public.historial_oficial_pendiente (tabla, clave, id_actor, antes)
        VALUES (TG_TABLE_NAME, v_clave, auth.uid(), v_viejo)
        ON CONFLICT DO NOTHING;
    END IF;
    IF v_nuevo IS NOT NULL THEN
        SELECT JSONB_OBJECT_AGG(c, v_nuevo -> c) INTO v_clave FROM UNNEST(TG_ARGV) AS c;
        INSERT INTO public.historial_oficial_pendiente (tabla, clave, id_actor, antes)
        VALUES (TG_TABLE_NAME, v_clave, auth.uid(), '{}')
        ON CONFLICT DO NOTHING;
    END IF;
    RETURN NULL;
END;
$$;

-- -----------------------------------------------------------------------------
-- 3. Registrar al confirmar la transacción
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.historial_oficial_registrar()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    -- Técnicos: no son el valor del parámetro.
    c_omitidos CONSTANT TEXT[] := ARRAY[
        'id', 'id_afp', 'id_afp_vigencia', 'id_afc_parametro', 'id_salud', 'id_tramo', 'id_parametro',
        'id_reforma_previsional_parametro', 'id_ley_16744_parametro', 'id_trabajo_pesado_parametro',
        'id_ips_ex_caja_tasa_basica', 'fecha_actualizacion', 'fuente', 'fuente_financiamiento',
        'fuente_organismos', 'observacion', 'ley_referencia'];
    v_viejo     CONSTANT JSONB := NEW.antes;
    v_nuevo     JSONB;
    v_fila      JSONB;
    v_operacion TEXT;
    v_mes       TEXT;
    v_nombre    TEXT;
    v_antes     JSONB := '{}';
    v_despues   JSONB := '{}';
BEGIN
    DELETE FROM public.historial_oficial_pendiente p
     WHERE p.transaccion = NEW.transaccion AND p.tabla = NEW.tabla AND p.clave = NEW.clave;

    EXECUTE FORMAT('SELECT TO_JSONB(t) FROM public.%I t WHERE TO_JSONB(t) @> $1 LIMIT 1', NEW.tabla)
       INTO v_nuevo USING NEW.clave;
    v_nuevo := COALESCE(v_nuevo, '{}');
    IF v_viejo = v_nuevo THEN
        RETURN NULL;
    END IF;

    v_operacion := CASE WHEN v_viejo = '{}' THEN 'crear' WHEN v_nuevo = '{}' THEN 'eliminar'
                        ELSE 'editar' END;
    v_fila := CASE WHEN v_nuevo = '{}' THEN v_viejo ELSE v_nuevo END;
    IF NEW.tabla NOT IN ('afp', 'salud') THEN
        v_mes := COALESCE(v_fila ->> 'periodo', LEFT(v_fila ->> 'vigencia_inicio', 7));
    END IF;
    v_nombre := CASE NEW.tabla
        WHEN 'parametros_generales' THEN NULL
        WHEN 'afp_vigencia' THEN public.historial_valor('id_afp', v_fila -> 'id_afp') #>> '{}'
        WHEN 'afc_parametro' THEN v_fila ->> 'codigo_tipo_contrato'
        WHEN 'tramo_carga' THEN 'Tramo ' || (v_fila ->> 'tramo')
        WHEN 'tabla_impuesto_unico' THEN 'Tramo ' || (v_fila ->> 'tramo')
        WHEN 'tramo_impuesto' THEN 'Desde ' || (v_fila ->> 'desde')
        WHEN 'reforma_previsional_parametro' THEN NULL
        WHEN 'ley_16744_parametros' THEN NULL
        WHEN 'ips_ex_caja_tasa_basica' THEN CONCAT_WS(', ', v_fila ->> 'nombre_grupo',
            v_fila ->> 'nombre_escenario', v_fila ->> 'tipo_salud')
        ELSE v_fila ->> 'nombre'
    END;

    IF v_operacion = 'crear' AND v_mes IS NOT NULL THEN
        -- Una línea por tabla y mes: los valores ya están en la pantalla.
        IF EXISTS (SELECT 1 FROM public.historial_cambio h
                    WHERE h.tabla = NEW.tabla AND h.operacion = 'crear' AND h.id_registro = v_mes
                      AND h.fecha >= TRANSACTION_TIMESTAMP()) THEN
            RETURN NULL;
        END IF;
        v_nombre := NULL;
    ELSIF v_operacion <> 'crear' THEN
        SELECT COALESCE(JSONB_OBJECT_AGG(k.campo, public.historial_valor(k.campo, v_viejo -> k.campo)), '{}'),
               COALESCE(JSONB_OBJECT_AGG(k.campo, public.historial_valor(k.campo, v_nuevo -> k.campo)), '{}')
          INTO v_antes, v_despues
          FROM JSONB_OBJECT_KEYS(v_viejo || v_nuevo) AS k (campo)
         WHERE k.campo <> ALL (c_omitidos)
           -- La carga mensual renueva estas fechas en los catálogos aunque la tasa sea la misma.
           AND NOT (NEW.tabla IN ('afp', 'salud')
                    AND k.campo IN ('periodo', 'vigencia_inicio', 'vigencia_fin'))
           AND COALESCE(v_viejo -> k.campo, 'null') IS DISTINCT FROM COALESCE(v_nuevo -> k.campo, 'null');
        IF v_antes = '{}' AND v_despues = '{}' THEN
            RETURN NULL;
        END IF;
    END IF;

    INSERT INTO public.historial_cambio
        (id_actor, pantalla, tabla, operacion, id_registro, sobre, antes, despues)
    VALUES (NEW.id_actor, 'Parámetros', NEW.tabla, v_operacion, COALESCE(v_mes, v_nombre),
            LEFT(CONCAT_WS(' · ', v_nombre, v_mes), 200),
            JSONB_STRIP_NULLS(v_antes), JSONB_STRIP_NULLS(v_despues));
    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_historial_oficial_registrar ON public.historial_oficial_pendiente;
CREATE CONSTRAINT TRIGGER trg_historial_oficial_registrar
    AFTER INSERT ON public.historial_oficial_pendiente
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION public.historial_oficial_registrar();

DO $$
DECLARE
    t RECORD;
BEGIN
    FOR t IN
        SELECT * FROM (VALUES
            ('parametros_generales', ARRAY['periodo']),
            ('parametros_legales', ARRAY['nombre', 'vigencia_inicio']),
            ('afp', ARRAY['nombre']),
            ('afp_vigencia', ARRAY['id_afp', 'vigencia_inicio']),
            ('salud', ARRAY['nombre']),
            ('afc_parametro', ARRAY['codigo_tipo_contrato', 'vigencia_inicio']),
            ('tramo_carga', ARRAY['periodo', 'tramo']),
            ('tabla_impuesto_unico', ARRAY['vigencia_inicio', 'tramo']),
            ('tramo_impuesto', ARRAY['periodo', 'desde']),
            ('reforma_previsional_parametro', ARRAY['vigencia_inicio']),
            ('ley_16744_parametros', ARRAY['codigo', 'periodo']),
            ('trabajo_pesado_parametro', ARRAY['codigo', 'periodo']),
            ('ips_ex_caja_tasa_basica',
             ARRAY['grupo_trabajador', 'tipo_salud', 'escenario_empresa', 'vigencia_inicio'])
        ) AS v (tabla, clave)
    LOOP
        EXECUTE FORMAT('DROP TRIGGER IF EXISTS trg_historial_oficial ON public.%I', t.tabla);
        EXECUTE FORMAT(
            'CREATE TRIGGER trg_historial_oficial AFTER INSERT OR UPDATE OR DELETE ON public.%I '
            'FOR EACH ROW EXECUTE FUNCTION public.historial_oficial_anotar(%s)',
            t.tabla, (SELECT STRING_AGG(QUOTE_LITERAL(c), ', ') FROM UNNEST(t.clave) AS c));
    END LOOP;
END;
$$;

DO $$
DECLARE
    v_firma TEXT;
BEGIN
    FOREACH v_firma IN ARRAY ARRAY['historial_oficial_anotar()', 'historial_oficial_registrar()'] LOOP
        EXECUTE FORMAT('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon, authenticated, service_role', v_firma);
    END LOOP;
END;
$$;

COMMENT ON TABLE public.historial_oficial_pendiente IS
    'HIST-02: cómo estaban los parámetros oficiales al empezar la transacción. Queda vacía al confirmar.';

-- -----------------------------------------------------------------------------
-- 4. Smoke
-- -----------------------------------------------------------------------------
DO $$
BEGIN
    IF (SELECT COUNT(*) FROM pg_trigger WHERE tgname = 'trg_historial_oficial') <> 13 THEN
        RAISE EXCEPTION 'HIST-02 smoke: faltan triggers';
    END IF;
    IF has_table_privilege('authenticated', 'public.historial_oficial_pendiente', 'SELECT, INSERT, UPDATE, DELETE')
       OR has_table_privilege('service_role', 'public.historial_oficial_pendiente', 'INSERT, UPDATE, DELETE') THEN
        RAISE EXCEPTION 'HIST-02 smoke: permisos de más';
    END IF;
END;
$$;

COMMIT;
