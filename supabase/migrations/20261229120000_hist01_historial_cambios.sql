-- =============================================================================
-- HIST-01 — Historial de cambios: quién cambió qué en fichas, conceptos, parámetros y empresa
-- Fecha: 2026-12-29
--
-- Cambio:
--   - Tabla historial_cambio: solo se agrega. La escriben los triggers; ni la app ni
--     service_role pueden insertar, editar o borrar.
--   - Guarda solo los campos que cambiaron, con el nombre del catálogo en vez del id.
--     Sin el número completo de la cuenta ni el texto de las observaciones de salud.
--     Crear o eliminar una ficha no copia los datos de la persona.
--   - No registra las altas sin terminar: la ficha aparece cuando se termina el alta.
--   - Para suprimir datos a pedido de una persona, quien administra la base quita el
--     trigger trg_historial_cambio_inmutable, borra esas filas y lo vuelve a crear.
--   - historial_cambios(): lo de esta tabla más lo que ya registran Nóminas, Finiquitos
--     y Vacaciones. Solo para el administrador del sistema.
--
-- auditoria_administracion (SEC-13, usuarios y perfiles) y empleado_historial siguen igual.
-- Depende de FIN-01 (20261226120000_fin01_finiquitos.sql).
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '10s';
SET LOCAL search_path = public;
SELECT pg_advisory_xact_lock(hashtext('HIST-01'));

DO $$
BEGIN
    IF TO_REGCLASS('public.finiquito_historial') IS NULL
       OR TO_REGCLASS('public.vacacion_historial') IS NULL THEN
        RAISE EXCEPTION 'HIST-01 necesita FIN-01: aplique primero 20261226120000_fin01_finiquitos.sql.';
    END IF;
END;
$$;

-- -----------------------------------------------------------------------------
-- 1. Tabla
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.historial_cambio (
    id_cambio   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    -- Sin claves foráneas: el registro sobrevive a lo que se borra.
    -- NULL solo en lo que comparten todas las empresas (conceptos y parámetros).
    id_empresa  INTEGER,
    fecha       TIMESTAMPTZ NOT NULL DEFAULT CLOCK_TIMESTAMP(),
    id_actor    UUID,
    pantalla    TEXT NOT NULL
                CHECK (pantalla IN ('Empleados', 'Conceptos', 'Parámetros', 'Empresas', 'Administrador')),
    tabla       TEXT NOT NULL,
    operacion   TEXT NOT NULL CHECK (operacion IN ('crear', 'editar', 'eliminar')),
    id_registro TEXT,
    id_persona  INTEGER,
    -- Nombre del concepto, período o empresa. En las fichas queda vacío.
    sobre       TEXT,
    antes       JSONB NOT NULL DEFAULT '{}'::JSONB CHECK (JSONB_TYPEOF(antes) = 'object'),
    despues     JSONB NOT NULL DEFAULT '{}'::JSONB CHECK (JSONB_TYPEOF(despues) = 'object'),
    CONSTRAINT chk_historial_cambio_empresa
        CHECK (id_empresa IS NOT NULL OR pantalla IN ('Conceptos', 'Parámetros'))
);

CREATE INDEX IF NOT EXISTS idx_historial_cambio_fecha
    ON public.historial_cambio (id_empresa, fecha DESC);

ALTER TABLE public.historial_cambio ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.historial_cambio FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON SEQUENCE public.historial_cambio_id_cambio_seq
    FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.historial_cambio_inmutable()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    RAISE EXCEPTION 'Los registros del historial no se pueden cambiar ni borrar.';
END;
$$;

DROP TRIGGER IF EXISTS trg_historial_cambio_inmutable ON public.historial_cambio;
CREATE TRIGGER trg_historial_cambio_inmutable
    BEFORE UPDATE OR DELETE OR TRUNCATE ON public.historial_cambio
    FOR EACH STATEMENT EXECUTE FUNCTION public.historial_cambio_inmutable();

