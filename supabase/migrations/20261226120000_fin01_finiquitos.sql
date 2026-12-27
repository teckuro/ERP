-- =============================================================================
-- FIN-01 — Módulo Finiquitos: término del contrato, cálculo, firma y pago
-- Fecha: 2026-12-26
--
-- Problema:
--   - La tabla antigua finiquito guarda montos sueltos que se pueden escribir desde la API:
--     no dice cómo se calculó, quién lo aprobó ni si se pagó.
--
-- Cambio:
--   - Dos tablas: finiquito_contrato e historial. La app solo lee.
--   - Toda escritura pasa por RPC que comprueban permiso, empresa, estado y reglas.
--   - El servidor calcula las líneas y los totales con las mismas reglas que
--     src/app/features/finiquitos/rules (calculo-finiquito y plazo-finiquito).
--   - La tabla antigua se conserva, pero la app ya no puede escribirla.
--
-- Depende de VAC-01 (20261225120000_vac01_vacaciones.sql).
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '10s';
SET LOCAL search_path = public;
SELECT pg_advisory_xact_lock(hashtext('FIN-01'));

DO $$
BEGIN
    IF TO_REGCLASS('public.vacacion_solicitud') IS NULL
       OR TO_REGCLASS('public.vacacion_feriado') IS NULL
       OR TO_REGPROCEDURE('public.feriados_legales_chile(integer)') IS NULL
       OR TO_REGPROCEDURE('public.vacacion_licencias(integer)') IS NULL THEN
        RAISE EXCEPTION 'FIN-01 necesita VAC-01: aplique primero 20261225120000_vac01_vacaciones.sql.';
    END IF;
END;
$$;

-- -----------------------------------------------------------------------------
-- 1. Tablas
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.finiquito_contrato (
    id_finiquito              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_empresa                INTEGER NOT NULL REFERENCES public.empresa (id_empresa),
    -- Sin cascada: un contrato con finiquito no se borra.
    id_contrato               INTEGER NOT NULL REFERENCES public.contrato (id_contrato),
    estado                    TEXT NOT NULL DEFAULT 'revision'
                              CHECK (estado IN ('revision', 'aprobado', 'firmado', 'pagado', 'anulado')),
    -- Mismos códigos que contrato.causal_termino_lre.
    causal                    SMALLINT NOT NULL
                              CHECK (causal IN (3, 4, 5, 6, 7, 8, 11, 12, 13, 14, 15, 16, 18, 19,
                                                20, 24, 25, 26, 27, 28, 29)),
    termino                   DATE NOT NULL,
    aviso_anticipado          BOOLEAN NOT NULL DEFAULT FALSE,
    fecha_pago_prevista       DATE NOT NULL,
    saldo_vacaciones          NUMERIC(7,2) NOT NULL DEFAULT 0,
    remuneracion_vacaciones   NUMERIC(12,0) CHECK (remuneracion_vacaciones >= 0),
    remuneracion_vacaciones_manual BOOLEAN NOT NULL DEFAULT FALSE,
    base_indemnizacion        NUMERIC(12,0) CHECK (base_indemnizacion >= 0),
    base_manual               BOOLEAN NOT NULL DEFAULT FALSE,
    uf                        NUMERIC(14,4),
    uf_periodo                TEXT,
    aporte_cesantia           NUMERIC(12,0) NOT NULL DEFAULT 0 CHECK (aporte_cesantia >= 0),
    prestamos                 NUMERIC(12,0) NOT NULL DEFAULT 0 CHECK (prestamos >= 0),
    otro_pago                 NUMERIC(12,0) NOT NULL DEFAULT 0 CHECK (otro_pago >= 0),
    otro_pago_glosa           TEXT CHECK (CHAR_LENGTH(otro_pago_glosa) <= 120),
    -- Sin FK: la nómina puede rehacer sus liquidaciones; se revisa al aprobar y al pagar.
    id_liquidacion_trabajador BIGINT,
    liquido_ultimo_mes        NUMERIC(12,0) NOT NULL DEFAULT 0 CHECK (liquido_ultimo_mes >= 0),
    lineas                    JSONB NOT NULL DEFAULT '{"haberes": [], "descuentos": []}'::JSONB,
    total_haberes             NUMERIC(12,0) NOT NULL DEFAULT 0 CHECK (total_haberes >= 0),
    total_descuentos          NUMERIC(12,0) NOT NULL DEFAULT 0 CHECK (total_descuentos >= 0),
    total                     NUMERIC(12,0) NOT NULL DEFAULT 0,
    aviso_enviado             BOOLEAN NOT NULL DEFAULT FALSE,
    cotizaciones_pagadas      BOOLEAN NOT NULL DEFAULT FALSE,
    alimentos_revisado        BOOLEAN NOT NULL DEFAULT FALSE,
    plazo_pago                DATE NOT NULL,
    termino_anterior          DATE,
    causal_anterior           SMALLINT,
    firmado_el                DATE,
    firmado_ante              TEXT CHECK (firmado_ante IN ('notario', 'inspeccion', 'mi_dt',
                                                           'registro_civil', 'sindicato',
                                                           'municipal', 'recibo')),
    -- Solo en fallecimiento: quién recibe el pago.
    recibe                    TEXT CHECK (CHAR_LENGTH(recibe) <= 160),
    reserva_derechos          TEXT CHECK (CHAR_LENGTH(reserva_derechos) <= 1000),
    pagado_el                 DATE,
    forma_pago                TEXT CHECK (forma_pago IN ('transferencia', 'cheque', 'efectivo')),
    motivo_anulacion          TEXT CHECK (CHAR_LENGTH(motivo_anulacion) <= 500),
    creado_en                 TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    creado_por                UUID,
    creado_por_nombre         TEXT,
    -- Último guardado: los cambios de vacaciones posteriores obligan a editar.
    actualizado_en            TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    aprobado_en               TIMESTAMPTZ,
    aprobado_por              UUID,
    aprobado_por_nombre       TEXT,
    CONSTRAINT chk_finiquito_contrato_total
        CHECK (total = total_haberes - total_descuentos AND total >= 0),
    CONSTRAINT chk_finiquito_contrato_glosa
        CHECK (otro_pago = 0 OR NULLIF(BTRIM(otro_pago_glosa), '') IS NOT NULL),
    CONSTRAINT chk_finiquito_contrato_firma
        CHECK (estado NOT IN ('firmado', 'pagado')
               OR (firmado_el IS NOT NULL AND firmado_ante IS NOT NULL)),
    CONSTRAINT chk_finiquito_contrato_pago
        CHECK (estado <> 'pagado' OR (pagado_el IS NOT NULL AND forma_pago IS NOT NULL)),
    CONSTRAINT chk_finiquito_contrato_anulacion
        CHECK (estado <> 'anulado' OR motivo_anulacion IS NOT NULL)
);

