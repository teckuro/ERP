-- =============================================================================
-- CON-01 — Contratos de trabajo en papel, desde plantillas de la empresa
-- Fecha: 2027-01-06
--
-- Cambio:
--   - contrato_plantilla: cláusulas de cada tipo de contrato. Sin fila, rige el texto base de
--     contrato_plantilla_base(). Cambiar un texto borra la revisión del abogado.
--   - contrato_ajuste: si la empresa exige la revisión para emitir. Parte apagado.
--   - contrato_documento: copia fija y numerada de lo que se emitió. Por firmar, firmado (tiene su
--     copia en documento_trabajador) o anulado. Uno vigente por contrato. Guarda además cuándo se
--     registró en la Dirección del Trabajo.
--   - La app solo lee; toda escritura pasa por RPC y deja historial.
--
-- El documento lo arma siempre la base: la vista previa y la emisión usan la misma función, con los
-- datos de la ficha y no con los que mande la app.
--
-- Código del Trabajo: art. 9 (plazo y dos ejemplares), art. 10 (contenido), arts. 22 y 28 (jornada),
-- art. 34 (colación), arts. 46 a 50 (gratificación), art. 159 N° 4 (plazo fijo).
--
-- Depende de DOC-01 (documento_trabajador) e HIST-01 (historial_cambio_registrar).
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '10s';
SET LOCAL search_path = public;
SELECT pg_advisory_xact_lock(hashtext('CON-01'));

DO $$
BEGIN
    IF TO_REGCLASS('public.documento_trabajador') IS NULL
       OR TO_REGPROCEDURE('public.historial_cambio_registrar()') IS NULL THEN
        RAISE EXCEPTION 'CON-01 necesita DOC-01 e HIST-01.';
    END IF;
END;
$$;

-- -----------------------------------------------------------------------------
-- 1. Tablas
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.contrato_plantilla (
    id_empresa   INTEGER NOT NULL REFERENCES public.empresa (id_empresa),
    tipo         TEXT NOT NULL CHECK (tipo IN ('INDEFINIDO', 'PLAZO_FIJO', 'OBRA_SERVICIO')),
    clausulas    JSONB NOT NULL CHECK (JSONB_TYPEOF(clausulas) = 'array'),
    version      INTEGER NOT NULL CHECK (version > 0),
    revisada_el  DATE,
    revisada_por TEXT CHECK (CHAR_LENGTH(revisada_por) BETWEEN 1 AND 120),
    PRIMARY KEY (id_empresa, tipo),
    CONSTRAINT chk_contrato_plantilla_revision
        CHECK ((revisada_el IS NULL) = (revisada_por IS NULL))
);