-- -----------------------------------------------------------------------------
-- 2. Qué se guarda de cada campo
-- -----------------------------------------------------------------------------
-- El valor como se lee en pantalla. NULL si el campo no va al historial.
CREATE OR REPLACE FUNCTION public.historial_valor(p_campo TEXT, p_valor JSONB)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
    v_texto  TEXT := p_valor #>> '{}';
    v_tabla  TEXT;
    v_clave  TEXT;
    v_nombre TEXT;
BEGIN
    IF v_texto IS NULL OR BTRIM(v_texto) = '' THEN
        RETURN NULL;
    END IF;

    IF p_campo = 'numero_cuenta' THEN
        RETURN TO_JSONB('···' || RIGHT(v_texto, 4));
    END IF;
    IF p_campo = 'logo_url' THEN
        RETURN TO_JSONB('Con logo'::TEXT);
    END IF;
    -- Puede traer datos de salud.
    IF p_campo = 'observaciones_salud' THEN
        RETURN TO_JSONB('Con observaciones'::TEXT);
    END IF;

    SELECT c.tabla, c.clave INTO v_tabla, v_clave
      FROM (VALUES
        ('id_banco', 'banco', 'id_banco'),
        ('id_tipo_cuenta_bancaria', 'tipo_cuenta_bancaria', 'id_tipo_cuenta_bancaria'),
        ('id_sucursal', 'sucursal', 'id_sucursal'),
        ('id_departamento_empresa', 'departamento_empresa', 'id_departamento_empresa'),
        ('id_centro_costo', 'centro_costo', 'id_centro_costo'),
        ('id_tipo_trabajador', 'tipo_trabajador', 'id_tipo_trabajador'),
        ('id_tipo_jornada', 'tipo_jornada', 'id_tipo_jornada'),
        ('id_pais', 'pais', 'id_pais'),
        ('id_comuna', 'comuna', 'id_comuna'),
        ('id_afp', 'afp', 'id_afp'),
        ('id_regimen_previsional', 'regimen_previsional', 'id_regimen'),
        ('id_entidad_previsional_ips', 'entidad_previsional_ips', 'id_entidad_previsional_ips'),
        ('id_ex_caja_previsional', 'ex_caja_previsional', 'id_ex_caja_previsional'),
        ('id_regimen_ex_caja', 'regimen_ex_caja', 'id_regimen_ex_caja'),
        ('id_salud', 'salud', 'id_salud'),
        ('id_salud_plan', 'salud_plan', 'id_salud_plan'),
        ('id_moneda', 'moneda', 'id_moneda'),
        ('id_moneda_plan', 'moneda', 'id_moneda'),
        ('id_institucion_apv', 'institucion_apv', 'id_institucion_apv'),
        ('id_forma_pago_apv', 'forma_pago_apv', 'id_forma_pago_apv'),
        ('id_zona_extrema_catalogo', 'zona_extrema_catalogo', 'id_zona_extrema_catalogo'),
        ('id_ccaf_entidad', 'ccaf_entidad', 'id_ccaf_entidad'),
        ('id_organismo_administrador_ley_16744', 'organismo_administrador_ley_16744',
         'id_organismo_administrador_ley_16744')
      ) AS c (campo, tabla, clave)
     WHERE c.campo = p_campo;
    IF FOUND THEN
        EXECUTE FORMAT('SELECT t.nombre::TEXT FROM public.%I t WHERE t.%I::TEXT = $1', v_tabla, v_clave)
           INTO v_nombre USING v_texto;
        RETURN TO_JSONB(COALESCE(v_nombre, 'Código ' || v_texto));
    END IF;
    IF p_campo = 'id_catalogo_lre' THEN
        SELECT CONCAT_WS(' ', l.codigo_lre, l.nombre_lre) INTO v_nombre
          FROM public.catalogo_lre l WHERE l.id_catalogo_lre::TEXT = v_texto;
        RETURN TO_JSONB(COALESCE(v_nombre, 'Código ' || v_texto));
    END IF;

    IF JSONB_TYPEOF(p_valor) IN ('object', 'array') THEN
        RETURN TO_JSONB('Con detalle'::TEXT);
    END IF;
    IF JSONB_TYPEOF(p_valor) = 'string' AND CHAR_LENGTH(v_texto) > 200 THEN
        RETURN TO_JSONB(LEFT(v_texto, 199) || '…');
    END IF;
    RETURN p_valor;
