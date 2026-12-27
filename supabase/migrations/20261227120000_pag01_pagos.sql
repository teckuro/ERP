-- =============================================================================
-- PAG-01 — Pagos por banco: cuentas de la empresa, archivos de pago y resultado
-- Fecha: 2026-12-27
--
-- Cambio:
--   - Tres tablas: cuenta de la empresa, archivo y detalle. La app solo lee, y sin
--     ver números de cuenta completos, RUT ni correos.
--   - Toda escritura pasa por RPC. Crear un archivo no mueve dinero.
--   - Una liquidación o finiquito que está en un archivo sin resultado no se puede
--     pagar a mano, rectificar ni anular.
--
-- Rectificaciones: su liquidación trae solo la diferencia contra la nómina original
-- (ver liquidacionesVigentes en reportes). Lo que se debe es original + última
-- rectificación - lo ya pagado, por grupo: persona, contrato, período y tipo de pago.
-- Las nóminas extraordinarias no se pagan aquí.
--
-- Depende de FIN-02 (20261226130000_fin02_liquidaciones_del_contrato.sql).
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '10s';
SET LOCAL search_path = public;
SELECT pg_advisory_xact_lock(hashtext('PAG-01'));

DO $$
BEGIN
    IF TO_REGCLASS('public.finiquito_contrato') IS NULL
       OR TO_REGPROCEDURE('public.finiquito_pagar(bigint,date,text)') IS NULL THEN
        RAISE EXCEPTION 'PAG-01 necesita FIN-01: aplique primero 20261226120000_fin01_finiquitos.sql.';
    END IF;
    IF TO_REGPROCEDURE('public.liquidacion_contrato(bigint)') IS NULL THEN
        RAISE EXCEPTION 'PAG-01 necesita FIN-02: aplique primero 20261226130000_fin02_liquidaciones_del_contrato.sql.';
    END IF;
END;
$$;

-- -----------------------------------------------------------------------------
-- 1. Tablas
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pago_cuenta_empresa (
    id_cuenta_empresa       BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_empresa              INTEGER NOT NULL REFERENCES public.empresa (id_empresa),
    id_banco                INTEGER NOT NULL REFERENCES public.banco (id_banco),
    id_tipo_cuenta_bancaria INTEGER REFERENCES public.tipo_cuenta_bancaria (id_tipo_cuenta_bancaria),
    numero                  TEXT NOT NULL CHECK (numero ~ '^[0-9-]{1,30}$'),
    cuenta_final            TEXT GENERATED ALWAYS AS (RIGHT(numero, 4)) STORED,
    activa                  BOOLEAN NOT NULL DEFAULT TRUE,
    creado_en               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    creado_por              UUID,
    CONSTRAINT uq_pago_cuenta_empresa UNIQUE (id_empresa, id_banco, numero)
);

CREATE TABLE IF NOT EXISTS public.pago_archivo (
    id_archivo             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_empresa             INTEGER NOT NULL REFERENCES public.empresa (id_empresa),
    id_cuenta_empresa      BIGINT NOT NULL REFERENCES public.pago_cuenta_empresa (id_cuenta_empresa),
    fecha_pago             DATE NOT NULL,
    glosa                  TEXT NOT NULL CHECK (CHAR_LENGTH(glosa) BETWEEN 1 AND 40),
    estado                 TEXT NOT NULL DEFAULT 'generado'
                           CHECK (estado IN ('generado', 'conciliado', 'anulado')),
    total                  NUMERIC(14,0) NOT NULL CHECK (total > 0),
    cantidad               INTEGER NOT NULL CHECK (cantidad > 0),
    creado_en              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    creado_por             UUID,
    creado_por_nombre      TEXT,
    conciliado_en          TIMESTAMPTZ,
    conciliado_por         UUID,
    conciliado_por_nombre  TEXT,
    anulado_en             TIMESTAMPTZ,
    anulado_por            UUID,
    anulado_por_nombre     TEXT,
    descargado_en          TIMESTAMPTZ,
    descargado_por_nombre  TEXT
);

CREATE TABLE IF NOT EXISTS public.pago_archivo_detalle (
    id_detalle                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_archivo                BIGINT NOT NULL REFERENCES public.pago_archivo (id_archivo),
    id_empresa                INTEGER NOT NULL REFERENCES public.empresa (id_empresa),
    origen                    TEXT NOT NULL CHECK (origen IN ('liquidacion', 'finiquito')),
    id_liquidacion_trabajador BIGINT REFERENCES public.nomina_liquidacion_trabajador
                              (id_liquidacion_trabajador) ON DELETE RESTRICT,
    id_finiquito              BIGINT REFERENCES public.finiquito_contrato (id_finiquito)
                              ON DELETE RESTRICT,
    -- Otras versiones de la misma liquidación que este pago deja saldadas.
    id_cubiertas              BIGINT[] NOT NULL DEFAULT '{}',
    id_contrato               INTEGER,
    id_persona                INTEGER NOT NULL,
    -- Grupo de pago de la liquidación (la propia o la que incluye el finiquito).
    periodo                   TEXT,
    grupo                     TEXT,
    -- Liquidaciones del grupo que ya estaban pagadas al crear el archivo.
    id_pagadas                BIGINT[] NOT NULL DEFAULT '{}',
    concepto                  TEXT NOT NULL,
    rut                       TEXT NOT NULL,
    dv                        TEXT NOT NULL,
    nombre                    TEXT NOT NULL,
    id_banco                  INTEGER NOT NULL,
    banco_nombre              TEXT NOT NULL,
    banco_codigo              TEXT NOT NULL,
    tipo_cuenta               TEXT NOT NULL,
    numero_cuenta             TEXT NOT NULL,
    cuenta_final              TEXT GENERATED ALWAYS AS (RIGHT(numero_cuenta, 4)) STORED,
    email                     TEXT,
    monto                     NUMERIC(12,0) NOT NULL CHECK (monto > 0),
    resultado                 TEXT NOT NULL DEFAULT 'pendiente'
                              CHECK (resultado IN ('pendiente', 'pagado', 'rechazado', 'anulado')),
    motivo_rechazo            TEXT CHECK (CHAR_LENGTH(motivo_rechazo) <= 120),
    CONSTRAINT chk_pago_detalle_origen CHECK (
        (origen = 'liquidacion' AND id_liquidacion_trabajador IS NOT NULL AND id_finiquito IS NULL)
        OR (origen = 'finiquito' AND id_finiquito IS NOT NULL AND id_liquidacion_trabajador IS NULL))
);

-- Un origen no puede estar en dos archivos vivos sin rechazar.
CREATE UNIQUE INDEX IF NOT EXISTS uq_pago_detalle_liquidacion
    ON public.pago_archivo_detalle (id_liquidacion_trabajador)
    WHERE resultado IN ('pendiente', 'pagado');
CREATE UNIQUE INDEX IF NOT EXISTS uq_pago_detalle_finiquito
    ON public.pago_archivo_detalle (id_finiquito)
    WHERE resultado IN ('pendiente', 'pagado');
CREATE INDEX IF NOT EXISTS idx_pago_detalle_archivo ON public.pago_archivo_detalle (id_archivo);
CREATE INDEX IF NOT EXISTS idx_pago_detalle_empresa ON public.pago_archivo_detalle (id_empresa);
CREATE INDEX IF NOT EXISTS idx_pago_detalle_liq
    ON public.pago_archivo_detalle (id_liquidacion_trabajador);
CREATE INDEX IF NOT EXISTS idx_pago_detalle_fin ON public.pago_archivo_detalle (id_finiquito);
CREATE INDEX IF NOT EXISTS idx_pago_detalle_contrato ON public.pago_archivo_detalle (id_contrato);
CREATE INDEX IF NOT EXISTS idx_pago_detalle_grupo
    ON public.pago_archivo_detalle (id_empresa, periodo, id_persona);
CREATE INDEX IF NOT EXISTS idx_pago_archivo_empresa
    ON public.pago_archivo (id_empresa, fecha_pago DESC);
CREATE INDEX IF NOT EXISTS idx_pago_archivo_cuenta ON public.pago_archivo (id_cuenta_empresa);

-- -----------------------------------------------------------------------------
-- 2. La app solo lee, solo su empresa y sin las columnas sensibles
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_tabla TEXT;
    v_columnas TEXT;
