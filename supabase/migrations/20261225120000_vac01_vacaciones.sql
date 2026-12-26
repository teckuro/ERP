-- =============================================================================
-- VAC-01 — Módulo Vacaciones: solicitudes, saldo de partida y feriados propios
-- Fecha: 2026-12-25
--
-- Problema:
--   - Las tablas antiguas (vacacion_movimiento, vacacion_saldo) guardan un número suelto que
--     se puede escribir desde la API: no dicen qué días se tomaron, quién los aprobó ni
--     permiten reconstruir el saldo.
--
-- Cambio:
--   - Cuatro tablas: datos de partida por contrato, solicitudes (con los días hábiles fijados
--     al aprobar), historial y feriados propios de la empresa o de una sucursal.
--   - La app solo lee. Toda escritura pasa por RPC que comprueban permiso, empresa y reglas.
--   - Los feriados legales se calculan igual que src/app/shared/dominio/feriados.ts.
--   - El saldo lo sigue calculando la app; la base protege fechas, cruces y estados.
--   - Las tablas antiguas se conservan, pero la app ya no puede escribirlas.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '10s';
SET LOCAL search_path = public;
SELECT pg_advisory_xact_lock(hashtext('VAC-01'));

-- Permite combinar «mismo contrato» con «fechas que se cruzan» en una restricción de exclusión.
CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA extensions;

-- -----------------------------------------------------------------------------
-- 1. Tablas
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.vacacion_contrato (
    id_contrato             INTEGER PRIMARY KEY
                            REFERENCES public.contrato (id_contrato) ON DELETE CASCADE,
    id_empresa              INTEGER NOT NULL REFERENCES public.empresa (id_empresa),
    cuenta_desde            DATE,
    dias_anuales            SMALLINT NOT NULL DEFAULT 15 CHECK (dias_anuales IN (15, 20)),
    saldo_inicial_fecha     DATE,
    saldo_inicial_dias      NUMERIC(6,2) CHECK (saldo_inicial_dias BETWEEN -60 AND 400),
    meses_otros_empleadores SMALLINT NOT NULL DEFAULT 0
                            CHECK (meses_otros_empleadores BETWEEN 0 AND 720),
    meses_misma_empresa     SMALLINT NOT NULL DEFAULT 0
                            CHECK (meses_misma_empresa BETWEEN 0 AND 720),
    acreditado_el           DATE,
    actualizado_en          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    actualizado_por         UUID,
    actualizado_por_nombre  TEXT,
    CONSTRAINT chk_vacacion_contrato_saldo_completo
        CHECK ((saldo_inicial_fecha IS NULL) = (saldo_inicial_dias IS NULL))
);

CREATE TABLE IF NOT EXISTS public.vacacion_solicitud (
    id_solicitud           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_empresa             INTEGER NOT NULL REFERENCES public.empresa (id_empresa),
    -- Sin cascada: un contrato con vacaciones registradas no se borra.
    id_contrato            INTEGER NOT NULL REFERENCES public.contrato (id_contrato),
    desde                  DATE NOT NULL,
    hasta                  DATE NOT NULL,
    fechas_habiles         DATE[] NOT NULL,
    dias_habiles           INTEGER GENERATED ALWAYS AS (CARDINALITY(fechas_habiles)) STORED,
    dias_anticipo          NUMERIC(6,2) NOT NULL DEFAULT 0 CHECK (dias_anticipo BETWEEN 0 AND 40),
    acuerdo_anticipo       BOOLEAN NOT NULL DEFAULT FALSE,
    estado                 TEXT NOT NULL DEFAULT 'pendiente'
                           CHECK (estado IN ('pendiente', 'aprobada', 'rechazada', 'anulada')),
    cierre_colectivo       BOOLEAN NOT NULL DEFAULT FALSE,
    comentario             TEXT CHECK (CHAR_LENGTH(comentario) <= 500),
    motivo                 TEXT CHECK (CHAR_LENGTH(motivo) <= 500),
    solicitada_el          DATE NOT NULL DEFAULT ((NOW() AT TIME ZONE 'America/Santiago')::DATE),
    registrada_por         UUID,
    registrada_por_nombre  TEXT,
    respondida_en          TIMESTAMPTZ,
    respondida_por         UUID,
    respondida_por_nombre  TEXT,
    comprobante_firmado_el DATE,
    creado_en              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_vacacion_solicitud_fechas CHECK (hasta >= desde AND hasta - desde < 366),
    CONSTRAINT chk_vacacion_solicitud_habiles CHECK (CARDINALITY(fechas_habiles) >= 1),
    -- Art. 76 inc. 2: en el cierre colectivo el anticipo se entiende sin acuerdo.
    CONSTRAINT chk_vacacion_solicitud_acuerdo
        CHECK (dias_anticipo = 0 OR acuerdo_anticipo OR cierre_colectivo),
    CONSTRAINT chk_vacacion_solicitud_motivo
        CHECK (estado NOT IN ('rechazada', 'anulada') OR motivo IS NOT NULL),
    CONSTRAINT excl_vacacion_solicitud_cruce
        EXCLUDE USING gist (id_contrato WITH =, (DATERANGE(desde, hasta, '[]')) WITH &&)
        WHERE (estado IN ('pendiente', 'aprobada'))
);