END;
$$;

-- -----------------------------------------------------------------------------
-- 3. Trigger: argumentos pantalla, clave y campo que da nombre (los dos últimos, opcionales)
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
    ELSIF v_pantalla IN ('Empresas', 'Administrador') THEN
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
    ELSIF TG_TABLE_NAME IN ('persona', 'parametros_generales_cliente') THEN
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

DO $$
DECLARE
    t RECORD;
BEGIN
    FOR t IN
        SELECT * FROM (VALUES
            ('persona', 'Empleados', 'id_persona', NULL),
            ('contrato', 'Empleados', 'id_contrato', NULL),
            ('contrato_centro_costo', 'Empleados', 'id_contrato_centro_costo', NULL),
            ('remuneracion', 'Empleados', 'id_remuneracion', NULL),
            ('semana_corrida', 'Empleados', 'id_semana_corrida', NULL),
            ('zona_extrema', 'Empleados', 'id_zona_extrema', NULL),
            ('prevision', 'Empleados', 'id_prevision', NULL),
            ('salud_trabajador', 'Empleados', 'id_salud_trabajador', NULL),
            ('cuenta2_afp', 'Empleados', 'id_cuenta2_afp', NULL),
            ('apv', 'Empleados', 'id_apv', NULL),
            ('cuenta_bancaria', 'Empleados', 'id_cuenta', NULL),
            ('concepto', 'Conceptos', 'id_concepto', 'nombre'),
            ('parametros_generales_cliente', 'Parámetros', 'periodo', 'periodo'),
            ('empresa', 'Empresas', 'id_empresa', 'razon_social'),
            ('empresa_config_documento', 'Administrador', 'id_empresa', NULL)
        ) AS v (tabla, pantalla, clave, nombre)
    LOOP
        EXECUTE FORMAT('DROP TRIGGER IF EXISTS trg_historial_cambio ON public.%I', t.tabla);
        EXECUTE FORMAT(
            'CREATE TRIGGER trg_historial_cambio AFTER INSERT OR UPDATE OR DELETE ON public.%I '
            'FOR EACH ROW EXECUTE FUNCTION public.historial_cambio_registrar(%L, %L%s)',
            t.tabla, t.pantalla, t.clave, COALESCE(', ' || QUOTE_LITERAL(t.nombre), ''));
    END LOOP;
END;
$$;