BEGIN
    FOREACH v_tabla IN ARRAY ARRAY['pago_cuenta_empresa', 'pago_archivo', 'pago_archivo_detalle'] LOOP
        EXECUTE FORMAT('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', v_tabla);
        EXECUTE FORMAT('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', v_tabla);
        EXECUTE FORMAT('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon, authenticated', v_tabla);
        EXECUTE FORMAT('GRANT ALL ON TABLE public.%I TO service_role', v_tabla);

        SELECT STRING_AGG(QUOTE_IDENT(a.attname), ', ' ORDER BY a.attnum) INTO v_columnas
          FROM pg_attribute a
         WHERE a.attrelid = ('public.' || v_tabla)::REGCLASS AND a.attnum > 0 AND NOT a.attisdropped
           AND NOT (v_tabla = 'pago_cuenta_empresa' AND a.attname = 'numero')
           AND NOT (v_tabla = 'pago_archivo_detalle'
                    AND a.attname IN ('numero_cuenta', 'rut', 'email'));
        EXECUTE FORMAT('GRANT SELECT (%s) ON public.%I TO authenticated', v_columnas, v_tabla);

        EXECUTE FORMAT('DROP POLICY IF EXISTS %I ON public.%I', v_tabla || '_select_empresa', v_tabla);
        EXECUTE FORMAT(
            'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated '
            'USING (id_empresa = (SELECT public.current_user_empresa_id()))',
            v_tabla || '_select_empresa', v_tabla);

        EXECUTE FORMAT('DROP POLICY IF EXISTS sec12_ver_modulo ON public.%I', v_tabla);
        EXECUTE FORMAT(
            'CREATE POLICY sec12_ver_modulo ON public.%I AS RESTRICTIVE FOR SELECT TO authenticated '
            'USING ((SELECT public.sec_puede_ver(''liquidaciones'')))',
            v_tabla);
    END LOOP;
END;
$$;

REVOKE ALL ON SEQUENCE
    public.pago_cuenta_empresa_id_cuenta_empresa_seq,
    public.pago_archivo_id_archivo_seq,
    public.pago_archivo_detalle_id_detalle_seq
    FROM PUBLIC, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 3. Auxiliares internas
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.pago_exigir_edicion()
RETURNS INTEGER
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
    v_empresa INTEGER := public.current_user_empresa_id();
BEGIN
    IF public.sec_permiso_modulo_escritura_ok('liquidaciones') IS NOT TRUE OR v_empresa IS NULL THEN
        RAISE EXCEPTION 'Su perfil no puede modificar Pagos.' USING ERRCODE = '42501';
    END IF;
    RETURN v_empresa;
END;
$$;

CREATE OR REPLACE FUNCTION public.pago_exigir_finiquitos()
RETURNS VOID
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
BEGIN
    IF public.sec_permiso_modulo_escritura_ok('empleados') IS NOT TRUE THEN
        RAISE EXCEPTION 'Hay finiquitos y su perfil no puede modificarlos.' USING ERRCODE = '42501';
    END IF;
END;
$$;

-- Nómina de una liquidación y el grupo de pago al que pertenece: persona, contrato, período
-- y tipo. 'mensual' reúne la liquidación legal y sus rectificaciones (aunque la nómina se
-- anule y se cree de nuevo); cada anticipo es su propio grupo. NULL: no se paga aquí.
CREATE OR REPLACE FUNCTION public.pago_tipo_grupo(p_id_nomina UUID)
RETURNS TEXT
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
    SELECT CASE COALESCE(raiz.naturaleza, np.naturaleza)
               WHEN 'anticipo' THEN COALESCE(raiz.id, np.id)::TEXT
               -- Las extraordinarias hoy repiten el sueldo completo: no se pagan aquí.
               WHEN 'pago_extraordinario' THEN NULL
               ELSE 'mensual' END
      FROM (SELECT p_id_nomina AS id) x
      LEFT JOIN public.nomina_periodo np ON np.id = x.id
      LEFT JOIN public.nomina_periodo raiz
        ON raiz.id = np.nomina_origen_id AND np.naturaleza = 'rectificacion';
$$;

CREATE OR REPLACE FUNCTION public.pago_grupo(p_id_liquidacion BIGINT)
RETURNS TABLE (id_empresa INTEGER, id_persona INTEGER, id_contrato INTEGER, periodo TEXT, grupo TEXT)
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
    SELECT COALESCE(lp.id_empresa, np.id_empresa), t.id_persona,
           public.liquidacion_contrato(t.id_liquidacion_trabajador), lp.periodo::TEXT,
           public.pago_tipo_grupo(lp.id_nomina_periodo)
      FROM public.nomina_liquidacion_trabajador t
      JOIN public.nomina_liquidacion_periodo lp
        ON lp.id_liquidacion_periodo = t.id_liquidacion_periodo
      LEFT JOIN public.nomina_periodo np ON np.id = lp.id_nomina_periodo
     WHERE t.id_liquidacion_trabajador = p_id_liquidacion;
$$;

