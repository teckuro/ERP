-- =============================================================================
-- CER-01 — Certificados para los trabajadores y recordatorios
-- Fecha: 2026-12-28
--
-- Cambio:
--   - certificado_trabajador: copia fija de lo que se certificó. Reimprimir muestra lo
--     mismo aunque cambie la ficha. Correlativo por empresa.
--   - recordatorio: los ve toda la empresa.
--   - La app solo lee su empresa; toda escritura pasa por RPC.
--
-- Renta: una rectificación trae solo la diferencia contra la nómina original (ver PAG-01),
-- así que el mes es la original pagada más la última rectificación ya saldada.
--
-- Depende de FIN-02 (20261226130000) y PAG-01 (20261227120000).
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '10s';
SET LOCAL search_path = public;
SELECT pg_advisory_xact_lock(hashtext('CER-01'));

DO $$
BEGIN
    IF TO_REGPROCEDURE('public.liquidacion_contrato(bigint)') IS NULL THEN
        RAISE EXCEPTION 'CER-01 necesita FIN-02: aplique primero 20261226130000_fin02_liquidaciones_del_contrato.sql.';
    END IF;
    IF TO_REGCLASS('public.pago_archivo_detalle') IS NULL
       OR TO_REGPROCEDURE('public.pago_tipo_grupo(uuid)') IS NULL THEN
        RAISE EXCEPTION 'CER-01 necesita PAG-01: aplique primero 20261227120000_pag01_pagos.sql.';
    END IF;
END;
$$;

-- -----------------------------------------------------------------------------
-- 1. Tablas
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.certificado_trabajador (
    id_certificado    BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_empresa        INTEGER NOT NULL REFERENCES public.empresa (id_empresa),
    numero            INTEGER NOT NULL CHECK (numero > 0),
    id_contrato       INTEGER NOT NULL REFERENCES public.contrato (id_contrato),
    id_persona        INTEGER NOT NULL REFERENCES public.persona (id_persona),
    tipo              TEXT NOT NULL CHECK (tipo IN ('antiguedad', 'renta', 'vacaciones')),
    destino           TEXT CHECK (CHAR_LENGTH(destino) BETWEEN 1 AND 120),
    nombre            TEXT NOT NULL,
    rut               TEXT NOT NULL,
    dv                TEXT NOT NULL,
    contenido         JSONB NOT NULL CHECK (JSONB_TYPEOF(contenido) = 'object'),
    emitido_el        DATE NOT NULL,
    creado_en         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    creado_por        UUID,
    creado_por_nombre TEXT,
    CONSTRAINT uq_certificado_numero UNIQUE (id_empresa, numero)
);

CREATE TABLE IF NOT EXISTS public.recordatorio (
    id_recordatorio   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_empresa        INTEGER NOT NULL REFERENCES public.empresa (id_empresa),
    titulo            TEXT NOT NULL CHECK (CHAR_LENGTH(titulo) BETWEEN 1 AND 120),
    fecha             DATE NOT NULL,
    detalle           TEXT CHECK (CHAR_LENGTH(detalle) BETWEEN 1 AND 500),
    listo_en          TIMESTAMPTZ,
    listo_por_nombre  TEXT,
    creado_en         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    creado_por        UUID,
    creado_por_nombre TEXT
);

CREATE INDEX IF NOT EXISTS idx_certificado_contrato
    ON public.certificado_trabajador (id_contrato);
CREATE INDEX IF NOT EXISTS idx_certificado_persona
    ON public.certificado_trabajador (id_persona);
CREATE INDEX IF NOT EXISTS idx_recordatorio_empresa
    ON public.recordatorio (id_empresa, fecha);

-- -----------------------------------------------------------------------------
-- 2. La app solo lee, y solo su empresa
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_tabla TEXT;
BEGIN
    FOREACH v_tabla IN ARRAY ARRAY['certificado_trabajador', 'recordatorio'] LOOP
        EXECUTE FORMAT('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', v_tabla);
        EXECUTE FORMAT('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', v_tabla);
        EXECUTE FORMAT('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon, authenticated', v_tabla);
        EXECUTE FORMAT('GRANT ALL ON TABLE public.%I TO service_role', v_tabla);
        EXECUTE FORMAT('GRANT SELECT ON TABLE public.%I TO authenticated', v_tabla);
        EXECUTE FORMAT('DROP POLICY IF EXISTS %I ON public.%I', v_tabla || '_select_empresa', v_tabla);
        EXECUTE FORMAT(
            'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated '
            'USING (id_empresa = (SELECT public.current_user_empresa_id()))',
            v_tabla || '_select_empresa', v_tabla);
    END LOOP;
