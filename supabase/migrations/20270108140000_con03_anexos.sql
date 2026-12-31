-- =============================================================================
-- CON-03 — Anexos del contrato de trabajo, en papel
-- Fecha: 2026-12-30
--
-- Cambio:
--   - contrato_anexo: copia fija y numerada de cada anexo. El número corre por contrato. Por firmar,
--     firmado (con su copia en documento_trabajador) o anulado, y cuándo se registró en la
--     Dirección del Trabajo. Uno por firmar a la vez, para que queden en orden.
--   - La app solo lee; toda escritura pasa por RPC y deja historial.
--   - contrato_documento_armar: la misma de CON-02, más la fecha desde la que rige un anexo y los
--     datos sueltos ('valores'), que el anexo usa en sus cláusulas.
--   - contrato_documento_anular: un contrato con anexos no se anula.
--
-- El sueldo, los haberes, el cargo y el plazo salen de la ficha, que es lo que paga la nómina:
-- primero se cambia la ficha y después se crea el anexo. El anexo no cambia la ficha.
--
-- Código del Trabajo: art. 11 (las modificaciones van por escrito y firmadas por las partes),
-- art. 5 (derechos irrenunciables), art. 159 N° 4 (plazo fijo y segunda renovación).
-- El registro en 15 días hábiles es el que informa la Dirección del Trabajo para los anexos.
--
-- Depende de CON-01 y CON-02.
-- =============================================================================
BEGIN;

SET LOCAL lock_timeout = '10s';
SELECT pg_advisory_xact_lock(hashtext('CON-01'));

-- -----------------------------------------------------------------------------
-- 1. Tabla
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.contrato_anexo (
    id_contrato_anexo  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_empresa         INTEGER NOT NULL REFERENCES public.empresa (id_empresa),
    id_contrato        INTEGER NOT NULL REFERENCES public.contrato (id_contrato),
    id_persona         INTEGER NOT NULL REFERENCES public.persona (id_persona),
    numero             INTEGER NOT NULL CHECK (numero > 0),
    temas              TEXT[] NOT NULL CHECK (CARDINALITY(temas) > 0),
    contenido          JSONB NOT NULL CHECK (JSONB_TYPEOF(contenido) = 'object'),
    -- Lo acordado hasta este anexo, no solo lo que cambia: de aquí parte el siguiente.
    datos              JSONB NOT NULL CHECK (JSONB_TYPEOF(datos) = 'object'),
    emitido_el         DATE NOT NULL,
    fecha              DATE NOT NULL,
    rige               DATE NOT NULL,
    -- Si se elimina la copia firmada, el anexo vuelve a quedar por firmar.
    id_documento_firmado BIGINT CONSTRAINT uq_contrato_anexo_firmado UNIQUE
                       REFERENCES public.documento_trabajador (id_documento) ON DELETE SET NULL,
    -- Primera vez que tuvo copia firmada. No se borra con ella: anularlo después pide un motivo.
    firmado_el         DATE,
    registrado_el      DATE,
    registrado_por_nombre TEXT,
    anulado_en         TIMESTAMPTZ,
    anulado_por_nombre TEXT,
    anulado_motivo     TEXT CHECK (CHAR_LENGTH(anulado_motivo) BETWEEN 1 AND 300),
    creado_en          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    creado_por         UUID,
    creado_por_nombre  TEXT,
    CONSTRAINT uq_contrato_anexo_numero UNIQUE (id_contrato, numero)
);
CREATE INDEX IF NOT EXISTS idx_contrato_anexo_persona ON public.contrato_anexo (id_persona);
CREATE INDEX IF NOT EXISTS idx_contrato_anexo_empresa ON public.contrato_anexo (id_empresa);

ALTER TABLE public.contrato_anexo ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contrato_anexo FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.contrato_anexo FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.contrato_anexo TO service_role;
GRANT SELECT ON TABLE public.contrato_anexo TO authenticated;
REVOKE ALL ON SEQUENCE public.contrato_anexo_id_contrato_anexo_seq FROM PUBLIC, anon, authenticated;

DROP POLICY IF EXISTS contrato_anexo_select_empresa ON public.contrato_anexo;
CREATE POLICY contrato_anexo_select_empresa ON public.contrato_anexo
    FOR SELECT TO authenticated
    USING (id_empresa = (SELECT public.current_user_empresa_id()));
DROP POLICY IF EXISTS sec12_ver_modulo ON public.contrato_anexo;
CREATE POLICY sec12_ver_modulo ON public.contrato_anexo
    AS RESTRICTIVE FOR SELECT TO authenticated
    USING ((SELECT public.sec_puede_ver('empleados')));