CREATE TABLE IF NOT EXISTS public.contrato_ajuste (
    id_empresa      INTEGER PRIMARY KEY REFERENCES public.empresa (id_empresa),
    exigir_revision BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS public.contrato_documento (
    id_contrato_documento BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_empresa         INTEGER NOT NULL REFERENCES public.empresa (id_empresa),
    numero             INTEGER NOT NULL CHECK (numero > 0),
    id_contrato        INTEGER NOT NULL REFERENCES public.contrato (id_contrato),
    id_persona         INTEGER NOT NULL REFERENCES public.persona (id_persona),
    tipo               TEXT NOT NULL CHECK (tipo IN ('INDEFINIDO', 'PLAZO_FIJO', 'OBRA_SERVICIO')),
    contenido          JSONB NOT NULL CHECK (JSONB_TYPEOF(contenido) = 'object'),
    datos              JSONB NOT NULL CHECK (JSONB_TYPEOF(datos) = 'object'),
    emitido_el         DATE NOT NULL,
    -- La que lleva el texto. Puede ser posterior a la emisión: se prepara antes de firmar.
    fecha              DATE NOT NULL,
    firmar_hasta       DATE NOT NULL,
    -- Si se elimina la copia firmada, el contrato vuelve a quedar por firmar.
    id_documento_firmado BIGINT CONSTRAINT uq_contrato_documento_firmado UNIQUE
                       REFERENCES public.documento_trabajador (id_documento) ON DELETE SET NULL,
    -- Primera vez que tuvo copia firmada. No se borra con ella: anularlo después pide un motivo.
    firmado_el         DATE,
    -- Art. 9 bis: cuándo se marcó como registrado en la Dirección del Trabajo.
    registrado_el      DATE,
    registrado_por_nombre TEXT,
    anulado_en         TIMESTAMPTZ,
    anulado_por_nombre TEXT,
    anulado_motivo     TEXT CHECK (CHAR_LENGTH(anulado_motivo) BETWEEN 1 AND 300),
    creado_en          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    creado_por         UUID,
    creado_por_nombre  TEXT,
    CONSTRAINT uq_contrato_documento_numero UNIQUE (id_empresa, numero)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_contrato_documento_vigente
    ON public.contrato_documento (id_contrato) WHERE anulado_en IS NULL;
CREATE INDEX IF NOT EXISTS idx_contrato_documento_persona
    ON public.contrato_documento (id_persona);

DO $$
DECLARE
    v_tabla TEXT;
BEGIN
    FOREACH v_tabla IN ARRAY ARRAY['contrato_plantilla', 'contrato_ajuste', 'contrato_documento'] LOOP
        EXECUTE FORMAT('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', v_tabla);
        EXECUTE FORMAT('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', v_tabla);
        EXECUTE FORMAT('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon, authenticated', v_tabla);
        EXECUTE FORMAT('GRANT ALL ON TABLE public.%I TO service_role', v_tabla);
    END LOOP;
END;
$$;

-- Las plantillas y el ajuste se leen por RPC: sin permiso ni política para la app.
GRANT SELECT ON TABLE public.contrato_documento TO authenticated;
REVOKE ALL ON SEQUENCE public.contrato_documento_id_contrato_documento_seq
    FROM PUBLIC, anon, authenticated;

DROP POLICY IF EXISTS contrato_documento_select_empresa ON public.contrato_documento;
CREATE POLICY contrato_documento_select_empresa ON public.contrato_documento
    FOR SELECT TO authenticated
    USING (id_empresa = (SELECT public.current_user_empresa_id()));
DROP POLICY IF EXISTS sec12_ver_modulo ON public.contrato_documento;
CREATE POLICY sec12_ver_modulo ON public.contrato_documento
    AS RESTRICTIVE FOR SELECT TO authenticated
    USING ((SELECT public.sec_puede_ver('empleados')));

DROP TRIGGER IF EXISTS trg_historial_cambio ON public.contrato_plantilla;
CREATE TRIGGER trg_historial_cambio AFTER INSERT OR UPDATE OR DELETE ON public.contrato_plantilla
    FOR EACH ROW EXECUTE FUNCTION public.historial_cambio_registrar('Administrador', 'tipo', 'tipo');
DROP TRIGGER IF EXISTS trg_historial_cambio ON public.contrato_ajuste;
CREATE TRIGGER trg_historial_cambio AFTER INSERT OR UPDATE OR DELETE ON public.contrato_ajuste
    FOR EACH ROW EXECUTE FUNCTION public.historial_cambio_registrar('Administrador', 'id_empresa');

-- -----------------------------------------------------------------------------
-- 2. Textos
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.contrato_fecha_larga(p_fecha DATE)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
    SELECT EXTRACT(DAY FROM p_fecha)::INTEGER || ' de '
        || (ARRAY['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto',
                  'septiembre', 'octubre', 'noviembre', 'diciembre'])[EXTRACT(MONTH FROM p_fecha)::INTEGER]
        || ' de ' || EXTRACT(YEAR FROM p_fecha)::INTEGER;
$$;

-- «novecientos mil pesos». De 1 a 999.999.999; fuera de eso, NULL.
CREATE OR REPLACE FUNCTION public.contrato_pesos_en_palabras(p_monto BIGINT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
    c_hasta29 CONSTANT TEXT[] := ARRAY['un', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho',
        'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete',
        'dieciocho', 'diecinueve', 'veinte', 'veintiún', 'veintidós', 'veintitrés', 'veinticuatro',
        'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve'];
    c_decenas CONSTANT TEXT[] := ARRAY['', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta',
        'setenta', 'ochenta', 'noventa'];
    c_centenas CONSTANT TEXT[] := ARRAY['ciento', 'doscientos', 'trescientos', 'cuatrocientos',
        'quinientos', 'seiscientos', 'setecientos', 'ochocientos', 'novecientos'];
    v_partes TEXT[] := '{}';
    v_grupo INTEGER;
    v_resto INTEGER;
    v_texto TEXT;
    i INTEGER;
BEGIN
    IF p_monto IS NULL OR p_monto NOT BETWEEN 1 AND 999999999 THEN
        RETURN NULL;
    END IF;
    -- Millones, miles y unidades.
    FOR i IN 1..3 LOOP
        v_grupo := (p_monto / (ARRAY[1000000, 1000, 1])[i] % 1000)::INTEGER;
        CONTINUE WHEN v_grupo = 0;
        v_resto := v_grupo % 100;
        v_texto := CONCAT_WS(' ',
            CASE WHEN v_grupo = 100 THEN 'cien'
                 WHEN v_grupo > 100 THEN c_centenas[v_grupo / 100] END,
            CASE WHEN v_resto = 0 THEN NULL
                 WHEN v_resto < 30 THEN c_hasta29[v_resto]
                 ELSE c_decenas[v_resto / 10]
                      || CASE WHEN v_resto % 10 > 0 THEN ' y ' || c_hasta29[v_resto % 10] ELSE '' END
            END);
        v_partes := v_partes || CASE i
            WHEN 1 THEN v_texto || CASE WHEN v_grupo = 1 THEN ' millón' ELSE ' millones' END
            WHEN 2 THEN CASE WHEN v_grupo = 1 THEN 'mil' ELSE v_texto || ' mil' END
            ELSE v_texto END;
    END LOOP;
    RETURN ARRAY_TO_STRING(v_partes, ' ')
        || CASE WHEN p_monto % 1000000 = 0 THEN ' de pesos'
                WHEN p_monto = 1 THEN ' peso' ELSE ' pesos' END;
END;
$$;

-- «de lunes a viernes», «los días lunes, miércoles y viernes». Días ordenados, 1 = lunes.
CREATE OR REPLACE FUNCTION public.contrato_dias_en_palabras(p_dias INTEGER[])
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
    c_dias CONSTANT TEXT[] := ARRAY['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado',
                                    'domingo'];
    v_n INTEGER := CARDINALITY(p_dias);
    v_nombres TEXT[];
BEGIN
    SELECT ARRAY_AGG(c_dias[d] ORDER BY d) INTO v_nombres FROM UNNEST(p_dias) AS d;
    IF v_n = 1 THEN
        RETURN 'el día ' || v_nombres[1];
    ELSIF v_n > 2 AND p_dias[v_n] - p_dias[1] = v_n - 1 THEN
        RETURN 'de ' || v_nombres[1] || ' a ' || v_nombres[v_n];
    END IF;
    RETURN 'los días ' || ARRAY_TO_STRING(v_nombres[1:v_n - 1], ', ') || ' y ' || v_nombres[v_n];
END;
$$;

-- «25.050.010-6». NULL si falta el número.
CREATE OR REPLACE FUNCTION public.contrato_rut(p_rut TEXT, p_dv TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
    SELECT CASE WHEN BTRIM(p_rut) ~ '^[0-9]{1,9}$'
                THEN REPLACE(TO_CHAR(BTRIM(p_rut)::INTEGER, 'FM999,999,999'), ',', '.')
                ELSE NULLIF(BTRIM(p_rut), '') END
           || COALESCE('-' || NULLIF(UPPER(BTRIM(p_dv)), ''), '');
$$;

-- Minutos de «HH:MM», o NULL.
CREATE OR REPLACE FUNCTION public.contrato_minutos(p_hora TEXT)
RETURNS INTEGER
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
    SELECT CASE WHEN p_hora ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
                THEN LEFT(p_hora, 2)::INTEGER * 60 + RIGHT(p_hora, 2)::INTEGER END;
$$;

-- El texto partido en trozos: {"t": texto} o {"m": marca, "t": valor o null, "campo": …}.
CREATE OR REPLACE FUNCTION public.contrato_partes(p_texto TEXT, p_valores JSONB)
RETURNS JSONB
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
    v_partes JSONB := '[]';
    v_trozo TEXT;
    v_marca TEXT;
BEGIN
    -- Los corchetes que no son una marca conocida quedan como texto.
    FOR v_trozo IN
        SELECT m[1] FROM REGEXP_MATCHES(p_texto, '(\[[^][]+\]|[^[]+|\[)', 'g') AS m
    LOOP
        v_marca := SUBSTRING(v_trozo FROM '^\[(.+)\]$');
        IF v_marca IS NOT NULL AND p_valores ? v_marca THEN
            v_partes := v_partes || JSONB_BUILD_ARRAY(
                JSONB_BUILD_OBJECT('m', v_marca) || (p_valores -> v_marca));
        ELSE
            v_partes := v_partes || JSONB_BUILD_ARRAY(JSONB_BUILD_OBJECT('t', v_trozo));
        END IF;
    END LOOP;
    RETURN v_partes;
END;
$$;

-- Una cosa queda dentro de la frase; varias, como en un contrato: a), b), c), una por línea.
CREATE OR REPLACE FUNCTION public.contrato_lista(p_cosas TEXT[])
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
    SELECT CASE WHEN CARDINALITY(p_cosas) > 1 THEN E'\n' ELSE '' END
        || STRING_AGG(CASE WHEN CARDINALITY(p_cosas) = 1 THEN ''
                           WHEN k.orden <= 26 THEN CHR(96 + k.orden::INTEGER) || ') ' ELSE '- ' END || k.cosa,
                      E';\n' ORDER BY k.orden)
      FROM UNNEST(p_cosas) WITH ORDINALITY AS k (cosa, orden);
$$;

-- Lo escrito en varias líneas sale como lista. Si ya trae letras, números o guiones, se respetan.
CREATE OR REPLACE FUNCTION public.contrato_lista_escrita(p_texto TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
    SELECT CASE WHEN COUNT(*) < 2 THEN p_texto
                WHEN BOOL_OR(l.linea ~* '^([a-zñ]\)|[0-9]{1,2}[.)]|[-•–])')
                THEN E'\n' || STRING_AGG(l.linea, E'\n' ORDER BY l.orden)
                ELSE public.contrato_lista(ARRAY_AGG(RTRIM(l.linea, '.;, ') ORDER BY l.orden)) END
      FROM (SELECT BTRIM(k.linea, E' \t\r') AS linea, k.orden
              FROM REGEXP_SPLIT_TO_TABLE(p_texto, E'\n') WITH ORDINALITY AS k (linea, orden)) AS l
     WHERE l.linea <> '';
$$;

-- Texto de partida. Lo tiene que revisar un abogado laboral antes de usarlo con trabajadores reales.
-- «cuando»: siempre, opcional (se elige en cada contrato), variable (solo con sueldo variable)
-- o dato (solo si existe el dato que pide: haberes, beneficios, procedencia, zona, documentos).
CREATE OR REPLACE FUNCTION public.contrato_plantilla_base(p_tipo TEXT)
RETURNS JSONB
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
    SELECT JSONB_AGG(JSONB_BUILD_OBJECT(
               'clave', c.clave, 'titulo', c.titulo, 'texto', c.texto, 'cuando', c.cuando)
               ORDER BY c.orden)
      FROM (VALUES
        (1, 'funciones', 'Funciones', 'siempre',
         'La persona trabajadora se obliga a prestar servicios como [Cargo], con las siguientes funciones: [Funciones].'),
        (2, 'lugar', 'Lugar de trabajo', 'siempre',
         E'Los servicios se prestarán en [Lugar de trabajo].\nEl empleador podrá cambiar el lugar dentro de la misma ciudad y para labores similares, sin menoscabo para la persona trabajadora, según el artículo 12 del Código del Trabajo.'),
        (3, 'zona', 'Zona de trabajo', 'dato',
         'Como los servicios exigen desplazarse, el lugar de trabajo comprende también la siguiente zona: [Zona de trabajo].'),
        (4, 'jornada', 'Jornada', 'siempre',
         'La persona trabajadora cumplirá [Jornada].'),
        (5, 'horas-extra', 'Horas extraordinarias', 'siempre',
         E'Las horas extraordinarias solo se pactarán para atender necesidades o situaciones temporales de la empresa. El pacto constará por escrito y no durará más de tres meses, aunque las partes podrán renovarlo.\nSe pagarán con un recargo del 50 % sobre el sueldo convenido, junto con las remuneraciones del mismo período, según el artículo 32 del Código del Trabajo.'),
        (6, 'sueldo', 'Remuneración', 'siempre',
         E'El empleador pagará un sueldo base mensual de [Sueldo base] ([Sueldo en palabras]).\nLa remuneración se pagará por meses vencidos, [Día de pago], [Forma de pago].\nEl empleador descontará los impuestos, las cotizaciones de seguridad social y las demás sumas que ordena el artículo 58 del Código del Trabajo. Con cada pago entregará un comprobante con el monto pagado, la forma en que se determinó y los descuentos.'),
        (7, 'haberes', 'Otros haberes', 'dato',
         'Además del sueldo base, el empleador pagará cada mes los siguientes haberes: [Haberes fijos].'),
        (8, 'variable', 'Remuneración variable', 'variable',
         'Además del sueldo base, el empleador pagará [Remuneración variable]. Se pagará junto con el sueldo del mes en que se devengue.'),
        (9, 'beneficios', 'Beneficios', 'dato',
         'Además, el empleador entregará los siguientes beneficios: [Beneficios].'),
        (10, 'gratificacion', 'Gratificación', 'siempre',
         'El empleador pagará por concepto de gratificación legal [Gratificación].'),
        (11, 'obligaciones', 'Obligaciones de la persona trabajadora', 'siempre',
         E'La persona trabajadora se obliga a:\na) realizar su trabajo con cuidado y seguir las instrucciones de su jefatura;\nb) cumplir su horario, cuando lo tenga, y registrar su asistencia en el sistema de la empresa;\nc) avisar y justificar sus inasistencias y atrasos;\nd) usar los elementos de protección y cumplir las normas de higiene y seguridad;\ne) tratar con respeto a sus compañeros, jefaturas y clientes;\nf) informar los cambios de su domicilio, correo y demás datos de este contrato.'),
        (12, 'prohibiciones', 'Prohibiciones', 'siempre',
         E'Se prohíbe a la persona trabajadora:\na) ejecutar, por su cuenta o para otros, negociaciones dentro del giro del negocio del empleador;\nb) trabajar bajo los efectos del alcohol o de drogas, o llevarlos al lugar de trabajo;\nc) usar los bienes, sistemas o información de la empresa para fines ajenos al trabajo;\nd) dejar el lugar de trabajo durante la jornada sin permiso ni causa justificada;\ne) incurrir en conductas de acoso sexual, de acoso laboral o de violencia en el trabajo.'),
        (13, 'confidencialidad', 'Confidencialidad', 'opcional',
         'La persona trabajadora mantendrá en reserva la información de clientes, precios y procesos que conozca por su trabajo, durante el contrato y después de su término.'),
        (14, 'equipos', 'Cuidado de equipos', 'opcional',
         'La persona trabajadora cuidará los equipos que reciba para su trabajo y los devolverá al término del contrato. La entrega constará por escrito.'),
        (15, 'datos', 'Datos personales', 'siempre',
         'El empleador usará los datos personales de la persona trabajadora para cumplir este contrato y las obligaciones que le impone la ley, y los mantendrá en reserva, según el artículo 154 ter del Código del Trabajo. La persona trabajadora podrá pedir acceso a sus datos y su rectificación.'),
        (16, 'documentos', 'Documentos entregados', 'dato',
         'La persona trabajadora declara recibir, al firmar este contrato, [Documentos entregados].'),
        (17, 'duracion', 'Duración', 'siempre',
         CASE p_tipo
             WHEN 'PLAZO_FIJO' THEN 'El presente contrato durará hasta el [Fecha de término].'
             WHEN 'OBRA_SERVICIO' THEN 'El presente contrato durará lo que dure la siguiente obra o faena: [Obra o faena].'
             ELSE 'El presente contrato es de duración indefinida.' END
         || ' Podrá terminar por las causales que establece la ley.'),
        (18, 'ingreso', 'Fecha de ingreso', 'siempre',
         'Se deja constancia de que la persona trabajadora ingresó a prestar servicios el [Fecha de ingreso].'),
        (19, 'procedencia', 'Lugar de procedencia', 'dato',
         'Se deja constancia de que la persona trabajadora cambió de domicilio para este trabajo y de que procede de [Lugar de procedencia].'),
        (20, 'ejemplares', 'Ejemplares y registro', 'siempre',
         'El contrato se firma en dos ejemplares y la persona trabajadora declara recibir el suyo en este acto. El empleador lo registrará en el sitio de la Dirección del Trabajo dentro del plazo legal.')
      ) AS c (orden, clave, titulo, cuando, texto);
$$;

-- Marcas de cada tipo y si la ley pide ese dato (art. 10, 154 bis y 156): esas no se pueden quitar.
-- «cuando»: en qué cláusulas tiene que ir.
CREATE OR REPLACE FUNCTION public.contrato_marcas(p_tipo TEXT)
RETURNS TABLE (marca TEXT, obligatoria BOOLEAN, cuando TEXT)
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
    SELECT m.marca, m.obligatoria, m.cuando
      FROM (VALUES
        ('Cargo', TRUE, 'siempre', NULL), ('Funciones', TRUE, 'siempre', NULL),
        ('Lugar de trabajo', TRUE, 'siempre', NULL), ('Zona de trabajo', TRUE, 'dato', NULL),
        ('Jornada', TRUE, 'siempre', NULL), ('Sueldo base', TRUE, 'siempre', NULL),
        ('Sueldo en palabras', FALSE, 'siempre', NULL), ('Haberes fijos', TRUE, 'dato', NULL),
        ('Día de pago', TRUE, 'siempre', NULL), ('Forma de pago', TRUE, 'siempre', NULL),
        ('Gratificación', TRUE, 'siempre', NULL), ('Remuneración variable', TRUE, 'variable', NULL),
        ('Beneficios', TRUE, 'dato', NULL), ('Fecha de término', TRUE, 'siempre', 'PLAZO_FIJO'),
        ('Obra o faena', TRUE, 'siempre', 'OBRA_SERVICIO'), ('Fecha de ingreso', TRUE, 'siempre', NULL),
        ('Lugar de procedencia', TRUE, 'dato', NULL), ('Documentos entregados', TRUE, 'dato', NULL),
        ('Nombre', FALSE, 'siempre', NULL), ('Empresa', FALSE, 'siempre', NULL)
      ) AS m (marca, obligatoria, cuando, solo)
     WHERE m.solo IS NULL OR m.solo = p_tipo;
$$;

-- -----------------------------------------------------------------------------
-- 3. Armar el contrato (interna: la vista previa y la emisión)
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
     WHERE k.id_contrato = c.id_contrato AND k.vigencia_inicio <= GREATEST(v_hoy, c.fecha_inicio)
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
            NULLIF(BTRIM(e.comuna, c_blancos), ''), NULLIF(BTRIM(e.ciudad, c_blancos), ''));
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
    v_desde := GREATEST(v_hoy, c.fecha_inicio);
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
        'documento', v_documento);