END;
$$;

DROP POLICY IF EXISTS sec12_ver_modulo ON public.certificado_trabajador;
CREATE POLICY sec12_ver_modulo ON public.certificado_trabajador
    AS RESTRICTIVE FOR SELECT TO authenticated
    USING ((SELECT public.sec_puede_ver('empleados'))
           AND (tipo <> 'renta' OR (SELECT public.sec_puede_ver('liquidaciones'))));

-- Sin módulo: basta ser un usuario activo de la empresa.
DROP POLICY IF EXISTS recordatorio_usuario_activo ON public.recordatorio;
CREATE POLICY recordatorio_usuario_activo ON public.recordatorio
    AS RESTRICTIVE FOR SELECT TO authenticated
    USING ((SELECT EXISTS (SELECT 1 FROM public.sec_acceso_actual() a WHERE a.rol IS NOT NULL)));

REVOKE ALL ON SEQUENCE
    public.certificado_trabajador_id_certificado_seq,
    public.recordatorio_id_recordatorio_seq
    FROM PUBLIC, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 3. Auxiliares internas
-- -----------------------------------------------------------------------------
-- Hasta los últimos 3 meses con sueldo pagado del contrato, del más reciente al más antiguo.
-- "Pagado" es lo mismo que en PAG-01: marcado en la liquidación o saldado por un archivo. Si la
-- nómina se reabrió, vale la última versión pagada, aunque ya no sea la vigente.
CREATE OR REPLACE FUNCTION public.certificado_renta(
    p_empresa INTEGER, p_id_contrato INTEGER, p_id_persona INTEGER
)
RETURNS JSONB
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
    WITH nominas AS (
        SELECT np.id, np.estado, np.created_at,
               np.naturaleza = 'rectificacion' AS es_rect,
               CASE WHEN np.naturaleza = 'rectificacion' THEN np.nomina_origen_id
                    ELSE np.id END AS raiz,
               public.pago_tipo_grupo(np.id) AS grupo
          FROM public.nomina_periodo np
         WHERE np.id_empresa = p_empresa
    ),
    -- Los anticipos y las extraordinarias (y sus rectificaciones) no son un mes de sueldo.
    -- «vigente»: la versión activa más nueva de cada nómina.
    documentos AS MATERIALIZED (
        SELECT lp.id_liquidacion_periodo AS id_doc,
               n.estado IS DISTINCT FROM 'anulada' AND lp.activo AND ROW_NUMBER() OVER (
                   PARTITION BY COALESCE(lp.id_nomina_periodo::TEXT, lp.id_liquidacion_periodo::TEXT)
                   ORDER BY lp.activo DESC, lp.fecha_generacion DESC, lp.id_liquidacion_periodo DESC
               ) = 1 AS vigente, lp.id_calculo_periodo, lp.periodo::TEXT AS periodo,
               COALESCE(n.raiz::TEXT, lp.id_liquidacion_periodo::TEXT) AS raiz,
               n.created_at AS creada, COALESCE(n.es_rect, FALSE) AS es_rect
          FROM public.nomina_liquidacion_periodo lp
          LEFT JOIN nominas n ON n.id = lp.id_nomina_periodo
         WHERE (lp.id_empresa = p_empresa OR (lp.id_empresa IS NULL AND n.id IS NOT NULL))
           -- Lo pagado en una nómina que después se anuló sigue siendo sueldo pagado.
           AND (n.estado IS DISTINCT FROM 'anulada' OR NOT n.es_rect)
           AND (n.id IS NULL OR n.grupo = 'mensual')
    ),
    liq AS MATERIALIZED (
        SELECT v.id_doc, v.periodo, v.raiz, v.creada, v.es_rect, v.vigente,
               COALESCE(t.estado_revision, NULLIF(t.metadata ->> 'estadoRevision', '')) = 'autorizada'
                   AS autorizada,
               t.id_liquidacion_trabajador AS id,
               t.total_haberes, t.total_descuentos, t.liquido_pagar,
               t.fecha_pago IS NOT NULL
                   OR COALESCE(t.estado_revision, '') IN ('pago_registrado', 'documento_enviado')
                   OR EXISTS (
                       SELECT 1 FROM public.pago_archivo_detalle d
                        WHERE d.id_empresa = p_empresa AND d.periodo = v.periodo
                          AND d.id_persona = p_id_persona AND d.resultado = 'pagado'
                          AND (d.id_liquidacion_trabajador = t.id_liquidacion_trabajador
                               OR t.id_liquidacion_trabajador = ANY (d.id_cubiertas))) AS pagada
          FROM documentos v
          JOIN public.nomina_liquidacion_trabajador t ON t.id_liquidacion_periodo = v.id_doc
         WHERE t.id_persona = p_id_persona
           AND public.liquidacion_contrato(t.id_liquidacion_trabajador) = p_id_contrato
    ),
    -- Un registro por mes: la última versión mensual pagada.
    originales AS (
        SELECT DISTINCT ON (l.periodo) l.*
          FROM liq l
         WHERE NOT l.es_rect AND l.pagada
         ORDER BY l.periodo, l.creada DESC NULLS LAST, l.id DESC
    ),
    -- Rectificaciones de la persona: con liquidación o solo en el cálculo (diferencia 0).
    en_rectificacion AS (
        SELECT v.raiz, v.periodo, v.id_doc, v.creada, v.vigente
          FROM documentos v
         WHERE v.es_rect
           AND (EXISTS (SELECT 1 FROM liq l WHERE l.id_doc = v.id_doc)
                OR (v.vigente AND NOT EXISTS (SELECT 1 FROM public.nomina_liquidacion_trabajador t
                                 WHERE t.id_liquidacion_periodo = v.id_doc
                                   AND t.id_persona = p_id_persona)
                    AND EXISTS (SELECT 1 FROM public.nomina_calculo_trabajador ct
                                 WHERE ct.id_calculo_periodo = v.id_calculo_periodo
                                   AND ct.id_persona = p_id_persona)))
    ),
    -- La última ya saldada: pagada, o autorizada sin nada que pagar.
    rect AS (
        SELECT DISTINCT ON (e.raiz) e.raiz, e.periodo,
               l.id, l.total_haberes, l.total_descuentos, l.liquido_pagar
          FROM en_rectificacion e
          LEFT JOIN liq l ON l.id_doc = e.id_doc
         WHERE l.id IS NULL OR l.pagada
            OR (e.vigente AND l.autorizada AND l.liquido_pagar <= 0)
         ORDER BY e.raiz, e.creada DESC, e.id_doc DESC
    ),
    meses AS (
        SELECT o.periodo,
               o.total_haberes + COALESCE(r.total_haberes, 0) AS haberes,
               o.total_descuentos + COALESCE(r.total_descuentos, 0) AS descuentos,
               o.liquido_pagar + COALESCE(r.liquido_pagar, 0) AS liquido
          FROM originales o
          LEFT JOIN rect r ON r.raiz = o.raiz
        UNION ALL
        -- La persona solo está en la rectificación y ya se le pagó.
        (SELECT DISTINCT ON (r.periodo)
                r.periodo, r.total_haberes, r.total_descuentos, r.liquido_pagar
           FROM rect r
           JOIN liq l ON l.id = r.id AND l.pagada
          WHERE NOT EXISTS (SELECT 1 FROM liq o WHERE NOT o.es_rect AND o.vigente AND o.periodo = r.periodo)
          ORDER BY r.periodo, l.creada DESC, r.id DESC)
    )
    SELECT JSONB_AGG(JSONB_BUILD_OBJECT(
               'periodo', m.periodo, 'haberes', ROUND(m.haberes),
               'descuentos', ROUND(m.descuentos), 'liquido', ROUND(m.liquido))
               ORDER BY m.periodo DESC)
      FROM (SELECT * FROM meses WHERE liquido > 0 ORDER BY periodo DESC LIMIT 3) m;