-- Lo que falta pagar en la empresa, con los datos de la cuenta. Nunca se expone a la app.
CREATE OR REPLACE FUNCTION public.pago_pendientes_base(p_empresa INTEGER, p_con_finiquitos BOOLEAN)
RETURNS TABLE (
    origen TEXT, id_origen BIGINT, id_contrato INTEGER, id_persona INTEGER, nombre TEXT,
    rut TEXT, dv TEXT, concepto TEXT, periodo TEXT, banco TEXT, tipo_cuenta TEXT,
    cuenta_final TEXT, monto NUMERIC, estado TEXT, motivo_rechazo TEXT,
    id_banco INTEGER, banco_codigo TEXT, numero_cuenta TEXT, email TEXT, id_cubiertas BIGINT[],
    anticipo NUMERIC, periodo_grupo TEXT, grupo TEXT, id_pagadas BIGINT[]
)
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
    WITH hoy AS (
        SELECT (NOW() AT TIME ZONE 'America/Santiago')::DATE AS d
    ),
    det AS MATERIALIZED (
        SELECT d.*, a.estado AS estado_archivo
          FROM public.pago_archivo_detalle d
          JOIN public.pago_archivo a ON a.id_archivo = d.id_archivo
         WHERE d.id_empresa = p_empresa
    ),
    -- Lo que los archivos dicen de cada liquidación, propia o cubierta. Se agrupa una vez:
    -- así no se recorre el detalle por cada fila.
    cobertura AS MATERIALIZED (
        SELECT x.id,
               BOOL_OR(x.resultado = 'pagado') AS en_pago,
               SUM(x.monto) FILTER (WHERE x.resultado = 'pagado') AS pagado
          FROM (
              SELECT d.id_liquidacion_trabajador AS id, d.resultado, d.monto
                FROM det d WHERE d.id_liquidacion_trabajador IS NOT NULL
              UNION ALL
              SELECT u.id, d.resultado, 0
                FROM det d CROSS JOIN LATERAL UNNEST(d.id_cubiertas) AS u(id)
          ) x
         GROUP BY x.id
    ),
    -- Último intento de cada pago: por finiquito o por grupo de la liquidación.
    intentos AS MATERIALIZED (
        SELECT DISTINCT ON (k.finiquito, k.persona, k.contrato, k.periodo, k.grupo)
               k.*, d.resultado = 'rechazado' AS fue_rechazado, d.id_banco, d.tipo_cuenta,
               d.numero_cuenta, d.motivo_rechazo AS motivo
          FROM det d
         CROSS JOIN LATERAL (VALUES (
             COALESCE(d.id_finiquito, 0),
             CASE WHEN d.origen = 'liquidacion' THEN d.id_persona ELSE 0 END,
             CASE WHEN d.origen = 'liquidacion' THEN COALESCE(d.id_contrato, 0) ELSE 0 END,
             CASE WHEN d.origen = 'liquidacion' THEN d.periodo ELSE '' END,
             CASE WHEN d.origen = 'liquidacion' THEN d.grupo ELSE '' END
         )) AS k(finiquito, persona, contrato, periodo, grupo)
         WHERE d.resultado <> 'anulado'
         ORDER BY k.finiquito, k.persona, k.contrato, k.periodo, k.grupo, d.id_detalle DESC
    ),
    fini AS MATERIALIZED (
        SELECT DISTINCT f.id_liquidacion_trabajador AS id
          FROM public.finiquito_contrato f
         WHERE f.id_empresa = p_empresa AND f.estado <> 'anulado'
           AND f.id_liquidacion_trabajador IS NOT NULL
    ),
    nominas AS MATERIALIZED (
        SELECT np.id, np.naturaleza, np.estado, np.created_at,
               CASE WHEN np.naturaleza = 'rectificacion' THEN np.nomina_origen_id
                    ELSE np.id END AS raiz,
               public.pago_tipo_grupo(np.id) AS grupo
          FROM public.nomina_periodo np
         WHERE np.id_empresa = p_empresa
    ),
    documentos AS MATERIALIZED (
        SELECT lp.id_liquidacion_periodo AS id_doc, lp.id_nomina_periodo, lp.id_calculo_periodo,
               lp.periodo::TEXT AS periodo, lp.activo, lp.fecha_generacion,
               n.raiz, n.created_at AS creada,
               COALESCE(n.naturaleza = 'rectificacion', FALSE) AS es_rect,
               n.estado IS DISTINCT FROM 'anulada' AS nomina_viva,
               CASE WHEN n.id IS NULL THEN 'mensual' ELSE n.grupo END AS grupo
          FROM public.nomina_liquidacion_periodo lp
          LEFT JOIN nominas n ON n.id = lp.id_nomina_periodo
         WHERE lp.id_empresa = p_empresa
            OR (lp.id_empresa IS NULL AND n.id IS NOT NULL)
    ),
    -- De cada nómina solo cuenta su versión activa más nueva.
    vigentes AS MATERIALIZED (
        SELECT DISTINCT ON (COALESCE(d.id_nomina_periodo::TEXT, d.id_doc::TEXT)) d.*
          FROM documentos d
         WHERE d.activo AND d.nomina_viva AND d.grupo IS NOT NULL
         ORDER BY COALESCE(d.id_nomina_periodo::TEXT, d.id_doc::TEXT),
                  d.fecha_generacion DESC, d.id_doc DESC
    ),
    -- Solo se revisan los períodos donde queda algo sin pagar.
    periodos AS MATERIALIZED (
        SELECT DISTINCT v.periodo
          FROM vigentes v
          JOIN public.nomina_liquidacion_trabajador t ON t.id_liquidacion_periodo = v.id_doc
         WHERE t.fecha_pago IS NULL
           AND COALESCE(t.estado_revision, '') NOT IN ('pago_registrado', 'documento_enviado')
           AND t.liquido_pagar <> 0
           AND NOT EXISTS (SELECT 1 FROM cobertura c
                            WHERE c.id = t.id_liquidacion_trabajador AND c.en_pago)
           AND NOT EXISTS (SELECT 1 FROM fini f WHERE f.id = t.id_liquidacion_trabajador)
    ),
    liq AS MATERIALIZED (
        SELECT t.id_liquidacion_trabajador AS id, t.id_persona,
               COALESCE(t.id_contrato,
                        public.liquidacion_contrato(t.id_liquidacion_trabajador)) AS id_contrato,
               d.id_doc, d.periodo, d.grupo, d.raiz, d.es_rect, d.creada,
               v.id_doc IS NOT NULL AS vigente,
               ROUND(t.liquido_pagar) AS liquido,
               COALESCE(t.estado_revision, NULLIF(t.metadata ->> 'estadoRevision', ''),
                        'pendiente_autorizar') AS revision,
               (t.fecha_pago IS NOT NULL OR COALESCE(t.estado_revision, '')
                    IN ('pago_registrado', 'documento_enviado')) AS marcada,
               f.id IS NOT NULL AS en_finiquito,
               COALESCE(c.en_pago, FALSE) AS en_pago,
               COALESCE(c.pagado, 0) AS pagado_archivo
          FROM documentos d
          JOIN periodos pe ON pe.periodo = d.periodo
          JOIN public.nomina_liquidacion_trabajador t ON t.id_liquidacion_periodo = d.id_doc
          LEFT JOIN vigentes v ON v.id_doc = d.id_doc
          LEFT JOIN cobertura c ON c.id = t.id_liquidacion_trabajador
          LEFT JOIN fini f ON f.id = t.id_liquidacion_trabajador
         WHERE d.grupo IS NOT NULL AND t.id_persona IS NOT NULL
    ),
    grupos AS (
        SELECT l.id_persona, l.id_contrato, l.periodo, l.grupo,
               COALESCE(ARRAY_AGG(l.id) FILTER (WHERE l.marcada), '{}') AS id_pagadas,
               (ARRAY_AGG(l.id ORDER BY l.creada DESC NULLS LAST, l.id DESC)
                    FILTER (WHERE l.vigente AND NOT l.es_rect))[1] AS id_original,
               SUM(l.pagado_archivo
                   + CASE WHEN NOT l.en_pago AND (l.marcada OR l.en_finiquito) THEN l.liquido
                          ELSE 0 END) AS pagado
          FROM liq l
         GROUP BY l.id_persona, l.id_contrato, l.periodo, l.grupo
    ),
    -- Personas de cada rectificación: con liquidación o solo en el cálculo (diferencia 0).
    en_rectificacion AS (
        SELECT v.raiz, v.periodo, v.id_doc, v.creada, t.id_persona
          FROM vigentes v
          JOIN public.nomina_liquidacion_trabajador t ON t.id_liquidacion_periodo = v.id_doc
         WHERE v.es_rect
        UNION
        SELECT v.raiz, v.periodo, v.id_doc, v.creada, ct.id_persona
          FROM vigentes v
          JOIN public.nomina_calculo_trabajador ct ON ct.id_calculo_periodo = v.id_calculo_periodo
         WHERE v.es_rect
    ),
    ultima_rect AS MATERIALIZED (
        SELECT DISTINCT ON (e.raiz, e.id_persona) e.*
          FROM en_rectificacion e
          JOIN periodos pe ON pe.periodo = e.periodo
         ORDER BY e.raiz, e.id_persona, e.creada DESC, e.id_doc DESC
    ),
    -- La rectificación que manda en cada grupo: la del original vigente o, si la persona solo
    -- está en la rectificación, la de una nómina no anulada.
    rect AS (
        SELECT DISTINCT ON (l.id_persona, l.id_contrato, l.periodo, l.grupo)
               l.id_persona, l.id_contrato, l.periodo, l.grupo, l.id, l.liquido, l.revision,
               l.marcada OR l.en_pago OR l.en_finiquito AS tomada
          FROM ultima_rect u
          JOIN liq l ON l.id_doc = u.id_doc AND l.id_persona = u.id_persona
          JOIN nominas raiz ON raiz.id = u.raiz AND raiz.estado IS DISTINCT FROM 'anulada'
          JOIN grupos g ON g.id_persona = l.id_persona
                       AND g.id_contrato IS NOT DISTINCT FROM l.id_contrato
                       AND g.periodo = l.periodo AND g.grupo = l.grupo
          LEFT JOIN liq o ON o.id = g.id_original
         WHERE o.id IS NULL OR o.raiz = u.raiz
         ORDER BY l.id_persona, l.id_contrato, l.periodo, l.grupo, u.creada DESC, l.id DESC
    ),
    saldos AS (
        SELECT g.*,
               o.id AS original, r.id AS id_rect,
               COALESCE(o.liquido, 0) + COALESCE(r.liquido, 0) - g.pagado AS monto,
               COALESCE(r.revision, o.revision) AS revision_ultima,
               r.revision AS revision_rect,
               o.revision AS revision_original,
               o.id IS NOT NULL AND NOT (o.marcada OR o.en_pago OR o.en_finiquito)
                   AS original_libre,
               COALESCE(NOT r.tomada, FALSE) AS rect_libre
          FROM grupos g
          LEFT JOIN liq o ON o.id = g.id_original
          LEFT JOIN rect r ON r.id_persona = g.id_persona
                          AND r.id_contrato IS NOT DISTINCT FROM g.id_contrato
                          AND r.periodo = g.periodo AND r.grupo = g.grupo
         WHERE NOT EXISTS (SELECT 1 FROM det d
                            WHERE d.estado_archivo = 'generado' AND d.periodo = g.periodo
                              AND d.grupo = g.grupo AND d.id_persona = g.id_persona
                              AND d.id_contrato IS NOT DISTINCT FROM g.id_contrato)
    ),
    anticipos AS (
        SELECT l.id_persona, l.id_contrato, l.periodo, SUM(l.liquido) AS total
          FROM liq l
         WHERE l.vigente AND NOT l.es_rect AND l.grupo <> 'mensual'
         GROUP BY l.id_persona, l.id_contrato, l.periodo
    ),
    filas AS (
        SELECT 'liquidacion'::TEXT AS origen,
               CASE WHEN s.rect_libre THEN s.id_rect ELSE s.original END AS id_origen,
               s.id_contrato, s.id_persona,
               CASE WHEN s.pagado > 0 THEN 'Diferencia de rectificación de '
                    WHEN s.grupo <> 'mensual' THEN 'Anticipo de '
                    ELSE 'Sueldo de ' END
               || (ARRAY['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto',
                         'septiembre', 'octubre', 'noviembre', 'diciembre'])
                      [RIGHT(s.periodo, 2)::INTEGER]
               || ' ' || LEFT(s.periodo, 4) AS concepto,
               s.periodo,
               s.monto,
               CASE WHEN s.rect_libre
                    THEN s.revision_rect <> 'autorizada'
                         OR (s.original_libre AND s.revision_original = 'pendiente_autorizar')
                    ELSE s.revision_original <> 'autorizada' END AS por_autorizar,
               CASE WHEN s.rect_libre AND s.original_libre THEN ARRAY[s.original]
                    ELSE '{}'::BIGINT[] END AS id_cubiertas,
               CASE WHEN s.grupo = 'mensual' THEN COALESCE(a.total, 0) ELSE 0 END AS anticipo,
               s.periodo AS periodo_grupo, s.grupo, s.id_pagadas
          FROM saldos s
          LEFT JOIN anticipos a ON a.id_persona = s.id_persona
                               AND a.id_contrato IS NOT DISTINCT FROM s.id_contrato
                               AND a.periodo = s.periodo
         WHERE s.revision_ultima <> 'rectificacion_solicitada'
           AND s.monto > 0
           AND (s.rect_libre OR s.original_libre)
        UNION ALL
        SELECT 'finiquito', f.id_finiquito, f.id_contrato, c.id_persona, 'Finiquito',
               TO_CHAR(f.termino, 'YYYY-MM'), f.total,
               f.id_liquidacion_trabajador IS NOT NULL AND NOT EXISTS (
                   SELECT 1 FROM public.nomina_liquidacion_trabajador t
                    WHERE t.id_liquidacion_trabajador = f.id_liquidacion_trabajador
                      AND t.estado_revision = 'autorizada'),
               '{}'::BIGINT[], 0::NUMERIC, gr.periodo, gr.grupo,
               -- Lo ya marcado como pagado en el grupo de la liquidación que incluye.
               COALESCE((SELECT ARRAY_AGG(t.id_liquidacion_trabajador)
                           FROM public.nomina_liquidacion_trabajador t
                           JOIN public.nomina_liquidacion_periodo lp
                             ON lp.id_liquidacion_periodo = t.id_liquidacion_periodo
                            AND lp.periodo = gr.periodo
                          CROSS JOIN LATERAL public.pago_grupo(t.id_liquidacion_trabajador) o
                          WHERE gr.grupo IS NOT NULL AND t.id_persona = gr.id_persona
                            AND (t.fecha_pago IS NOT NULL OR t.estado_revision
                                     IN ('pago_registrado', 'documento_enviado'))
                            AND o.id_empresa = gr.id_empresa AND o.periodo = gr.periodo
                            AND o.grupo = gr.grupo
                            AND o.id_contrato IS NOT DISTINCT FROM gr.id_contrato), '{}')
          FROM public.finiquito_contrato f
          JOIN public.contrato c ON c.id_contrato = f.id_contrato
          CROSS JOIN hoy
          LEFT JOIN LATERAL public.pago_grupo(f.id_liquidacion_trabajador) gr ON TRUE
         WHERE p_con_finiquitos
           AND f.id_empresa = p_empresa
           AND f.estado = 'firmado' AND f.total > 0 AND f.termino <= hoy.d
           -- Fallecimiento: la cuenta es la del trabajador fallecido; se paga aparte.
           AND f.causal <> 5
           -- finiquito_pagar lo exige al registrar el resultado.
           AND c.fecha_termino = f.termino AND c.causal_termino_lre = f.causal
           AND NOT EXISTS (SELECT 1 FROM det d
                            WHERE d.id_finiquito = f.id_finiquito
                              AND (d.estado_archivo = 'generado' OR d.resultado = 'pagado'))
    )
    SELECT x.origen, x.id_origen, x.id_contrato, x.id_persona,
           CONCAT_WS(' ', p.nombres, p.apellido_paterno, p.apellido_materno),
           p.rut::TEXT, p.dv::TEXT, x.concepto, x.periodo,
           cta.banco, cta.tipo, RIGHT(cta.numero, 4), x.monto,
           CASE WHEN x.por_autorizar THEN 'por_autorizar'
                WHEN cta.numero IS NULL THEN 'sin_cuenta'
                WHEN r.rechazado THEN 'rechazado'
                ELSE 'listo' END,
           CASE WHEN NOT x.por_autorizar AND cta.numero IS NOT NULL AND r.rechazado
                THEN r.motivo END,
           cta.id_banco, cta.codigo, cta.numero, p.email::TEXT, x.id_cubiertas,
           x.anticipo, x.periodo_grupo, x.grupo, x.id_pagadas
      FROM filas x
      JOIN public.persona p ON p.id_persona = x.id_persona
      CROSS JOIN hoy
      LEFT JOIN LATERAL (
          SELECT b.id_banco, b.nombre_corto::TEXT AS banco, b.codigo_sbif::TEXT AS codigo,
                 tc.nombre::TEXT AS tipo, cb.numero_cuenta::TEXT AS numero
            FROM public.cuenta_bancaria cb
            JOIN public.banco b ON b.id_banco = cb.id_banco
            JOIN public.tipo_cuenta_bancaria tc
              ON tc.id_tipo_cuenta_bancaria = cb.id_tipo_cuenta_bancaria
           WHERE cb.id_persona = x.id_persona AND cb.es_principal AND cb.activa
             -- Número provisorio del alta: es como no tener cuenta.
             AND UPPER(BTRIM(cb.numero_cuenta)) NOT LIKE 'DRAFT-%'
             AND cb.vigencia_inicio <= hoy.d
             AND (cb.vigencia_fin IS NULL OR cb.vigencia_fin >= hoy.d)
           ORDER BY cb.id_cuenta DESC
           LIMIT 1
      ) cta ON TRUE
      -- Último intento: sigue rechazado mientras la cuenta sea la misma.
      LEFT JOIN LATERAL (VALUES (
          CASE WHEN x.origen = 'finiquito' THEN x.id_origen ELSE 0 END,
          CASE WHEN x.origen = 'liquidacion' THEN x.id_persona ELSE 0 END,
          CASE WHEN x.origen = 'liquidacion' THEN COALESCE(x.id_contrato, 0) ELSE 0 END,
          CASE WHEN x.origen = 'liquidacion' THEN x.periodo_grupo ELSE '' END,
          CASE WHEN x.origen = 'liquidacion' THEN x.grupo ELSE '' END
      )) AS k(finiquito, persona, contrato, periodo, grupo) ON TRUE
      LEFT JOIN intentos u
        ON u.finiquito = k.finiquito AND u.persona = k.persona AND u.contrato = k.contrato
       AND u.periodo = k.periodo AND u.grupo = k.grupo
      CROSS JOIN LATERAL (
          SELECT u.fue_rechazado AND u.id_banco = cta.id_banco AND u.tipo_cuenta = cta.tipo
                     AND u.numero_cuenta = cta.numero AS rechazado,
                 u.motivo
      ) r;