END;
$$;

CREATE OR REPLACE FUNCTION public.contrato_documento_exigir_edicion()
RETURNS INTEGER
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
    v_empresa INTEGER := public.current_user_empresa_id();
BEGIN
    IF v_empresa IS NULL OR public.sec_permiso_modulo_escritura_ok('empleados') IS NOT TRUE THEN
        RAISE EXCEPTION 'Su perfil no puede crear contratos.' USING ERRCODE = '42501';
    END IF;
    RETURN v_empresa;
END;
$$;

-- -----------------------------------------------------------------------------
-- 4. RPC de los contratos
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.contrato_documento_vista(p_id_contrato INTEGER, p_datos JSONB)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_empresa INTEGER := public.contrato_documento_exigir_edicion();
    v_datos JSONB := p_datos;
    v_ultimo JSONB;
    v_mismo JSONB;
    v_numero INTEGER;
    v JSONB;
BEGIN
    -- Sin datos: los del último contrato anulado, para no escribirlos de nuevo.
    IF v_datos IS NULL THEN
        SELECT d.datos INTO v_datos FROM public.contrato_documento d
         WHERE d.id_contrato = p_id_contrato AND d.id_empresa = v_empresa
         ORDER BY d.id_contrato_documento DESC LIMIT 1;
    END IF;
    IF v_datos IS NOT NULL THEN
        RETURN public.contrato_documento_armar(v_empresa, p_id_contrato, v_datos);
    END IF;

    -- El primero de esta persona: el pago, como en el último de la empresa; las funciones y el
    -- horario, como en el último del mismo cargo. Lo propio de cada persona no se copia.
    SELECT d.datos INTO v_ultimo FROM public.contrato_documento d
     WHERE d.id_empresa = v_empresa AND d.anulado_en IS NULL
     ORDER BY d.id_contrato_documento DESC LIMIT 1;
    SELECT d.datos, d.numero INTO v_mismo, v_numero
      FROM public.contrato_documento d
      JOIN public.contrato otro ON otro.id_contrato = d.id_contrato
      JOIN public.contrato este ON este.id_contrato = p_id_contrato AND este.id_empresa = v_empresa
     WHERE d.id_empresa = v_empresa AND d.anulado_en IS NULL
       AND LOWER(BTRIM(otro.cargo)) = LOWER(BTRIM(este.cargo)) AND BTRIM(este.cargo) <> ''
     ORDER BY d.id_contrato_documento DESC LIMIT 1;
    v_datos := COALESCE((SELECT JSONB_OBJECT_AGG(k.key, k.value) FROM JSONB_EACH(v_ultimo) AS k
                          WHERE k.key IN ('diaPago', 'formaPago', 'documentos')), '{}')
        || COALESCE((SELECT JSONB_OBJECT_AGG(k.key, k.value) FROM JSONB_EACH(v_mismo) AS k
                      WHERE k.key IN ('funciones', 'variable', 'turnos', 'horarios', 'colacion', 'opcionales')), '{}');
    v := public.contrato_documento_armar(v_empresa, p_id_contrato, v_datos);
    -- Otra jornada en la ficha: se propone el horario de siempre.
    IF v_numero IS NOT NULL AND v -> 'faltan' @> '[{"campo": "horario"}]' THEN
        v := public.contrato_documento_armar(v_empresa, p_id_contrato,
                                             v_datos - ARRAY['turnos', 'horarios', 'colacion']);
    END IF;
    RETURN v || JSONB_BUILD_OBJECT('copiadoDe', v_numero);