$$;

CREATE OR REPLACE FUNCTION public.recordatorio_exigir_edicion()
RETURNS INTEGER
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
    v_empresa INTEGER := public.current_user_empresa_id();
BEGIN
    IF v_empresa IS NULL OR NOT EXISTS (
        SELECT 1 FROM UNNEST(ARRAY['empleados', 'nominas', 'liquidaciones', 'movimientos',
                                   'licencias', 'parametros']) AS m
         WHERE public.sec_permiso_modulo_escritura_ok(m)
    ) THEN
        RAISE EXCEPTION 'Su perfil no puede modificar recordatorios.' USING ERRCODE = '42501';
    END IF;
    RETURN v_empresa;
END;
$$;

-- -----------------------------------------------------------------------------
-- 4. RPC
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.certificado_emitir(
    p_id_contrato INTEGER, p_tipo TEXT, p_destino TEXT, p_dias_vacaciones NUMERIC
)
RETURNS BIGINT
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_empresa INTEGER := public.current_user_empresa_id();
    v_hoy DATE := (NOW() AT TIME ZONE 'America/Santiago')::DATE;
    v_blancos CONSTANT TEXT := E' \t\r\n';
    v_destino TEXT := NULLIF(BTRIM(p_destino, E' \t\r\n'), '');
    c public.contrato%ROWTYPE;
    p public.persona%ROWTYPE;
    e public.empresa%ROWTYPE;
    v_nombre TEXT;
    v_terminado BOOLEAN;
    v_departamento TEXT;
    v_renta JSONB;
    v_contenido JSONB;
    v_numero INTEGER;
    v_id BIGINT;