-- Sin FK a contrato ni a solicitud: el historial sobrevive a lo que describe.
CREATE TABLE IF NOT EXISTS public.vacacion_historial (
    id_historial   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_empresa     INTEGER NOT NULL REFERENCES public.empresa (id_empresa),
    id_contrato    INTEGER,
    id_solicitud   BIGINT,
    accion         TEXT NOT NULL
                   CHECK (accion IN ('registrada', 'aprobada', 'rechazada', 'anulada',
                                     'comprobante_firmado', 'datos_actualizados',
                                     'feriado_guardado', 'feriado_eliminado')),
    detalle        JSONB NOT NULL DEFAULT '{}'::JSONB,
    usuario_id     UUID,
    usuario_nombre TEXT,
    creado_en      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.vacacion_feriado (
    id_feriado  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_empresa  INTEGER NOT NULL REFERENCES public.empresa (id_empresa),
    fecha       DATE NOT NULL,
    nombre      TEXT NOT NULL CHECK (CHAR_LENGTH(BTRIM(nombre)) BETWEEN 1 AND 80),
    id_sucursal INTEGER REFERENCES public.sucursal (id_sucursal) ON DELETE CASCADE,
    -- NULLS NOT DISTINCT: tampoco se repite el feriado de toda la empresa.
    CONSTRAINT uq_vacacion_feriado UNIQUE NULLS NOT DISTINCT (id_empresa, fecha, id_sucursal)
);

CREATE INDEX IF NOT EXISTS idx_vacacion_contrato_empresa
    ON public.vacacion_contrato (id_empresa);
CREATE INDEX IF NOT EXISTS idx_vacacion_solicitud_empresa
    ON public.vacacion_solicitud (id_empresa, desde);
CREATE INDEX IF NOT EXISTS idx_vacacion_solicitud_contrato
    ON public.vacacion_solicitud (id_contrato, desde);
CREATE INDEX IF NOT EXISTS idx_vacacion_historial_empresa
    ON public.vacacion_historial (id_empresa, creado_en DESC);
CREATE INDEX IF NOT EXISTS idx_vacacion_historial_contrato
    ON public.vacacion_historial (id_contrato);
CREATE INDEX IF NOT EXISTS idx_vacacion_historial_solicitud
    ON public.vacacion_historial (id_solicitud);
CREATE INDEX IF NOT EXISTS idx_vacacion_feriado_sucursal
    ON public.vacacion_feriado (id_sucursal);

-- -----------------------------------------------------------------------------
-- 2. La app solo lee, y solo su empresa
--    Supabase otorga todo por defecto en tablas nuevas: se quita explícitamente.
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_tabla TEXT;
BEGIN
    FOREACH v_tabla IN ARRAY ARRAY['vacacion_contrato', 'vacacion_solicitud',
                                   'vacacion_historial', 'vacacion_feriado'] LOOP
        EXECUTE FORMAT('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', v_tabla);
        EXECUTE FORMAT('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', v_tabla);
        EXECUTE FORMAT('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon, authenticated', v_tabla);
        EXECUTE FORMAT('GRANT SELECT ON TABLE public.%I TO authenticated', v_tabla);
        EXECUTE FORMAT('GRANT ALL ON TABLE public.%I TO service_role', v_tabla);

        EXECUTE FORMAT('DROP POLICY IF EXISTS %I ON public.%I', v_tabla || '_select_empresa', v_tabla);
        EXECUTE FORMAT(
            'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated '
            'USING (id_empresa = (SELECT public.current_user_empresa_id()))',
            v_tabla || '_select_empresa', v_tabla);

        EXECUTE FORMAT('DROP POLICY IF EXISTS sec12_ver_modulo ON public.%I', v_tabla);
        EXECUTE FORMAT(
            'CREATE POLICY sec12_ver_modulo ON public.%I AS RESTRICTIVE FOR SELECT TO authenticated '
            'USING ((SELECT public.sec_puede_ver(''empleados'', ''liquidaciones'')))',
            v_tabla);
    END LOOP;
END;
$$;

REVOKE ALL ON SEQUENCE
    public.vacacion_solicitud_id_solicitud_seq,
    public.vacacion_historial_id_historial_seq,
    public.vacacion_feriado_id_feriado_seq
    FROM PUBLIC, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 3. Feriados y días hábiles
-- -----------------------------------------------------------------------------
-- Misma lista que src/app/shared/dominio/feriados.ts: si cambia una, cambia la otra.
CREATE OR REPLACE FUNCTION public.feriados_legales_chile(p_anio INTEGER)
RETURNS SETOF DATE
LANGUAGE plpgsql
IMMUTABLE
STRICT
-- Sin esto Postgres estima 1.000 filas por año y activa JIT en las cargas masivas.
ROWS 20
SET search_path = ''
AS $$
DECLARE
    a INTEGER := p_anio % 19;
    b INTEGER := p_anio / 100;
    c INTEGER := p_anio % 100;
    h INTEGER;
    l INTEGER;
    n INTEGER;
    v_pascua DATE;
    v_fecha DATE;
    v_dia INTEGER;
    v_feriados DATE[];
BEGIN
    -- Domingo de Pascua (algoritmo gregoriano anónimo).
    h := (19 * a + b - b / 4 - (b - (b + 8) / 25 + 1) / 3 + 15) % 30;
    l := (32 + 2 * (b % 4) + 2 * (c / 4) - h - (c % 4)) % 7;
    n := h + l - 7 * ((a + 11 * h + 22 * l) / 451) + 114;
    v_pascua := MAKE_DATE(p_anio, n / 31, n % 31 + 1);

    v_feriados := ARRAY[
        MAKE_DATE(p_anio, 1, 1), MAKE_DATE(p_anio, 5, 1), MAKE_DATE(p_anio, 5, 21),
        MAKE_DATE(p_anio, 7, 16), MAKE_DATE(p_anio, 8, 15), MAKE_DATE(p_anio, 9, 18),
        MAKE_DATE(p_anio, 9, 19), MAKE_DATE(p_anio, 11, 1), MAKE_DATE(p_anio, 12, 8),
        MAKE_DATE(p_anio, 12, 25), v_pascua - 2, v_pascua - 1
    ];

    -- Ley 19.668: San Pedro y San Pablo y Encuentro de Dos Mundos se corren a lunes.
    FOREACH v_fecha IN ARRAY ARRAY[MAKE_DATE(p_anio, 6, 29), MAKE_DATE(p_anio, 10, 12)] LOOP
        v_dia := EXTRACT(DOW FROM v_fecha)::INTEGER;
        v_feriados := v_feriados || (v_fecha + CASE
            WHEN v_dia BETWEEN 2 AND 4 THEN 1 - v_dia
            WHEN v_dia = 5 THEN 3
            ELSE 0
        END);
    END LOOP;

    -- Ley 20.299: Iglesias Evangélicas.
    v_fecha := MAKE_DATE(p_anio, 10, 31);
    v_dia := EXTRACT(DOW FROM v_fecha)::INTEGER;
    v_feriados := v_feriados || (v_fecha + CASE v_dia WHEN 2 THEN -4 WHEN 3 THEN 2 ELSE 0 END);

    -- Ley 21.357: Pueblos Indígenas, el día del solsticio de invierno.
    IF p_anio >= 2021 THEN
        v_feriados := v_feriados || MAKE_DATE(p_anio, 6,
            CASE WHEN p_anio % 4 = 0 OR (p_anio % 4 = 1 AND p_anio >= 2025) THEN 20 ELSE 21 END);
    END IF;

    -- Leyes 20.215 y 20.983: puentes de Fiestas Patrias y Año Nuevo.
    v_dia := EXTRACT(DOW FROM MAKE_DATE(p_anio, 9, 18))::INTEGER;
    IF v_dia IN (2, 6) THEN
        v_feriados := v_feriados || MAKE_DATE(p_anio, 9, 17);
    ELSIF v_dia = 3 THEN
        v_feriados := v_feriados || MAKE_DATE(p_anio, 9, 20);
    END IF;
    IF EXTRACT(DOW FROM MAKE_DATE(p_anio, 1, 1)) = 0 THEN
        v_feriados := v_feriados || MAKE_DATE(p_anio, 1, 2);
    END IF;

    RETURN QUERY SELECT DISTINCT f FROM UNNEST(v_feriados) AS f ORDER BY f;
END;
$$;

-- Lunes a viernes sin feriados legales ni propios (de la empresa o de la sucursal del contrato).
CREATE OR REPLACE FUNCTION public.vacacion_fechas_habiles(
    p_id_contrato INTEGER,
    p_desde DATE,
    p_hasta DATE
)
RETURNS DATE[]
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
    WITH feriados AS (
        SELECT f.fecha
          FROM GENERATE_SERIES(EXTRACT(YEAR FROM p_desde)::INTEGER,
                               EXTRACT(YEAR FROM p_hasta)::INTEGER) AS anio
         CROSS JOIN LATERAL public.feriados_legales_chile(anio) AS f (fecha)
        UNION
        SELECT vf.fecha
          FROM public.contrato c
          JOIN public.vacacion_feriado vf
            ON vf.id_empresa = c.id_empresa
           AND (vf.id_sucursal IS NULL OR vf.id_sucursal = c.id_sucursal)
         WHERE c.id_contrato = p_id_contrato
    )
    SELECT COALESCE(ARRAY_AGG(d.fecha ORDER BY d.fecha), '{}'::DATE[])
      FROM (SELECT p_desde + n AS fecha
              FROM GENERATE_SERIES(0, p_hasta - p_desde) AS n) AS d
     WHERE EXTRACT(ISODOW FROM d.fecha) < 6
       AND NOT EXISTS (SELECT 1 FROM feriados f WHERE f.fecha = d.fecha);
$$;

-- -----------------------------------------------------------------------------
-- 4. Auxiliares internas
-- -----------------------------------------------------------------------------
-- Tramos con licencia no rechazada. Es dato de salud: solo se usa para saber si hay cruce.
CREATE OR REPLACE FUNCTION public.vacacion_licencias(p_id_contrato INTEGER)
RETURNS TABLE (desde DATE, hasta DATE)
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
    SELECT l.fecha_inicio,
           COALESCE(l.fecha_termino,
                    l.fecha_inicio + COALESCE(CEIL(l.dias)::INTEGER, 1) - 1)
      FROM public.contrato c
      JOIN public.licencia_medica l
        ON l.id_contrato = c.id_contrato
        OR (l.id_contrato IS NULL
            AND l.id_persona = c.id_persona
            AND l.id_empresa = c.id_empresa)
     WHERE c.id_contrato = p_id_contrato
       AND l.estado <> 'rechazada'
       AND l.fecha_inicio IS NOT NULL;
$$;

CREATE OR REPLACE FUNCTION public.vacacion_error_fechas(p_desde DATE, p_hasta DATE)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
    SELECT CASE
        WHEN p_desde IS NULL OR p_hasta IS NULL
             OR NOT ISFINITE(p_desde) OR NOT ISFINITE(p_hasta)
            THEN 'Ingrese fechas de inicio y término válidas.'
        WHEN p_hasta < p_desde THEN 'El término no puede ser anterior al inicio.'
        WHEN p_hasta - p_desde >= 366 THEN 'Las vacaciones no pueden superar un año.'
    END;
$$;

-- Reglas comunes a registrar y aprobar. Devuelve NULL si la solicitud sirve.
-- Quien llama ya comprobó el permiso y bloqueó el contrato.
CREATE OR REPLACE FUNCTION public.vacacion_problema(
    p_id_contrato INTEGER,
    p_desde DATE,
    p_hasta DATE,
    p_id_solicitud BIGINT,
    p_cierre_colectivo BOOLEAN,
    p_dias_anticipo NUMERIC,
    p_acuerdo_anticipo BOOLEAN
)
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
    v_contrato public.contrato%ROWTYPE;
    v_datos public.vacacion_contrato%ROWTYPE;
    v_error TEXT;
    v_dias INTEGER;
    v_maximo INTEGER;
BEGIN
    IF public.sec_contrato_tenant_ok(p_id_contrato) IS NOT TRUE THEN
        RETURN 'Trabajador no encontrado.';
    END IF;

    v_error := public.vacacion_error_fechas(p_desde, p_hasta);
    IF v_error IS NOT NULL THEN
        RETURN v_error;
    END IF;

    SELECT * INTO v_contrato FROM public.contrato c WHERE c.id_contrato = p_id_contrato;
    SELECT * INTO v_datos FROM public.vacacion_contrato v WHERE v.id_contrato = p_id_contrato;

    IF v_contrato.relacion_laboral IS DISTINCT FROM 'CONTRATO' THEN
        RETURN 'Las vacaciones solo se registran para trabajadores con contrato de trabajo.';
    END IF;
    IF p_desde < v_contrato.fecha_inicio THEN
        RETURN 'Las vacaciones empiezan antes del inicio del contrato.';
    END IF;
    IF p_hasta > v_contrato.fecha_termino THEN
        RETURN 'Las vacaciones terminan después del término del contrato.';
    END IF;
    IF p_desde < v_datos.saldo_inicial_fecha THEN
        RETURN 'Las vacaciones empiezan antes de la fecha del saldo inicial. Corrija las fechas o ese saldo.';
    END IF;

    v_dias := CARDINALITY(public.vacacion_fechas_habiles(p_id_contrato, p_desde, p_hasta));
    IF v_dias = 0 THEN
        RETURN 'El tramo elegido no tiene días hábiles.';
    END IF;
    -- Art. 76 del Código del Trabajo.
    IF p_cierre_colectivo AND v_dias < 15 THEN
        RETURN 'El cierre colectivo debe tener al menos 15 días hábiles.';
    END IF;

    IF EXISTS (
        SELECT 1 FROM public.vacacion_solicitud s
         WHERE s.id_contrato = p_id_contrato
           AND s.estado IN ('pendiente', 'aprobada')
           AND s.id_solicitud IS DISTINCT FROM p_id_solicitud
           AND s.desde <= p_hasta
           AND s.hasta >= p_desde
    ) THEN
        RETURN 'Las fechas se cruzan con otra solicitud pendiente o aprobada.';
    END IF;

    -- El mensaje no dice que es una licencia.
    IF EXISTS (
        SELECT 1 FROM public.vacacion_licencias(p_id_contrato) l
         WHERE l.desde <= p_hasta AND l.hasta >= p_desde
    ) THEN
        RETURN 'Tiene otra ausencia registrada en esas fechas.';
    END IF;

    -- ORD. 5033/59 de 2015: el anticipo no supera dos períodos.
    v_maximo := 2 * COALESCE(v_datos.dias_anuales, 15);
    IF p_dias_anticipo < 0 THEN
        RETURN 'Los días de anticipo no pueden ser negativos.';
    END IF;
    IF p_dias_anticipo > v_maximo THEN
        RETURN FORMAT('El anticipo supera dos períodos (%s días hábiles).', v_maximo);
    END IF;
    -- Art. 76 inc. 2: a quien no cumple los requisitos, en el cierre colectivo
    -- se le entienden anticipados los días, sin acuerdo.
    IF ROUND(p_dias_anticipo, 2) > 0 AND p_acuerdo_anticipo IS NOT TRUE
       AND p_cierre_colectivo IS NOT TRUE THEN
        RETURN 'El anticipo requiere acuerdo por escrito.';
    END IF;

    RETURN NULL;
END;
$$;

-- Permiso de escritura y empresa: falla cerrado. Devuelve la empresa de la sesión.
CREATE OR REPLACE FUNCTION public.vacacion_exigir_edicion()
RETURNS INTEGER
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
    v_empresa INTEGER;
BEGIN
    IF public.sec_permiso_modulo_escritura_ok('empleados') IS NOT TRUE THEN
        RAISE EXCEPTION 'Su perfil no puede modificar Vacaciones.' USING ERRCODE = '42501';
    END IF;
    v_empresa := public.current_user_empresa_id();
    IF v_empresa IS NULL THEN
        RAISE EXCEPTION 'Su perfil no puede modificar Vacaciones.' USING ERRCODE = '42501';
    END IF;
    RETURN v_empresa;
END;
$$;

CREATE OR REPLACE FUNCTION public.vacacion_anotar(
    p_id_empresa INTEGER,
    p_id_contrato INTEGER,
    p_id_solicitud BIGINT,
    p_accion TEXT,
    p_detalle JSONB
)
RETURNS VOID
LANGUAGE sql
VOLATILE
SET search_path = ''
AS $$
    INSERT INTO public.vacacion_historial (
        id_empresa, id_contrato, id_solicitud, accion, detalle, usuario_id, usuario_nombre
    ) VALUES (
        p_id_empresa, p_id_contrato, p_id_solicitud, p_accion, p_detalle,
        auth.uid(), public.erp_usuario_sesion_label()
    );
$$;

-- Bloquea el contrato y después la solicitud, en el mismo orden que el registro.
CREATE OR REPLACE FUNCTION public.vacacion_bloquear_solicitud(p_id_solicitud BIGINT)
RETURNS public.vacacion_solicitud
LANGUAGE plpgsql
VOLATILE
SET search_path = ''
AS $$
DECLARE
    v_empresa INTEGER := public.vacacion_exigir_edicion();
    v_solicitud public.vacacion_solicitud%ROWTYPE;
    v_contrato INTEGER;
BEGIN
    SELECT s.id_contrato INTO v_contrato
      FROM public.vacacion_solicitud s
     WHERE s.id_solicitud = p_id_solicitud AND s.id_empresa = v_empresa;

    IF v_contrato IS NULL OR public.sec_contrato_tenant_ok(v_contrato) IS NOT TRUE THEN
        RAISE EXCEPTION 'Trabajador no encontrado.';
    END IF;

    PERFORM 1 FROM public.contrato c WHERE c.id_contrato = v_contrato FOR UPDATE;

    SELECT * INTO v_solicitud
      FROM public.vacacion_solicitud s
     WHERE s.id_solicitud = p_id_solicitud
       FOR UPDATE;
    RETURN v_solicitud;
END;
$$;

-- -----------------------------------------------------------------------------
-- 5. RPC
-- -----------------------------------------------------------------------------
-- p_id_solicitud se recibe por contrato con la pantalla; el resultado no depende de él.
CREATE OR REPLACE FUNCTION public.vacacion_revisar(
    p_ids_contrato INTEGER[],
    p_desde DATE,
    p_hasta DATE,
    p_id_solicitud BIGINT DEFAULT NULL
)
RETURNS TABLE (id_contrato INTEGER, dias_habiles INTEGER, fechas_habiles DATE[], otra_ausencia BOOLEAN)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
#variable_conflict use_column
DECLARE
    v_error TEXT;
    v_ids INTEGER[];
BEGIN
    PERFORM public.vacacion_exigir_edicion();

    v_ids := ARRAY(SELECT DISTINCT i FROM UNNEST(p_ids_contrato) AS i WHERE i IS NOT NULL ORDER BY i);
    IF CARDINALITY(v_ids) > 1000 THEN
        RAISE EXCEPTION 'Puede elegir hasta 1.000 trabajadores por vez.';
    END IF;
    IF EXISTS (SELECT 1 FROM UNNEST(v_ids) AS i
                WHERE public.sec_contrato_tenant_ok(i) IS NOT TRUE) THEN
        RAISE EXCEPTION 'Trabajador no encontrado.';
    END IF;
    v_error := public.vacacion_error_fechas(p_desde, p_hasta);
    IF v_error IS NOT NULL THEN
        RAISE EXCEPTION '%', v_error;
    END IF;

    RETURN QUERY
    SELECT i,
           CARDINALITY(h.fechas),
           h.fechas,
           EXISTS (SELECT 1 FROM public.vacacion_licencias(i) l
                    WHERE l.desde <= p_hasta AND l.hasta >= p_desde)
      FROM UNNEST(v_ids) AS i
     CROSS JOIN LATERAL (SELECT public.vacacion_fechas_habiles(i, p_desde, p_hasta) AS fechas) AS h
     ORDER BY i;
END;
$$;

CREATE OR REPLACE FUNCTION public.vacacion_registrar(
    p_ids_contrato INTEGER[],
    p_desde DATE,
    p_hasta DATE,
    p_comentario TEXT DEFAULT NULL,
    p_aprobar BOOLEAN DEFAULT FALSE,
    p_cierre_colectivo BOOLEAN DEFAULT FALSE,
    p_anticipos JSONB DEFAULT '{}'::JSONB,
    p_acuerdo_anticipo BOOLEAN DEFAULT FALSE
)
RETURNS TABLE (id_contrato INTEGER, id_solicitud BIGINT, error TEXT)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
#variable_conflict use_column
DECLARE
    v_empresa INTEGER := public.vacacion_exigir_edicion();
    v_usuario UUID := auth.uid();
    v_nombre TEXT := public.erp_usuario_sesion_label();
    v_comentario TEXT := NULLIF(BTRIM(p_comentario), '');
    v_aprobar BOOLEAN := COALESCE(p_aprobar, FALSE);
    v_cierre BOOLEAN := COALESCE(p_cierre_colectivo, FALSE);
    v_acuerdo BOOLEAN := COALESCE(p_acuerdo_anticipo, FALSE);
    v_ids INTEGER[];
    v_contrato INTEGER;
    v_solicitud BIGINT;
    v_valor JSONB;
    v_anticipo NUMERIC;
    v_fechas DATE[];
    v_error TEXT;
    v_detalle JSONB;
BEGIN
    v_ids := ARRAY(SELECT DISTINCT i FROM UNNEST(p_ids_contrato) AS i WHERE i IS NOT NULL ORDER BY i);
    IF CARDINALITY(v_ids) = 0 THEN
        RAISE EXCEPTION 'Elija al menos un trabajador.';
    END IF;
    IF CARDINALITY(v_ids) > 1000 THEN
        RAISE EXCEPTION 'Puede elegir hasta 1.000 trabajadores por vez.';
    END IF;
    IF CHAR_LENGTH(v_comentario) > 500 THEN
        RAISE EXCEPTION 'El comentario admite hasta 500 caracteres.';
    END IF;

    -- En orden, para que dos registros simultáneos esperen su turno sin trabarse.
    PERFORM 1 FROM public.contrato c
      WHERE c.id_contrato = ANY (v_ids) AND c.id_empresa = v_empresa
      ORDER BY c.id_contrato
        FOR UPDATE;

    FOREACH v_contrato IN ARRAY v_ids LOOP
        v_solicitud := NULL;
        v_anticipo := 0;
        v_error := NULL;

        v_valor := p_anticipos -> v_contrato::TEXT;
        IF JSONB_TYPEOF(v_valor) = 'number' THEN
            v_anticipo := (v_valor #>> '{}')::NUMERIC;
        ELSIF JSONB_TYPEOF(v_valor) <> 'null' THEN
            v_error := 'Los días de anticipo no son válidos.';
        END IF;

        -- La empresa se revisa antes que todo: de otra empresa no se informa nada más.
        v_error := CASE
            WHEN public.sec_contrato_tenant_ok(v_contrato) IS NOT TRUE THEN 'Trabajador no encontrado.'
            ELSE COALESCE(v_error, public.vacacion_problema(
                v_contrato, p_desde, p_hasta, NULL, v_cierre, v_anticipo, v_acuerdo))
        END;

        IF v_error IS NULL THEN
            v_anticipo := ROUND(v_anticipo, 2);
            v_fechas := public.vacacion_fechas_habiles(v_contrato, p_desde, p_hasta);
            BEGIN
                INSERT INTO public.vacacion_solicitud (
                    id_empresa, id_contrato, desde, hasta, fechas_habiles, dias_anticipo,
                    acuerdo_anticipo, estado, cierre_colectivo, comentario,
                    registrada_por, registrada_por_nombre,
                    respondida_en, respondida_por, respondida_por_nombre
                ) VALUES (
                    v_empresa, v_contrato, p_desde, p_hasta, v_fechas, v_anticipo,
                    v_acuerdo, CASE WHEN v_aprobar THEN 'aprobada' ELSE 'pendiente' END,
                    v_cierre, v_comentario, v_usuario, v_nombre,
                    CASE WHEN v_aprobar THEN NOW() END,
                    CASE WHEN v_aprobar THEN v_usuario END,
                    CASE WHEN v_aprobar THEN v_nombre END
                )
                RETURNING id_solicitud INTO v_solicitud;

                v_detalle := JSONB_BUILD_OBJECT(
                    'desde', p_desde, 'hasta', p_hasta,
                    'dias_habiles', CARDINALITY(v_fechas),
                    'cierre_colectivo', v_cierre,
                    'dias_anticipo', v_anticipo,
                    'acuerdo_anticipo', v_acuerdo);
                PERFORM public.vacacion_anotar(
                    v_empresa, v_contrato, v_solicitud, 'registrada', v_detalle);
                IF v_aprobar THEN
                    PERFORM public.vacacion_anotar(
                        v_empresa, v_contrato, v_solicitud, 'aprobada', v_detalle);
                END IF;
            EXCEPTION WHEN exclusion_violation THEN
                v_solicitud := NULL;
                v_error := 'Las fechas se cruzan con otra solicitud pendiente o aprobada.';
            END;
        END IF;

        id_contrato := v_contrato;
        id_solicitud := v_solicitud;
        error := v_error;
        RETURN NEXT;
    END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.vacacion_responder(
    p_id_solicitud BIGINT,
    p_aprobar BOOLEAN,
    p_motivo TEXT DEFAULT NULL,
    p_dias_anticipo NUMERIC DEFAULT 0,
    p_acuerdo_anticipo BOOLEAN DEFAULT FALSE
)
RETURNS public.vacacion_solicitud
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_solicitud public.vacacion_solicitud%ROWTYPE;
    v_motivo TEXT := NULLIF(BTRIM(p_motivo), '');
    v_anticipo NUMERIC := COALESCE(p_dias_anticipo, 0);
    v_acuerdo BOOLEAN := COALESCE(p_acuerdo_anticipo, FALSE);
    v_fechas DATE[];
    v_error TEXT;
BEGIN
    v_solicitud := public.vacacion_bloquear_solicitud(p_id_solicitud);

    IF p_aprobar IS NULL THEN
        RAISE EXCEPTION 'Indique si aprueba o rechaza la solicitud.';
    END IF;
    IF v_solicitud.estado <> 'pendiente' THEN
        RAISE EXCEPTION 'Solo se puede responder una solicitud pendiente.';
    END IF;

    IF p_aprobar THEN
        v_error := public.vacacion_problema(
            v_solicitud.id_contrato, v_solicitud.desde, v_solicitud.hasta,
            v_solicitud.id_solicitud, v_solicitud.cierre_colectivo, v_anticipo, v_acuerdo);
        IF v_error IS NOT NULL THEN
            RAISE EXCEPTION '%', v_error;
        END IF;
        -- Se recalculan: pudo cambiar un feriado propio desde que se pidió.
        v_fechas := public.vacacion_fechas_habiles(
            v_solicitud.id_contrato, v_solicitud.desde, v_solicitud.hasta);
    ELSE
        IF v_motivo IS NULL THEN
            RAISE EXCEPTION 'Indique el motivo del rechazo.';
        END IF;
        IF CHAR_LENGTH(v_motivo) > 500 THEN
            RAISE EXCEPTION 'El motivo admite hasta 500 caracteres.';
        END IF;
    END IF;

    UPDATE public.vacacion_solicitud s
       SET estado = CASE WHEN p_aprobar THEN 'aprobada' ELSE 'rechazada' END,
           fechas_habiles = CASE WHEN p_aprobar THEN v_fechas ELSE s.fechas_habiles END,
           dias_anticipo = CASE WHEN p_aprobar THEN ROUND(v_anticipo, 2) ELSE s.dias_anticipo END,
           acuerdo_anticipo = CASE WHEN p_aprobar THEN v_acuerdo ELSE s.acuerdo_anticipo END,
           motivo = CASE WHEN p_aprobar THEN NULL ELSE v_motivo END,
           respondida_en = NOW(),
           respondida_por = auth.uid(),
           respondida_por_nombre = public.erp_usuario_sesion_label()
     WHERE s.id_solicitud = p_id_solicitud
    RETURNING * INTO v_solicitud;

    PERFORM public.vacacion_anotar(
        v_solicitud.id_empresa, v_solicitud.id_contrato, v_solicitud.id_solicitud,
        v_solicitud.estado,
        CASE WHEN p_aprobar THEN JSONB_BUILD_OBJECT(
                 'desde', v_solicitud.desde, 'hasta', v_solicitud.hasta,
                 'dias_habiles', v_solicitud.dias_habiles,
                 'dias_anticipo', v_solicitud.dias_anticipo,
                 'acuerdo_anticipo', v_solicitud.acuerdo_anticipo)
             ELSE JSONB_BUILD_OBJECT(
                 'desde', v_solicitud.desde, 'hasta', v_solicitud.hasta,
                 'motivo', v_motivo)
        END);

    RETURN v_solicitud;
END;
$$;

CREATE OR REPLACE FUNCTION public.vacacion_anular(p_id_solicitud BIGINT, p_motivo TEXT)
RETURNS public.vacacion_solicitud
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_solicitud public.vacacion_solicitud%ROWTYPE;
    v_motivo TEXT := NULLIF(BTRIM(p_motivo), '');
    v_anterior TEXT;
BEGIN
    v_solicitud := public.vacacion_bloquear_solicitud(p_id_solicitud);
    v_anterior := v_solicitud.estado;

    IF v_anterior NOT IN ('pendiente', 'aprobada') THEN
        RAISE EXCEPTION 'Solo se puede anular una solicitud pendiente o aprobada.';
    END IF;
    IF v_motivo IS NULL THEN
        RAISE EXCEPTION 'Indique el motivo de la anulación.';
    END IF;
    IF CHAR_LENGTH(v_motivo) > 500 THEN
        RAISE EXCEPTION 'El motivo admite hasta 500 caracteres.';
    END IF;

    UPDATE public.vacacion_solicitud s
       SET estado = 'anulada',
           motivo = v_motivo,
           respondida_en = NOW(),
           respondida_por = auth.uid(),
           respondida_por_nombre = public.erp_usuario_sesion_label()
     WHERE s.id_solicitud = p_id_solicitud
    RETURNING * INTO v_solicitud;

    PERFORM public.vacacion_anotar(
        v_solicitud.id_empresa, v_solicitud.id_contrato, v_solicitud.id_solicitud, 'anulada',
        JSONB_BUILD_OBJECT(
            'desde', v_solicitud.desde, 'hasta', v_solicitud.hasta,
            'estado_anterior', v_anterior, 'motivo', v_motivo));

    RETURN v_solicitud;
END;
$$;

CREATE OR REPLACE FUNCTION public.vacacion_firmar_comprobante(p_id_solicitud BIGINT, p_fecha DATE)
RETURNS public.vacacion_solicitud
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_solicitud public.vacacion_solicitud%ROWTYPE;
    v_anterior DATE;
BEGIN
    v_solicitud := public.vacacion_bloquear_solicitud(p_id_solicitud);
    v_anterior := v_solicitud.comprobante_firmado_el;

    IF v_solicitud.estado <> 'aprobada' THEN
        RAISE EXCEPTION 'Solo las vacaciones aprobadas tienen comprobante.';
    END IF;
    IF p_fecha IS NULL OR NOT ISFINITE(p_fecha) THEN
        RAISE EXCEPTION 'Indique la fecha de la firma.';
    END IF;
    IF p_fecha > (NOW() AT TIME ZONE 'America/Santiago')::DATE THEN
        RAISE EXCEPTION 'La fecha de la firma no puede ser futura.';
    END IF;
    IF p_fecha < v_solicitud.solicitada_el THEN
        RAISE EXCEPTION 'La fecha de la firma no puede ser anterior a la solicitud.';
    END IF;

    UPDATE public.vacacion_solicitud s
       SET comprobante_firmado_el = p_fecha
     WHERE s.id_solicitud = p_id_solicitud
    RETURNING * INTO v_solicitud;

    PERFORM public.vacacion_anotar(
        v_solicitud.id_empresa, v_solicitud.id_contrato, v_solicitud.id_solicitud,
        'comprobante_firmado',
        JSONB_BUILD_OBJECT('fecha', p_fecha, 'fecha_anterior', v_anterior));

    RETURN v_solicitud;
END;
$$;

CREATE OR REPLACE FUNCTION public.vacacion_guardar_datos(
    p_id_contrato INTEGER,
    p_cuenta_desde DATE,
    p_dias_anuales INTEGER,
    p_saldo_inicial_fecha DATE,
    p_saldo_inicial_dias NUMERIC,
    p_meses_otros_empleadores INTEGER,
    p_meses_misma_empresa INTEGER,
    p_acreditado_el DATE
)
RETURNS public.vacacion_contrato
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_empresa INTEGER := public.vacacion_exigir_edicion();
    v_hoy DATE := (NOW() AT TIME ZONE 'America/Santiago')::DATE;
    v_dias_anuales INTEGER := COALESCE(p_dias_anuales, 15);
    v_otros INTEGER := COALESCE(p_meses_otros_empleadores, 0);
    v_misma INTEGER := COALESCE(p_meses_misma_empresa, 0);
    v_antes JSONB;
    v_datos public.vacacion_contrato%ROWTYPE;
BEGIN
    IF public.sec_contrato_tenant_ok(p_id_contrato) IS NOT TRUE THEN
        RAISE EXCEPTION 'Trabajador no encontrado.';
    END IF;
    IF v_dias_anuales NOT IN (15, 20) THEN
        RAISE EXCEPTION 'Los días anuales deben ser 15 o 20.';
    END IF;
    IF v_otros NOT BETWEEN 0 AND 720 OR v_misma NOT BETWEEN 0 AND 720 THEN
        RAISE EXCEPTION 'Los meses trabajados deben estar entre 0 y 720.';
    END IF;
    IF (p_saldo_inicial_fecha IS NULL) <> (p_saldo_inicial_dias IS NULL) THEN
        RAISE EXCEPTION 'El saldo inicial necesita la fecha y los días.';
    END IF;
    IF p_saldo_inicial_dias NOT BETWEEN -60 AND 400 THEN
        RAISE EXCEPTION 'El saldo inicial debe estar entre -60 y 400 días.';
    END IF;
    IF NOT ISFINITE(p_saldo_inicial_fecha) THEN
        RAISE EXCEPTION 'La fecha del saldo inicial no es válida.';
    END IF;
    IF NOT ISFINITE(p_cuenta_desde) THEN
        RAISE EXCEPTION 'La fecha desde la que se cuenta no es válida.';
    END IF;
    IF NOT ISFINITE(p_acreditado_el) THEN
        RAISE EXCEPTION 'La fecha de acreditación no es válida.';
    END IF;
    IF p_acreditado_el > v_hoy THEN
        RAISE EXCEPTION 'La fecha de acreditación no puede ser futura.';
    END IF;
    IF p_saldo_inicial_fecha > v_hoy THEN
        RAISE EXCEPTION 'La fecha del saldo inicial no puede ser futura.';
    END IF;
    IF p_cuenta_desde > v_hoy THEN
        RAISE EXCEPTION 'La fecha desde la que se cuenta no puede ser futura.';
    END IF;
    IF v_otros > 0 AND p_acreditado_el IS NULL THEN
        RAISE EXCEPTION 'Indique la fecha en que se acreditaron los años con otros empleadores.';
    END IF;

    -- El registro de solicitudes lee la fecha del saldo inicial.
    PERFORM 1 FROM public.contrato c WHERE c.id_contrato = p_id_contrato FOR UPDATE;

    -- El saldo parte antes o después de unas vacaciones, no a la mitad.
    IF EXISTS (
        SELECT 1 FROM public.vacacion_solicitud s
         WHERE s.id_contrato = p_id_contrato
           AND s.estado IN ('pendiente', 'aprobada')
           AND s.desde < p_saldo_inicial_fecha
           AND p_saldo_inicial_fecha <= s.hasta
    ) THEN
        RAISE EXCEPTION 'Esa fecha cae dentro de unas vacaciones registradas. Use la fecha en que empiezan u otra anterior.';
    END IF;

    SELECT TO_JSONB(v) - ARRAY['id_empresa', 'id_contrato', 'actualizado_en',
                               'actualizado_por', 'actualizado_por_nombre']
      INTO v_antes
      FROM public.vacacion_contrato v
     WHERE v.id_contrato = p_id_contrato;

    INSERT INTO public.vacacion_contrato AS v (
        id_contrato, id_empresa, cuenta_desde, dias_anuales, saldo_inicial_fecha,
        saldo_inicial_dias, meses_otros_empleadores, meses_misma_empresa, acreditado_el,
        actualizado_en, actualizado_por, actualizado_por_nombre
    ) VALUES (
        p_id_contrato, v_empresa, p_cuenta_desde, v_dias_anuales, p_saldo_inicial_fecha,
        p_saldo_inicial_dias, v_otros, v_misma, p_acreditado_el,
        NOW(), auth.uid(), public.erp_usuario_sesion_label()
    )
    ON CONFLICT (id_contrato) DO UPDATE SET
        cuenta_desde = EXCLUDED.cuenta_desde,
        dias_anuales = EXCLUDED.dias_anuales,
        saldo_inicial_fecha = EXCLUDED.saldo_inicial_fecha,
        saldo_inicial_dias = EXCLUDED.saldo_inicial_dias,
        meses_otros_empleadores = EXCLUDED.meses_otros_empleadores,
        meses_misma_empresa = EXCLUDED.meses_misma_empresa,
        acreditado_el = EXCLUDED.acreditado_el,
        actualizado_en = EXCLUDED.actualizado_en,
        actualizado_por = EXCLUDED.actualizado_por,
        actualizado_por_nombre = EXCLUDED.actualizado_por_nombre
    RETURNING * INTO v_datos;

    PERFORM public.vacacion_anotar(
        v_empresa, p_id_contrato, NULL, 'datos_actualizados',
        JSONB_BUILD_OBJECT(
            'antes', v_antes,
            'despues', TO_JSONB(v_datos) - ARRAY['id_empresa', 'id_contrato', 'actualizado_en',
                                                 'actualizado_por', 'actualizado_por_nombre']));

    RETURN v_datos;
END;
$$;

-- No recalcula solicitudes aprobadas: sus días quedaron fijos.
CREATE OR REPLACE FUNCTION public.vacacion_guardar_feriado(
    p_fecha DATE,
    p_nombre TEXT,
    p_id_sucursal INTEGER DEFAULT NULL
)
RETURNS public.vacacion_feriado
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_empresa INTEGER := public.vacacion_exigir_edicion();
    v_nombre TEXT := BTRIM(COALESCE(p_nombre, ''));
    v_anterior TEXT;
    v_feriado public.vacacion_feriado%ROWTYPE;
BEGIN
    IF p_fecha IS NULL OR NOT ISFINITE(p_fecha)
       OR EXTRACT(YEAR FROM p_fecha) NOT BETWEEN 1900 AND 2999 THEN
        RAISE EXCEPTION 'Indique una fecha válida.';
    END IF;
    IF CHAR_LENGTH(v_nombre) NOT BETWEEN 1 AND 80 THEN
        RAISE EXCEPTION 'El nombre del feriado debe tener entre 1 y 80 caracteres.';
    END IF;
    IF p_id_sucursal IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.sucursal su
         WHERE su.id_sucursal = p_id_sucursal AND su.id_empresa = v_empresa
    ) THEN
        RAISE EXCEPTION 'Sucursal no encontrada.';
    END IF;
    IF EXTRACT(ISODOW FROM p_fecha) >= 6 THEN
        RAISE EXCEPTION 'La fecha cae en sábado o domingo: esos días ya no se cuentan.';
    END IF;
    IF p_fecha IN (SELECT public.feriados_legales_chile(EXTRACT(YEAR FROM p_fecha)::INTEGER)) THEN
        RAISE EXCEPTION 'Esa fecha ya es feriado legal.';
    END IF;

    SELECT f.nombre INTO v_anterior
      FROM public.vacacion_feriado f
     WHERE f.id_empresa = v_empresa AND f.fecha = p_fecha
       AND f.id_sucursal IS NOT DISTINCT FROM p_id_sucursal;

    INSERT INTO public.vacacion_feriado (id_empresa, fecha, nombre, id_sucursal)
    VALUES (v_empresa, p_fecha, v_nombre, p_id_sucursal)
    ON CONFLICT ON CONSTRAINT uq_vacacion_feriado DO UPDATE SET nombre = EXCLUDED.nombre
    RETURNING * INTO v_feriado;

    PERFORM public.vacacion_anotar(
        v_empresa, NULL, NULL, 'feriado_guardado',
        JSONB_BUILD_OBJECT(
            'id_feriado', v_feriado.id_feriado, 'fecha', p_fecha, 'nombre', v_nombre,
            'id_sucursal', p_id_sucursal, 'nombre_anterior', v_anterior));

    RETURN v_feriado;
END;
$$;

CREATE OR REPLACE FUNCTION public.vacacion_eliminar_feriado(p_id_feriado BIGINT)
RETURNS VOID
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_empresa INTEGER := public.vacacion_exigir_edicion();
    v_feriado public.vacacion_feriado%ROWTYPE;
BEGIN
    DELETE FROM public.vacacion_feriado f
     WHERE f.id_feriado = p_id_feriado AND f.id_empresa = v_empresa
    RETURNING * INTO v_feriado;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Feriado no encontrado.';
    END IF;

    PERFORM public.vacacion_anotar(
        v_empresa, NULL, NULL, 'feriado_eliminado',
        JSONB_BUILD_OBJECT(
            'id_feriado', v_feriado.id_feriado, 'fecha', v_feriado.fecha,
            'nombre', v_feriado.nombre, 'id_sucursal', v_feriado.id_sucursal));
END;
$$;

-- SECURITY DEFINER porque lee licencia_medica; entrega solo cuentas por mes.
-- Dictamen DT 6256/279 de 1995: la licencia suspende el feriado.
CREATE OR REPLACE FUNCTION public.vacacion_dias_por_mes(p_desde DATE, p_hasta DATE)
RETURNS TABLE (id_solicitud BIGINT, id_contrato INTEGER, mes TEXT, dias INTEGER, suspendidos INTEGER)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
#variable_conflict use_column
DECLARE
    v_empresa INTEGER := public.current_user_empresa_id();
    v_desde DATE;
    v_hasta DATE;
BEGIN
    IF public.sec_puede_ver('empleados', 'liquidaciones') IS NOT TRUE OR v_empresa IS NULL THEN
        RAISE EXCEPTION 'Su perfil no tiene acceso a Vacaciones.' USING ERRCODE = '42501';
    END IF;
    IF p_desde IS NULL OR p_hasta IS NULL
       OR NOT ISFINITE(p_desde) OR NOT ISFINITE(p_hasta) OR p_hasta < p_desde THEN
        RAISE EXCEPTION 'Ingrese un período válido.';
    END IF;
    -- Solo meses completos: consultando día por día, los suspendidos revelarían las
    -- fechas exactas de una licencia a quien no puede ver Licencias.
    v_desde := DATE_TRUNC('month', p_desde::TIMESTAMP)::DATE;
    v_hasta := (DATE_TRUNC('month', p_hasta::TIMESTAMP) + INTERVAL '1 month - 1 day')::DATE;

    RETURN QUERY
    SELECT s.id_solicitud,
           s.id_contrato,
           TO_CHAR(f.fecha, 'YYYY-MM'),
           (COUNT(*) FILTER (WHERE NOT x.suspendida))::INTEGER,
           (COUNT(*) FILTER (WHERE x.suspendida))::INTEGER
      FROM public.vacacion_solicitud s
     CROSS JOIN LATERAL UNNEST(s.fechas_habiles) AS f (fecha)
     CROSS JOIN LATERAL (
           SELECT EXISTS (
               SELECT 1 FROM public.vacacion_licencias(s.id_contrato) l
                WHERE f.fecha BETWEEN l.desde AND l.hasta
           ) AS suspendida
     ) AS x
     WHERE s.id_empresa = v_empresa
       AND s.estado = 'aprobada'
       AND s.desde <= v_hasta
       AND s.hasta >= v_desde
       AND f.fecha BETWEEN v_desde AND v_hasta
     GROUP BY s.id_solicitud, s.id_contrato, TO_CHAR(f.fecha, 'YYYY-MM')
     ORDER BY 1, 3;
END;
$$;

-- -----------------------------------------------------------------------------
-- 6. Quién puede ejecutar qué
--    Supabase otorga EXECUTE por defecto a anon y authenticated: se quita primero.
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    f RECORD;
    c_rpc CONSTANT TEXT[] := ARRAY[
        'vacacion_revisar', 'vacacion_registrar', 'vacacion_responder', 'vacacion_anular',
        'vacacion_firmar_comprobante', 'vacacion_guardar_datos', 'vacacion_guardar_feriado',
        'vacacion_eliminar_feriado', 'vacacion_dias_por_mes'];
    c_internas CONSTANT TEXT[] := ARRAY[
        'feriados_legales_chile', 'vacacion_fechas_habiles', 'vacacion_licencias',
        'vacacion_error_fechas', 'vacacion_problema', 'vacacion_exigir_edicion',
        'vacacion_anotar', 'vacacion_bloquear_solicitud'];
BEGIN
    FOR f IN
        SELECT p.oid::REGPROCEDURE AS firma, p.proname
          FROM pg_proc p
         WHERE p.pronamespace = 'public'::REGNAMESPACE
           AND p.proname = ANY (c_rpc || c_internas)
    LOOP
        EXECUTE FORMAT('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f.firma);
        IF f.proname = ANY (c_rpc) THEN
            EXECUTE FORMAT('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', f.firma);
        END IF;
    END LOOP;
END;
$$;

-- -----------------------------------------------------------------------------
-- 7. Tablas antiguas: se conservan, pero la app ya no las escribe
-- -----------------------------------------------------------------------------
REVOKE INSERT, UPDATE, DELETE ON public.vacacion_movimiento FROM authenticated, anon;
REVOKE INSERT, UPDATE, DELETE ON public.vacacion_saldo FROM authenticated, anon;

NOTIFY pgrst, 'reload schema';

-- -----------------------------------------------------------------------------
-- 8. Smoke
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_tabla TEXT;
    v_rpc REGPROCEDURE;
BEGIN
    FOREACH v_tabla IN ARRAY ARRAY['vacacion_contrato', 'vacacion_solicitud',
                                   'vacacion_historial', 'vacacion_feriado'] LOOP
        IF NOT (SELECT relrowsecurity AND relforcerowsecurity FROM pg_class
                 WHERE oid = ('public.' || v_tabla)::REGCLASS) THEN
            RAISE EXCEPTION 'VAC-01 smoke: % sin RLS', v_tabla;
        END IF;
        IF has_table_privilege('authenticated', 'public.' || v_tabla,
                               'INSERT, UPDATE, DELETE, TRUNCATE') THEN
            RAISE EXCEPTION 'VAC-01 smoke: la app puede escribir %', v_tabla;
        END IF;
        IF has_table_privilege('anon', 'public.' || v_tabla, 'SELECT') THEN
            RAISE EXCEPTION 'VAC-01 smoke: anon puede leer %', v_tabla;
        END IF;
    END LOOP;

    FOR v_rpc IN
        SELECT p.oid::REGPROCEDURE FROM pg_proc p
         WHERE p.pronamespace = 'public'::REGNAMESPACE
           AND (p.proname LIKE 'vacacion\_%' OR p.proname = 'feriados_legales_chile')
    LOOP
        IF has_function_privilege('anon', v_rpc, 'EXECUTE') THEN
            RAISE EXCEPTION 'VAC-01 smoke: anon puede ejecutar %', v_rpc;
        END IF;
    END LOOP;
    IF has_function_privilege('authenticated',
           'public.vacacion_problema(integer, date, date, bigint, boolean, numeric, boolean)',
           'EXECUTE')
       OR has_function_privilege('authenticated', 'public.vacacion_licencias(integer)', 'EXECUTE')
       OR has_function_privilege('authenticated',
           'public.vacacion_anotar(integer, integer, bigint, text, jsonb)', 'EXECUTE') THEN
        RAISE EXCEPTION 'VAC-01 smoke: la app puede ejecutar auxiliares internas';
    END IF;

    -- Viernes Santo 2026, San Pedro en lunes, Iglesias Evangélicas corrido en 2023
    -- y el puente del 17 de septiembre de 2027.
    IF (SELECT COUNT(*) FROM public.feriados_legales_chile(2026) f
         WHERE f IN (DATE '2026-04-03', DATE '2026-06-29')) <> 2
       OR DATE '2023-10-27' NOT IN (SELECT public.feriados_legales_chile(2023))
       OR DATE '2027-09-17' NOT IN (SELECT public.feriados_legales_chile(2027)) THEN
        RAISE EXCEPTION 'VAC-01 smoke: feriados legales mal calculados';
    END IF;
END;
$$;

COMMIT;