-- -----------------------------------------------------------------------------
-- 4. Consulta: del más nuevo al más antiguo
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.historial_cambios(p_limite INTEGER DEFAULT 1000)
RETURNS TABLE (
    id TEXT, fecha TIMESTAMPTZ, id_actor UUID, pantalla TEXT, tabla TEXT, accion TEXT,
    sobre TEXT, antes JSONB, despues JSONB
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
#variable_conflict use_column
DECLARE
    v_empresa CONSTANT INTEGER := public.current_user_empresa_id();
    v_limite  CONSTANT INTEGER := LEAST(GREATEST(COALESCE(p_limite, 1000), 1), 1000);
BEGIN
    IF public.erp_es_admin_sistema() IS NOT TRUE OR v_empresa IS NULL THEN
        RAISE EXCEPTION 'Solo el administrador del sistema puede ver el historial.'
            USING ERRCODE = '42501';
    END IF;

    RETURN QUERY
    WITH registro AS (
        (SELECT 'cambio-' || h.id_cambio AS id, h.fecha, h.id_actor, h.pantalla, h.tabla,
                h.operacion AS accion, h.sobre, h.id_persona, h.antes, h.despues
           FROM public.historial_cambio h
          WHERE h.id_empresa = v_empresa OR h.id_empresa IS NULL
          ORDER BY h.fecha DESC LIMIT v_limite)
        UNION ALL
        (SELECT 'nomina-' || e.id, e.created_at, e.id_usuario, 'Nóminas', 'nomina_periodo',
                e.accion, n.periodo, NULL, '{}'::JSONB,
                JSONB_STRIP_NULLS(JSONB_BUILD_OBJECT('motivo', NULLIF(BTRIM(e.motivo), '')))
           FROM public.evento_auditoria_nomina e
           JOIN public.nomina_periodo n ON n.id = e.id_nomina_periodo
          WHERE n.id_empresa = v_empresa
          ORDER BY e.created_at DESC LIMIT v_limite)
        UNION ALL
        (SELECT 'finiquito-' || f.id_historial, f.creado_en, f.usuario_id, 'Finiquitos',
                'finiquito_contrato', f.accion, NULL, c.id_persona, '{}'::JSONB, '{}'::JSONB
           FROM public.finiquito_historial f
           LEFT JOIN public.contrato c ON c.id_contrato = f.id_contrato
          WHERE f.id_empresa = v_empresa
          ORDER BY f.creado_en DESC LIMIT v_limite)
        UNION ALL
        (SELECT 'vacacion-' || w.id_historial, w.creado_en, w.usuario_id, 'Vacaciones',
                'vacacion_solicitud', w.accion, NULL, c.id_persona, '{}'::JSONB, '{}'::JSONB
           FROM public.vacacion_historial w
           LEFT JOIN public.contrato c ON c.id_contrato = w.id_contrato
          WHERE w.id_empresa = v_empresa
          ORDER BY w.creado_en DESC LIMIT v_limite)
    )
    SELECT r.id, r.fecha, r.id_actor, r.pantalla, r.tabla, r.accion,
           COALESCE(r.sobre,
                    NULLIF(CONCAT_WS(' ', p.nombres, p.apellido_paterno, p.apellido_materno), '')),
           r.antes, r.despues
      FROM registro r
      LEFT JOIN public.persona p ON p.id_persona = r.id_persona
     ORDER BY r.fecha DESC, r.id DESC
     LIMIT v_limite;
END;
$$;

DO $$
DECLARE
    v_firma TEXT;
BEGIN
    FOREACH v_firma IN ARRAY ARRAY['historial_cambio_inmutable()', 'historial_cambio_registrar()',
                                   'historial_valor(text,jsonb)', 'historial_cambios(integer)'] LOOP
        EXECUTE FORMAT('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon, authenticated, service_role', v_firma);
    END LOOP;
END;
$$;
GRANT EXECUTE ON FUNCTION public.historial_cambios(INTEGER) TO authenticated;

COMMENT ON TABLE public.historial_cambio IS
    'HIST-01: quién cambió qué en fichas, conceptos, parámetros y empresa. Solo se agrega; se lee con historial_cambios().';

NOTIFY pgrst, 'reload schema';

-- -----------------------------------------------------------------------------
-- 5. Smoke
-- -----------------------------------------------------------------------------
DO $$
BEGIN
    IF (SELECT COUNT(*) FROM pg_trigger WHERE tgname = 'trg_historial_cambio') <> 15 THEN
        RAISE EXCEPTION 'HIST-01 smoke: faltan triggers';
    END IF;
    IF has_table_privilege('authenticated', 'public.historial_cambio', 'SELECT, INSERT, UPDATE, DELETE')
       OR has_table_privilege('service_role', 'public.historial_cambio', 'INSERT, UPDATE, DELETE')
       OR has_function_privilege('anon', 'public.historial_cambios(integer)', 'EXECUTE') THEN
        RAISE EXCEPTION 'HIST-01 smoke: permisos de más';
    END IF;
    -- Los catálogos que se consultan por nombre existen con esa forma.
    PERFORM public.historial_valor(c, '0')
       FROM UNNEST(ARRAY['id_banco', 'id_tipo_cuenta_bancaria', 'id_sucursal', 'id_departamento_empresa',
            'id_centro_costo', 'id_tipo_trabajador', 'id_tipo_jornada', 'id_pais', 'id_comuna', 'id_afp',
            'id_regimen_previsional', 'id_entidad_previsional_ips', 'id_ex_caja_previsional',
            'id_regimen_ex_caja', 'id_salud', 'id_salud_plan', 'id_moneda', 'id_moneda_plan',
            'id_institucion_apv', 'id_forma_pago_apv', 'id_zona_extrema_catalogo', 'id_ccaf_entidad',
            'id_organismo_administrador_ley_16744', 'id_catalogo_lre']) AS c;
END;
$$;

COMMIT;