BEGIN
    IF public.sec_permiso_modulo_escritura_ok('empleados') IS NOT TRUE OR v_empresa IS NULL THEN
        RAISE EXCEPTION 'Su perfil no puede emitir certificados.' USING ERRCODE = '42501';
    END IF;
    IF p_tipo IS NULL OR p_tipo NOT IN ('antiguedad', 'renta', 'vacaciones') THEN
        RAISE EXCEPTION 'Elija el certificado.';
    END IF;
    IF p_tipo = 'renta' AND public.sec_puede_ver('liquidaciones') IS NOT TRUE THEN
        RAISE EXCEPTION 'Su perfil no puede emitir certificados de renta.' USING ERRCODE = '42501';
    END IF;
    IF CHAR_LENGTH(v_destino) > 120 THEN
        RAISE EXCEPTION 'El motivo del certificado admite hasta 120 caracteres.';
    END IF;
    IF p_tipo = 'vacaciones' THEN
        IF p_dias_vacaciones IS NULL THEN
            RAISE EXCEPTION 'Indique los días de vacaciones.';
        END IF;
        -- NaN e infinito quedan fuera del rango.
        IF p_dias_vacaciones NOT BETWEEN 0 AND 999
           OR p_dias_vacaciones <> ROUND(p_dias_vacaciones, 2) THEN
            RAISE EXCEPTION 'Revise los días de vacaciones.';
        END IF;
    ELSIF p_dias_vacaciones IS NOT NULL THEN
        RAISE EXCEPTION 'Los días de vacaciones solo van en el certificado de vacaciones.';
    END IF;

    SELECT * INTO c FROM public.contrato x
     WHERE x.id_contrato = p_id_contrato AND x.id_empresa = v_empresa;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Trabajador no encontrado.';
    END IF;
    IF c.relacion_laboral <> 'CONTRATO' THEN
        RAISE EXCEPTION 'Los certificados son solo para trabajadores con contrato.';
    END IF;
    SELECT * INTO p FROM public.persona x WHERE x.id_persona = c.id_persona;
    IF p.estado::TEXT IN ('BORRADOR', 'EN_PROCESO') OR c.estado = 'PENDIENTE' THEN
        RAISE EXCEPTION 'Complete la ficha antes de emitir el certificado.';
    END IF;
    IF c.fecha_inicio > v_hoy THEN
        RAISE EXCEPTION 'El contrato aún no empieza.';
    END IF;
    v_terminado := COALESCE(c.estado = 'TERMINADO', FALSE) OR COALESCE(c.fecha_termino < v_hoy, FALSE);
    IF v_terminado AND c.fecha_termino IS NULL THEN
        RAISE EXCEPTION 'Falta la fecha de término en la ficha.';
    END IF;
    IF p_tipo = 'vacaciones' AND v_terminado THEN
        RAISE EXCEPTION 'Las vacaciones pendientes se pagan en el finiquito.';
    END IF;

    SELECT * INTO e FROM public.empresa x WHERE x.id_empresa = v_empresa;
    SELECT NULLIF(BTRIM(d.nombre, v_blancos), '') INTO v_departamento
      FROM public.departamento_empresa d
     WHERE d.id_departamento_empresa = c.id_departamento_empresa AND d.id_empresa = v_empresa;
    v_nombre := CONCAT_WS(' ', NULLIF(BTRIM(p.nombres, v_blancos), ''),
                          NULLIF(BTRIM(p.apellido_paterno, v_blancos), ''),
                          NULLIF(BTRIM(p.apellido_materno, v_blancos), ''));

    v_contenido := JSONB_BUILD_OBJECT(
        'empresa', JSONB_BUILD_OBJECT(
            'razonSocial', e.razon_social, 'rut', e.rut, 'dv', e.dv,
            'ciudad', NULLIF(BTRIM(e.ciudad, v_blancos), ''),
            'representante', NULLIF(BTRIM(e.representante_legal_nombre, v_blancos), '')),
        'trabajador', JSONB_BUILD_OBJECT('nombre', v_nombre, 'rut', p.rut, 'dv', p.dv),
        'contrato', JSONB_BUILD_OBJECT(
            'inicio', c.fecha_inicio,
            'termino', CASE WHEN v_terminado THEN c.fecha_termino END,
            'tipo', c.codigo_tipo_contrato,
            -- El último día de un plazo fijo todavía se informa.
            'finContrato', CASE WHEN NOT v_terminado AND c.codigo_tipo_contrato::TEXT = 'PLAZO_FIJO'
                                     AND c.fecha_termino >= v_hoy THEN c.fecha_termino END,
            'cargo', NULLIF(BTRIM(c.cargo, v_blancos), ''),
            'departamento', v_departamento));

    IF p_tipo = 'renta' THEN
        v_renta := public.certificado_renta(v_empresa, c.id_contrato, c.id_persona);
        IF v_renta IS NULL THEN
            RAISE EXCEPTION 'Aún no tiene sueldos pagados.';
        END IF;
        v_contenido := v_contenido || JSONB_BUILD_OBJECT('renta', v_renta);
    ELSIF p_tipo = 'vacaciones' THEN
        v_contenido := v_contenido || JSONB_BUILD_OBJECT(
            'vacaciones', JSONB_BUILD_OBJECT('dias', TRIM_SCALE(p_dias_vacaciones), 'al', v_hoy));
    END IF;

    -- Un número a la vez por empresa; si la emisión falla, el número no se gasta.
    PERFORM pg_advisory_xact_lock(hashtext('CER-01'), v_empresa);
    SELECT COALESCE(MAX(x.numero), 0) + 1 INTO v_numero
      FROM public.certificado_trabajador x WHERE x.id_empresa = v_empresa;

    INSERT INTO public.certificado_trabajador (
        id_empresa, numero, id_contrato, id_persona, tipo, destino, nombre, rut, dv, contenido,
        emitido_el, creado_por, creado_por_nombre
    ) VALUES (
        v_empresa, v_numero, c.id_contrato, c.id_persona, p_tipo, v_destino, v_nombre, p.rut, p.dv,
        v_contenido, v_hoy, auth.uid(), public.erp_usuario_sesion_label()
    ) RETURNING id_certificado INTO v_id;
    RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.recordatorio_crear(p_titulo TEXT, p_fecha DATE, p_detalle TEXT)