$$;

-- -----------------------------------------------------------------------------
-- 4. Protección de lo que está en un archivo sin resultado
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.pago_en_archivo(p_id_liquidacion BIGINT)
RETURNS BOOLEAN
LANGUAGE sql
VOLATILE
SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.pago_archivo a
          JOIN public.pago_archivo_detalle d ON d.id_archivo = a.id_archivo
         WHERE a.estado = 'generado'
           AND (d.id_liquidacion_trabajador = p_id_liquidacion
                OR p_id_liquidacion = ANY (d.id_cubiertas)
                OR d.id_finiquito IN (SELECT f.id_finiquito FROM public.finiquito_contrato f
                                       WHERE f.id_liquidacion_trabajador = p_id_liquidacion
                                         AND f.estado <> 'anulado')));
$$;

-- ¿Algún pago del grupo de esta liquidación espera resultado?
CREATE OR REPLACE FUNCTION public.pago_grupo_en_archivo(p_id_liquidacion BIGINT)
RETURNS BOOLEAN
LANGUAGE sql
VOLATILE
SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.pago_grupo(p_id_liquidacion) g
          JOIN public.pago_archivo_detalle d
            ON d.id_empresa = g.id_empresa AND d.periodo = g.periodo AND d.grupo = g.grupo
           AND d.id_persona = g.id_persona AND d.id_contrato IS NOT DISTINCT FROM g.id_contrato
          JOIN public.pago_archivo a ON a.id_archivo = d.id_archivo
         WHERE a.estado = 'generado');