END;
$$;

CREATE OR REPLACE FUNCTION public.contrato_documento_emitir(p_id_contrato INTEGER, p_datos JSONB)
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
    PERFORM pg_advisory_xact_lock(hashtext('contrato_documento'), v_empresa);
    IF EXISTS (SELECT 1 FROM public.contrato_documento d
                WHERE d.id_contrato = p_id_contrato AND d.id_empresa = v_empresa
                  AND d.anulado_en IS NULL) THEN
        RAISE EXCEPTION 'Esta persona ya tiene un contrato emitido. Anúlelo para crear otro.';
    END IF;
    v := public.contrato_documento_armar(v_empresa, p_id_contrato, p_datos);
    IF JSONB_ARRAY_LENGTH(v -> 'faltan') > 0 THEN
        RAISE EXCEPTION '%.', v #>> '{faltan,0,texto}';
    END IF;

    SELECT COALESCE(MAX(d.numero), 0) + 1 INTO v_numero
      FROM public.contrato_documento d WHERE d.id_empresa = v_empresa;
    INSERT INTO public.contrato_documento (
        id_empresa, numero, id_contrato, id_persona, tipo, contenido, datos, emitido_el, fecha, firmar_hasta,
        creado_por, creado_por_nombre
    ) VALUES (
        v_empresa, v_numero, p_id_contrato, (v ->> 'idPersona')::INTEGER, v ->> 'tipo',
        v -> 'documento', v -> 'datos', (NOW() AT TIME ZONE 'America/Santiago')::DATE,
        (v #>> '{datos,fecha}')::DATE,
        (v ->> 'firmarHasta')::DATE, auth.uid(), public.erp_usuario_sesion_label()
    ) RETURNING id_contrato_documento INTO v_id;
    PERFORM public.contrato_documento_anotar(v_id, 'Contrato emitido', 'INSERT');
    RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.contrato_documento_firmar(p_id BIGINT, p_id_documento BIGINT)
RETURNS VOID
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_empresa INTEGER := public.contrato_documento_exigir_edicion();
    d public.contrato_documento%ROWTYPE;
BEGIN
    SELECT * INTO d FROM public.contrato_documento x
     WHERE x.id_contrato_documento = p_id AND x.id_empresa = v_empresa FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Contrato no encontrado.';
    END IF;
    IF d.anulado_en IS NOT NULL THEN
        RAISE EXCEPTION 'El contrato está anulado.';
    END IF;
    IF d.id_documento_firmado IS NOT NULL THEN
        RAISE EXCEPTION 'El contrato ya tiene su copia firmada.';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.documento_trabajador t
                    WHERE t.id_documento = p_id_documento AND t.id_empresa = v_empresa
                      AND t.id_persona = d.id_persona AND t.tipo = 'contrato') THEN
        RAISE EXCEPTION 'No se encontró la copia firmada. Súbala de nuevo.';
    END IF;
    UPDATE public.contrato_documento
       SET id_documento_firmado = p_id_documento,
           firmado_el = COALESCE(d.firmado_el, (NOW() AT TIME ZONE 'America/Santiago')::DATE)
     WHERE id_contrato_documento = p_id;
    PERFORM public.contrato_documento_anotar(p_id, 'Contrato firmado', 'UPDATE');