RETURNS BIGINT
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_empresa INTEGER := public.recordatorio_exigir_edicion();
    v_hoy DATE := (NOW() AT TIME ZONE 'America/Santiago')::DATE;
    v_titulo TEXT := NULLIF(BTRIM(p_titulo, E' \t\r\n'), '');
    v_detalle TEXT := NULLIF(BTRIM(p_detalle, E' \t\r\n'), '');
    v_id BIGINT;
BEGIN
    IF v_titulo IS NULL THEN
        RAISE EXCEPTION 'Escriba qué hay que hacer.';
    END IF;
    IF CHAR_LENGTH(v_titulo) > 120 THEN
        RAISE EXCEPTION 'El título admite hasta 120 caracteres.';
    END IF;
    IF p_fecha IS NULL OR p_fecha < v_hoy THEN
        RAISE EXCEPTION 'Indique una fecha desde hoy.';
    END IF;
    IF p_fecha > (v_hoy + INTERVAL '2 years')::DATE THEN
        RAISE EXCEPTION 'La fecha puede ser hasta dos años desde hoy.';
    END IF;
    IF CHAR_LENGTH(v_detalle) > 500 THEN
        RAISE EXCEPTION 'El detalle admite hasta 500 caracteres.';
    END IF;
    INSERT INTO public.recordatorio (id_empresa, titulo, fecha, detalle, creado_por, creado_por_nombre)
    VALUES (v_empresa, v_titulo, p_fecha, v_detalle, auth.uid(), public.erp_usuario_sesion_label())
    RETURNING id_recordatorio INTO v_id;
    RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.recordatorio_marcar(p_id BIGINT, p_listo BOOLEAN)