$$;

CREATE OR REPLACE FUNCTION public.pago_proteger()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_bloquea BOOLEAN := FALSE;
    v_grupo TEXT;
BEGIN
    IF TG_TABLE_NAME = 'nomina_periodo' THEN
        IF NEW.estado IS DISTINCT FROM OLD.estado
           AND NEW.estado IN ('reabierta', 'en_revision', 'anulada') THEN
            v_grupo := public.pago_tipo_grupo(OLD.id);
            IF EXISTS (
                SELECT 1 FROM public.pago_archivo_detalle d
                  JOIN public.pago_archivo a ON a.id_archivo = d.id_archivo
                 WHERE a.estado = 'generado' AND d.id_empresa = OLD.id_empresa
                   AND d.periodo = OLD.periodo AND d.grupo = v_grupo) THEN
                RAISE EXCEPTION 'Esta nómina tiene pagos en un archivo del banco. Registre su resultado o anule el archivo.'
                    USING HINT = 'NOMINA_CON_PAGO_EN_ARCHIVO';
            END IF;
        END IF;
        RETURN NEW;
    ELSIF TG_TABLE_NAME = 'nomina_liquidacion_trabajador' THEN
        IF TG_OP = 'DELETE' THEN
            v_bloquea := public.pago_en_archivo(OLD.id_liquidacion_trabajador);
        ELSIF ROW(NEW.estado_revision, NEW.fecha_pago, NEW.forma_pago, NEW.liquido_pagar)
              IS DISTINCT FROM
              ROW(OLD.estado_revision, OLD.fecha_pago, OLD.forma_pago, OLD.liquido_pagar) THEN
            v_bloquea := public.pago_en_archivo(OLD.id_liquidacion_trabajador);
            -- Tampoco se paga a mano otra liquidación del mismo grupo.
            IF NOT v_bloquea
               AND ((NEW.fecha_pago IS NOT NULL AND OLD.fecha_pago IS NULL)
                    OR (NEW.estado_revision IN ('pago_registrado', 'documento_enviado')
                        AND COALESCE(OLD.estado_revision, '')
                            NOT IN ('pago_registrado', 'documento_enviado'))) THEN
                v_bloquea := public.pago_grupo_en_archivo(OLD.id_liquidacion_trabajador);
            END IF;
        END IF;
    ELSIF TG_TABLE_NAME = 'nomina_liquidacion_periodo' THEN
        v_bloquea := EXISTS (
            SELECT 1 FROM public.nomina_liquidacion_trabajador t
             WHERE t.id_liquidacion_periodo = OLD.id_liquidacion_periodo
               AND public.pago_en_archivo(t.id_liquidacion_trabajador));
    ELSE
        -- finiquito_contrato
        IF TG_OP <> 'INSERT' THEN
            IF TG_OP = 'DELETE' OR ROW(NEW.estado, NEW.total, NEW.id_liquidacion_trabajador)
               IS DISTINCT FROM ROW(OLD.estado, OLD.total, OLD.id_liquidacion_trabajador) THEN
                v_bloquea := EXISTS (
                    SELECT 1 FROM public.pago_archivo a
                      JOIN public.pago_archivo_detalle d ON d.id_archivo = a.id_archivo
                     WHERE a.estado = 'generado' AND d.id_finiquito = OLD.id_finiquito);
            END IF;
        END IF;
        -- Tampoco se puede llevar a un finiquito una liquidación que ya está en un archivo.
        IF NOT v_bloquea AND TG_OP <> 'DELETE' THEN
            IF NEW.id_liquidacion_trabajador IS NOT NULL
               AND (TG_OP = 'INSERT'
                    OR NEW.id_liquidacion_trabajador IS DISTINCT FROM OLD.id_liquidacion_trabajador) THEN
                v_bloquea := public.pago_en_archivo(NEW.id_liquidacion_trabajador);
            END IF;
        END IF;
    END IF;

    IF v_bloquea THEN
        RAISE EXCEPTION 'Este pago está en un archivo del banco. Registre su resultado o anule el archivo.';
    END IF;
    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_pago_proteger ON public.nomina_liquidacion_trabajador;
CREATE TRIGGER trg_pago_proteger
    BEFORE UPDATE OR DELETE ON public.nomina_liquidacion_trabajador
    FOR EACH ROW EXECUTE FUNCTION public.pago_proteger();

DROP TRIGGER IF EXISTS trg_pago_proteger ON public.nomina_liquidacion_periodo;
CREATE TRIGGER trg_pago_proteger
    BEFORE UPDATE OF activo OR DELETE ON public.nomina_liquidacion_periodo
    FOR EACH ROW EXECUTE FUNCTION public.pago_proteger();

DROP TRIGGER IF EXISTS trg_pago_proteger ON public.nomina_periodo;
CREATE TRIGGER trg_pago_proteger
    BEFORE UPDATE OF estado ON public.nomina_periodo
    FOR EACH ROW EXECUTE FUNCTION public.pago_proteger();

DROP TRIGGER IF EXISTS trg_pago_proteger ON public.finiquito_contrato;
CREATE TRIGGER trg_pago_proteger
    BEFORE INSERT OR UPDATE OR DELETE ON public.finiquito_contrato
    FOR EACH ROW EXECUTE FUNCTION public.pago_proteger();

-- -----------------------------------------------------------------------------
-- 5. RPC
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.pago_pendientes()
RETURNS TABLE (
    origen TEXT, id_origen BIGINT, id_contrato INTEGER, id_persona INTEGER, nombre TEXT,
    rut TEXT, dv TEXT, concepto TEXT, periodo TEXT, banco TEXT, tipo_cuenta TEXT,
    cuenta_final TEXT, monto NUMERIC, estado TEXT, motivo_rechazo TEXT, anticipo NUMERIC
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
#variable_conflict use_column
DECLARE
    v_empresa INTEGER := public.current_user_empresa_id();
BEGIN
    IF public.sec_puede_ver('liquidaciones') IS NOT TRUE OR v_empresa IS NULL THEN
        RAISE EXCEPTION 'Su perfil no puede ver Pagos.' USING ERRCODE = '42501';
    END IF;
    RETURN QUERY
    SELECT b.origen, b.id_origen, b.id_contrato, b.id_persona, b.nombre, b.rut, b.dv,
           b.concepto, b.periodo, b.banco, b.tipo_cuenta, b.cuenta_final, b.monto, b.estado,
           b.motivo_rechazo, b.anticipo
      FROM public.pago_pendientes_base(v_empresa, public.sec_puede_ver('empleados')) b
     ORDER BY b.nombre, b.periodo, b.origen, b.id_origen;
END;
$$;

CREATE OR REPLACE FUNCTION public.pago_cuenta_guardar(p_id_banco INTEGER, p_id_tipo INTEGER, p_numero TEXT)
RETURNS BIGINT
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_empresa INTEGER := public.pago_exigir_edicion();
    v_numero TEXT := BTRIM(p_numero);
    v_id BIGINT;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.banco b WHERE b.id_banco = p_id_banco AND b.activo) THEN
        RAISE EXCEPTION 'Elija un banco válido.';
    END IF;
    IF p_id_tipo IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.tipo_cuenta_bancaria t
         WHERE t.id_tipo_cuenta_bancaria = p_id_tipo AND t.activo) THEN
        RAISE EXCEPTION 'Elija un tipo de cuenta válido.';
    END IF;
    IF v_numero IS NULL OR v_numero !~ '^[0-9-]{1,30}$' THEN
        RAISE EXCEPTION 'El número de cuenta admite hasta 30 dígitos o guiones.';
    END IF;
    INSERT INTO public.pago_cuenta_empresa AS c
        (id_empresa, id_banco, id_tipo_cuenta_bancaria, numero, creado_por)
    VALUES (v_empresa, p_id_banco, p_id_tipo, v_numero, auth.uid())
    ON CONFLICT (id_empresa, id_banco, numero)
    DO UPDATE SET activa = TRUE, id_tipo_cuenta_bancaria = EXCLUDED.id_tipo_cuenta_bancaria
    RETURNING c.id_cuenta_empresa INTO v_id;
    RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.pago_cuenta_quitar(p_id BIGINT)