END;
$$;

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

-- Art. 9 bis: el registro se hace en el sitio de la Dirección del Trabajo; aquí queda la constancia.
CREATE OR REPLACE FUNCTION public.contrato_documento_registrar(p_id BIGINT, p_registrado BOOLEAN)
RETURNS VOID
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_empresa INTEGER := public.contrato_documento_exigir_edicion();
    d public.contrato_documento%ROWTYPE;
BEGIN
    SELECT * INTO d FROM public.contrato_documento x
     WHERE x.id_contrato_documento = p_id AND x.id_empresa = v_empresa FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Contrato no encontrado.';
    END IF;
    IF d.anulado_en IS NOT NULL THEN
        RAISE EXCEPTION 'El contrato está anulado.';
    END IF;
    IF p_registrado IS NULL OR p_registrado = (d.registrado_el IS NOT NULL) THEN
        RETURN;
    END IF;
    IF p_registrado AND d.id_documento_firmado IS NULL THEN
        RAISE EXCEPTION 'Guarde primero la copia firmada.';
    END IF;
    UPDATE public.contrato_documento
       SET registrado_el = CASE WHEN p_registrado THEN (NOW() AT TIME ZONE 'America/Santiago')::DATE END,
           registrado_por_nombre = CASE WHEN p_registrado THEN public.erp_usuario_sesion_label() END
     WHERE id_contrato_documento = p_id;
    PERFORM public.contrato_documento_anotar(p_id,
        CASE WHEN p_registrado THEN 'Contrato registrado en la DT' ELSE 'Registro en la DT desmarcado' END, 'UPDATE');
