-- =============================================================================
-- CON-02 — Correcciones a los contratos (CON-01)
-- Fecha: 2026-12-30
--
-- Cambio:
--   - Nueva condición de cláusula, «jornada»: va solo si la persona tiene límite de jornada. La usa
--     «Horas extraordinarias» del texto base. Sin límite de jornada (art. 22, inciso segundo, del
--     Código del Trabajo) no hay horas que excedan la jornada (arts. 30 y 32).
--   - La dirección de la empresa ya no repite la ciudad cuando se llama igual que la comuna.
--
-- Son las mismas funciones de CON-01 con esas líneas cambiadas. No toca tablas ni permisos. Los
-- contratos ya emitidos guardan su propio texto y no cambian; tampoco las plantillas guardadas.
--
-- Depende de CON-01.
-- =============================================================================
BEGIN;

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
        (5, 'horas-extra', 'Horas extraordinarias', 'jornada',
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
        'documento', v_documento);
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
                   OR COALESCE(k ->> 'cuando', '') NOT IN ('siempre', 'opcional', 'variable', 'dato', 'jornada')) THEN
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

NOTIFY pgrst, 'reload schema';

DO $$
BEGIN
    IF (SELECT COUNT(*) FROM JSONB_ARRAY_ELEMENTS(public.contrato_plantilla_base('INDEFINIDO')) AS k
         WHERE k ->> 'clave' = 'horas-extra' AND k ->> 'cuando' = 'jornada') <> 1 THEN
        RAISE EXCEPTION 'CON-02 smoke: horas extraordinarias';
    END IF;
    IF has_function_privilege('authenticated', 'public.contrato_documento_armar(integer,integer,jsonb)', 'EXECUTE')
       OR has_function_privilege('anon', 'public.contrato_plantilla_guardar(text,integer,jsonb)', 'EXECUTE') THEN
        RAISE EXCEPTION 'CON-02 smoke: permisos de más en las funciones';
    END IF;
END;
$$;

COMMIT;