RETURNS VOID
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_empresa INTEGER := public.pago_exigir_edicion();
BEGIN
    UPDATE public.pago_cuenta_empresa c
       SET activa = FALSE
     WHERE c.id_cuenta_empresa = p_id AND c.id_empresa = v_empresa;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Cuenta no encontrada.';
    END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.pago_archivo_crear(
    p_id_cuenta BIGINT, p_fecha DATE, p_glosa TEXT, p_origenes JSONB, p_total_esperado NUMERIC
)
RETURNS BIGINT
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_empresa INTEGER := public.pago_exigir_edicion();
    v_hoy DATE := (NOW() AT TIME ZONE 'America/Santiago')::DATE;
    v_glosa TEXT := BTRIM(p_glosa);
    v_liqs BIGINT[];
    v_fins BIGINT[];
    v_cantidad INTEGER;
    v_validos INTEGER;
    v_total NUMERIC;
    v_contratos INTEGER[];
    v_bloquear BIGINT[];
    v_filas JSONB;
    v_id BIGINT;
    c_invalidos CONSTANT TEXT := 'Los pagos elegidos no son válidos.';
    c_cambiaron CONSTANT TEXT := 'Hay pagos que cambiaron. Actualice la lista e inténtelo de nuevo.';
BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.pago_cuenta_empresa c
                    WHERE c.id_cuenta_empresa = p_id_cuenta AND c.id_empresa = v_empresa
                      AND c.activa) THEN
        RAISE EXCEPTION 'Elija una cuenta de la empresa.';
    END IF;
    IF p_fecha IS NULL OR NOT ISFINITE(p_fecha) OR p_fecha < v_hoy OR p_fecha > v_hoy + 60 THEN
        RAISE EXCEPTION 'La fecha de pago debe estar entre hoy y 60 días más.';
    END IF;
    IF v_glosa IS NULL OR CHAR_LENGTH(v_glosa) NOT BETWEEN 1 AND 40 THEN
        RAISE EXCEPTION 'El texto en la cartola admite de 1 a 40 caracteres.';
    END IF;
    IF p_origenes IS NULL OR JSONB_TYPEOF(p_origenes) <> 'array' THEN
        RAISE EXCEPTION '%', c_invalidos;
    END IF;
    v_cantidad := JSONB_ARRAY_LENGTH(p_origenes);
    IF v_cantidad NOT BETWEEN 1 AND 5000 OR EXISTS (
        SELECT 1 FROM JSONB_ARRAY_ELEMENTS(p_origenes) AS e(v)
         WHERE JSONB_TYPEOF(e.v) <> 'object'
            OR COALESCE(e.v ->> 'origen', '') NOT IN ('liquidacion', 'finiquito')
            OR JSONB_TYPEOF(e.v -> 'id') IS DISTINCT FROM 'number'
            OR COALESCE(e.v ->> 'id', '') !~ '^[0-9]{1,15}$'
    ) THEN
        RAISE EXCEPTION '%', c_invalidos;
    END IF;
    IF (SELECT COUNT(DISTINCT (e.v ->> 'origen', (e.v ->> 'id')::BIGINT))
          FROM JSONB_ARRAY_ELEMENTS(p_origenes) AS e(v)) <> v_cantidad THEN
        RAISE EXCEPTION '%', c_invalidos;
    END IF;
    SELECT COALESCE(ARRAY_AGG((e.v ->> 'id')::BIGINT) FILTER (WHERE e.v ->> 'origen' = 'liquidacion'), '{}'),
           COALESCE(ARRAY_AGG((e.v ->> 'id')::BIGINT) FILTER (WHERE e.v ->> 'origen' = 'finiquito'), '{}')
      INTO v_liqs, v_fins
      FROM JSONB_ARRAY_ELEMENTS(p_origenes) AS e(v);
    IF CARDINALITY(v_fins) > 0 THEN
        PERFORM public.pago_exigir_finiquitos();
    END IF;

    -- Un archivo a la vez por empresa: dos versiones de una liquidación son ids distintos.
    PERFORM pg_advisory_xact_lock(hashtext('PAG-01'), v_empresa);
    -- Primera lectura: qué filas bloquear.
    SELECT ARRAY_AGG(b.id_contrato),
           ARRAY_AGG(b.id_origen) FILTER (WHERE b.origen = 'liquidacion')
      INTO v_contratos, v_bloquear
      FROM public.pago_pendientes_base(v_empresa, CARDINALITY(v_fins) > 0) b
     WHERE (b.origen = 'liquidacion' AND b.id_origen = ANY (v_liqs))
        OR (b.origen = 'finiquito' AND b.id_origen = ANY (v_fins));
    v_bloquear := COALESCE(v_bloquear, '{}') || ARRAY(
        SELECT f.id_liquidacion_trabajador FROM public.finiquito_contrato f
         WHERE f.id_finiquito = ANY (v_fins) AND f.id_empresa = v_empresa
           AND f.id_liquidacion_trabajador IS NOT NULL);

    -- Orden estable: nómina, contrato, liquidación y finiquito. La nómina queda compartida
    -- para que no se reabra ni se anule mientras se crea el archivo.
    PERFORM 1 FROM public.nomina_periodo np
     WHERE np.id IN (SELECT lp.id_nomina_periodo
                       FROM public.nomina_liquidacion_trabajador t
                       JOIN public.nomina_liquidacion_periodo lp
                         ON lp.id_liquidacion_periodo = t.id_liquidacion_periodo
                      WHERE t.id_liquidacion_trabajador = ANY (v_bloquear))
     ORDER BY np.id FOR SHARE;
    PERFORM 1 FROM public.contrato c
     WHERE c.id_contrato = ANY (v_contratos)
     ORDER BY c.id_contrato FOR UPDATE;
    PERFORM 1 FROM public.nomina_liquidacion_trabajador t
     WHERE t.id_liquidacion_trabajador = ANY (v_bloquear)
     ORDER BY t.id_liquidacion_trabajador FOR UPDATE;
    PERFORM 1 FROM public.finiquito_contrato f
     WHERE f.id_finiquito = ANY (v_fins) AND f.id_empresa = v_empresa
     ORDER BY f.id_finiquito FOR UPDATE;

    -- Segunda lectura, con las filas bloqueadas: de aquí se valida y se copia.
    SELECT COUNT(*), SUM(b.monto), JSONB_AGG(TO_JSONB(b) ORDER BY b.nombre, b.origen, b.id_origen)
      INTO v_validos, v_total, v_filas
      FROM public.pago_pendientes_base(v_empresa, CARDINALITY(v_fins) > 0) b
     WHERE ((b.origen = 'liquidacion' AND b.id_origen = ANY (v_liqs))
            OR (b.origen = 'finiquito' AND b.id_origen = ANY (v_fins)))
       AND b.estado IN ('listo', 'rechazado');
    IF v_validos <> v_cantidad OR p_total_esperado IS NULL OR v_total IS DISTINCT FROM p_total_esperado THEN
        RAISE EXCEPTION '%', c_cambiaron;
    END IF;

    INSERT INTO public.pago_archivo (
        id_empresa, id_cuenta_empresa, fecha_pago, glosa, total, cantidad, creado_por, creado_por_nombre
    ) VALUES (
        v_empresa, p_id_cuenta, p_fecha, v_glosa, v_total, v_cantidad, auth.uid(),
        public.erp_usuario_sesion_label()
    ) RETURNING pago_archivo.id_archivo INTO v_id;

    BEGIN
        INSERT INTO public.pago_archivo_detalle (
            id_archivo, id_empresa, origen, id_liquidacion_trabajador, id_finiquito, id_cubiertas,
            id_contrato, id_persona, periodo, grupo, id_pagadas, concepto, rut, dv, nombre,
            id_banco, banco_nombre, banco_codigo, tipo_cuenta, numero_cuenta, email, monto
        )
        SELECT v_id, v_empresa, b.origen,
               CASE WHEN b.origen = 'liquidacion' THEN b.id_origen END,
               CASE WHEN b.origen = 'finiquito' THEN b.id_origen END,
               b.id_cubiertas, b.id_contrato, b.id_persona, b.periodo_grupo, b.grupo,
               b.id_pagadas, b.concepto, b.rut, b.dv, b.nombre, b.id_banco, b.banco,
               b.banco_codigo, b.tipo_cuenta, b.numero_cuenta, b.email, b.monto
          FROM JSONB_TO_RECORDSET(v_filas) AS b(
               origen TEXT, id_origen BIGINT, id_contrato INTEGER, id_persona INTEGER,
               nombre TEXT, rut TEXT, dv TEXT, concepto TEXT, banco TEXT, tipo_cuenta TEXT,
               monto NUMERIC, id_banco INTEGER, banco_codigo TEXT, numero_cuenta TEXT, email TEXT,
               id_cubiertas BIGINT[], periodo_grupo TEXT, grupo TEXT, id_pagadas BIGINT[]);
    EXCEPTION WHEN unique_violation THEN
        RAISE EXCEPTION '%', c_cambiaron;
    END;
    RETURN v_id;