END;
$$;

CREATE OR REPLACE FUNCTION public.contrato_documento_anotar(p_id BIGINT, p_evento TEXT, p_operacion TEXT)
RETURNS VOID
LANGUAGE sql
VOLATILE
SET search_path = ''
AS $$
    INSERT INTO public.empleado_historial (
        id_persona, id_contrato, seccion, evento, tabla_origen, id_registro, operacion, datos_despues, usuario
    )
    SELECT d.id_persona, d.id_contrato, 'documentos', p_evento, 'contrato_documento', p_id, p_operacion,
           JSONB_STRIP_NULLS(JSONB_BUILD_OBJECT('numero', d.numero, 'motivo', d.anulado_motivo)), public.erp_usuario_sesion_label()
      FROM public.contrato_documento d WHERE d.id_contrato_documento = p_id;
$$;

-- -----------------------------------------------------------------------------
-- 5. RPC de las plantillas: solo el administrador del sistema
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.contrato_plantilla_exigir_admin()
RETURNS INTEGER
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
    v_empresa INTEGER := public.current_user_empresa_id();
BEGIN
    IF v_empresa IS NULL OR public.erp_es_admin_sistema() IS NOT TRUE THEN
        RAISE EXCEPTION 'Solo el administrador del sistema puede ver y cambiar las plantillas.'
            USING ERRCODE = '42501';
    END IF;
    RETURN v_empresa;
END;
$$;

CREATE OR REPLACE FUNCTION public.contrato_plantilla_listar()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_empresa INTEGER := public.contrato_plantilla_exigir_admin();
BEGIN
    RETURN JSONB_BUILD_OBJECT(
        'exigirRevision', COALESCE((SELECT a.exigir_revision FROM public.contrato_ajuste a
                                     WHERE a.id_empresa = v_empresa), FALSE),
        'plantillas', (
            SELECT JSONB_AGG(JSONB_BUILD_OBJECT(
                       'tipo', t.tipo,
                       'version', COALESCE(k.version, 0),
                       'revisadaEl', k.revisada_el,
                       'revisadaPor', k.revisada_por,
                       'clausulas', COALESCE(k.clausulas, public.contrato_plantilla_base(t.tipo)),
                       'marcas', (SELECT JSONB_AGG(m.marca) FROM public.contrato_marcas(t.tipo) m),
                       -- Sin estos la plantilla no se guarda; «cuando»: en qué cláusula van.
                       'exigidas', (SELECT JSONB_AGG(JSONB_BUILD_OBJECT('marca', m.marca, 'cuando', m.cuando))
                                      FROM public.contrato_marcas(t.tipo) m WHERE m.obligatoria))
                       ORDER BY t.orden)
              FROM (VALUES (1, 'INDEFINIDO'), (2, 'PLAZO_FIJO'), (3, 'OBRA_SERVICIO')) AS t (orden, tipo)
              LEFT JOIN public.contrato_plantilla k ON k.id_empresa = v_empresa AND k.tipo = t.tipo));