-- Sin FK a contrato ni a finiquito: el historial sobrevive a lo que describe.
CREATE TABLE IF NOT EXISTS public.finiquito_historial (
    id_historial   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_empresa     INTEGER NOT NULL REFERENCES public.empresa (id_empresa),
    id_contrato    INTEGER,
    id_finiquito   BIGINT,
    accion         TEXT NOT NULL
                   CHECK (accion IN ('creado', 'editado', 'aprobado', 'devuelto', 'firmado',
                                     'pagado', 'anulado', 'eliminado')),
    detalle        JSONB NOT NULL DEFAULT '{}'::JSONB,
    usuario_id     UUID,
    usuario_nombre TEXT,
    creado_en      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- La hora real del cambio, no la del inicio de la transacción: así se compara con el
-- último guardado del finiquito aunque las dos operaciones se hayan esperado.
ALTER TABLE public.vacacion_historial ALTER COLUMN creado_en SET DEFAULT clock_timestamp();

CREATE UNIQUE INDEX IF NOT EXISTS uq_finiquito_contrato_vivo
    ON public.finiquito_contrato (id_contrato) WHERE estado <> 'anulado';
CREATE INDEX IF NOT EXISTS idx_finiquito_contrato_empresa
    ON public.finiquito_contrato (id_empresa, termino DESC);
CREATE INDEX IF NOT EXISTS idx_finiquito_contrato_contrato
    ON public.finiquito_contrato (id_contrato);
CREATE INDEX IF NOT EXISTS idx_finiquito_contrato_liquidacion
    ON public.finiquito_contrato (id_liquidacion_trabajador);
CREATE INDEX IF NOT EXISTS idx_finiquito_historial_empresa
    ON public.finiquito_historial (id_empresa, creado_en DESC);
CREATE INDEX IF NOT EXISTS idx_finiquito_historial_contrato
    ON public.finiquito_historial (id_contrato);
CREATE INDEX IF NOT EXISTS idx_finiquito_historial_finiquito
    ON public.finiquito_historial (id_finiquito);

-- -----------------------------------------------------------------------------
-- 2. La app solo lee, y solo su empresa
--    Supabase otorga todo por defecto en tablas nuevas: se quita explícitamente.
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_tabla TEXT;
BEGIN
    FOREACH v_tabla IN ARRAY ARRAY['finiquito_contrato', 'finiquito_historial'] LOOP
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
    public.finiquito_contrato_id_finiquito_seq,
    public.finiquito_historial_id_historial_seq
    FROM PUBLIC, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 3. Cálculo: réplica de src/app/features/finiquitos/rules (si cambia una, cambia la otra)
-- -----------------------------------------------------------------------------
-- Art. 177: décimo día hábil desde el siguiente al término; el sábado es hábil.
CREATE OR REPLACE FUNCTION public.finiquito_plazo_pago(p_termino DATE)
RETURNS DATE
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
    v_fecha DATE := p_termino;
    v_quedan INTEGER := 10;
BEGIN
    IF p_termino IS NULL OR NOT ISFINITE(p_termino)
       OR EXTRACT(YEAR FROM p_termino) NOT BETWEEN 1900 AND 2999 THEN
        RETURN NULL;
    END IF;
    WHILE v_quedan > 0 LOOP
        v_fecha := v_fecha + 1;
        IF EXTRACT(ISODOW FROM v_fecha) <> 7
           AND v_fecha NOT IN (SELECT public.feriados_legales_chile(EXTRACT(YEAR FROM v_fecha)::INTEGER)) THEN
            v_quedan := v_quedan - 1;
        END IF;
    END LOOP;
    RETURN v_fecha;
END;
$$;

-- Fecha aaaa-mm-dd entre 1900 y 2999, o NULL si no lo es.
CREATE OR REPLACE FUNCTION public.finiquito_fecha(p_texto TEXT)
RETURNS DATE
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
BEGIN
    IF p_texto ~ '^(19|2[0-9])[0-9]{2}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$' THEN
        RETURN p_texto::DATE;
    END IF;
    RETURN NULL;
EXCEPTION WHEN datetime_field_overflow THEN
    RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.finiquito_texto_numero(p_valor NUMERIC, p_uno TEXT, p_varios TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
    SELECT REPLACE(TRIM_SCALE(p_valor)::TEXT, '.', ',') || ' '
           || CASE WHEN p_valor = 1 THEN p_uno ELSE p_varios END;
$$;

CREATE OR REPLACE FUNCTION public.finiquito_linea(
    p_clave TEXT, p_titulo TEXT, p_monto NUMERIC, p_detalle TEXT
)
RETURNS JSONB
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
    -- Sin líneas en 0.
    SELECT CASE WHEN ROUND(p_monto) > 0 THEN
        JSONB_BUILD_ARRAY(JSONB_BUILD_OBJECT(
            'clave', p_clave, 'titulo', p_titulo, 'monto', ROUND(p_monto), 'detalle', p_detalle))
    ELSE '[]'::JSONB END;
$$;

CREATE OR REPLACE FUNCTION public.finiquito_aviso(p_clave TEXT, p_texto TEXT, p_bloquea BOOLEAN)
RETURNS JSONB
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
    SELECT JSONB_BUILD_OBJECT('clave', p_clave, 'texto', p_texto, 'bloquea', p_bloquea);
$$;

-- Misma entrada y salida que calcularFiniquito (claves en camelCase).
CREATE OR REPLACE FUNCTION public.finiquito_calculo(p_entrada JSONB)
RETURNS JSONB
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
    v_inicio DATE := public.finiquito_fecha(p_entrada ->> 'inicio');
    v_termino DATE := public.finiquito_fecha(p_entrada ->> 'termino');
    v_causal INTEGER := (p_entrada ->> 'causal')::INTEGER;
    v_casa BOOLEAN := COALESCE((p_entrada ->> 'casaParticular')::BOOLEAN, FALSE);
    v_con_aviso_previo BOOLEAN := COALESCE((p_entrada ->> 'avisoConAnticipacion')::BOOLEAN, FALSE);
    v_horas NUMERIC := (p_entrada ->> 'horasSemanales')::NUMERIC;
    v_licencia BOOLEAN := COALESCE((p_entrada ->> 'conLicencia')::BOOLEAN, FALSE);
    v_base NUMERIC := (p_entrada ->> 'base')::NUMERIC;
    v_uf NUMERIC := (p_entrada ->> 'uf')::NUMERIC;
    v_saldo_entrada NUMERIC := (p_entrada ->> 'saldoVacaciones')::NUMERIC;
    v_remuneracion NUMERIC := (p_entrada ->> 'remuneracionVacaciones')::NUMERIC;
    v_propios DATE[] := ARRAY(SELECT x::DATE FROM JSONB_ARRAY_ELEMENTS_TEXT(
                              COALESCE(p_entrada -> 'feriadosPropios', '[]'::JSONB)) AS x);
    v_aporte_in NUMERIC := (p_entrada ->> 'aporteSeguroCesantia')::NUMERIC;
    v_liquido NUMERIC := (p_entrada ->> 'liquidoUltimoMes')::NUMERIC;
    v_otro NUMERIC := COALESCE((p_entrada -> 'otroPago' ->> 'monto')::NUMERIC, 0);
    v_glosa TEXT := p_entrada -> 'otroPago' ->> 'glosa';
    v_prestamos NUMERIC := (p_entrada ->> 'prestamosAnticipos')::NUMERIC;

    v_haberes JSONB := '[]';
    v_descuentos JSONB := '[]';
    v_avisos JSONB := '[]';
    v_saldo NUMERIC;
    v_corridos NUMERIC;
    v_fecha DATE;
    v_quedan INTEGER;
    v_inhabiles INTEGER := 0;
    v_al DATE;
    v_meses INTEGER := 0;
    v_dias INTEGER := 0;
    v_por_161 BOOLEAN;
    v_tiene_anios BOOLEAN;
    v_sin_tope BOOLEAN;
    v_con_anios BOOLEAN;
    v_con_aviso BOOLEAN;
    v_es_obra BOOLEAN;
    v_con_obra BOOLEAN;
    v_falta BOOLEAN;
    v_tiempo_servido NUMERIC := 0;
    v_tope NUMERIC;
    v_base_topada NUMERIC;
    v_con_tope BOOLEAN;
    v_texto_tope CONSTANT TEXT := 'Base con tope de 90 UF';
    v_texto_base TEXT;
    v_anios INTEGER;
    v_pagados INTEGER;
    v_cuantos TEXT;
    v_detalle TEXT;
    v_meses_obra INTEGER;
    v_dias_obra NUMERIC := 0;
    v_aporte NUMERIC;
    v_total_haberes NUMERIC;
    v_total_descuentos NUMERIC;
BEGIN
    IF v_inicio IS NULL OR v_termino IS NULL THEN
        v_avisos := v_avisos || public.finiquito_aviso(
            'fechas', 'Revise las fechas de inicio y término.', TRUE);
    ELSIF v_termino < v_inicio THEN
        v_avisos := v_avisos || public.finiquito_aviso(
            'fechas', 'El término es anterior al inicio del contrato.', TRUE);
    END IF;
    -- En NUMERIC, NaN e Infinity son mayores que cualquier número.
    IF EXISTS (SELECT 1 FROM UNNEST(ARRAY[v_base, v_uf, v_remuneracion, v_horas, v_aporte_in,
                                          v_liquido, v_otro, v_prestamos]) AS m
                WHERE m < 0 OR m IN ('NaN'::NUMERIC, 'Infinity'::NUMERIC))
       OR v_saldo_entrada IS NULL
       OR v_saldo_entrada IN ('NaN'::NUMERIC, 'Infinity'::NUMERIC, '-Infinity'::NUMERIC)
       OR v_aporte_in IS NULL OR v_liquido IS NULL OR v_prestamos IS NULL THEN
        v_avisos := v_avisos || public.finiquito_aviso(
            'montos', 'Revise los montos: hay valores negativos o no válidos.', TRUE);
    END IF;
    IF JSONB_ARRAY_LENGTH(v_avisos) > 0 THEN
        RETURN JSONB_BUILD_OBJECT('haberes', '[]'::JSONB, 'descuentos', '[]'::JSONB,
            'totalHaberes', 0, 'totalDescuentos', 0, 'total', 0, 'avisos', v_avisos);
    END IF;

    -- Art. 73: el saldo hábil se paga en días corridos.
    v_saldo := ROUND(v_saldo_entrada, 2);
    IF v_saldo > 0 THEN
        IF v_remuneracion IS NULL OR v_remuneracion = 0 THEN
            v_avisos := v_avisos || public.finiquito_aviso('falta-remuneracion-vacaciones',
                'Falta la remuneración para las vacaciones.', TRUE);
        ELSE
            v_fecha := v_termino;
            v_quedan := CEIL(v_saldo);
            WHILE v_quedan > 0 LOOP
                v_fecha := v_fecha + 1;
                IF EXTRACT(ISODOW FROM v_fecha) < 6
                   AND v_fecha NOT IN (SELECT public.feriados_legales_chile(EXTRACT(YEAR FROM v_fecha)::INTEGER))
                   AND NOT v_fecha = ANY (v_propios) THEN
                    v_quedan := v_quedan - 1;
                ELSE
                    v_inhabiles := v_inhabiles + 1;
                END IF;
            END LOOP;
            v_corridos := v_saldo + v_inhabiles;
            v_haberes := v_haberes || public.finiquito_linea(
                'vacaciones', 'Vacaciones pendientes', v_corridos * v_remuneracion / 30,
                public.finiquito_texto_numero(v_saldo, 'día hábil', 'días hábiles') || ', '
                || public.finiquito_texto_numero(v_corridos, 'corrido', 'corridos'));
        END IF;
    END IF;

    -- Antigüedad con el último día trabajado incluido.
    v_al := v_termino + 1;
    IF v_al > v_inicio THEN
        v_meses := (EXTRACT(YEAR FROM v_al)::INTEGER - EXTRACT(YEAR FROM v_inicio)::INTEGER) * 12
                   + EXTRACT(MONTH FROM v_al)::INTEGER - EXTRACT(MONTH FROM v_inicio)::INTEGER;
        -- Sumar meses deja el último día si ese mes no tiene el mismo.
        IF (v_inicio + MAKE_INTERVAL(months => v_meses))::DATE > v_al THEN
            v_meses := v_meses - 1;
        END IF;
        v_dias := v_al - (v_inicio + MAKE_INTERVAL(months => v_meses))::DATE;
    END IF;

    v_por_161 := COALESCE(v_causal IN (18, 19), FALSE);
    v_tiene_anios := v_por_161 AND v_meses >= 12 AND NOT v_casa;
    v_sin_tope := v_tiene_anios AND v_inicio < DATE '1981-08-14';
    v_con_anios := v_tiene_anios AND NOT v_sin_tope;
    v_con_aviso := v_por_161 AND NOT v_con_aviso_previo;
    v_es_obra := COALESCE(v_causal = 7, FALSE) AND v_meses >= 1;
    v_con_obra := v_es_obra AND v_inicio >= DATE '2019-01-01';

    v_falta := (v_con_anios OR v_con_aviso OR v_con_obra)
               AND (COALESCE(v_uf, 0) = 0 OR COALESCE(v_base, 0) = 0);
    IF v_con_anios OR v_con_aviso OR v_con_obra THEN
        IF COALESCE(v_uf, 0) = 0 THEN
            v_avisos := v_avisos || public.finiquito_aviso(
                'falta-uf', 'Falta la UF del último día del mes anterior al pago.', TRUE);
        END IF;
        IF COALESCE(v_base, 0) = 0 THEN
            v_avisos := v_avisos || public.finiquito_aviso(
                'falta-base', 'Falta la base de las indemnizaciones.', TRUE);
        END IF;
    END IF;

    IF v_uf > 0 AND v_base > 0 THEN
        v_tope := 90 * v_uf;
        v_base_topada := ROUND(LEAST(v_base, v_tope));
        v_con_tope := v_base > v_tope;
        v_texto_base := 'base de $' || TRANSLATE(TO_CHAR(v_base_topada, 'FM999,999,999,999,999,990'), ',', '.');

        IF v_con_anios THEN
            -- Art. 163: la fracción superior a seis meses cuenta como un año; tope 11.
            v_anios := v_meses / 12
                + CASE WHEN v_meses % 12 > 6 OR (v_meses % 12 = 6 AND v_dias > 0) THEN 1 ELSE 0 END;
            v_pagados := LEAST(v_anios, 11);
            v_cuantos := public.finiquito_texto_numero(v_pagados, 'año', 'años');
            v_detalle := CASE
                WHEN v_anios > 11 THEN v_cuantos || ', tope legal'
                     || CASE WHEN v_con_tope THEN '. ' || v_texto_tope ELSE '' END
                WHEN v_con_tope THEN v_cuantos || '. ' || v_texto_tope
                ELSE v_cuantos || ', ' || v_texto_base
            END;
            IF v_base_topada * v_pagados > 0 THEN
                v_tiempo_servido := v_base_topada * v_pagados;
            END IF;
            v_haberes := v_haberes || public.finiquito_linea('anios-servicio',
                'Indemnización por años de servicio', v_base_topada * v_pagados, v_detalle);
        END IF;
        IF v_con_aviso THEN
            v_haberes := v_haberes || public.finiquito_linea('aviso-previo',
                'Indemnización por aviso previo', v_base_topada,
                CASE WHEN v_con_tope THEN v_texto_tope ELSE 'Un mes, ' || v_texto_base END);
        END IF;
        IF v_con_obra THEN
            v_meses_obra := v_meses + CASE WHEN v_dias > 15 THEN 1 ELSE 0 END;
            -- Cada mes suma los días del tramo vigente el día 1 del mes calendario en que parte.
            FOR k IN 0 .. v_meses_obra - 1 LOOP
                v_fecha := DATE_TRUNC('month', v_inicio + MAKE_INTERVAL(months => k))::DATE;
                v_dias_obra := v_dias_obra + CASE
                    WHEN v_fecha >= DATE '2022-01-01' THEN 2.5
                    WHEN v_fecha >= DATE '2021-07-01' THEN 2
                    WHEN v_fecha >= DATE '2020-07-01' THEN 1.5
                    ELSE 1
                END;
            END LOOP;
            v_tiempo_servido := ROUND(v_base_topada * v_dias_obra / 30);
            v_haberes := v_haberes || public.finiquito_linea('obra-faena',
                'Indemnización por obra o faena', v_base_topada * v_dias_obra / 30,
                public.finiquito_texto_numero(v_meses_obra, 'mes', 'meses') || ', '
                || public.finiquito_texto_numero(v_dias_obra, 'día', 'días') || ' de remuneración'
                || CASE WHEN v_con_tope THEN '. ' || v_texto_tope ELSE '' END);
        END IF;
    END IF;

    v_haberes := v_haberes || public.finiquito_linea(
        'liquido-mes', 'Líquido del último mes', v_liquido, 'Pendiente de pago');
    IF p_entrada -> 'otroPago' ->> 'monto' IS NOT NULL AND ROUND(v_otro) > 0 THEN
        v_haberes := v_haberes || public.finiquito_linea(
            'otro-pago', 'Otro pago acordado', v_otro, v_glosa);
        v_avisos := v_avisos || public.finiquito_aviso(
            'otro-pago', 'El otro pago acordado puede tributar.', FALSE);
    END IF;

    -- Art. 13 Ley 19.728: solo se imputa a la indemnización por tiempo servido.
    v_aporte := LEAST(ROUND(v_aporte_in), v_tiempo_servido);
    v_descuentos := v_descuentos || public.finiquito_linea(
        'aporte-cesantia', 'Aporte de la empresa al seguro de cesantía', v_aporte,
        CASE WHEN v_aporte < ROUND(v_aporte_in) THEN 'Hasta el monto de la indemnización'
             ELSE 'Art. 13 Ley 19.728' END);
    IF v_aporte > 0 THEN
        v_avisos := v_avisos || public.finiquito_aviso('descuento-cesantia',
            'Si un tribunal declara injustificado el despido, el descuento del seguro de cesantía se devuelve.',
            FALSE);
    END IF;
    IF ROUND(v_aporte_in) > 0 AND NOT v_tiene_anios AND NOT v_con_obra THEN
        v_avisos := v_avisos || public.finiquito_aviso('aporte-sin-indemnizacion',
            'El aporte al seguro de cesantía no se descuenta: no hay indemnización que lo permita.',
            FALSE);
    END IF;
    v_descuentos := v_descuentos || public.finiquito_linea(
        'prestamos-anticipos', 'Préstamos y anticipos', v_prestamos, 'Saldo pendiente');

    IF v_licencia AND v_por_161 THEN
        v_avisos := v_avisos || public.finiquito_aviso('licencia-medica',
            'La persona tiene licencia médica el día del término: no puede usar esta causal.', TRUE);
    END IF;
    IF v_saldo < 0 THEN
        v_avisos := v_avisos || public.finiquito_aviso('saldo-negativo',
            'El saldo de vacaciones es negativo. No se descuenta solo: pida acuerdo.', FALSE);
    END IF;
    IF (v_por_161 OR v_con_obra) AND v_horas <= 30 THEN
        v_avisos := v_avisos || public.finiquito_aviso('jornada-parcial',
            'Jornada parcial: revise el art. 40 bis D, puede corresponder un promedio mayor.', FALSE);
    END IF;
    IF v_por_161 AND v_casa THEN
        v_avisos := v_avisos || public.finiquito_aviso('casa-particular',
            'Casa particular: la indemnización por años se paga con el fondo de la AFP.', FALSE);
    END IF;
    IF v_sin_tope THEN
        v_avisos := v_avisos || public.finiquito_aviso('anterior-1981',
            'Contrato anterior al 14-08-1981: no tiene tope de años y el sistema no lo calcula.', TRUE);
    END IF;
    IF v_es_obra AND NOT v_con_obra THEN
        v_avisos := v_avisos || public.finiquito_aviso('obra-anterior-2019',
            'Contrato por obra anterior a 2019: no tiene indemnización por obra o faena.', FALSE);
    END IF;
    IF v_causal = 20 THEN
        v_avisos := v_avisos || public.finiquito_aviso('liquidacion-concursal',
            'El sistema no calcula las indemnizaciones del art. 163 bis.', FALSE);
    END IF;
    IF v_causal = 5 THEN
        v_avisos := v_avisos || public.finiquito_aviso(
            'muerte', 'Revise a quién se paga (art. 60).', FALSE);
    END IF;

    SELECT COALESCE(SUM((l ->> 'monto')::NUMERIC), 0) INTO v_total_haberes
      FROM JSONB_ARRAY_ELEMENTS(v_haberes) AS l;
    SELECT COALESCE(SUM((l ->> 'monto')::NUMERIC), 0) INTO v_total_descuentos
      FROM JSONB_ARRAY_ELEMENTS(v_descuentos) AS l;
    IF NOT v_falta AND v_total_descuentos > v_total_haberes THEN
        v_avisos := v_avisos || public.finiquito_aviso(
            'descuentos-mayores', 'Los descuentos superan a los haberes.', TRUE);
    END IF;

    RETURN JSONB_BUILD_OBJECT(
        'haberes', v_haberes,
        'descuentos', v_descuentos,
        'totalHaberes', v_total_haberes,
        'totalDescuentos', v_total_descuentos,
        'total', v_total_haberes - v_total_descuentos,
        'avisos', v_avisos);
END;
$$;

-- -----------------------------------------------------------------------------
-- 4. Auxiliares internas
-- -----------------------------------------------------------------------------
-- Permiso de escritura y empresa: falla cerrado. Devuelve la empresa de la sesión.
CREATE OR REPLACE FUNCTION public.finiquito_exigir_edicion()
RETURNS INTEGER
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
    v_empresa INTEGER;
BEGIN
    IF public.sec_permiso_modulo_escritura_ok('empleados') IS NOT TRUE THEN
        RAISE EXCEPTION 'Su perfil no puede modificar Finiquitos.' USING ERRCODE = '42501';
    END IF;
    v_empresa := public.current_user_empresa_id();
    IF v_empresa IS NULL THEN
        RAISE EXCEPTION 'Su perfil no puede modificar Finiquitos.' USING ERRCODE = '42501';
    END IF;
    RETURN v_empresa;
END;
$$;

CREATE OR REPLACE FUNCTION public.finiquito_anotar(
    p_fila public.finiquito_contrato,
    p_accion TEXT,
    p_detalle JSONB
)
RETURNS VOID
LANGUAGE sql
VOLATILE
SET search_path = ''
AS $$
    INSERT INTO public.finiquito_historial (
        id_empresa, id_contrato, id_finiquito, accion, detalle, usuario_id, usuario_nombre
    ) VALUES (
        p_fila.id_empresa, p_fila.id_contrato, p_fila.id_finiquito, p_accion, p_detalle,
        auth.uid(), public.erp_usuario_sesion_label()
    );
$$;

-- Bloquea el contrato y después el finiquito: siempre en ese orden.
CREATE OR REPLACE FUNCTION public.finiquito_bloquear(p_id_finiquito BIGINT)
RETURNS public.finiquito_contrato
LANGUAGE plpgsql
VOLATILE
SET search_path = ''
AS $$
DECLARE
    v_empresa INTEGER := public.finiquito_exigir_edicion();
    v_fila public.finiquito_contrato%ROWTYPE;
    v_contrato INTEGER;
BEGIN
    SELECT f.id_contrato INTO v_contrato
      FROM public.finiquito_contrato f
     WHERE f.id_finiquito = p_id_finiquito AND f.id_empresa = v_empresa;

    IF v_contrato IS NULL OR public.sec_contrato_tenant_ok(v_contrato) IS NOT TRUE THEN
        RAISE EXCEPTION 'Finiquito no encontrado.';
    END IF;

    PERFORM 1 FROM public.contrato c WHERE c.id_contrato = v_contrato FOR UPDATE;

    SELECT * INTO v_fila
      FROM public.finiquito_contrato f
     WHERE f.id_finiquito = p_id_finiquito
       FOR UPDATE;
    -- Pudo eliminarse mientras se esperaba el contrato.
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Finiquito no encontrado.';
    END IF;
    RETURN v_fila;
END;
$$;

-- Valida los datos de partida y completa lo que calcula el servidor.
-- Quien llama ya comprobó el permiso y bloqueó el contrato.
CREATE OR REPLACE FUNCTION public.finiquito_preparar(p_fila public.finiquito_contrato)
RETURNS public.finiquito_contrato
LANGUAGE plpgsql
VOLATILE
SET search_path = ''
AS $$
DECLARE
    v public.finiquito_contrato%ROWTYPE := p_fila;
    v_contrato public.contrato%ROWTYPE;
    v_hoy DATE := (NOW() AT TIME ZONE 'America/Santiago')::DATE;
    v_liquido NUMERIC;
    v_dias_liquidados NUMERIC;
    v_mes DATE;
    v_calculo JSONB;
    v_error TEXT;
BEGIN
    IF public.sec_contrato_tenant_ok(v.id_contrato) IS NOT TRUE THEN
        RAISE EXCEPTION 'Trabajador no encontrado.';
    END IF;
    SELECT * INTO v_contrato FROM public.contrato c WHERE c.id_contrato = v.id_contrato;

    IF v_contrato.relacion_laboral IS DISTINCT FROM 'CONTRATO' THEN
        RAISE EXCEPTION 'El finiquito es solo para trabajadores con contrato de trabajo.';
    END IF;
    IF v.causal IS NULL OR v.causal NOT IN (3, 4, 5, 6, 7, 8, 11, 12, 13, 14, 15, 16, 18, 19,
                                            20, 24, 25, 26, 27, 28, 29) THEN
        RAISE EXCEPTION 'Elija una causal de término válida.';
    END IF;
    IF v.termino IS NULL THEN
        RAISE EXCEPTION 'Indique el último día de trabajo.';
    END IF;
    IF v.termino < v_contrato.fecha_inicio THEN
        RAISE EXCEPTION 'El término es anterior al inicio del contrato.';
    END IF;
    IF v.termino > (v_hoy + INTERVAL '1 year')::DATE THEN
        RAISE EXCEPTION 'El término no puede ser posterior a un año desde hoy.';
    END IF;
    IF v.fecha_pago_prevista IS NULL THEN
        RAISE EXCEPTION 'Indique la fecha prevista de pago.';
    END IF;
    IF v.fecha_pago_prevista < v.termino THEN
        RAISE EXCEPTION 'La fecha prevista de pago no puede ser anterior al término.';
    END IF;
    IF v.otro_pago > 0 AND v.otro_pago_glosa IS NULL THEN
        RAISE EXCEPTION 'Describa el otro pago acordado.';
    END IF;

    -- Art. 161 inciso final. El mensaje no dice que es una licencia.
    IF v.causal IN (18, 19) AND EXISTS (
        SELECT 1 FROM public.vacacion_licencias(v.id_contrato) l
         WHERE v.termino BETWEEN l.desde AND l.hasta
    ) THEN
        RAISE EXCEPTION 'Esta causal no se puede usar: hay una ausencia protegida ese día.';
    END IF;

    v.liquido_ultimo_mes := 0;
    IF v.id_liquidacion_trabajador IS NOT NULL THEN
        SELECT ROUND(t.liquido_pagar), t.dias_trabajados INTO v_liquido, v_dias_liquidados
          FROM public.nomina_liquidacion_trabajador t
          JOIN public.nomina_liquidacion_periodo p
            ON p.id_liquidacion_periodo = t.id_liquidacion_periodo
         WHERE t.id_liquidacion_trabajador = v.id_liquidacion_trabajador
           AND t.id_contrato = v.id_contrato
           AND p.activo
           AND p.periodo = TO_CHAR(v.termino, 'YYYY-MM')
           AND t.fecha_pago IS NULL
           AND COALESCE(t.estado_revision, 'pendiente_autorizar')
               IN ('pendiente_autorizar', 'autorizada')
           AND public.sec_liquidacion_periodo_tenant_ok(p.id_liquidacion_periodo);
        IF v_liquido IS NULL OR v_liquido < 0 THEN
            RAISE EXCEPTION 'La liquidación elegida no se puede incluir. Revise que sea del mes del término y que no esté pagada.';
        END IF;
        IF EXISTS (
            SELECT 1 FROM public.finiquito_contrato f
             WHERE f.id_liquidacion_trabajador = v.id_liquidacion_trabajador
               AND f.estado <> 'anulado'
               AND f.id_finiquito IS DISTINCT FROM v.id_finiquito
        ) THEN
            RAISE EXCEPTION 'Esa liquidación ya está incluida en otro finiquito.';
        END IF;
        -- Con término antes de fin de mes, la liquidación no puede pagar más días.
        v_mes := DATE_TRUNC('month', v.termino::TIMESTAMP)::DATE;
        IF v.termino < (v_mes + INTERVAL '1 month')::DATE - 1
           AND (v_dias_liquidados IS NULL
                OR v_dias_liquidados > v.termino - GREATEST(v_contrato.fecha_inicio, v_mes) + 1) THEN
            RAISE EXCEPTION 'La liquidación de ese mes paga más días que los trabajados. Recalcule la nómina con la fecha de término e inténtelo de nuevo.';
        END IF;
        v.liquido_ultimo_mes := v_liquido;
    END IF;

    -- UF oficial (la misma tabla que usa la nómina), del mes anterior al pago. Si aún no
    -- está, la última publicada; finiquito_aprobar exige la definitiva cuando importa.
    v.uf := NULL;
    v.uf_periodo := NULL;
    SELECT pg.uf, pg.periodo INTO v.uf, v.uf_periodo
      FROM public.parametros_generales pg
     WHERE pg.periodo <= TO_CHAR(v.fecha_pago_prevista - INTERVAL '1 month', 'YYYY-MM')
       AND pg.uf > 0
     ORDER BY pg.periodo DESC
     LIMIT 1;

    v_calculo := public.finiquito_calculo(JSONB_BUILD_OBJECT(
        'inicio', v_contrato.fecha_inicio,
        'termino', v.termino,
        'causal', v.causal,
        'casaParticular', COALESCE(
            v_contrato.codigo_tipo_contrato::TEXT = 'CASA_PARTICULAR'
            OR v_contrato.casa_particular_modalidad IS NOT NULL
            OR NULLIF(BTRIM(v_contrato.casa_particular_labores), '') IS NOT NULL
            OR NULLIF(BTRIM(v_contrato.casa_particular_domicilio_especifico), '') IS NOT NULL
            OR v_contrato.casa_particular_asistencia_cuidado, FALSE),
        'avisoConAnticipacion', v.aviso_anticipado,
        -- Solo genera un aviso no bloqueante, que muestra la pantalla.
        'horasSemanales', NULL,
        'conLicencia', FALSE,
        'base', v.base_indemnizacion,
        'uf', v.uf,
        'saldoVacaciones', v.saldo_vacaciones,
        'remuneracionVacaciones', v.remuneracion_vacaciones,
        'feriadosPropios', ARRAY(
            SELECT vf.fecha FROM public.vacacion_feriado vf
             WHERE vf.id_empresa = v_contrato.id_empresa
               AND (vf.id_sucursal IS NULL OR vf.id_sucursal = v_contrato.id_sucursal)),
        'aporteSeguroCesantia', v.aporte_cesantia,
        'liquidoUltimoMes', v.liquido_ultimo_mes,
        'otroPago', CASE WHEN v.otro_pago > 0
                         THEN JSONB_BUILD_OBJECT('monto', v.otro_pago, 'glosa', v.otro_pago_glosa) END,
        'prestamosAnticipos', v.prestamos));

    SELECT a ->> 'texto' INTO v_error
      FROM JSONB_ARRAY_ELEMENTS(v_calculo -> 'avisos') AS a
     WHERE (a ->> 'bloquea')::BOOLEAN
     LIMIT 1;
    IF v_error IS NOT NULL THEN
        RAISE EXCEPTION '%', v_error;
    END IF;
    IF (v_calculo ->> 'totalHaberes')::NUMERIC >= 1000000000000 THEN
        RAISE EXCEPTION 'Los montos son demasiado grandes. Revíselos.';
    END IF;

    v.lineas := JSONB_BUILD_OBJECT(
        'haberes', v_calculo -> 'haberes', 'descuentos', v_calculo -> 'descuentos');
    v.total_haberes := (v_calculo ->> 'totalHaberes')::NUMERIC;
    v.total_descuentos := (v_calculo ->> 'totalDescuentos')::NUMERIC;
    v.total := (v_calculo ->> 'total')::NUMERIC;
    v.plazo_pago := public.finiquito_plazo_pago(v.termino);
    RETURN v;
END;
$$;

-- Devuelve el contrato a como estaba, salvo que alguien lo haya cambiado después.
CREATE OR REPLACE FUNCTION public.finiquito_restaurar_contrato(p_fila public.finiquito_contrato)
RETURNS BOOLEAN
LANGUAGE plpgsql
VOLATILE
SET search_path = ''
AS $$
BEGIN
    UPDATE public.contrato c
       SET fecha_termino = p_fila.termino_anterior,
           causal_termino_lre = p_fila.causal_anterior
     WHERE c.id_contrato = p_fila.id_contrato
       AND c.fecha_termino = p_fila.termino
       AND c.causal_termino_lre = p_fila.causal;
    RETURN FOUND;
END;
$$;

-- Con un finiquito aprobado, las vacaciones del contrato quedan fijas: el saldo ya se pagó.
-- Anular o rechazar solicitudes y firmar un comprobante siguen permitidos.
CREATE OR REPLACE FUNCTION public.finiquito_proteger_vacaciones()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
    v_contratos INTEGER[];
    -- dias_habiles es generada: en un trigger BEFORE todavía no tiene valor.
    c_sin_efecto CONSTANT TEXT[] := ARRAY['comprobante_firmado_el', 'dias_habiles'];
BEGIN
    IF TG_OP = 'DELETE' THEN
        v_contratos := ARRAY[OLD.id_contrato];
    ELSIF TG_OP = 'UPDATE' THEN
        v_contratos := ARRAY[OLD.id_contrato, NEW.id_contrato];
    ELSE
        v_contratos := ARRAY[NEW.id_contrato];
    END IF;

    IF TG_TABLE_NAME = 'vacacion_solicitud' THEN
        IF NEW.estado NOT IN ('pendiente', 'aprobada') THEN
            RETURN NEW;
        END IF;
        IF TG_OP = 'UPDATE' THEN
            IF TO_JSONB(NEW) - c_sin_efecto = TO_JSONB(OLD) - c_sin_efecto THEN
                RETURN NEW;
            END IF;
        END IF;
    END IF;

    -- Mismo orden que los RPC: el contrato primero.
    PERFORM 1 FROM public.contrato c
      WHERE c.id_contrato = ANY (v_contratos)
      ORDER BY c.id_contrato
        FOR UPDATE;
    IF EXISTS (
        SELECT 1 FROM public.finiquito_contrato f
         WHERE f.id_contrato = ANY (v_contratos)
           AND f.estado IN ('aprobado', 'firmado', 'pagado')
    ) THEN
        RAISE EXCEPTION 'Este contrato tiene un finiquito aprobado. Vuélvalo a revisión para cambiar sus vacaciones.';
    END IF;

    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_finiquito_proteger_vacaciones ON public.vacacion_solicitud;
CREATE TRIGGER trg_finiquito_proteger_vacaciones
    BEFORE INSERT OR UPDATE ON public.vacacion_solicitud
    FOR EACH ROW EXECUTE FUNCTION public.finiquito_proteger_vacaciones();

DROP TRIGGER IF EXISTS trg_finiquito_proteger_vacaciones ON public.vacacion_contrato;
CREATE TRIGGER trg_finiquito_proteger_vacaciones
    BEFORE INSERT OR UPDATE OR DELETE ON public.vacacion_contrato
    FOR EACH ROW EXECUTE FUNCTION public.finiquito_proteger_vacaciones();

-- -----------------------------------------------------------------------------
-- 5. RPC
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.finiquito_guardar(
    p_id_finiquito BIGINT,
    p_id_contrato INTEGER,
    p_datos JSONB,
    p_total_esperado NUMERIC
)
RETURNS public.finiquito_contrato
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_empresa INTEGER := public.finiquito_exigir_edicion();
    v public.finiquito_contrato%ROWTYPE;
    v_anterior public.finiquito_contrato%ROWTYPE;
    c_invalidos CONSTANT TEXT := 'Los datos del finiquito no son válidos.';
    c_numeros CONSTANT TEXT[] := ARRAY['causal', 'saldo_vacaciones', 'remuneracion_vacaciones',
        'base_indemnizacion', 'aporte_cesantia', 'prestamos', 'otro_pago',
        'id_liquidacion_trabajador'];
    c_booleanos CONSTANT TEXT[] := ARRAY['aviso_anticipado', 'base_manual',
        'remuneracion_vacaciones_manual'];
    c_textos CONSTANT TEXT[] := ARRAY['termino', 'fecha_pago_prevista', 'otro_pago_glosa'];
BEGIN
    IF public.sec_contrato_tenant_ok(p_id_contrato) IS NOT TRUE THEN
        RAISE EXCEPTION 'Trabajador no encontrado.';
    END IF;
    IF p_datos IS NULL OR JSONB_TYPEOF(p_datos) <> 'object' THEN
        RAISE EXCEPTION '%', c_invalidos;
    END IF;
    IF EXISTS (
        SELECT 1 FROM JSONB_EACH(p_datos) AS d
         WHERE NOT (d.key = ANY (c_numeros || c_booleanos || c_textos))
            OR (JSONB_TYPEOF(d.value) <> 'null' AND JSONB_TYPEOF(d.value) <> CASE
                    WHEN d.key = ANY (c_numeros) THEN 'number'
                    WHEN d.key = ANY (c_booleanos) THEN 'boolean'
                    ELSE 'string' END)
    ) THEN
        RAISE EXCEPTION '%', c_invalidos;
    END IF;
    IF EXISTS (
        SELECT 1 FROM UNNEST(ARRAY['remuneracion_vacaciones', 'base_indemnizacion',
                                   'aporte_cesantia', 'prestamos', 'otro_pago']) AS k
         WHERE (p_datos ->> k)::NUMERIC NOT BETWEEN 0 AND 9999999999
    ) THEN
        RAISE EXCEPTION 'Revise los montos: hay valores negativos o no válidos.';
    END IF;
    IF (p_datos ->> 'saldo_vacaciones')::NUMERIC NOT BETWEEN -999 AND 999 THEN
        RAISE EXCEPTION 'Revise el saldo de vacaciones.';
    END IF;
    IF CHAR_LENGTH(BTRIM(p_datos ->> 'otro_pago_glosa')) > 120 THEN
        RAISE EXCEPTION 'La descripción del otro pago admite hasta 120 caracteres.';
    END IF;

    -- Contrato primero; dos altas simultáneas esperan su turno aquí.
    PERFORM 1 FROM public.contrato c WHERE c.id_contrato = p_id_contrato FOR UPDATE;

    IF p_id_finiquito IS NOT NULL THEN
        v_anterior := public.finiquito_bloquear(p_id_finiquito);
        IF v_anterior.id_contrato <> p_id_contrato THEN
            RAISE EXCEPTION 'Finiquito no encontrado.';
        END IF;
        IF v_anterior.estado <> 'revision' THEN
            RAISE EXCEPTION 'Solo se puede editar un finiquito en revisión.';
        END IF;
        v := v_anterior;
    ELSE
        IF EXISTS (SELECT 1 FROM public.finiquito_contrato f
                    WHERE f.id_contrato = p_id_contrato AND f.estado <> 'anulado') THEN
            RAISE EXCEPTION 'Este contrato ya tiene un finiquito.';
        END IF;
        v.id_empresa := v_empresa;
        v.id_contrato := p_id_contrato;
        v.estado := 'revision';
        v.aviso_enviado := FALSE;
        v.cotizaciones_pagadas := FALSE;
        v.alimentos_revisado := FALSE;
    END IF;

    IF (p_datos ->> 'causal')::NUMERIC NOT IN (3, 4, 5, 6, 7, 8, 11, 12, 13, 14, 15, 16, 18, 19,
                                              20, 24, 25, 26, 27, 28, 29) THEN
        RAISE EXCEPTION 'Elija una causal de término válida.';
    END IF;
    v.causal := (p_datos ->> 'causal')::NUMERIC;
    v.termino := public.finiquito_fecha(p_datos ->> 'termino');
    v.fecha_pago_prevista := public.finiquito_fecha(p_datos ->> 'fecha_pago_prevista');
    v.aviso_anticipado := COALESCE((p_datos ->> 'aviso_anticipado')::BOOLEAN, FALSE);
    v.saldo_vacaciones := ROUND(COALESCE((p_datos ->> 'saldo_vacaciones')::NUMERIC, 0), 2);
    v.remuneracion_vacaciones := ROUND((p_datos ->> 'remuneracion_vacaciones')::NUMERIC);
    v.remuneracion_vacaciones_manual :=
        COALESCE((p_datos ->> 'remuneracion_vacaciones_manual')::BOOLEAN, FALSE);
    v.base_indemnizacion := ROUND((p_datos ->> 'base_indemnizacion')::NUMERIC);
    v.base_manual := COALESCE((p_datos ->> 'base_manual')::BOOLEAN, FALSE);
    v.aporte_cesantia := ROUND(COALESCE((p_datos ->> 'aporte_cesantia')::NUMERIC, 0));
    v.prestamos := ROUND(COALESCE((p_datos ->> 'prestamos')::NUMERIC, 0));
    v.otro_pago := ROUND(COALESCE((p_datos ->> 'otro_pago')::NUMERIC, 0));
    v.otro_pago_glosa := CASE WHEN v.otro_pago > 0
                              THEN NULLIF(BTRIM(p_datos ->> 'otro_pago_glosa'), '') END;
    v.id_liquidacion_trabajador := (p_datos ->> 'id_liquidacion_trabajador')::NUMERIC;

    v := public.finiquito_preparar(v);

    IF p_total_esperado IS NULL OR ABS(v.total - p_total_esperado) > 1
       OR p_total_esperado = 'NaN'::NUMERIC THEN
        RAISE EXCEPTION 'Los datos cambiaron. Revise el cálculo y guarde de nuevo.';
    END IF;

    IF p_id_finiquito IS NULL THEN
        BEGIN
            INSERT INTO public.finiquito_contrato (
                id_empresa, id_contrato, causal, termino, aviso_anticipado, fecha_pago_prevista,
                saldo_vacaciones, remuneracion_vacaciones, remuneracion_vacaciones_manual,
                base_indemnizacion, base_manual, uf,
                uf_periodo, aporte_cesantia, prestamos, otro_pago, otro_pago_glosa,
                id_liquidacion_trabajador, liquido_ultimo_mes, lineas, total_haberes,
                total_descuentos, total, plazo_pago, creado_por, creado_por_nombre
            ) VALUES (
                v.id_empresa, v.id_contrato, v.causal, v.termino, v.aviso_anticipado,
                v.fecha_pago_prevista, v.saldo_vacaciones, v.remuneracion_vacaciones,
                v.remuneracion_vacaciones_manual, v.base_indemnizacion, v.base_manual, v.uf, v.uf_periodo, v.aporte_cesantia,
                v.prestamos, v.otro_pago, v.otro_pago_glosa, v.id_liquidacion_trabajador,
                v.liquido_ultimo_mes, v.lineas, v.total_haberes, v.total_descuentos, v.total,
                v.plazo_pago, auth.uid(), public.erp_usuario_sesion_label()
            )
            RETURNING * INTO v;
        EXCEPTION WHEN unique_violation THEN
            RAISE EXCEPTION 'Este contrato ya tiene un finiquito.';
        END;
    ELSE
        -- Si cambia la causal, el término o el total, lo comprobado ya no vale.
        IF v.causal <> v_anterior.causal OR v.termino <> v_anterior.termino
           OR v.total <> v_anterior.total THEN
            v.aviso_enviado := FALSE;
            v.cotizaciones_pagadas := FALSE;
            v.alimentos_revisado := FALSE;
        END IF;
        UPDATE public.finiquito_contrato f
           SET causal = v.causal, termino = v.termino, aviso_anticipado = v.aviso_anticipado,
               fecha_pago_prevista = v.fecha_pago_prevista,
               saldo_vacaciones = v.saldo_vacaciones,
               remuneracion_vacaciones = v.remuneracion_vacaciones,
               remuneracion_vacaciones_manual = v.remuneracion_vacaciones_manual,
               actualizado_en = clock_timestamp(),
               base_indemnizacion = v.base_indemnizacion, base_manual = v.base_manual,
               uf = v.uf, uf_periodo = v.uf_periodo, aporte_cesantia = v.aporte_cesantia,
               prestamos = v.prestamos, otro_pago = v.otro_pago,
               otro_pago_glosa = v.otro_pago_glosa,
               id_liquidacion_trabajador = v.id_liquidacion_trabajador,
               liquido_ultimo_mes = v.liquido_ultimo_mes, lineas = v.lineas,
               total_haberes = v.total_haberes, total_descuentos = v.total_descuentos,
               total = v.total, plazo_pago = v.plazo_pago, aviso_enviado = v.aviso_enviado,
               cotizaciones_pagadas = v.cotizaciones_pagadas,
               alimentos_revisado = v.alimentos_revisado
         WHERE f.id_finiquito = p_id_finiquito
        RETURNING * INTO v;
    END IF;

    PERFORM public.finiquito_anotar(v,
        CASE WHEN p_id_finiquito IS NULL THEN 'creado' ELSE 'editado' END,
        JSONB_BUILD_OBJECT('causal', v.causal, 'termino', v.termino, 'total', v.total));
    RETURN v;
END;
$$;

CREATE OR REPLACE FUNCTION public.finiquito_comprobar(
    p_id BIGINT,
    p_aviso_enviado BOOLEAN,
    p_cotizaciones_pagadas BOOLEAN,
    p_alimentos_revisado BOOLEAN
)
RETURNS public.finiquito_contrato
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v public.finiquito_contrato%ROWTYPE;
BEGIN
    v := public.finiquito_bloquear(p_id);
    IF v.estado <> 'revision' THEN
        RAISE EXCEPTION 'Las comprobaciones solo se marcan en un finiquito en revisión.';
    END IF;

    UPDATE public.finiquito_contrato f
       SET aviso_enviado = COALESCE(p_aviso_enviado, FALSE),
           cotizaciones_pagadas = COALESCE(p_cotizaciones_pagadas, FALSE),
           alimentos_revisado = COALESCE(p_alimentos_revisado, FALSE)
     WHERE f.id_finiquito = p_id
    RETURNING * INTO v;

    PERFORM public.finiquito_anotar(v, 'editado', JSONB_BUILD_OBJECT(
        'aviso_enviado', v.aviso_enviado,
        'cotizaciones_pagadas', v.cotizaciones_pagadas,
        'alimentos_revisado', v.alimentos_revisado));
    RETURN v;
END;
$$;

-- p_total_esperado es el total que vio quien aprueba.
CREATE OR REPLACE FUNCTION public.finiquito_aprobar(p_id BIGINT, p_total_esperado NUMERIC)
RETURNS public.finiquito_contrato
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v public.finiquito_contrato%ROWTYPE;
    v_nuevo public.finiquito_contrato%ROWTYPE;
    v_contrato public.contrato%ROWTYPE;
    v_mes_uf DATE;
    c_cambio CONSTANT TEXT := 'El finiquito cambió. Revise el cálculo antes de aprobar.';
BEGIN
    v := public.finiquito_bloquear(p_id);
    IF v.estado <> 'revision' THEN
        RAISE EXCEPTION 'Solo se puede aprobar un finiquito en revisión.';
    END IF;
    IF p_total_esperado IS NULL OR p_total_esperado = 'NaN'::NUMERIC
       OR ABS(v.total - p_total_esperado) > 1 THEN
        RAISE EXCEPTION '%', c_cambio;
    END IF;
    IF NOT (v.aviso_enviado AND v.cotizaciones_pagadas AND v.alimentos_revisado) THEN
        RAISE EXCEPTION 'Complete las comprobaciones antes de aprobar.';
    END IF;

    IF v.id_liquidacion_trabajador IS NOT NULL THEN
        PERFORM 1 FROM public.nomina_liquidacion_trabajador t
          WHERE t.id_liquidacion_trabajador = v.id_liquidacion_trabajador
            FOR UPDATE;
        IF NOT EXISTS (
            SELECT 1 FROM public.nomina_liquidacion_trabajador t
              JOIN public.nomina_liquidacion_periodo p
                ON p.id_liquidacion_periodo = t.id_liquidacion_periodo
             WHERE t.id_liquidacion_trabajador = v.id_liquidacion_trabajador
               AND p.activo
               AND t.estado_revision = 'autorizada'
        ) THEN
            RAISE EXCEPTION 'La liquidación incluida debe estar autorizada.';
        END IF;
    END IF;

    IF EXISTS (
        SELECT 1 FROM public.vacacion_solicitud s
         WHERE s.id_contrato = v.id_contrato
           AND s.estado IN ('pendiente', 'aprobada')
           AND s.hasta > v.termino
    ) THEN
        RAISE EXCEPTION 'Hay vacaciones pendientes o aprobadas que terminan después del término. Anúlelas o corríjalas antes de aprobar.';
    END IF;
    -- El saldo guardado lo calculó la pantalla: si las vacaciones cambiaron, ya no vale.
    IF EXISTS (
        SELECT 1 FROM public.vacacion_historial h
         WHERE h.id_contrato = v.id_contrato
           AND h.accion <> 'comprobante_firmado'
           AND h.creado_en > v.actualizado_en
    ) THEN
        RAISE EXCEPTION 'Las vacaciones de esta persona cambiaron. Edite el finiquito para actualizar el saldo.';
    END IF;

    v_nuevo := public.finiquito_preparar(v);

    -- Con la base sobre 80 UF, el tope de 90 UF depende de la UF definitiva.
    v_mes_uf := (v.fecha_pago_prevista - INTERVAL '1 month')::DATE;
    IF v_nuevo.uf_periodo IS DISTINCT FROM TO_CHAR(v_mes_uf, 'YYYY-MM')
       AND v_nuevo.base_indemnizacion > 80 * v_nuevo.uf
       AND EXISTS (
           SELECT 1 FROM JSONB_ARRAY_ELEMENTS(v_nuevo.lineas -> 'haberes') AS l
            WHERE l ->> 'clave' IN ('anios-servicio', 'aviso-previo', 'obra-faena')
       ) THEN
        RAISE EXCEPTION 'Falta la UF de %. Cárguela en Parámetros antes de aprobar.',
            TO_CHAR(v_mes_uf, 'MM-YYYY');
    END IF;

    IF ABS(v_nuevo.total - p_total_esperado) > 1
       OR v_nuevo.lineas IS DISTINCT FROM v.lineas
       OR v_nuevo.total_haberes <> v.total_haberes
       OR v_nuevo.total_descuentos <> v.total_descuentos THEN
        RAISE EXCEPTION '%', c_cambio;
    END IF;

    SELECT * INTO v_contrato FROM public.contrato c WHERE c.id_contrato = v.id_contrato;
    UPDATE public.contrato c
       SET fecha_termino = v.termino,
           causal_termino_lre = v.causal
     WHERE c.id_contrato = v.id_contrato;

    UPDATE public.finiquito_contrato f
       SET estado = 'aprobado',
           uf = v_nuevo.uf,
           uf_periodo = v_nuevo.uf_periodo,
           termino_anterior = v_contrato.fecha_termino,
           causal_anterior = v_contrato.causal_termino_lre,
           aprobado_en = NOW(),
           aprobado_por = auth.uid(),
           aprobado_por_nombre = public.erp_usuario_sesion_label()
     WHERE f.id_finiquito = p_id
    RETURNING * INTO v;

    PERFORM public.finiquito_anotar(v, 'aprobado', JSONB_BUILD_OBJECT('total', v.total));
    RETURN v;
END;
$$;

CREATE OR REPLACE FUNCTION public.finiquito_devolver(p_id BIGINT)
RETURNS public.finiquito_contrato
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v public.finiquito_contrato%ROWTYPE;
    v_restaurado BOOLEAN;
BEGIN
    v := public.finiquito_bloquear(p_id);
    IF v.estado <> 'aprobado' THEN
        RAISE EXCEPTION 'Solo se puede devolver a revisión un finiquito aprobado.';
    END IF;
    v_restaurado := public.finiquito_restaurar_contrato(v);

    UPDATE public.finiquito_contrato f
       SET estado = 'revision', termino_anterior = NULL, causal_anterior = NULL,
           aprobado_en = NULL, aprobado_por = NULL, aprobado_por_nombre = NULL
     WHERE f.id_finiquito = p_id
    RETURNING * INTO v;

    PERFORM public.finiquito_anotar(v, 'devuelto',
        JSONB_BUILD_OBJECT('contrato_restaurado', v_restaurado));
    RETURN v;
END;
$$;

-- Firmar y pagar exigen que el contrato siga terminado como dice el finiquito.
CREATE OR REPLACE FUNCTION public.finiquito_exigir_contrato(p_fila public.finiquito_contrato)
RETURNS VOID
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM public.contrato c
         WHERE c.id_contrato = p_fila.id_contrato
           AND c.fecha_termino = p_fila.termino
           AND c.causal_termino_lre = p_fila.causal
    ) THEN
        RAISE EXCEPTION 'La fecha de término del contrato cambió. Vuelva el finiquito a revisión.';
    END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.finiquito_firmar(
    p_id BIGINT,
    p_fecha DATE,
    p_ante TEXT,
    p_reserva TEXT DEFAULT NULL,
    p_recibe TEXT DEFAULT NULL
)
RETURNS public.finiquito_contrato
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v public.finiquito_contrato%ROWTYPE;
    v_hoy DATE := (NOW() AT TIME ZONE 'America/Santiago')::DATE;
    v_reserva TEXT := NULLIF(BTRIM(p_reserva), '');
    v_recibe TEXT := NULLIF(BTRIM(p_recibe), '');
BEGIN
    v := public.finiquito_bloquear(p_id);
    IF v.estado NOT IN ('aprobado', 'firmado') THEN
        RAISE EXCEPTION 'Solo se puede registrar la firma de un finiquito aprobado.';
    END IF;
    PERFORM public.finiquito_exigir_contrato(v);
    IF p_fecha IS NULL OR NOT ISFINITE(p_fecha) THEN
        RAISE EXCEPTION 'Indique la fecha de la firma.';
    END IF;
    IF p_fecha < v.termino THEN
        RAISE EXCEPTION 'La fecha de la firma no puede ser anterior al término.';
    END IF;
    IF p_fecha > v_hoy THEN
        RAISE EXCEPTION 'La fecha de la firma no puede ser futura.';
    END IF;
    IF v.causal = 5 THEN
        -- Fallecimiento: no firma el trabajador; se registra quién recibe (art. 60).
        IF p_ante IS DISTINCT FROM 'recibo' THEN
            RAISE EXCEPTION 'Por fallecimiento se registra un recibo de pago.';
        END IF;
        IF v_recibe IS NULL THEN
            RAISE EXCEPTION 'Indique quién recibe el pago.';
        END IF;
        IF CHAR_LENGTH(v_recibe) > 160 THEN
            RAISE EXCEPTION 'Quién recibe admite hasta 160 caracteres.';
        END IF;
    ELSE
        IF p_ante IS NULL OR p_ante NOT IN ('notario', 'inspeccion', 'mi_dt', 'registro_civil',
                                            'sindicato', 'municipal') THEN
            RAISE EXCEPTION 'Indique ante quién se firmó.';
        END IF;
        v_recibe := NULL;
    END IF;
    IF CHAR_LENGTH(v_reserva) > 1000 THEN
        RAISE EXCEPTION 'La reserva de derechos admite hasta 1.000 caracteres.';
    END IF;

    UPDATE public.finiquito_contrato f
       SET estado = 'firmado', firmado_el = p_fecha, firmado_ante = p_ante,
           reserva_derechos = v_reserva, recibe = v_recibe
     WHERE f.id_finiquito = p_id
    RETURNING * INTO v;

    PERFORM public.finiquito_anotar(v, 'firmado',
        JSONB_BUILD_OBJECT('fecha', p_fecha, 'ante', p_ante));
    RETURN v;
END;
$$;

CREATE OR REPLACE FUNCTION public.finiquito_pagar(p_id BIGINT, p_fecha DATE, p_forma TEXT)
RETURNS public.finiquito_contrato
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v public.finiquito_contrato%ROWTYPE;
    v_hoy DATE := (NOW() AT TIME ZONE 'America/Santiago')::DATE;
BEGIN
    v := public.finiquito_bloquear(p_id);
    IF v.estado <> 'firmado' THEN
        RAISE EXCEPTION 'Solo se puede registrar el pago de un finiquito firmado.';
    END IF;
    PERFORM public.finiquito_exigir_contrato(v);
    IF p_fecha IS NULL OR NOT ISFINITE(p_fecha) THEN
        RAISE EXCEPTION 'Indique la fecha de pago.';
    END IF;
    IF p_fecha < v.termino THEN
        RAISE EXCEPTION 'La fecha de pago no puede ser anterior al término.';
    END IF;
    IF p_fecha > v_hoy THEN
        RAISE EXCEPTION 'La fecha de pago no puede ser futura.';
    END IF;
    IF p_forma IS NULL OR p_forma NOT IN ('transferencia', 'cheque', 'efectivo') THEN
        RAISE EXCEPTION 'Indique la forma de pago (efectivo, cheque o transferencia).';
    END IF;

    IF v.id_liquidacion_trabajador IS NOT NULL THEN
        IF public.sec_permiso_modulo_escritura_ok('liquidaciones') IS NOT TRUE THEN
            RAISE EXCEPTION 'Este finiquito incluye una liquidación y su perfil no puede registrar su pago.'
                USING ERRCODE = '42501';
        END IF;
        PERFORM 1 FROM public.nomina_liquidacion_trabajador t
          WHERE t.id_liquidacion_trabajador = v.id_liquidacion_trabajador
            FOR UPDATE;
        IF NOT EXISTS (
            SELECT 1 FROM public.nomina_liquidacion_trabajador t
              JOIN public.nomina_liquidacion_periodo p
                ON p.id_liquidacion_periodo = t.id_liquidacion_periodo
             WHERE t.id_liquidacion_trabajador = v.id_liquidacion_trabajador
               AND p.activo
               AND t.estado_revision = 'autorizada'
               AND ROUND(t.liquido_pagar) = v.liquido_ultimo_mes
               AND public.sec_liquidacion_periodo_tenant_ok(p.id_liquidacion_periodo)
        ) THEN
            RAISE EXCEPTION 'La liquidación incluida cambió o ya no está autorizada. Revísela; si no corresponde, anule este finiquito y haga uno nuevo.';
        END IF;
        PERFORM public.actualizar_estado_revision_liquidacion_trabajador(
            v.id_liquidacion_trabajador, 'pago_registrado', 'registrar_pago', p_forma, p_fecha);
    END IF;

    UPDATE public.finiquito_contrato f
       SET estado = 'pagado', pagado_el = p_fecha, forma_pago = p_forma
     WHERE f.id_finiquito = p_id
    RETURNING * INTO v;

    PERFORM public.finiquito_anotar(v, 'pagado',
        JSONB_BUILD_OBJECT('fecha', p_fecha, 'forma_pago', p_forma, 'total', v.total));
    RETURN v;
END;
$$;

CREATE OR REPLACE FUNCTION public.finiquito_anular(p_id BIGINT, p_motivo TEXT)
RETURNS public.finiquito_contrato
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v public.finiquito_contrato%ROWTYPE;
    v_motivo TEXT := NULLIF(BTRIM(p_motivo), '');
    v_anterior TEXT;
    v_restaurado BOOLEAN;
BEGIN
    v := public.finiquito_bloquear(p_id);
    v_anterior := v.estado;
    IF v_anterior NOT IN ('aprobado', 'firmado') THEN
        RAISE EXCEPTION 'Solo se puede anular un finiquito aprobado o firmado.';
    END IF;
    IF v_motivo IS NULL THEN
        RAISE EXCEPTION 'Indique el motivo de la anulación.';
    END IF;
    IF CHAR_LENGTH(v_motivo) > 500 THEN
        RAISE EXCEPTION 'El motivo admite hasta 500 caracteres.';
    END IF;
    v_restaurado := public.finiquito_restaurar_contrato(v);

    UPDATE public.finiquito_contrato f
       SET estado = 'anulado', motivo_anulacion = v_motivo
     WHERE f.id_finiquito = p_id
    RETURNING * INTO v;

    PERFORM public.finiquito_anotar(v, 'anulado', JSONB_BUILD_OBJECT(
        'estado_anterior', v_anterior, 'motivo', v_motivo,
        'contrato_restaurado', v_restaurado));
    RETURN v;
END;
$$;

CREATE OR REPLACE FUNCTION public.finiquito_eliminar(p_id BIGINT)
RETURNS VOID
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v public.finiquito_contrato%ROWTYPE;
BEGIN
    v := public.finiquito_bloquear(p_id);
    IF v.estado <> 'revision' THEN
        RAISE EXCEPTION 'Solo se puede eliminar un finiquito en revisión.';
    END IF;
    DELETE FROM public.finiquito_contrato f WHERE f.id_finiquito = p_id;
    PERFORM public.finiquito_anotar(v, 'eliminado',
        JSONB_BUILD_OBJECT('causal', v.causal, 'termino', v.termino, 'total', v.total));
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
        'finiquito_guardar', 'finiquito_comprobar', 'finiquito_aprobar', 'finiquito_devolver',
        'finiquito_firmar', 'finiquito_pagar', 'finiquito_anular', 'finiquito_eliminar'];
    c_internas CONSTANT TEXT[] := ARRAY[
        'finiquito_plazo_pago', 'finiquito_fecha', 'finiquito_texto_numero', 'finiquito_linea',
        'finiquito_aviso', 'finiquito_calculo', 'finiquito_exigir_edicion', 'finiquito_anotar',
        'finiquito_bloquear', 'finiquito_preparar', 'finiquito_restaurar_contrato',
        'finiquito_proteger_vacaciones', 'finiquito_exigir_contrato'];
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
-- 7. Tabla antigua: se conserva, pero la app ya no la escribe
-- -----------------------------------------------------------------------------
REVOKE INSERT, UPDATE, DELETE ON public.finiquito FROM authenticated, anon;