RETURNS VOID
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_empresa INTEGER := public.recordatorio_exigir_edicion();
BEGIN
    IF p_listo IS NULL THEN
        RAISE EXCEPTION 'Indique si el recordatorio está listo.';
    END IF;
    -- Repetirlo conserva quién y cuándo lo marcó primero.
    UPDATE public.recordatorio r
       SET listo_en = CASE WHEN p_listo THEN COALESCE(r.listo_en, NOW()) END,
           listo_por_nombre = CASE
               WHEN NOT p_listo THEN NULL
               WHEN r.listo_en IS NULL THEN public.erp_usuario_sesion_label()
               ELSE r.listo_por_nombre END
     WHERE r.id_recordatorio = p_id AND r.id_empresa = v_empresa;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Recordatorio no encontrado.';
    END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.recordatorio_eliminar(p_id BIGINT)
RETURNS VOID
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_empresa INTEGER := public.recordatorio_exigir_edicion();
BEGIN
    DELETE FROM public.recordatorio r
     WHERE r.id_recordatorio = p_id AND r.id_empresa = v_empresa;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Recordatorio no encontrado.';
    END IF;
END;
$$;

-- -----------------------------------------------------------------------------
-- 5. Quién puede ejecutar qué
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    f RECORD;
    c_rpc CONSTANT TEXT[] := ARRAY[
        'certificado_emitir', 'recordatorio_crear', 'recordatorio_marcar', 'recordatorio_eliminar'];
    c_internas CONSTANT TEXT[] := ARRAY['certificado_renta', 'recordatorio_exigir_edicion'];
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

NOTIFY pgrst, 'reload schema';

-- -----------------------------------------------------------------------------
-- 6. Smoke
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_tabla TEXT;
    v_funcion RECORD;
BEGIN
    FOREACH v_tabla IN ARRAY ARRAY['certificado_trabajador', 'recordatorio'] LOOP
        IF NOT (SELECT relrowsecurity AND relforcerowsecurity FROM pg_class
                 WHERE oid = ('public.' || v_tabla)::REGCLASS) THEN
            RAISE EXCEPTION 'CER-01 smoke: % sin RLS', v_tabla;
        END IF;
        IF has_table_privilege('authenticated', 'public.' || v_tabla,
                               'INSERT, UPDATE, DELETE, TRUNCATE') THEN
            RAISE EXCEPTION 'CER-01 smoke: la app puede escribir %', v_tabla;
        END IF;
        IF has_any_column_privilege('anon', 'public.' || v_tabla, 'SELECT') THEN
            RAISE EXCEPTION 'CER-01 smoke: anon puede leer %', v_tabla;
        END IF;
    END LOOP;

    FOR v_funcion IN
        SELECT p.oid::REGPROCEDURE AS firma, p.prosecdef FROM pg_proc p
         WHERE p.pronamespace = 'public'::REGNAMESPACE
           AND (p.proname LIKE 'certificado\_%' OR p.proname LIKE 'recordatorio\_%')
    LOOP
        IF has_function_privilege('anon', v_funcion.firma, 'EXECUTE') THEN
            RAISE EXCEPTION 'CER-01 smoke: anon puede ejecutar %', v_funcion.firma;
        END IF;
        IF has_function_privilege('authenticated', v_funcion.firma, 'EXECUTE')
               IS DISTINCT FROM v_funcion.prosecdef THEN
            RAISE EXCEPTION 'CER-01 smoke: permisos incorrectos en %', v_funcion.firma;
        END IF;
    END LOOP;

    -- Compila y corre la consulta de renta sin datos.
    PERFORM public.certificado_renta(-1, -1, -1);
END;
$$;

COMMIT;