END;
$$;

-- La versión evita pisar lo que otra persona guardó, o aprobar un texto distinto del que se leyó.
CREATE OR REPLACE FUNCTION public.contrato_plantilla_version(p_empresa INTEGER, p_tipo TEXT, p_version INTEGER)
RETURNS VOID
LANGUAGE plpgsql
VOLATILE
SET search_path = ''
AS $$
BEGIN
    IF p_tipo IS NULL OR p_tipo NOT IN ('INDEFINIDO', 'PLAZO_FIJO', 'OBRA_SERVICIO') THEN
        RAISE EXCEPTION 'Elija la plantilla.';
    END IF;
    PERFORM pg_advisory_xact_lock(hashtext('contrato_plantilla ' || p_tipo), p_empresa);
    IF p_version IS DISTINCT FROM COALESCE((SELECT k.version FROM public.contrato_plantilla k
                                             WHERE k.id_empresa = p_empresa AND k.tipo = p_tipo), 0) THEN
        RAISE EXCEPTION 'Otra persona cambió esta plantilla. Vuelva a abrirla para ver el texto actual.';
    END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.contrato_plantilla_guardar(p_tipo TEXT, p_version INTEGER, p_clausulas JSONB)
RETURNS VOID
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_empresa INTEGER := public.contrato_plantilla_exigir_admin();
    v_limpias JSONB;
    v_mala TEXT;
    v_cuando TEXT;
BEGIN
    PERFORM public.contrato_plantilla_version(v_empresa, p_tipo, p_version);
    IF JSONB_TYPEOF(p_clausulas) IS DISTINCT FROM 'array'
       OR JSONB_ARRAY_LENGTH(p_clausulas) NOT BETWEEN 1 AND 40 THEN
        RAISE EXCEPTION 'La plantilla admite hasta 40 cláusulas.';
    END IF;
    IF EXISTS (SELECT 1 FROM JSONB_ARRAY_ELEMENTS(p_clausulas) AS k
                WHERE JSONB_TYPEOF(k) <> 'object'
                   OR COALESCE(k ->> 'clave', '') !~ '^[a-z0-9-]{1,40}$'
                   OR COALESCE(k ->> 'cuando', '') NOT IN ('siempre', 'opcional', 'variable', 'dato')) THEN
        RAISE EXCEPTION 'Una de las cláusulas no es válida.';
    END IF;
    SELECT JSONB_AGG(JSONB_BUILD_OBJECT(
               'clave', k.c ->> 'clave', 'titulo', BTRIM(COALESCE(k.c ->> 'titulo', ''), E' \t\r\n'),
               'texto', BTRIM(COALESCE(k.c ->> 'texto', ''), E' \t\r\n'), 'cuando', k.c ->> 'cuando')
               ORDER BY k.orden)
      INTO v_limpias FROM JSONB_ARRAY_ELEMENTS(p_clausulas) WITH ORDINALITY AS k (c, orden);
    IF (SELECT COUNT(DISTINCT k ->> 'clave') <> COUNT(*) FROM JSONB_ARRAY_ELEMENTS(v_limpias) AS k) THEN
        RAISE EXCEPTION 'Hay dos cláusulas repetidas.';
    END IF;
    IF EXISTS (SELECT 1 FROM JSONB_ARRAY_ELEMENTS(v_limpias) AS k
                WHERE CHAR_LENGTH(k ->> 'titulo') NOT BETWEEN 1 AND 80
                   OR CHAR_LENGTH(k ->> 'texto') NOT BETWEEN 1 AND 6000) THEN
        RAISE EXCEPTION 'Cada cláusula lleva un título de hasta 80 caracteres y un texto de hasta 6.000.';
    END IF;
    SELECT m[1] INTO v_mala
      FROM JSONB_ARRAY_ELEMENTS(v_limpias) AS k,
           REGEXP_MATCHES(k ->> 'texto', '\[([^][]*)\]', 'g') AS m
     WHERE m[1] NOT IN (SELECT x.marca FROM public.contrato_marcas(p_tipo) x) LIMIT 1;
    IF v_mala IS NOT NULL THEN
        RAISE EXCEPTION 'El dato [%] no existe en esta plantilla.', LEFT(v_mala, 60);
    END IF;
    -- Un dato que puede no existir dejaría un vacío en una cláusula que va siempre.
    SELECT x.marca, x.cuando INTO v_mala, v_cuando
      FROM public.contrato_marcas(p_tipo) x, JSONB_ARRAY_ELEMENTS(v_limpias) AS k
     WHERE x.cuando <> 'siempre' AND k ->> 'cuando' <> x.cuando
       AND POSITION('[' || x.marca || ']' IN k ->> 'texto') > 0
     LIMIT 1;
    IF v_mala IS NULL THEN
        -- Lo que la ley pide no se puede quitar ni dejar opcional.
        SELECT x.marca, x.cuando INTO v_mala, v_cuando
          FROM public.contrato_marcas(p_tipo) x
         WHERE x.obligatoria AND NOT EXISTS (
            SELECT 1 FROM JSONB_ARRAY_ELEMENTS(v_limpias) AS k
             WHERE POSITION('[' || x.marca || ']' IN k ->> 'texto') > 0 AND k ->> 'cuando' = x.cuando)
         LIMIT 1;
    END IF;
    IF v_mala IS NOT NULL THEN
        RAISE EXCEPTION 'La plantilla debe incluir [%] en una cláusula que vaya %.', v_mala,
            CASE v_cuando WHEN 'variable' THEN 'solo con sueldo variable'
                          WHEN 'dato' THEN 'solo si hay datos' ELSE 'en todos los contratos' END;
    END IF;
    SELECT k ->> 'titulo' INTO v_mala
      FROM JSONB_ARRAY_ELEMENTS(v_limpias) AS k
     WHERE k ->> 'cuando' = 'dato' AND NOT EXISTS (
        SELECT 1 FROM public.contrato_marcas(p_tipo) x
         WHERE x.cuando = 'dato' AND POSITION('[' || x.marca || ']' IN k ->> 'texto') > 0)
     LIMIT 1;
    IF v_mala IS NOT NULL THEN
        RAISE EXCEPTION 'La cláusula «%» no pide un dato que pueda faltar. Elija otra opción en «Va en».', v_mala;
    END IF;

    INSERT INTO public.contrato_plantilla AS k (id_empresa, tipo, clausulas, version)
    VALUES (v_empresa, p_tipo, v_limpias, 1)
    ON CONFLICT (id_empresa, tipo) DO UPDATE
       SET clausulas = EXCLUDED.clausulas, version = k.version + 1,
           revisada_el = NULL, revisada_por = NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.contrato_plantilla_revisar(p_tipo TEXT, p_version INTEGER, p_revisor TEXT)