-- -----------------------------------------------------------------------------
-- 2. El armado de CON-02, con lo que necesita un anexo
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.contrato_documento_armar(
    p_empresa INTEGER, p_id_contrato INTEGER, p_datos JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
    c_blancos CONSTANT TEXT := E' \t\r\n';
    v_hoy DATE := (NOW() AT TIME ZONE 'America/Santiago')::DATE;
    v_datos JSONB := COALESCE(p_datos, '{}');
    v_fecha DATE;
    -- Solo en un anexo: desde cuándo rige lo que cambia.
    v_rige DATE := (p_datos ->> 'rige')::DATE;
    c public.contrato%ROWTYPE;
    p public.persona%ROWTYPE;
    e public.empresa%ROWTYPE;
    r public.remuneracion%ROWTYPE;
    pl public.contrato_plantilla%ROWTYPE;
    v_exigir BOOLEAN;
    v_tipo TEXT;
    v_clausulas JSONB;
    v_moneda TEXT;
    v_nombre TEXT;
    v_direccion TEXT;
    v_dir_empresa TEXT;
    v_iso TEXT;
    v_pais TEXT;
    v_nacionalidad TEXT;
    v_faltan JSONB := '[]';
    v_avisos JSONB := '[]';
    v_funciones TEXT;
    v_lugar TEXT;
    v_obra TEXT;
    v_variable TEXT;
    v_beneficios TEXT;
    v_procedencia TEXT;
    v_zona TEXT;
    v_documentos TEXT;
    v_haberes TEXT;
    v_desde DATE;
    v_minimo NUMERIC;
    v_turnos BOOLEAN;
    v_colacion INTEGER;
    v_horarios JSONB;
    v_dia_pago TEXT;
    v_forma_pago TEXT;
    v_opcionales JSONB;
    v_tramo JSONB;
    v_dias INTEGER[];
    v_usados INTEGER[] := '{}';
    v_entra INTEGER;
    v_sale INTEGER;
    v_diario INTEGER;
    v_total INTEGER := 0;
    v_horario_malo BOOLEAN := FALSE;
    v_tramos TEXT[] := '{}';
    v_maximo NUMERIC;
    v_horas TEXT;
    v_jornada TEXT;
    v_valores JSONB;
    v_firmar_hasta DATE;
    v_documento JSONB;
    x JSONB;
BEGIN
    SELECT * INTO c FROM public.contrato k
     WHERE k.id_contrato = p_id_contrato AND k.id_empresa = p_empresa;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Trabajador no encontrado.';
    END IF;
    IF c.relacion_laboral <> 'CONTRATO' THEN
        RAISE EXCEPTION 'Esta persona trabaja a honorarios: no lleva contrato de trabajo.';
    END IF;
    IF c.codigo_tipo_contrato::TEXT = 'CASA_PARTICULAR' THEN
        RAISE EXCEPTION 'El contrato de casa particular todavía no se crea aquí.';
    END IF;
    IF COALESCE(c.estado = 'TERMINADO', FALSE) THEN
        RAISE EXCEPTION 'El contrato de esta persona ya terminó.';
    END IF;
    SELECT * INTO p FROM public.persona k WHERE k.id_persona = c.id_persona;
    IF p.estado::TEXT IN ('BORRADOR', 'EN_PROCESO') OR p.paso_alta_avanzada IS NOT NULL THEN
        RAISE EXCEPTION 'Termine el alta de esta persona antes de crear su contrato.';
    END IF;
    IF p.fecha_nacimiento > (LEAST(c.fecha_inicio, v_hoy) - INTERVAL '18 years')::DATE THEN
        RAISE EXCEPTION 'El contrato de una persona menor de 18 años todavía no se crea aquí.';
    END IF;
    SELECT * INTO e FROM public.empresa k WHERE k.id_empresa = p_empresa;
    SELECT * INTO r FROM public.remuneracion k
     WHERE k.id_contrato = c.id_contrato AND k.vigencia_inicio <= GREATEST(v_hoy, c.fecha_inicio, v_rige)
     ORDER BY k.vigencia_inicio DESC, k.id_remuneracion DESC LIMIT 1;
    SELECT m.codigo INTO v_moneda FROM public.moneda m WHERE m.id_moneda = r.id_moneda;

    -- Tipo de contrato: el de la ficha, que es el que usa la nómina.
    v_tipo := COALESCE(c.codigo_tipo_contrato::TEXT, 'INDEFINIDO');
    SELECT * INTO pl FROM public.contrato_plantilla k
     WHERE k.id_empresa = p_empresa AND k.tipo = v_tipo;
    v_clausulas := COALESCE(pl.clausulas, public.contrato_plantilla_base(v_tipo));
    SELECT COALESCE((SELECT a.exigir_revision FROM public.contrato_ajuste a
                      WHERE a.id_empresa = p_empresa), FALSE) INTO v_exigir;

    -- Lo que viene de la ficha y de la empresa.
    v_nombre := CONCAT_WS(' ', NULLIF(BTRIM(p.nombres, c_blancos), ''),
                          NULLIF(BTRIM(p.apellido_paterno, c_blancos), ''),
                          NULLIF(BTRIM(p.apellido_materno, c_blancos), ''));
    v_direccion := NULLIF(BTRIM(p.direccion, c_blancos), '');
    IF v_direccion IS NOT NULL THEN
        v_direccion := CONCAT_WS(', ',
            CONCAT_WS(' ', v_direccion, NULLIF(BTRIM(p.numero_direccion, c_blancos), '')),
            'departamento ' || NULLIF(BTRIM(p.departamento_direccion, c_blancos), ''),
            (SELECT k.nombre FROM public.comuna k WHERE k.id_comuna = p.id_comuna));
    END IF;
    v_dir_empresa := NULLIF(BTRIM(e.direccion_linea_1, c_blancos), '');
    IF v_dir_empresa IS NOT NULL THEN
        v_dir_empresa := CONCAT_WS(', ', v_dir_empresa,
            NULLIF(BTRIM(e.direccion_linea_2, c_blancos), ''),
            NULLIF(BTRIM(e.comuna, c_blancos), ''),
            -- «Valparaíso, Valparaíso»: la ciudad solo si no es la misma comuna.
            CASE WHEN TRANSLATE(LOWER(BTRIM(e.ciudad, c_blancos)), 'áéíóúü', 'aeiouu')
                      IS DISTINCT FROM TRANSLATE(LOWER(BTRIM(e.comuna, c_blancos)), 'áéíóúü', 'aeiouu')
                 THEN NULLIF(BTRIM(e.ciudad, c_blancos), '') END);
    END IF;
    SELECT k.codigo_iso2, k.nombre INTO v_iso, v_pais FROM public.pais k WHERE k.id_pais = p.id_pais;
    v_nacionalidad := CASE v_iso
        WHEN 'CL' THEN 'chilena' WHEN 'VE' THEN 'venezolana' WHEN 'PE' THEN 'peruana'
        WHEN 'HT' THEN 'haitiana' WHEN 'CO' THEN 'colombiana' WHEN 'BO' THEN 'boliviana'
        WHEN 'AR' THEN 'argentina' WHEN 'EC' THEN 'ecuatoriana' WHEN 'CU' THEN 'cubana'
        WHEN 'DO' THEN 'dominicana' WHEN 'BR' THEN 'brasileña' WHEN 'PY' THEN 'paraguaya'
        WHEN 'UY' THEN 'uruguaya' WHEN 'MX' THEN 'mexicana' WHEN 'ES' THEN 'española'
        WHEN 'US' THEN 'estadounidense' ELSE 'de ' || v_pais END;

    -- Fecha del contrato: hoy o después. Una pasada sería antedatarlo; vuelve a ser hoy.
    v_fecha := v_hoy;
    IF v_datos ->> 'fecha' ~ '^20[0-9]{2}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$' THEN
        BEGIN
            v_fecha := GREATEST((v_datos ->> 'fecha')::DATE, v_hoy);
        EXCEPTION WHEN datetime_field_overflow THEN
            v_fecha := v_hoy;
        END;
    END IF;

    -- Lo que se escribe al crear el contrato. Un valor desconocido cuenta como vacío.
    v_funciones := RTRIM(BTRIM(v_datos ->> 'funciones', c_blancos), '. ');
    v_obra := RTRIM(BTRIM(v_datos ->> 'obra', c_blancos), '. ');
    v_variable := RTRIM(BTRIM(v_datos ->> 'variable', c_blancos), '. ');
    v_funciones := NULLIF(v_funciones, '');
    v_obra := NULLIF(v_obra, '');
    v_variable := NULLIF(v_variable, '');
    v_beneficios := NULLIF(RTRIM(BTRIM(v_datos ->> 'beneficios', c_blancos), '. '), '');
    v_procedencia := NULLIF(RTRIM(BTRIM(v_datos ->> 'procedencia', c_blancos), '. '), '');
    v_zona := NULLIF(RTRIM(BTRIM(v_datos ->> 'zona', c_blancos), '. '), '');
    IF v_datos ? 'lugar' THEN
        v_lugar := NULLIF(RTRIM(BTRIM(v_datos ->> 'lugar', c_blancos), '. '), '');
    ELSE
        SELECT CONCAT_WS(', ', NULLIF(BTRIM(s.nombre, c_blancos), ''),
                         NULLIF(BTRIM(s.direccion, c_blancos), '')) INTO v_lugar
          FROM public.sucursal s
         WHERE s.id_sucursal = c.id_sucursal AND NULLIF(BTRIM(s.direccion, c_blancos), '') IS NOT NULL;
        v_lugar := COALESCE(v_lugar, v_dir_empresa);
    END IF;
    IF CHAR_LENGTH(v_funciones) > 1500 OR CHAR_LENGTH(v_obra) > 500
       OR CHAR_LENGTH(v_variable) > 500 OR CHAR_LENGTH(v_lugar) > 200
       OR CHAR_LENGTH(v_beneficios) > 500 OR CHAR_LENGTH(v_procedencia) > 200 OR CHAR_LENGTH(v_zona) > 200 THEN
        RAISE EXCEPTION 'Uno de los textos es demasiado largo.';
    END IF;
    v_dia_pago := CASE WHEN v_datos ->> 'diaPago' IN ('ultimo_habil', 'ultimo', '1', '2', '3', '4', '5')
                       THEN v_datos ->> 'diaPago' END;
    v_forma_pago := COALESCE(CASE WHEN v_datos ->> 'formaPago' IN ('transferencia', 'cheque', 'vale_vista', 'efectivo')
                                  THEN v_datos ->> 'formaPago' END, 'transferencia');
    -- Art. 153, 154 bis y 156: con diez o más personas, el reglamento interno; si no, el protocolo.
    v_documentos := CASE WHEN v_datos ->> 'documentos' IN ('reglamento', 'protocolo', 'aparte')
                         THEN v_datos ->> 'documentos'
                         WHEN (SELECT COUNT(DISTINCT k.id_persona) FROM public.contrato k
                                WHERE k.id_empresa = p_empresa AND k.relacion_laboral = 'CONTRATO'
                                  AND k.estado = 'ACTIVO') >= 10 THEN 'reglamento'
                         ELSE 'protocolo' END;
    v_turnos := COALESCE(v_datos -> 'turnos' = 'true'::JSONB, FALSE);
    v_colacion := CASE WHEN v_datos ->> 'colacion' ~ '^[0-9]{1,3}$' THEN (v_datos ->> 'colacion')::INTEGER
                       WHEN COALESCE(r.tiempo_colacion_minutos, 0) >= 30 THEN r.tiempo_colacion_minutos
                       ELSE 60 END;
    -- Solo cláusulas opcionales que existen en la plantilla.
    SELECT COALESCE(JSONB_AGG(k.clausula -> 'clave' ORDER BY k.orden), '[]') INTO v_opcionales
      FROM JSONB_ARRAY_ELEMENTS(v_clausulas) WITH ORDINALITY AS k (clausula, orden)
     WHERE k.clausula ->> 'cuando' = 'opcional'
       AND CASE WHEN JSONB_TYPEOF(v_datos -> 'opcionales') = 'array'
                THEN v_datos -> 'opcionales' @> JSONB_BUILD_ARRAY(k.clausula -> 'clave')
                ELSE FALSE END;

    -- Jornada. La de partida reparte por igual las horas de la ficha desde las 09:00.
    v_horarios := v_datos -> 'horarios';
    IF v_horarios IS NULL THEN
        v_diario := CASE WHEN r.dias_semanales BETWEEN 1 AND 7
                         THEN ROUND(r.horas_semanales * 60 / r.dias_semanales) END;
        v_sale := 540 + v_diario + v_colacion;
        v_horarios := JSONB_BUILD_ARRAY(JSONB_BUILD_OBJECT(
            'dias', (SELECT TO_JSONB(ARRAY_AGG(d ORDER BY d))
                       FROM GENERATE_SERIES(1, LEAST(GREATEST(COALESCE(r.dias_semanales::INTEGER, 5), 1), 6)) AS d),
            'entra', '09:00',
            'sale', CASE WHEN v_diario BETWEEN 1 AND 600 AND v_sale < 1440
                         THEN LPAD((v_sale / 60)::TEXT, 2, '0') || ':' || LPAD((v_sale % 60)::TEXT, 2, '0')
                         ELSE '' END));
    ELSIF JSONB_TYPEOF(v_horarios) <> 'array' OR JSONB_ARRAY_LENGTH(v_horarios) NOT BETWEEN 1 AND 7 THEN
        RAISE EXCEPTION 'Revise el horario.';
    END IF;
    FOR v_tramo IN SELECT t FROM JSONB_ARRAY_ELEMENTS(v_horarios) AS t LOOP
        IF JSONB_TYPEOF(v_tramo -> 'dias') IS DISTINCT FROM 'array'
           OR EXISTS (SELECT 1 FROM JSONB_ARRAY_ELEMENTS_TEXT(v_tramo -> 'dias') AS d WHERE d !~ '^[1-7]$') THEN
            RAISE EXCEPTION 'Revise el horario.';
        END IF;
        SELECT COALESCE(ARRAY_AGG(DISTINCT d::INTEGER ORDER BY d::INTEGER), '{}') INTO v_dias
          FROM JSONB_ARRAY_ELEMENTS_TEXT(v_tramo -> 'dias') AS d;
        v_entra := public.contrato_minutos(v_tramo ->> 'entra');
        v_sale := public.contrato_minutos(v_tramo ->> 'sale');
        IF v_dias = '{}' OR v_dias && v_usados OR v_entra IS NULL OR v_sale IS NULL OR v_entra = v_sale THEN
            v_horario_malo := TRUE;
            v_usados := v_usados || v_dias;
            CONTINUE;
        END IF;
        v_usados := v_usados || v_dias;
        -- Un turno de noche termina al día siguiente.
        v_diario := (v_sale - v_entra + 1440) % 1440 - v_colacion;
        IF v_diario <= 0 THEN
            v_horario_malo := TRUE;
            CONTINUE;
        END IF;
        IF v_diario > 600 AND NOT v_turnos AND NOT c.excluido_limite_jornada
           AND NOT v_faltan @> '[{"campo": "horario"}]' THEN
            v_faltan := v_faltan || JSONB_BUILD_ARRAY(JSONB_BUILD_OBJECT('campo', 'horario', 'en', 'datos',
                'texto', 'La jornada no puede pasar de 10 horas al día'));
        END IF;
        v_total := v_total + v_diario * CARDINALITY(v_dias);
        v_tramos := v_tramos || (public.contrato_dias_en_palabras(v_dias) || ', de '
            || (v_tramo ->> 'entra') || ' a ' || (v_tramo ->> 'sale') || ' horas');
    END LOOP;

    -- Art. 22, con la rebaja gradual de la Ley 21.561.
    v_maximo := CASE WHEN v_hoy >= DATE '2028-04-26' THEN 40 ELSE 42 END;
    IF c.excluido_limite_jornada THEN
        v_jornada := 'sus funciones sin límite de jornada, según el inciso segundo del artículo 22 del Código del Trabajo';
    ELSE
        IF v_turnos THEN
            v_total := ROUND(COALESCE(r.horas_semanales, 0) * 60);
        ELSIF v_horario_malo THEN
            v_faltan := v_faltan || '[{"campo": "horario", "en": "datos", "texto": "Revise los días y las horas"}]';
        ELSIF CARDINALITY(v_usados) > 6 THEN
            v_faltan := v_faltan || '[{"campo": "horario", "en": "datos", "texto": "La jornada se reparte en seis días como máximo"}]';
        END IF;
        v_horas := REPLACE(TRIM_SCALE(ROUND(v_total / 60.0, 2))::TEXT, '.', ',');
        IF v_total <= 0 AND v_turnos THEN
            v_faltan := v_faltan || '[{"campo": "horas", "en": "ficha", "texto": "Indique las horas semanales"}]';
        ELSIF r.horas_semanales > v_maximo THEN
            -- Bajar el horario no basta: tiene que coincidir con la ficha.
            v_faltan := v_faltan || JSONB_BUILD_ARRAY(JSONB_BUILD_OBJECT('campo', 'horas', 'en', 'ficha',
                'texto', 'La ficha dice ' || REPLACE(TRIM_SCALE(ROUND(r.horas_semanales::NUMERIC, 2))::TEXT, '.', ',')
                    || ' horas semanales y el máximo legal es ' || v_maximo || '. Cámbielas en la ficha'));
        ELSIF v_total > v_maximo * 60 THEN
            v_faltan := v_faltan || JSONB_BUILD_ARRAY(JSONB_BUILD_OBJECT('campo', 'horario',
                'en', 'datos',
                'texto', 'La jornada suma ' || v_horas || ' horas y el máximo legal es ' || v_maximo));
        ELSIF NOT v_horario_malo AND NOT v_turnos AND r.horas_semanales IS NOT NULL
              AND ABS(v_total / 60.0 - r.horas_semanales) >= 0.1 THEN
            v_faltan := v_faltan || JSONB_BUILD_ARRAY(JSONB_BUILD_OBJECT('campo', 'horario', 'en', 'datos',
                'texto', 'El horario suma ' || v_horas || ' horas y la ficha dice '
                    || REPLACE(TRIM_SCALE(ROUND(r.horas_semanales::NUMERIC, 2))::TEXT, '.', ',')));
        END IF;
        IF v_colacion NOT BETWEEN 30 AND 240 THEN
            v_faltan := v_faltan || '[{"campo": "colacion", "en": "datos", "texto": "La colación es de media hora como mínimo"}]';
        -- Art. 40 bis A: hasta 30 horas semanales, la colación no pasa de una hora.
        ELSIF v_total BETWEEN 1 AND 1800 AND v_colacion > 60 THEN
            v_faltan := v_faltan || '[{"campo": "colacion", "en": "datos", "texto": "En jornada parcial, la colación es de una hora como máximo"}]';
        END IF;
        IF v_total > 0 AND (v_turnos OR NOT v_horario_malo) THEN
            v_jornada := 'una jornada ordinaria de ' || v_horas
                || CASE WHEN v_total = 60 THEN ' hora semanal, ' ELSE ' horas semanales, ' END
                || CASE WHEN CARDINALITY(v_tramos) > 1 AND NOT v_turnos THEN ''
                        WHEN v_turnos
                        THEN 'distribuidas en turnos según el reglamento interno de orden, higiene y seguridad, '
                        ELSE 'distribuidas ' || v_tramos[1] || ', ' END
                || 'con ' || v_colacion || ' minutos de colación que no se imputan a la jornada'
                || CASE WHEN CARDINALITY(v_tramos) > 1 AND NOT v_turnos
                        THEN ', distribuidas de la siguiente forma: ' || public.contrato_lista(v_tramos) ELSE '' END;
        END IF;
    END IF;

    -- Haberes de la ficha que se pagan todos los meses. Los que parten o terminan después lo dicen.
    v_desde := GREATEST(v_hoy, c.fecha_inicio, v_rige);
    SELECT public.contrato_lista(ARRAY_AGG(
               CASE WHEN k.nombre = UPPER(k.nombre) THEN UPPER(LEFT(k.nombre, 1)) || LOWER(SUBSTRING(k.nombre FROM 2))
                    ELSE k.nombre END || ': '
               || CASE WHEN h.tipo IN ('UF', 'UTM')
                       THEN REPLACE(TRIM_SCALE(h.valor_moneda)::TEXT, '.', ',') || ' ' || h.tipo
                       WHEN h.porcentaje IS NOT NULL
                       THEN REPLACE(TRIM_SCALE(h.porcentaje::NUMERIC)::TEXT, '.', ',') || ' % del sueldo base'
                       ELSE '$' || REPLACE(TO_CHAR(ROUND(h.monto), 'FM999,999,999,999'), ',', '.') END
               || CASE WHEN UPPER(h.periodicidad) = 'QUINCENAL' THEN ' por quincena' ELSE '' END
               || COALESCE(' desde el ' || public.contrato_fecha_larga(
                      CASE WHEN h.vigencia_inicio > v_desde THEN h.vigencia_inicio END), '')
               || COALESCE(' hasta el ' || public.contrato_fecha_larga(h.vigencia_fin), '')
               ORDER BY k.orden_impresion, h.id_asignacion))
      INTO v_haberes
      FROM public.haberdescuento_persona h
      JOIN public.concepto k ON k.id_concepto = h.id_concepto
     WHERE h.id_contrato = c.id_contrato AND h.estado IS DISTINCT FROM FALSE
       AND UPPER(k.tipo) = 'HABER' AND UPPER(COALESCE(h.periodicidad, 'MENSUAL')) IN ('MENSUAL', 'QUINCENAL')
       AND (h.vigencia_fin IS NULL OR h.vigencia_fin >= v_desde)
       AND COALESCE(h.valor_moneda, h.porcentaje, h.monto) > 0;

    -- Lo que falta, primero lo que se escribe aquí.
    IF v_funciones IS NULL THEN
        v_faltan := '[{"campo": "funciones", "en": "datos", "texto": "Describa las funciones"}]' || v_faltan;
    END IF;
    IF v_lugar IS NULL THEN
        v_faltan := v_faltan || '[{"campo": "lugar", "en": "datos", "texto": "Escriba el lugar de trabajo"}]';
    END IF;
    IF v_tipo = 'OBRA_SERVICIO' AND v_obra IS NULL THEN
        v_faltan := v_faltan || '[{"campo": "obra", "en": "datos", "texto": "Describa la obra o faena"}]';
    END IF;
    IF r.sueldo_variable AND v_variable IS NULL THEN
        v_faltan := v_faltan || '[{"campo": "variable", "en": "datos", "texto": "Describa la remuneración variable"}]';
    END IF;
    IF v_dia_pago IS NULL THEN
        v_faltan := v_faltan || '[{"campo": "diaPago", "en": "datos", "texto": "Elija el día de pago"}]';
    END IF;
    SELECT v_faltan || COALESCE(JSONB_AGG(JSONB_BUILD_OBJECT('campo', f.campo, 'en', f.en, 'texto', f.texto)
                                          ORDER BY f.orden), '[]') INTO v_faltan
      FROM (VALUES
        (1, 'tipo', 'ficha', 'Elija el tipo de contrato', c.codigo_tipo_contrato IS NULL),
        (2, 'cargo', 'ficha', 'Escriba el cargo', NULLIF(BTRIM(c.cargo, c_blancos), '') IS NULL),
        (3, 'sueldo', 'ficha', 'Indique el sueldo base en pesos',
         COALESCE(r.sueldo_base, 0) <= 0 OR COALESCE(v_moneda, 'CLP') <> 'CLP'
             OR public.contrato_pesos_en_palabras(ROUND(r.sueldo_base)::BIGINT) IS NULL),
        (4, 'direccion', 'ficha', 'Escriba el domicilio', v_direccion IS NULL),
        (5, 'nacionalidad', 'ficha', 'Elija la nacionalidad', v_nacionalidad IS NULL),
        (6, 'termino', 'ficha', 'Indique la fecha de término del plazo fijo',
         v_tipo = 'PLAZO_FIJO' AND c.fecha_termino IS NULL),
        (7, 'termino', 'ficha', 'La fecha de término debe ser posterior a la de inicio',
         v_tipo = 'PLAZO_FIJO' AND c.fecha_termino <= c.fecha_inicio),
        -- Art. 159 N° 4: dos años es el tope, y solo para gerentes o con título profesional o técnico.
        (8, 'termino', 'ficha', 'Un plazo fijo no puede pasar de dos años',
         v_tipo = 'PLAZO_FIJO' AND c.fecha_termino >= (c.fecha_inicio + INTERVAL '2 years')::DATE),
        (9, 'representante', 'empresa', 'Falta el representante legal',
         NULLIF(BTRIM(e.representante_legal_nombre, c_blancos), '') IS NULL
             OR NULLIF(BTRIM(e.representante_legal_rut, c_blancos), '') IS NULL),
        (10, 'direccionEmpresa', 'empresa', 'Falta la dirección de la empresa', v_dir_empresa IS NULL)
      ) AS f (orden, campo, en, texto, falta)
     WHERE f.falta;

    -- Art. 9: 15 días, o 5 si es por obra o de menos de 30 días.
    v_firmar_hasta := c.fecha_inicio + CASE
        WHEN v_tipo = 'OBRA_SERVICIO'
          OR (v_tipo = 'PLAZO_FIJO' AND c.fecha_termino - c.fecha_inicio + 1 < 30) THEN 5 ELSE 15 END;
    IF pl.revisada_el IS NULL THEN
        IF v_exigir THEN
            v_faltan := v_faltan || '[{"campo": "revision", "en": "plantilla", "texto": "Falta que un abogado revise la plantilla"}]';
        ELSE
            v_avisos := v_avisos || '["Un abogado todavía no revisa esta plantilla."]';
        END IF;
    END IF;
    -- Art. 10 N° 5: con turnos, la jornada se detalla en el reglamento interno.
    IF v_turnos AND NOT c.excluido_limite_jornada AND v_documentos = 'protocolo' THEN
        v_avisos := v_avisos || '["Los turnos deben estar en el reglamento interno. Si la empresa no tiene uno, escriba el horario."]';
    END IF;
    IF v_fecha > v_hoy + 60 THEN
        v_faltan := v_faltan || '[{"campo": "fecha", "en": "datos", "texto": "La fecha del contrato no puede pasar de 60 días más"}]';
    END IF;
    IF v_firmar_hasta < v_hoy THEN
        v_avisos := v_avisos || JSONB_BUILD_ARRAY(
            'El plazo legal para firmar venció el ' || TO_CHAR(v_firmar_hasta, 'DD-MM-YYYY') || '.');
    ELSIF v_firmar_hasta < v_fecha THEN
        v_avisos := v_avisos || JSONB_BUILD_ARRAY('La fecha del contrato pasa el plazo legal para firmar, que es el '
            || TO_CHAR(v_firmar_hasta, 'DD-MM-YYYY') || '.');
    END IF;
    IF v_tipo = 'PLAZO_FIJO' AND c.fecha_termino >= (c.fecha_inicio + INTERVAL '1 year')::DATE THEN
        v_avisos := v_avisos || '["Un plazo fijo de más de un año es solo para gerentes o personas con título profesional o técnico."]';
    END IF;

    -- Art. 44: el sueldo no baja del ingreso mínimo; hasta 30 horas, en proporción a la jornada.
    -- El mínimo reducido es para mayores de 65, con el mismo corte por edad que usa la nómina.
    SELECT CASE WHEN p.fecha_nacimiento <= (DATE_TRUNC('month', v_desde) - INTERVAL '66 years')::DATE
                     AND g.sueldo_minimo_menor18_mayor65 > 0 THEN g.sueldo_minimo_menor18_mayor65
                ELSE COALESCE(g.sueldo_minimo18_65, g.sueldo_minimo) END
      INTO v_minimo
      FROM public.parametros_generales g
     WHERE g.periodo <= TO_CHAR(v_desde, 'YYYY-MM') AND COALESCE(g.sueldo_minimo18_65, g.sueldo_minimo) > 0
     ORDER BY g.periodo DESC LIMIT 1;
    IF NOT c.excluido_limite_jornada AND v_total BETWEEN 1 AND 1800 THEN
        v_minimo := ROUND(v_minimo * v_total / 60 / v_maximo);
    END IF;
    IF r.sueldo_base > 0 AND COALESCE(v_moneda, 'CLP') = 'CLP' AND r.sueldo_base < v_minimo THEN
        v_avisos := v_avisos || JSONB_BUILD_ARRAY('El sueldo base es menor que el mínimo legal para esta jornada: $'
            || REPLACE(TO_CHAR(ROUND(v_minimo), 'FM999,999,999,999'), ',', '.') || '.');
    END IF;

    v_valores := JSONB_BUILD_OBJECT(
        'Nombre', JSONB_BUILD_OBJECT('t', v_nombre),
        'Empresa', JSONB_BUILD_OBJECT('t', e.razon_social),
        'Cargo', JSONB_BUILD_OBJECT('t', NULLIF(BTRIM(c.cargo, c_blancos), '')),
        'Funciones', JSONB_BUILD_OBJECT('t', public.contrato_lista_escrita(v_funciones), 'campo', 'funciones'),
        'Lugar de trabajo', JSONB_BUILD_OBJECT('t', v_lugar, 'campo', 'lugar'),
        'Zona de trabajo', JSONB_BUILD_OBJECT('t', v_zona, 'campo', 'zona'),
        'Haberes fijos', JSONB_BUILD_OBJECT('t', v_haberes),
        'Beneficios', JSONB_BUILD_OBJECT('t', public.contrato_lista_escrita(v_beneficios), 'campo', 'beneficios'),
        'Lugar de procedencia', JSONB_BUILD_OBJECT('t', v_procedencia, 'campo', 'procedencia'),
        'Documentos entregados', JSONB_BUILD_OBJECT('campo', 'documentos', 't', CASE v_documentos
            WHEN 'reglamento' THEN 'un ejemplar impreso y gratuito del reglamento interno de orden, higiene y seguridad, que incluye el protocolo de prevención del acoso sexual, laboral y la violencia en el trabajo y su procedimiento de investigación y sanción'
            WHEN 'protocolo' THEN 'el protocolo de prevención del acoso sexual, laboral y la violencia en el trabajo y su procedimiento de investigación y sanción' END),
        'Jornada', JSONB_BUILD_OBJECT('t', v_jornada, 'campo', 'horario'),
        'Sueldo base', JSONB_BUILD_OBJECT('t', CASE WHEN r.sueldo_base > 0
            THEN '$' || REPLACE(TO_CHAR(ROUND(r.sueldo_base), 'FM999,999,999,999'), ',', '.') END),
        'Sueldo en palabras', JSONB_BUILD_OBJECT(
            't', public.contrato_pesos_en_palabras(ROUND(r.sueldo_base)::BIGINT)),
        'Remuneración variable', JSONB_BUILD_OBJECT('t', v_variable, 'campo', 'variable'),
        'Día de pago', JSONB_BUILD_OBJECT('campo', 'diaPago', 't', CASE v_dia_pago
            WHEN 'ultimo_habil' THEN 'el último día hábil de cada mes'
            WHEN 'ultimo' THEN 'el último día de cada mes'
            ELSE 'el día ' || v_dia_pago || ' del mes siguiente' END),
        -- Art. 54: en moneda de curso legal; por otro medio, si lo pide la persona trabajadora.
        'Forma de pago', JSONB_BUILD_OBJECT('campo', 'formaPago', 't', CASE v_forma_pago
            WHEN 'cheque' THEN 'a solicitud de la persona trabajadora, mediante cheque a su nombre'
            WHEN 'vale_vista' THEN 'a solicitud de la persona trabajadora, mediante vale vista bancario a su nombre'
            WHEN 'efectivo' THEN 'en dinero efectivo'
            ELSE 'a solicitud de la persona trabajadora, mediante transferencia a la cuenta bancaria registrada a su nombre' END),
        'Gratificación', JSONB_BUILD_OBJECT('t', CASE r.tipo_gratificacion::TEXT
            WHEN 'LEGAL_ART_47' THEN 'una proporción no inferior al 30 % de las utilidades o excedentes líquidos del giro, según el artículo 47 del Código del Trabajo'
            WHEN 'VOLUNTARIA' THEN 'la suma que acuerden las partes, que no podrá ser inferior a la que resulte de aplicar los artículos 47 a 50 del Código del Trabajo'
            ELSE 'el 25 % de lo devengado por remuneraciones mensuales, con el tope anual de 4,75 ingresos mínimos mensuales, según el artículo 50 del Código del Trabajo. Se pagará mes a mes' END),
        'Fecha de término', JSONB_BUILD_OBJECT('t', public.contrato_fecha_larga(c.fecha_termino)),
        'Obra o faena', JSONB_BUILD_OBJECT('t', v_obra, 'campo', 'obra'),
        'Fecha de ingreso', JSONB_BUILD_OBJECT('t', public.contrato_fecha_larga(c.fecha_inicio)),
        -- Solo para el encabezado.
        'Fecha del contrato', JSONB_BUILD_OBJECT('t', public.contrato_fecha_larga(v_fecha), 'campo', 'fecha'),
        'Domicilio', JSONB_BUILD_OBJECT('t', v_direccion),
        'Nacionalidad', JSONB_BUILD_OBJECT('t', v_nacionalidad),
        'Representante', JSONB_BUILD_OBJECT('t', NULLIF(BTRIM(e.representante_legal_nombre, c_blancos), '')),
        'RUT del representante', JSONB_BUILD_OBJECT('t', public.contrato_rut(
            e.representante_legal_rut, e.representante_legal_dv)),
        'Dirección de la empresa', JSONB_BUILD_OBJECT('t', v_dir_empresa));

    v_documento := JSONB_BUILD_OBJECT(
        'titulo', 'Contrato individual de trabajo',
        'encabezado', public.contrato_partes(
            'En ' || COALESCE(NULLIF(BTRIM(e.ciudad, c_blancos), ''), NULLIF(BTRIM(e.comuna, c_blancos), ''), 'Chile')
            || ', a [Fecha del contrato], entre [Empresa], RUT ' || public.contrato_rut(e.rut, e.dv)
            || ', representada por [Representante], RUT [RUT del representante], ambos con domicilio en [Dirección de la empresa]'
            || COALESCE(', correo ' || NULLIF(BTRIM(e.email_contacto, c_blancos), ''), '')
            || ', en adelante el empleador, y [Nombre], RUT ' || public.contrato_rut(p.rut, p.dv)
            || ', de nacionalidad [Nacionalidad], con fecha de nacimiento ' || public.contrato_fecha_larga(p.fecha_nacimiento)
            || ', con domicilio en [Domicilio]'
            || COALESCE(', correo ' || NULLIF(BTRIM(p.email, c_blancos), ''), '')
            || ', en adelante la persona trabajadora, se acuerda el siguiente contrato de trabajo:', v_valores),
        'clausulas', (
            SELECT JSONB_AGG(JSONB_BUILD_OBJECT('titulo', k.clausula -> 'titulo',
                                               'partes', public.contrato_partes(k.clausula ->> 'texto', v_valores))
                             ORDER BY k.orden)
              FROM JSONB_ARRAY_ELEMENTS(v_clausulas) WITH ORDINALITY AS k (clausula, orden)
             WHERE CASE k.clausula ->> 'cuando'
                       WHEN 'opcional' THEN v_opcionales @> JSONB_BUILD_ARRAY(k.clausula -> 'clave')
                       WHEN 'variable' THEN COALESCE(r.sueldo_variable, FALSE)
                       WHEN 'jornada' THEN NOT COALESCE(c.excluido_limite_jornada, FALSE)
                       WHEN 'dato' THEN NOT EXISTS (
                           SELECT 1 FROM public.contrato_marcas(v_tipo) x
                            WHERE x.cuando = 'dato' AND v_valores -> x.marca -> 't' = 'null'::JSONB
                              AND POSITION('[' || x.marca || ']' IN k.clausula ->> 'texto') > 0)
                       ELSE TRUE END),
        'firmas', JSONB_BUILD_ARRAY(
            JSONB_BUILD_ARRAY('Empleador', COALESCE(NULLIF(BTRIM(e.representante_legal_nombre, c_blancos), ''), 'Representante legal'),
                              e.razon_social, 'RUT ' || public.contrato_rut(e.rut, e.dv)),
            JSONB_BUILD_ARRAY('Persona trabajadora', v_nombre, 'RUT ' || public.contrato_rut(p.rut, p.dv))));

    RETURN JSONB_BUILD_OBJECT(
        'idPersona', c.id_persona,
        'nombre', v_nombre,
        'tipo', v_tipo,
        'inicio', c.fecha_inicio,
        'firmarHasta', v_firmar_hasta,
        'horas', CASE WHEN NOT c.excluido_limite_jornada AND NOT v_horario_malo THEN v_horas END,
        'sinHorario', c.excluido_limite_jornada,
        'conVariable', COALESCE(r.sueldo_variable, FALSE),
        'opcionales', (SELECT COALESCE(JSONB_AGG(JSONB_BUILD_OBJECT(
                                  'clave', k.clausula -> 'clave', 'titulo', k.clausula -> 'titulo')
                                  ORDER BY k.orden), '[]')
                         FROM JSONB_ARRAY_ELEMENTS(v_clausulas) WITH ORDINALITY AS k (clausula, orden)
                        WHERE k.clausula ->> 'cuando' = 'opcional'),
        'faltan', v_faltan,
        'avisos', v_avisos,
        'datos', JSONB_BUILD_OBJECT(
            'fecha', v_fecha,
            'funciones', COALESCE(v_funciones, ''), 'lugar', COALESCE(v_lugar, ''),
            'obra', COALESCE(v_obra, ''), 'variable', COALESCE(v_variable, ''),
            'beneficios', COALESCE(v_beneficios, ''), 'procedencia', COALESCE(v_procedencia, ''),
            'zona', COALESCE(v_zona, ''), 'documentos', v_documentos,
            'turnos', v_turnos, 'horarios', v_horarios, 'colacion', v_colacion,
            'diaPago', COALESCE(v_dia_pago, ''), 'formaPago', v_forma_pago, 'opcionales', v_opcionales),
        'documento', v_documento)
        || CASE WHEN v_rige IS NULL THEN '{}' ELSE JSONB_BUILD_OBJECT('valores', v_valores) END;
END;
$$;

-- -----------------------------------------------------------------------------
-- 3. Armar el anexo
-- -----------------------------------------------------------------------------
-- Qué puede cambiar: lo que se escribe para cada tema y los datos que imprime.
CREATE OR REPLACE FUNCTION public.contrato_anexo_temas()
RETURNS TABLE (orden INTEGER, tema TEXT, titulo TEXT, texto TEXT, escribe TEXT[], marcas TEXT[],
               faltas TEXT[], campo TEXT, en TEXT, sin_cambio TEXT)
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
    VALUES
      (1, 'cargo', 'Cargo y funciones',
       'La persona trabajadora prestará servicios como [Cargo], con las siguientes funciones: [Funciones].',
       ARRAY['funciones'], ARRAY['Cargo', 'Funciones'], ARRAY['cargo', 'funciones'], 'funciones', 'datos',
       'Cambie el cargo en la ficha o las funciones aquí: son los mismos de antes'),
      (2, 'lugar', 'Lugar de trabajo', 'Los servicios se prestarán en [Lugar de trabajo].',
       ARRAY['lugar'], ARRAY['Lugar de trabajo'], ARRAY['lugar'], 'lugar', 'datos',
       'Escriba el nuevo lugar: es el mismo de antes'),
      (3, 'jornada', 'Jornada', 'La persona trabajadora cumplirá [Jornada].',
       ARRAY['turnos', 'horarios', 'colacion'], ARRAY['Jornada'], ARRAY['horario', 'colacion', 'horas'],
       'horario', 'datos', 'Cambie el horario: es el mismo de antes'),
      (4, 'sueldo', 'Sueldo base', 'El sueldo base mensual será de [Sueldo base] ([Sueldo en palabras]).',
       ARRAY[]::TEXT[], ARRAY['Sueldo base'], ARRAY['sueldo'], 'sueldo', 'ficha',
       'La ficha tiene el mismo sueldo de antes. Cámbielo primero ahí'),
      (5, 'haberes', 'Otros haberes',
       'Además del sueldo base, el empleador pagará los siguientes haberes fijos, que reemplazan a los pactados antes: [Haberes fijos].',
       ARRAY[]::TEXT[], ARRAY['Haberes fijos'], ARRAY[]::TEXT[], 'haberes', 'ficha',
       'La ficha tiene los mismos haberes fijos de antes. Cámbielos primero ahí'),
      (6, 'variable', 'Remuneración variable', 'Además del sueldo base, el empleador pagará [Remuneración variable]. Se pagará junto con el sueldo del mes en que se devengue.',
       ARRAY['variable'], ARRAY['Remuneración variable'], ARRAY['variable'], 'variable', 'datos',
       'Escriba la nueva remuneración variable: es la misma de antes'),
      (7, 'pago', 'Pago de la remuneración',
       'La remuneración se pagará por meses vencidos, [Día de pago], [Forma de pago].',
       ARRAY['diaPago', 'formaPago'], ARRAY['Día de pago', 'Forma de pago'], ARRAY['diaPago'],
       'diaPago', 'datos', 'Cambie el día o la forma de pago: son los mismos de antes'),
      (8, 'plazo', 'Duración del contrato', 'El contrato de trabajo será [Duración].',
       ARRAY[]::TEXT[], ARRAY['Duración'], ARRAY['tipo', 'termino'], 'termino', 'ficha',
       'La ficha tiene el mismo plazo de antes. Cámbielo primero ahí'),
      (9, 'otro', 'Otros acuerdos', 'Las partes acuerdan además lo siguiente: [Otros acuerdos].',
       ARRAY['otro'], ARRAY['Otros acuerdos'], ARRAY[]::TEXT[], 'otro', 'datos', NULL);
$$;

-- Lo pactado antes, dato por dato: el contrato y encima sus anexos, en orden.
CREATE OR REPLACE FUNCTION public.contrato_anexo_pactado(p_empresa INTEGER, p_id_contrato INTEGER)
RETURNS JSONB
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
    WITH papeles AS (
        SELECT 0 AS orden, d.contenido FROM public.contrato_documento d
         WHERE d.id_contrato = p_id_contrato AND d.id_empresa = p_empresa AND d.anulado_en IS NULL
        UNION ALL
        SELECT a.numero, a.contenido FROM public.contrato_anexo a
         WHERE a.id_contrato = p_id_contrato AND a.id_empresa = p_empresa AND a.anulado_en IS NULL
    ), pactado AS (
        SELECT JSONB_OBJECT_AGG(q ->> 'm', q -> 't' ORDER BY k.orden) AS v
          FROM papeles k,
               JSONB_ARRAY_ELEMENTS(k.contenido -> 'clausulas') AS c,
               JSONB_ARRAY_ELEMENTS(c -> 'partes') AS q
         WHERE q ? 'm'
    )
    -- El contrato emitido no dice su duración con una sola frase: aquí se escribe igual que en el anexo.
    SELECT COALESCE((SELECT JSONB_BUILD_OBJECT('Duración', CASE d.tipo
                                WHEN 'INDEFINIDO' THEN 'de duración indefinida'
                                WHEN 'PLAZO_FIJO' THEN 'a plazo fijo, hasta el ' || (p.v ->> 'Fecha de término') END)
                       FROM public.contrato_documento d
                      WHERE d.id_contrato = p_id_contrato AND d.id_empresa = p_empresa
                        AND d.anulado_en IS NULL), '{}') || COALESCE(p.v, '{}')
      FROM pactado p;
$$;

CREATE OR REPLACE FUNCTION public.contrato_anexo_armar(
    p_empresa INTEGER, p_id_contrato INTEGER, p_datos JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
    c_blancos CONSTANT TEXT := E' \t\r\n';
    c_fecha CONSTANT TEXT := '^20[0-9]{2}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$';
    c_desde CONSTANT TEXT := ' desde el [0-9]+ de [a-z]+ de [0-9]{4}';
    v_hoy DATE := (NOW() AT TIME ZONE 'America/Santiago')::DATE;
    v_datos JSONB := COALESCE(p_datos, '{}');
    c public.contrato%ROWTYPE;
    d public.contrato_documento%ROWTYPE;
    k RECORD;
    v_empresa TEXT;
    v_rut_empresa TEXT;
    v_rut_persona TEXT;
    v_lugar TEXT;
    v_base JSONB;
    v_pactado JSONB;
    v_temas TEXT[];
    v_propuestos TEXT[] := '{}';
    v_rige DATE;
    v_contrato DATE;
    v_escrita TEXT;
    v_otro TEXT;
    v_igual BOOLEAN;
    v_antes TEXT;
    v_ahora TEXT;
    v_cambios JSONB := '[]';
    v_faltan JSONB := '[]';
    v_avisos JSONB := '[]';
    v_clausulas JSONB := '[]';
    v_valores JSONB;
    v JSONB;
BEGIN
    SELECT * INTO c FROM public.contrato x WHERE x.id_contrato = p_id_contrato AND x.id_empresa = p_empresa;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Trabajador no encontrado.';
    END IF;
    SELECT * INTO d FROM public.contrato_documento x
     WHERE x.id_contrato = p_id_contrato AND x.id_empresa = p_empresa AND x.anulado_en IS NULL;
    IF FOUND AND d.id_documento_firmado IS NULL THEN
        RAISE EXCEPTION 'El contrato N° % todavía no está firmado. Guarde su copia firmada antes de crear un anexo.', d.numero;
    END IF;
    IF EXISTS (SELECT 1 FROM public.contrato_anexo a
                WHERE a.id_contrato = p_id_contrato AND a.id_empresa = p_empresa
                  AND a.anulado_en IS NULL AND a.id_documento_firmado IS NULL) THEN
        RAISE EXCEPTION 'Esta persona tiene un anexo por firmar. Guarde su copia firmada o anúlelo antes de crear otro.';
    END IF;

    -- Lo ya pactado, y encima solo lo escrito para los temas elegidos.
    SELECT a.datos INTO v_base FROM public.contrato_anexo a
     WHERE a.id_contrato = p_id_contrato AND a.id_empresa = p_empresa AND a.anulado_en IS NULL
     ORDER BY a.numero DESC LIMIT 1;
    v_base := COALESCE(v_base, d.datos, '{}') - ARRAY['fecha', 'rige', 'otro', 'temas'];
    v_pactado := public.contrato_anexo_pactado(p_empresa, p_id_contrato);
    IF JSONB_TYPEOF(v_datos -> 'temas') = 'array' THEN
        SELECT COALESCE(ARRAY_AGG(t.tema ORDER BY t.orden), '{}') INTO v_temas
          FROM public.contrato_anexo_temas() t WHERE v_datos -> 'temas' ? t.tema;
        FOR k IN SELECT * FROM public.contrato_anexo_temas() t WHERE t.tema = ANY (v_temas) LOOP
            v_base := v_base || COALESCE((SELECT JSONB_OBJECT_AGG(x.key, x.value) FROM JSONB_EACH(v_datos) AS x
                                           WHERE x.key = ANY (k.escribe)), '{}');
        END LOOP;
    END IF;
    v_rige := v_hoy;
    IF v_datos ->> 'rige' ~ c_fecha THEN
        BEGIN
            v_rige := (v_datos ->> 'rige')::DATE;
        EXCEPTION WHEN datetime_field_overflow THEN
            v_rige := v_hoy;
        END;
    END IF;
    v := public.contrato_documento_armar(p_empresa, p_id_contrato,
        v_base || JSONB_BUILD_OBJECT('fecha', v_datos -> 'fecha', 'rige', v_rige));

    -- Fecha del contrato: la del emitido aquí. Si se firmó fuera del sistema, se escribe.
    v_contrato := COALESCE(d.fecha, c.fecha_inicio);
    v_escrita := COALESCE(v_datos ->> 'contratoFecha', v_base ->> 'contratoFecha');
    IF d.fecha IS NULL AND v_escrita ~ '^(19|20)[0-9]{2}-[0-9]{2}-[0-9]{2}$' THEN
        BEGIN
            v_contrato := v_escrita::DATE;
        EXCEPTION WHEN datetime_field_overflow THEN
            v_contrato := c.fecha_inicio;
        END;
    END IF;
    v_otro := NULLIF(RTRIM(BTRIM(v_datos ->> 'otro', c_blancos), '. '), '');
    IF CHAR_LENGTH(v_otro) > 3000 THEN
        RAISE EXCEPTION 'Uno de los textos es demasiado largo.';
    END IF;

    v_valores := (v -> 'valores') || JSONB_BUILD_OBJECT(
        'Duración', JSONB_BUILD_OBJECT('t', CASE v ->> 'tipo'
            WHEN 'INDEFINIDO' THEN 'de duración indefinida'
            WHEN 'PLAZO_FIJO' THEN 'a plazo fijo, hasta el ' || public.contrato_fecha_larga(c.fecha_termino) END),
        'Otros acuerdos', JSONB_BUILD_OBJECT('t', public.contrato_lista_escrita(v_otro), 'campo', 'otro'),
        'Rige desde', JSONB_BUILD_OBJECT('t', public.contrato_fecha_larga(v_rige), 'campo', 'rige'),
        'Fecha del anexo', (v #> '{valores,Fecha del contrato}'),
        'Fecha del contrato', JSONB_BUILD_OBJECT('t', public.contrato_fecha_larga(v_contrato))
            || CASE WHEN d.fecha IS NULL THEN '{"campo": "contratoFecha"}' ELSE '{}' END::JSONB);

    -- Cada tema: qué decía antes, qué dice ahora y si de verdad cambia.
    FOR k IN SELECT * FROM public.contrato_anexo_temas() t ORDER BY t.orden LOOP
        -- «Desde el…» se imprime solo mientras el haber no parte: que se cumpla no es un cambio.
        SELECT BOOL_AND(REGEXP_REPLACE(v_pactado ->> m, c_desde, '', 'g')
                        IS NOT DISTINCT FROM
                        REGEXP_REPLACE(v_valores -> m ->> 't', c_desde, '', 'g'))
               -- De un contrato firmado fuera del sistema no se sabe qué decía.
               AND (d.id_contrato IS NOT NULL OR v_pactado ?& k.marcas)
          INTO v_igual FROM UNNEST(k.marcas) AS m;
        v_antes := v_pactado ->> k.marcas[1];
        v_ahora := v_valores -> k.marcas[1] ->> 't';
        IF k.en = 'ficha' OR k.tema = 'cargo' THEN
            v_cambios := v_cambios || JSONB_BUILD_ARRAY(JSONB_BUILD_OBJECT('tema', k.tema, 'antes', v_antes, 'ahora', v_ahora));
        END IF;
        -- Lo que la ficha ya dice distinto de lo firmado se propone solo.
        IF v_ahora IS NOT NULL AND v_antes IS DISTINCT FROM v_ahora AND NOT v_igual
           AND (d.id_contrato IS NOT NULL OR v_antes IS NOT NULL)
           AND (k.tema IN ('cargo', 'sueldo', 'haberes', 'plazo')) THEN
            v_propuestos := v_propuestos || k.tema;
        ELSIF k.tema = 'jornada' AND (d.id_contrato IS NOT NULL OR v_antes IS NOT NULL)
              AND (NOT v_igual OR EXISTS (SELECT 1 FROM JSONB_ARRAY_ELEMENTS(v -> 'faltan') f
                                          WHERE f ->> 'campo' IN ('horario', 'horas'))) THEN
            v_propuestos := v_propuestos || k.tema;
        END IF;
        IF v_temas IS NULL OR NOT k.tema = ANY (v_temas) THEN
            CONTINUE;
        END IF;

        v_faltan := v_faltan || COALESCE((SELECT JSONB_AGG(f) FROM JSONB_ARRAY_ELEMENTS(v -> 'faltan') f
                                           WHERE f ->> 'campo' = ANY (k.faltas)), '[]');
        IF k.tema = 'haberes' AND v_ahora IS NULL THEN
            v_faltan := v_faltan || '[{"campo": "haberes", "en": "ficha", "texto": "La ficha no tiene haberes fijos. Si se quitaron, escríbalo en «Otros acuerdos»"}]';
        ELSIF k.tema = 'variable' AND NOT (v ->> 'conVariable')::BOOLEAN THEN
            v_faltan := v_faltan || '[{"campo": "variable", "en": "ficha", "texto": "La ficha no tiene remuneración variable"}]';
        ELSIF k.tema = 'plazo' AND v ->> 'tipo' = 'OBRA_SERVICIO' THEN
            v_faltan := v_faltan || '[{"campo": "tipo", "en": "ficha", "texto": "Elija en la ficha si pasa a plazo fijo o a indefinido"}]';
        ELSIF k.tema = 'otro' AND v_otro IS NULL THEN
            v_faltan := v_faltan || '[{"campo": "otro", "en": "datos", "texto": "Escriba lo que se acuerda"}]';
        ELSIF v_igual AND k.tema <> 'otro'
              AND NOT EXISTS (SELECT 1 FROM JSONB_ARRAY_ELEMENTS(v -> 'faltan') f WHERE f ->> 'campo' = ANY (k.faltas)) THEN
            v_faltan := v_faltan || JSONB_BUILD_ARRAY(JSONB_BUILD_OBJECT(
                'campo', k.campo, 'en', k.en, 'texto', k.sin_cambio));
        END IF;
        -- Art. 159 N° 4: la segunda renovación de un plazo fijo lo deja indefinido.
        IF k.tema = 'plazo' AND v ->> 'tipo' = 'PLAZO_FIJO' THEN
            IF v_antes LIKE 'a plazo fijo%' AND EXISTS (SELECT 1 FROM public.contrato_anexo a
                        WHERE a.id_contrato = p_id_contrato AND a.anulado_en IS NULL AND 'plazo' = ANY (a.temas)) THEN
                v_faltan := v_faltan || '[{"campo": "tipo", "en": "ficha", "texto": "El plazo ya se renovó una vez. Una segunda renovación lo deja indefinido: cámbielo en la ficha"}]';
            ELSIF v_antes = 'de duración indefinida' THEN
                v_avisos := v_avisos || '["El contrato ya es indefinido. Pasarlo a plazo fijo puede quitar derechos que la ley no deja renunciar: consulte a un abogado."]';
            END IF;
            v_avisos := v_avisos || COALESCE((SELECT JSONB_AGG(a) FROM JSONB_ARRAY_ELEMENTS(v -> 'avisos') a
                                               WHERE a #>> '{}' LIKE 'Un plazo fijo de más de un año%'), '[]');
        END IF;
        IF k.tema = 'sueldo' AND v_antes LIKE '$%' AND v_ahora LIKE '$%'
           AND REGEXP_REPLACE(v_ahora, '\D', '', 'g')::BIGINT < REGEXP_REPLACE(v_antes, '\D', '', 'g')::BIGINT THEN
            v_avisos := v_avisos || JSONB_BUILD_ARRAY('El sueldo base baja de ' || v_antes || ' a ' || v_ahora || '. Revise que sea lo acordado.');
        END IF;
        IF k.tema = 'jornada' THEN
            v_avisos := v_avisos || COALESCE((SELECT JSONB_AGG(a) FROM JSONB_ARRAY_ELEMENTS(v -> 'avisos') a
                                               WHERE a #>> '{}' LIKE 'Los turnos deben estar%'), '[]');
        END IF;
        v_clausulas := v_clausulas || JSONB_BUILD_ARRAY(JSONB_BUILD_OBJECT(
            'titulo', k.titulo, 'partes', public.contrato_partes(k.texto, v_valores)));
    END LOOP;

    IF COALESCE(CARDINALITY(v_temas), 0) = 0 THEN
        v_faltan := v_faltan || '[{"campo": "temas", "en": "datos", "texto": "Elija qué cambia"}]';
    ELSIF v_temas && ARRAY['sueldo', 'jornada'] THEN
        v_avisos := v_avisos || COALESCE((SELECT JSONB_AGG(a) FROM JSONB_ARRAY_ELEMENTS(v -> 'avisos') a
                                           WHERE a #>> '{}' LIKE 'El sueldo base es menor%'), '[]');
    END IF;
    -- Las plantillas de contrato se pueden revisar y dejar constancia; los textos de los anexos, todavía no.
    v_avisos := v_avisos || '["Un abogado todavía no revisa los textos de los anexos."]';
    IF v_contrato > v_hoy THEN
        v_faltan := v_faltan || '[{"campo": "contratoFecha", "en": "datos", "texto": "La fecha del contrato no puede ser futura"}]';
    END IF;
    IF v_rige < c.fecha_inicio THEN
        v_faltan := v_faltan || '[{"campo": "rige", "en": "datos", "texto": "El cambio no puede regir desde antes del ingreso"}]';
    ELSIF v_rige > v_hoy + 365 THEN
        v_faltan := v_faltan || '[{"campo": "rige", "en": "datos", "texto": "El cambio debe regir dentro de un año"}]';
    ELSIF v_rige < DATE_TRUNC('month', v_hoy) THEN
        v_avisos := v_avisos || '["El cambio rige desde un mes anterior. Revise que esos sueldos se hayan pagado así."]';
    END IF;
    v_faltan := v_faltan || COALESCE((SELECT JSONB_AGG(f) FROM JSONB_ARRAY_ELEMENTS(v -> 'faltan') f
                                       WHERE f ->> 'campo' IN ('fecha', 'representante')), '[]');
    v_faltan := REPLACE(v_faltan::TEXT, 'La fecha del contrato no puede pasar', 'La fecha del anexo no puede pasar')::JSONB;

    SELECT x.razon_social, public.contrato_rut(x.rut, x.dv),
           COALESCE(NULLIF(BTRIM(x.ciudad, c_blancos), ''), NULLIF(BTRIM(x.comuna, c_blancos), ''), 'Chile')
      INTO v_empresa, v_rut_empresa, v_lugar FROM public.empresa x WHERE x.id_empresa = p_empresa;
    SELECT public.contrato_rut(x.rut, x.dv) INTO v_rut_persona FROM public.persona x WHERE x.id_persona = c.id_persona;
    v_clausulas := v_clausulas || JSONB_BUILD_ARRAY(
        JSONB_BUILD_OBJECT('titulo', 'Lo que no cambia', 'partes', public.contrato_partes(
            'En todo lo que este anexo no modifica, siguen vigentes el contrato de trabajo y sus anexos anteriores, si los hay.', v_valores)),
        JSONB_BUILD_OBJECT('titulo', 'Ejemplares', 'partes', public.contrato_partes(
            'Este anexo forma parte del contrato de trabajo. Se firma en dos ejemplares iguales, uno para cada parte. La persona trabajadora declara que recibe el suyo.', v_valores)));

    RETURN JSONB_BUILD_OBJECT(
        'idPersona', c.id_persona,
        'nombre', v -> 'nombre',
        'tipo', v -> 'tipo',
        'contrato', d.numero,
        'horas', v -> 'horas',
        'sinHorario', v -> 'sinHorario',
        'conVariable', v -> 'conVariable',
        'propuestos', TO_JSONB(v_propuestos),
        'cambios', v_cambios,
        'faltan', v_faltan,
        'avisos', v_avisos,
        'datos', (v -> 'datos') || JSONB_BUILD_OBJECT(
            'temas', TO_JSONB(COALESCE(v_temas, '{}')), 'rige', v_rige,
            'contratoFecha', v_contrato, 'otro', COALESCE(v_otro, '')),
        'documento', JSONB_BUILD_OBJECT(
            'titulo', 'Anexo de contrato de trabajo',
            'encabezado', public.contrato_partes(
                'En ' || v_lugar || ', a [Fecha del anexo], entre [Empresa], RUT ' || v_rut_empresa
                || ', representada por [Representante], RUT [RUT del representante], en adelante el empleador, y [Nombre], RUT '
                || v_rut_persona || ', en adelante la persona trabajadora, se acuerda modificar, desde el [Rige desde], '
                || 'el contrato de trabajo celebrado el [Fecha del contrato], de la siguiente forma:', v_valores),
            'clausulas', v_clausulas,
            'firmas', v #> '{documento,firmas}'));
END;
$$;

-- -----------------------------------------------------------------------------
-- 4. RPC
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.contrato_anexo_vista(p_id_contrato INTEGER, p_datos JSONB)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_empresa INTEGER := public.contrato_documento_exigir_edicion();
    v_datos JSONB := p_datos;
    v JSONB;
BEGIN
    -- Sin datos: los del último anexo, si se anuló, para no escribirlos de nuevo.
    IF v_datos IS NULL THEN
        SELECT CASE WHEN a.anulado_en IS NOT NULL THEN a.datos END INTO v_datos
          FROM public.contrato_anexo a
         WHERE a.id_contrato = p_id_contrato AND a.id_empresa = v_empresa
         ORDER BY a.numero DESC LIMIT 1;
    END IF;
    v := public.contrato_anexo_armar(v_empresa, p_id_contrato, v_datos);
    -- La primera vez, con lo que la ficha ya dice distinto de lo firmado.
    IF v_datos IS NULL AND v -> 'propuestos' <> '[]' THEN
        v := public.contrato_anexo_armar(v_empresa, p_id_contrato, JSONB_BUILD_OBJECT('temas', v -> 'propuestos'));
    END IF;
    RETURN v;
END;
$$;

CREATE OR REPLACE FUNCTION public.contrato_anexo_emitir(p_id_contrato INTEGER, p_datos JSONB)
RETURNS BIGINT
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_empresa INTEGER := public.contrato_documento_exigir_edicion();
    v JSONB;
    v_numero INTEGER;
    v_id BIGINT;
BEGIN
    -- El mismo candado que el contrato: ni dos anexos a la vez, ni uno de un contrato que se anula.
    PERFORM pg_advisory_xact_lock(hashtext('contrato_documento'), v_empresa);
    v := public.contrato_anexo_armar(v_empresa, p_id_contrato, p_datos);
    IF JSONB_ARRAY_LENGTH(v -> 'faltan') > 0 THEN
        RAISE EXCEPTION '%.', v #>> '{faltan,0,texto}';
    END IF;
    SELECT COALESCE(MAX(a.numero), 0) + 1 INTO v_numero
      FROM public.contrato_anexo a WHERE a.id_contrato = p_id_contrato;
    INSERT INTO public.contrato_anexo (
        id_empresa, id_contrato, id_persona, numero, temas, contenido, datos, emitido_el, fecha, rige,
        creado_por, creado_por_nombre
    ) VALUES (
        v_empresa, p_id_contrato, (v ->> 'idPersona')::INTEGER, v_numero,
        ARRAY(SELECT JSONB_ARRAY_ELEMENTS_TEXT(v #> '{datos,temas}')), v -> 'documento', v -> 'datos',
        (NOW() AT TIME ZONE 'America/Santiago')::DATE, (v #>> '{datos,fecha}')::DATE,
        (v #>> '{datos,rige}')::DATE, auth.uid(), public.erp_usuario_sesion_label()
    ) RETURNING id_contrato_anexo INTO v_id;
    PERFORM public.contrato_anexo_anotar(v_id, 'Anexo emitido', 'INSERT');
    RETURN v_id;
END;
$$;

-- El anexo vigente que se va a cambiar, con su fila tomada.
CREATE OR REPLACE FUNCTION public.contrato_anexo_tomar(p_id BIGINT)
RETURNS public.contrato_anexo
LANGUAGE plpgsql
VOLATILE
SET search_path = ''
AS $$
DECLARE
    v_empresa INTEGER := public.contrato_documento_exigir_edicion();
    a public.contrato_anexo%ROWTYPE;
BEGIN
    SELECT * INTO a FROM public.contrato_anexo x
     WHERE x.id_contrato_anexo = p_id AND x.id_empresa = v_empresa FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Anexo no encontrado.';
    END IF;
    IF a.anulado_en IS NOT NULL THEN
        RAISE EXCEPTION 'El anexo está anulado.';
    END IF;
    RETURN a;
END;
$$;

CREATE OR REPLACE FUNCTION public.contrato_anexo_firmar(p_id BIGINT, p_id_documento BIGINT)
RETURNS VOID
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    a public.contrato_anexo := public.contrato_anexo_tomar(p_id);
BEGIN
    IF a.id_documento_firmado IS NOT NULL THEN
        RAISE EXCEPTION 'El anexo ya tiene su copia firmada.';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.documento_trabajador t
                    WHERE t.id_documento = p_id_documento AND t.id_empresa = a.id_empresa
                      AND t.id_persona = a.id_persona AND t.tipo = 'anexo') THEN
        RAISE EXCEPTION 'No se encontró la copia firmada. Súbala de nuevo.';
    END IF;
    UPDATE public.contrato_anexo
       SET id_documento_firmado = p_id_documento,
           firmado_el = COALESCE(a.firmado_el, (NOW() AT TIME ZONE 'America/Santiago')::DATE)
     WHERE id_contrato_anexo = p_id;
    PERFORM public.contrato_anexo_anotar(p_id, 'Anexo firmado', 'UPDATE');
END;
$$;

CREATE OR REPLACE FUNCTION public.contrato_anexo_anular(p_id BIGINT, p_motivo TEXT DEFAULT NULL)
RETURNS VOID
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    a public.contrato_anexo := public.contrato_anexo_tomar(p_id);
    v_motivo TEXT := NULLIF(BTRIM(p_motivo, E' \t\r\n'), '');
BEGIN
    IF a.id_documento_firmado IS NOT NULL THEN
        RAISE EXCEPTION 'Un anexo firmado no se anula. Cree otro que lo cambie.';
    END IF;
    IF a.registrado_el IS NOT NULL THEN
        RAISE EXCEPTION 'Un anexo registrado en la Dirección del Trabajo no se anula.';
    END IF;
    -- Sin su copia firmada puede quedar uno anterior: el siguiente se escribió sobre él.
    IF EXISTS (SELECT 1 FROM public.contrato_anexo x
                WHERE x.id_contrato = a.id_contrato AND x.numero > a.numero AND x.anulado_en IS NULL) THEN
        RAISE EXCEPTION 'Este anexo tiene otro posterior. Guarde de nuevo su copia firmada.';
    END IF;
    IF CHAR_LENGTH(v_motivo) > 300 THEN
        RAISE EXCEPTION 'El motivo admite hasta 300 caracteres.';
    END IF;
    IF a.firmado_el IS NOT NULL AND v_motivo IS NULL THEN
        RAISE EXCEPTION 'Este anexo tuvo una copia firmada. Escriba el motivo para anularlo.';
    END IF;
    UPDATE public.contrato_anexo
       SET anulado_en = NOW(), anulado_por_nombre = public.erp_usuario_sesion_label(),
           anulado_motivo = v_motivo
     WHERE id_contrato_anexo = p_id;
    PERFORM public.contrato_anexo_anotar(p_id, 'Anexo anulado', 'UPDATE');
END;
$$;

-- El registro se hace en el sitio de la Dirección del Trabajo; aquí queda la constancia.
CREATE OR REPLACE FUNCTION public.contrato_anexo_registrar(p_id BIGINT, p_registrado BOOLEAN)
RETURNS VOID
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    a public.contrato_anexo := public.contrato_anexo_tomar(p_id);
BEGIN
    IF p_registrado IS NULL OR p_registrado = (a.registrado_el IS NOT NULL) THEN
        RETURN;
    END IF;
    IF p_registrado AND a.id_documento_firmado IS NULL THEN
        RAISE EXCEPTION 'Guarde primero la copia firmada.';
    END IF;
    UPDATE public.contrato_anexo
       SET registrado_el = CASE WHEN p_registrado THEN (NOW() AT TIME ZONE 'America/Santiago')::DATE END,
           registrado_por_nombre = CASE WHEN p_registrado THEN public.erp_usuario_sesion_label() END
     WHERE id_contrato_anexo = p_id;
    PERFORM public.contrato_anexo_anotar(p_id,
        CASE WHEN p_registrado THEN 'Anexo registrado en la DT' ELSE 'Registro del anexo en la DT desmarcado' END, 'UPDATE');
END;
$$;

CREATE OR REPLACE FUNCTION public.contrato_anexo_anotar(p_id BIGINT, p_evento TEXT, p_operacion TEXT)
RETURNS VOID
LANGUAGE sql
VOLATILE
SET search_path = ''
AS $$
    INSERT INTO public.empleado_historial (
        id_persona, id_contrato, seccion, evento, tabla_origen, id_registro, operacion, datos_despues, usuario
    )
    SELECT a.id_persona, a.id_contrato, 'documentos', p_evento, 'contrato_anexo', p_id, p_operacion,
           JSONB_STRIP_NULLS(JSONB_BUILD_OBJECT('numero', a.numero, 'motivo', a.anulado_motivo)), public.erp_usuario_sesion_label()
      FROM public.contrato_anexo a WHERE a.id_contrato_anexo = p_id;
$$;

-- La de CON-01, más el alto si el contrato tiene anexos.
CREATE OR REPLACE FUNCTION public.contrato_documento_anular(p_id BIGINT, p_motivo TEXT DEFAULT NULL)
RETURNS VOID
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_empresa INTEGER := public.contrato_documento_exigir_edicion();
    d public.contrato_documento%ROWTYPE;
    v_motivo TEXT := NULLIF(BTRIM(p_motivo, E' \t\r\n'), '');
BEGIN
    PERFORM pg_advisory_xact_lock(hashtext('contrato_documento'), v_empresa);
    SELECT * INTO d FROM public.contrato_documento x
     WHERE x.id_contrato_documento = p_id AND x.id_empresa = v_empresa FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Contrato no encontrado.';
    END IF;
    IF d.anulado_en IS NOT NULL THEN
        RAISE EXCEPTION 'El contrato ya está anulado.';
    END IF;
    IF d.id_documento_firmado IS NOT NULL THEN
        RAISE EXCEPTION 'Un contrato firmado no se anula.';
    END IF;
    IF d.registrado_el IS NOT NULL THEN
        RAISE EXCEPTION 'Un contrato registrado en la Dirección del Trabajo no se anula.';
    END IF;
    IF EXISTS (SELECT 1 FROM public.contrato_anexo a
                WHERE a.id_contrato = d.id_contrato AND a.anulado_en IS NULL) THEN
        RAISE EXCEPTION 'Este contrato tiene anexos. Guarde de nuevo su copia firmada.';
    END IF;
    IF CHAR_LENGTH(v_motivo) > 300 THEN
        RAISE EXCEPTION 'El motivo admite hasta 300 caracteres.';
    END IF;
    -- Tuvo una copia firmada que se eliminó: puede haber un papel firmado con este número.
    IF d.firmado_el IS NOT NULL AND v_motivo IS NULL THEN
        RAISE EXCEPTION 'Este contrato tuvo una copia firmada. Escriba el motivo para anularlo.';
    END IF;
    UPDATE public.contrato_documento
       SET anulado_en = NOW(), anulado_por_nombre = public.erp_usuario_sesion_label(),
           anulado_motivo = v_motivo
     WHERE id_contrato_documento = p_id;
    PERFORM public.contrato_documento_anotar(p_id, 'Contrato anulado', 'UPDATE');
END;
$$;

DO $$
DECLARE
    f RECORD;
BEGIN
    FOR f IN
        SELECT p.oid::REGPROCEDURE AS firma,
               p.proname IN ('contrato_anexo_vista', 'contrato_anexo_emitir', 'contrato_anexo_firmar',
                             'contrato_anexo_anular', 'contrato_anexo_registrar') AS de_la_app
          FROM pg_proc p
         WHERE p.pronamespace = 'public'::REGNAMESPACE AND p.proname LIKE 'contrato\_anexo\_%'
    LOOP
        EXECUTE FORMAT('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role', f.firma);
        IF f.de_la_app THEN
            EXECUTE FORMAT('GRANT EXECUTE ON FUNCTION %s TO authenticated', f.firma);
        END IF;
    END LOOP;
END;
$$;

NOTIFY pgrst, 'reload schema';

-- -----------------------------------------------------------------------------
-- 5. Smoke
-- -----------------------------------------------------------------------------
DO $$
BEGIN
    IF has_table_privilege('authenticated', 'public.contrato_anexo', 'INSERT, UPDATE, DELETE, TRUNCATE')
       OR has_any_column_privilege('anon', 'public.contrato_anexo', 'SELECT') THEN
        RAISE EXCEPTION 'CON-03 smoke: permisos de más en la tabla';
    END IF;
    IF has_function_privilege('authenticated', 'public.contrato_anexo_armar(integer,integer,jsonb)', 'EXECUTE')
       OR has_function_privilege('authenticated', 'public.contrato_anexo_tomar(bigint)', 'EXECUTE')
       OR has_function_privilege('authenticated', 'public.contrato_documento_armar(integer,integer,jsonb)', 'EXECUTE')
       OR has_function_privilege('anon', 'public.contrato_anexo_emitir(integer,jsonb)', 'EXECUTE') THEN
        RAISE EXCEPTION 'CON-03 smoke: permisos de más en las funciones';
    END IF;
    IF NOT has_function_privilege('authenticated', 'public.contrato_documento_anular(bigint,text)', 'EXECUTE') THEN
        RAISE EXCEPTION 'CON-03 smoke: la app perdió la función de anular';
    END IF;
END;
$$;

COMMIT;