END;
$$;

-- Bloquea un archivo de la empresa; exige además 'empleados' si tiene finiquitos.
CREATE OR REPLACE FUNCTION public.pago_archivo_bloquear(p_id BIGINT)
RETURNS public.pago_archivo
LANGUAGE plpgsql
VOLATILE
SET search_path = ''
AS $$
DECLARE
    v_empresa INTEGER := public.pago_exigir_edicion();
    v public.pago_archivo%ROWTYPE;
BEGIN
    PERFORM pg_advisory_xact_lock(hashtext('PAG-01'), v_empresa);
    SELECT * INTO v FROM public.pago_archivo a
     WHERE a.id_archivo = p_id AND a.id_empresa = v_empresa
       FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Archivo no encontrado.';
    END IF;
    IF EXISTS (SELECT 1 FROM public.pago_archivo_detalle d
                WHERE d.id_archivo = p_id AND d.origen = 'finiquito') THEN
        PERFORM public.pago_exigir_finiquitos();
    END IF;
    RETURN v;
END;
$$;

CREATE OR REPLACE FUNCTION public.pago_archivo_contenido(p_id BIGINT)
RETURNS TABLE (
    rut TEXT, dv TEXT, nombre TEXT, banco_codigo TEXT, banco_nombre TEXT, tipo_cuenta TEXT,
    numero_cuenta TEXT, monto NUMERIC, glosa TEXT, email TEXT
)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
#variable_conflict use_column
DECLARE
    v public.pago_archivo%ROWTYPE;
BEGIN
    v := public.pago_archivo_bloquear(p_id);
    IF v.estado = 'anulado' THEN
        RAISE EXCEPTION 'El archivo está anulado.';
    END IF;
    IF EXISTS (SELECT 1 FROM public.pago_archivo_detalle d
                WHERE d.id_archivo = p_id AND UPPER(BTRIM(d.numero_cuenta)) LIKE 'DRAFT-%') THEN
        RAISE EXCEPTION 'Hay cuentas provisorias en el archivo. Anúlelo y créelo de nuevo.';
    END IF;
    UPDATE public.pago_archivo a
       SET descargado_en = NOW(), descargado_por_nombre = public.erp_usuario_sesion_label()
     WHERE a.id_archivo = p_id;
    RETURN QUERY
    SELECT d.rut, d.dv, d.nombre, d.banco_codigo, d.banco_nombre, d.tipo_cuenta, d.numero_cuenta,
           d.monto::NUMERIC, v.glosa, d.email
      FROM public.pago_archivo_detalle d
     WHERE d.id_archivo = p_id
     ORDER BY d.id_detalle;
END;
$$;

CREATE OR REPLACE FUNCTION public.pago_archivo_resultado(p_id BIGINT, p_rechazados JSONB)
RETURNS VOID
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v public.pago_archivo%ROWTYPE;
    v_hoy DATE := (NOW() AT TIME ZONE 'America/Santiago')::DATE;
    v_rechazados BIGINT[];
    v_cuantos INTEGER;
    d RECORD;
    v_liq BIGINT;
    c_invalidos CONSTANT TEXT := 'Los rechazos indicados no son válidos.';