NOTIFY pgrst, 'reload schema';

-- -----------------------------------------------------------------------------
-- 8. Smoke
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_tabla TEXT;
    v_funcion RECORD;
    v_calculo JSONB;
BEGIN
    FOREACH v_tabla IN ARRAY ARRAY['finiquito_contrato', 'finiquito_historial'] LOOP
        IF NOT (SELECT relrowsecurity AND relforcerowsecurity FROM pg_class
                 WHERE oid = ('public.' || v_tabla)::REGCLASS) THEN
            RAISE EXCEPTION 'FIN-01 smoke: % sin RLS', v_tabla;
        END IF;
        IF has_table_privilege('authenticated', 'public.' || v_tabla,
                               'INSERT, UPDATE, DELETE, TRUNCATE') THEN
            RAISE EXCEPTION 'FIN-01 smoke: la app puede escribir %', v_tabla;
        END IF;
        IF has_table_privilege('anon', 'public.' || v_tabla, 'SELECT') THEN
            RAISE EXCEPTION 'FIN-01 smoke: anon puede leer %', v_tabla;
        END IF;
    END LOOP;
    IF has_table_privilege('authenticated', 'public.finiquito', 'INSERT, UPDATE, DELETE') THEN
        RAISE EXCEPTION 'FIN-01 smoke: la app puede escribir la tabla antigua';
    END IF;

    FOR v_funcion IN
        SELECT p.oid::REGPROCEDURE AS firma, p.proname, p.prosecdef FROM pg_proc p
         WHERE p.pronamespace = 'public'::REGNAMESPACE AND p.proname LIKE 'finiquito\_%'
    LOOP
        IF has_function_privilege('anon', v_funcion.firma, 'EXECUTE') THEN
            RAISE EXCEPTION 'FIN-01 smoke: anon puede ejecutar %', v_funcion.firma;
        END IF;
        -- Solo las RPC son SECURITY DEFINER, y solo ellas se ejecutan desde la app.
        IF has_function_privilege('authenticated', v_funcion.firma, 'EXECUTE')
           IS DISTINCT FROM v_funcion.prosecdef THEN
            RAISE EXCEPTION 'FIN-01 smoke: permisos incorrectos en %', v_funcion.firma;
        END IF;
    END LOOP;

    IF public.finiquito_plazo_pago(DATE '2026-12-18') <> DATE '2026-12-31' THEN
        RAISE EXCEPTION 'FIN-01 smoke: plazo de pago mal calculado';
    END IF;
    v_calculo := public.finiquito_calculo('{
        "inicio": "2020-03-10", "termino": "2026-12-18", "causal": 18, "casaParticular": false,
        "avisoConAnticipacion": false, "horasSemanales": null, "conLicencia": false,
        "base": 1323354, "uf": 39842.16, "saldoVacaciones": 10.5,
        "remuneracionVacaciones": 1000000, "aporteSeguroCesantia": 800000,
        "liquidoUltimoMes": 0, "otroPago": null, "prestamosAnticipos": 0}');
    IF (v_calculo ->> 'total')::NUMERIC <> 10403499 THEN
        RAISE EXCEPTION 'FIN-01 smoke: finiquito mal calculado';
    END IF;
END;
$$;

COMMIT;