RETURNS VOID
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_empresa INTEGER := public.contrato_plantilla_exigir_admin();
    v_revisor TEXT := NULLIF(BTRIM(p_revisor, E' \t\r\n'), '');
BEGIN
    IF v_revisor IS NULL OR CHAR_LENGTH(v_revisor) > 120 THEN
        RAISE EXCEPTION 'Escriba el nombre de quien la revisó, con hasta 120 caracteres.';
    END IF;
    PERFORM public.contrato_plantilla_version(v_empresa, p_tipo, p_version);
    -- El texto base también queda guardado: si el sistema lo cambia, lo revisado no se mueve.
    INSERT INTO public.contrato_plantilla AS k (id_empresa, tipo, clausulas, version, revisada_el, revisada_por)
    VALUES (v_empresa, p_tipo, public.contrato_plantilla_base(p_tipo), 1,
            (NOW() AT TIME ZONE 'America/Santiago')::DATE, v_revisor)
    ON CONFLICT (id_empresa, tipo) DO UPDATE
       SET version = k.version + 1, revisada_el = EXCLUDED.revisada_el, revisada_por = EXCLUDED.revisada_por;
END;
$$;

CREATE OR REPLACE FUNCTION public.contrato_plantilla_exigir(p_exigir BOOLEAN)
RETURNS VOID
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_empresa INTEGER := public.contrato_plantilla_exigir_admin();
BEGIN
    INSERT INTO public.contrato_ajuste (id_empresa, exigir_revision)
    VALUES (v_empresa, COALESCE(p_exigir, FALSE))
    ON CONFLICT (id_empresa) DO UPDATE SET exigir_revision = EXCLUDED.exigir_revision;
END;
$$;

DO $$
DECLARE
    f RECORD;
BEGIN
    FOR f IN
        SELECT p.oid::REGPROCEDURE AS firma,
               p.proname IN ('contrato_documento_vista', 'contrato_documento_emitir',
                             'contrato_documento_firmar', 'contrato_documento_anular',
                             'contrato_documento_registrar',
                             'contrato_plantilla_listar', 'contrato_plantilla_guardar',
                             'contrato_plantilla_revisar', 'contrato_plantilla_exigir') AS de_la_app
          FROM pg_proc p
         WHERE p.pronamespace = 'public'::REGNAMESPACE
           AND (p.proname LIKE 'contrato\_documento\_%' OR p.proname LIKE 'contrato\_plantilla\_%'
                OR p.proname IN ('contrato_fecha_larga', 'contrato_pesos_en_palabras',
                                 'contrato_dias_en_palabras', 'contrato_minutos', 'contrato_partes', 'contrato_rut',
                                 'contrato_marcas', 'contrato_lista', 'contrato_lista_escrita'))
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
-- 6. Smoke
-- -----------------------------------------------------------------------------
DO $$
BEGIN
    IF has_table_privilege('authenticated', 'public.contrato_documento', 'INSERT, UPDATE, DELETE, TRUNCATE')
       OR has_table_privilege('authenticated', 'public.contrato_plantilla', 'SELECT, INSERT, UPDATE, DELETE')
       OR has_table_privilege('authenticated', 'public.contrato_ajuste', 'SELECT, INSERT, UPDATE, DELETE')
       OR has_any_column_privilege('anon', 'public.contrato_documento', 'SELECT') THEN
        RAISE EXCEPTION 'CON-01 smoke: permisos de más en las tablas';
    END IF;
    IF has_function_privilege('authenticated', 'public.contrato_documento_armar(integer,integer,jsonb)', 'EXECUTE')
       OR has_function_privilege('anon', 'public.contrato_documento_emitir(integer,jsonb)', 'EXECUTE') THEN
        RAISE EXCEPTION 'CON-01 smoke: permisos de más en las funciones';
    END IF;
    IF public.contrato_pesos_en_palabras(1521031) IS DISTINCT FROM 'un millón quinientos veintiún mil treinta y un pesos'
       OR public.contrato_pesos_en_palabras(2000000) IS DISTINCT FROM 'dos millones de pesos' THEN
        RAISE EXCEPTION 'CON-01 smoke: montos en palabras';
    END IF;
END;
$$;

COMMIT;