BEGIN
    v := public.pago_archivo_bloquear(p_id);
    IF v.estado <> 'generado' THEN
        RAISE EXCEPTION 'Este archivo ya no espera resultado.';
    END IF;
    IF v.fecha_pago > v_hoy THEN
        RAISE EXCEPTION 'Podrá registrarlo desde el %.', TO_CHAR(v.fecha_pago, 'DD-MM-YYYY');
    END IF;
    IF p_rechazados IS NULL OR JSONB_TYPEOF(p_rechazados) <> 'array' THEN
        RAISE EXCEPTION '%', c_invalidos;
    END IF;
    IF EXISTS (
        SELECT 1 FROM JSONB_ARRAY_ELEMENTS(p_rechazados) AS e(v)
         WHERE JSONB_TYPEOF(e.v) <> 'object'
            OR JSONB_TYPEOF(e.v -> 'id_detalle') IS DISTINCT FROM 'number'
            OR COALESCE(e.v ->> 'id_detalle', '') !~ '^[0-9]{1,15}$'
            OR JSONB_TYPEOF(e.v -> 'motivo') IS DISTINCT FROM 'string'
            OR CHAR_LENGTH(BTRIM(e.v ->> 'motivo')) NOT BETWEEN 1 AND 120
    ) THEN
        RAISE EXCEPTION '%', c_invalidos;
    END IF;
    SELECT COALESCE(ARRAY_AGG((e.v ->> 'id_detalle')::BIGINT), '{}') INTO v_rechazados
      FROM JSONB_ARRAY_ELEMENTS(p_rechazados) AS e(v);
    IF (SELECT COUNT(*) FROM public.pago_archivo_detalle x
         WHERE x.id_archivo = p_id AND x.id_detalle = ANY (v_rechazados))
       <> CARDINALITY(v_rechazados) THEN
        RAISE EXCEPTION '%', c_invalidos;
    END IF;

    -- Mismo orden que al crear: contrato, liquidación y finiquito.
    PERFORM 1 FROM public.contrato c
     WHERE c.id_contrato IN (SELECT x.id_contrato FROM public.pago_archivo_detalle x
                              WHERE x.id_archivo = p_id)
     ORDER BY c.id_contrato FOR UPDATE;
    PERFORM 1 FROM public.nomina_liquidacion_trabajador t
     WHERE t.id_liquidacion_trabajador IN (
            SELECT UNNEST(x.id_cubiertas || x.id_liquidacion_trabajador)
              FROM public.pago_archivo_detalle x WHERE x.id_archivo = p_id)
     ORDER BY t.id_liquidacion_trabajador FOR UPDATE;
    PERFORM 1 FROM public.finiquito_contrato f
     WHERE f.id_finiquito IN (SELECT x.id_finiquito FROM public.pago_archivo_detalle x
                               WHERE x.id_archivo = p_id)
     ORDER BY f.id_finiquito FOR UPDATE;

    -- Pagado por fuera: el propio finiquito o cualquier liquidación del grupo.
    SELECT COUNT(*) INTO v_cuantos
      FROM public.pago_archivo_detalle x
     WHERE x.id_archivo = p_id AND NOT x.id_detalle = ANY (v_rechazados)
       AND (EXISTS (SELECT 1 FROM public.finiquito_contrato f
                     WHERE f.id_finiquito = x.id_finiquito AND f.estado = 'pagado')
            OR EXISTS (
                SELECT 1 FROM public.nomina_liquidacion_trabajador t
                  JOIN public.nomina_liquidacion_periodo lp
                    ON lp.id_liquidacion_periodo = t.id_liquidacion_periodo
                   AND lp.periodo = x.periodo
                 CROSS JOIN LATERAL public.pago_grupo(t.id_liquidacion_trabajador) g
                 WHERE x.grupo IS NOT NULL AND t.id_persona = x.id_persona
                   AND (t.fecha_pago IS NOT NULL
                        OR t.estado_revision IN ('pago_registrado', 'documento_enviado'))
                   AND NOT t.id_liquidacion_trabajador = ANY (x.id_pagadas)
                   AND g.id_empresa = x.id_empresa AND g.periodo = x.periodo
                   AND g.grupo = x.grupo AND g.id_contrato IS NOT DISTINCT FROM x.id_contrato));
    IF v_cuantos > 0 THEN
        RAISE EXCEPTION 'Pagos de este archivo ya registrados como pagados: %. Revíselos antes de continuar.', v_cuantos;
    END IF;
    SELECT COUNT(*) INTO v_cuantos
      FROM public.pago_archivo_detalle x
      JOIN public.nomina_liquidacion_trabajador t
        ON t.id_liquidacion_trabajador = x.id_liquidacion_trabajador
     WHERE x.id_archivo = p_id AND NOT x.id_detalle = ANY (v_rechazados)
       AND t.estado_revision IS DISTINCT FROM 'autorizada';
    IF v_cuantos > 0 THEN
        RAISE EXCEPTION 'Pagos de este archivo cuya liquidación ya no está autorizada: %.', v_cuantos;
    END IF;

    UPDATE public.pago_archivo_detalle x
       SET resultado = 'rechazado', motivo_rechazo = BTRIM(e.v ->> 'motivo')
      FROM JSONB_ARRAY_ELEMENTS(p_rechazados) AS e(v)
     WHERE x.id_archivo = p_id AND x.id_detalle = (e.v ->> 'id_detalle')::BIGINT;
    UPDATE public.pago_archivo_detalle x
       SET resultado = 'pagado'
     WHERE x.id_archivo = p_id AND x.resultado = 'pendiente';
    -- Primero se cierra el archivo: así la protección deja registrar los pagos.
    UPDATE public.pago_archivo a
       SET estado = 'conciliado', conciliado_en = NOW(), conciliado_por = auth.uid(),
           conciliado_por_nombre = public.erp_usuario_sesion_label()
     WHERE a.id_archivo = p_id;

    FOR d IN
        SELECT x.origen, x.id_liquidacion_trabajador, x.id_finiquito, x.id_cubiertas
          FROM public.pago_archivo_detalle x
         WHERE x.id_archivo = p_id AND x.resultado = 'pagado'
         ORDER BY x.id_contrato, x.id_liquidacion_trabajador, x.id_finiquito
    LOOP
        IF d.origen = 'finiquito' THEN
            PERFORM public.finiquito_pagar(d.id_finiquito, v.fecha_pago, 'transferencia');
        ELSE
            -- La versión original saldada por este pago se marca si está autorizada.
            FOR v_liq IN
                SELECT t.id_liquidacion_trabajador FROM public.nomina_liquidacion_trabajador t
                 WHERE t.id_liquidacion_trabajador = d.id_liquidacion_trabajador
                    OR (t.id_liquidacion_trabajador = ANY (d.id_cubiertas)
                        AND t.estado_revision = 'autorizada' AND t.fecha_pago IS NULL)
            LOOP
                PERFORM public.actualizar_estado_revision_liquidacion_trabajador(
                    v_liq, 'pago_registrado', 'registrar_pago', 'transferencia', v.fecha_pago);
            END LOOP;
        END IF;
    END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.pago_archivo_anular(p_id BIGINT)
RETURNS VOID
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v public.pago_archivo%ROWTYPE;
BEGIN
    v := public.pago_archivo_bloquear(p_id);
    IF v.estado <> 'generado' THEN
        RAISE EXCEPTION 'Solo se puede anular un archivo sin resultado.';
    END IF;
    UPDATE public.pago_archivo_detalle d SET resultado = 'anulado' WHERE d.id_archivo = p_id;
    UPDATE public.pago_archivo a
       SET estado = 'anulado', anulado_en = NOW(), anulado_por = auth.uid(),
           anulado_por_nombre = public.erp_usuario_sesion_label()
     WHERE a.id_archivo = p_id;
END;
$$;

-- -----------------------------------------------------------------------------
-- 6. Quién puede ejecutar qué
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    f RECORD;
    c_rpc CONSTANT TEXT[] := ARRAY[
        'pago_pendientes', 'pago_cuenta_guardar', 'pago_cuenta_quitar', 'pago_archivo_crear',
        'pago_archivo_contenido', 'pago_archivo_resultado', 'pago_archivo_anular'];
    c_internas CONSTANT TEXT[] := ARRAY[
        'pago_exigir_edicion', 'pago_exigir_finiquitos', 'pago_tipo_grupo', 'pago_grupo',
        'pago_pendientes_base', 'pago_en_archivo', 'pago_grupo_en_archivo', 'pago_proteger', 'pago_archivo_bloquear'];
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
-- 7. Smoke
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_tabla TEXT;
    v_funcion RECORD;
BEGIN
    FOREACH v_tabla IN ARRAY ARRAY['pago_cuenta_empresa', 'pago_archivo', 'pago_archivo_detalle'] LOOP
        IF NOT (SELECT relrowsecurity AND relforcerowsecurity FROM pg_class
                 WHERE oid = ('public.' || v_tabla)::REGCLASS) THEN
            RAISE EXCEPTION 'PAG-01 smoke: % sin RLS', v_tabla;
        END IF;
        IF has_table_privilege('authenticated', 'public.' || v_tabla,
                               'INSERT, UPDATE, DELETE, TRUNCATE') THEN
            RAISE EXCEPTION 'PAG-01 smoke: la app puede escribir %', v_tabla;
        END IF;
        IF has_any_column_privilege('anon', 'public.' || v_tabla, 'SELECT') THEN
            RAISE EXCEPTION 'PAG-01 smoke: anon puede leer %', v_tabla;
        END IF;
    END LOOP;
    IF has_column_privilege('authenticated', 'public.pago_cuenta_empresa', 'numero', 'SELECT')
       OR has_column_privilege('authenticated', 'public.pago_archivo_detalle', 'numero_cuenta', 'SELECT')
       OR has_column_privilege('authenticated', 'public.pago_archivo_detalle', 'rut', 'SELECT')
       OR has_column_privilege('authenticated', 'public.pago_archivo_detalle', 'email', 'SELECT') THEN
        RAISE EXCEPTION 'PAG-01 smoke: la app puede leer columnas sensibles';
    END IF;

    FOR v_funcion IN
        SELECT p.oid::REGPROCEDURE AS firma, p.proname, p.prosecdef FROM pg_proc p
         WHERE p.pronamespace = 'public'::REGNAMESPACE AND p.proname LIKE 'pago\_%'
    LOOP
        IF has_function_privilege('anon', v_funcion.firma, 'EXECUTE') THEN
            RAISE EXCEPTION 'PAG-01 smoke: anon puede ejecutar %', v_funcion.firma;
        END IF;
        -- pago_proteger es un trigger: SECURITY DEFINER sin EXECUTE desde la app.
        IF v_funcion.proname <> 'pago_proteger'
           AND has_function_privilege('authenticated', v_funcion.firma, 'EXECUTE')
               IS DISTINCT FROM v_funcion.prosecdef THEN
            RAISE EXCEPTION 'PAG-01 smoke: permisos incorrectos en %', v_funcion.firma;
        END IF;
    END LOOP;

    -- Compila y corre la consulta de pendientes sin datos.
    PERFORM 1 FROM public.pago_pendientes_base(-1, TRUE);
END;
$$;

COMMIT;
