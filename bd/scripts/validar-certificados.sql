-- =============================================================================
-- CER-01 — Comprobación de certificados y recordatorios. Crea datos ficticios y revierte todo.
-- Uso: psql -v ON_ERROR_STOP=1 -f bd/scripts/validar-certificados.sql
-- No ejecutar contra producción: aunque revierte, bloquea filas mientras corre.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '10s';

CREATE FUNCTION pg_temp.verificar(p_ok BOOLEAN, p_caso TEXT) RETURNS VOID
LANGUAGE plpgsql AS $$
BEGIN
    IF p_ok IS NOT TRUE THEN
        RAISE EXCEPTION 'CER-01 falló: %', p_caso;
    END IF;
END;
$$;

CREATE FUNCTION pg_temp.falla(p_sql TEXT, p_estado TEXT, p_mensaje TEXT) RETURNS VOID
LANGUAGE plpgsql AS $$
BEGIN
    BEGIN
        EXECUTE p_sql;
    EXCEPTION WHEN OTHERS THEN
        IF SQLSTATE <> p_estado OR (p_mensaje IS NOT NULL AND SQLERRM <> p_mensaje) THEN
            RAISE EXCEPTION 'CER-01 falló: se esperaba % «%» y llegó % «%» en: %',
                p_estado, p_mensaje, SQLSTATE, SQLERRM, p_sql;
        END IF;
        RETURN;
    END;
    RAISE EXCEPTION 'CER-01 falló: no dio error: %', p_sql;
END;
$$;

CREATE FUNCTION pg_temp.sesion(p_usuario INTEGER) RETURNS VOID
LANGUAGE sql AS $$
    SELECT set_config('request.jwt.claims', JSONB_BUILD_OBJECT(
        'sub', u.id, 'role', 'authenticated', 'app_metadata', u.raw_app_meta_data)::TEXT, TRUE)
      FROM auth.users u
     WHERE u.id = ('00000000-0000-4000-8000-000000' || p_usuario)::UUID;
$$;

CREATE FUNCTION pg_temp.hoy() RETURNS DATE
LANGUAGE sql AS $$ SELECT (NOW() AT TIME ZONE 'America/Santiago')::DATE; $$;

-- Período "atras" meses antes del actual.
CREATE FUNCTION pg_temp.mes(atras INTEGER) RETURNS TEXT
LANGUAGE sql AS $$
    SELECT TO_CHAR(DATE_TRUNC('month', pg_temp.hoy()) - MAKE_INTERVAL(months => atras), 'YYYY-MM');
$$;

-- SQL para emitir al contrato 992000 + n.
CREATE FUNCTION pg_temp.emitir(n INTEGER, p_tipo TEXT, p_dias TEXT DEFAULT 'NULL') RETURNS TEXT
LANGUAGE sql AS $$
    SELECT FORMAT('SELECT public.certificado_emitir(%s, %L, NULL, %s)', 992000 + n, p_tipo, p_dias);
$$;

CREATE FUNCTION pg_temp.cert(p_id BIGINT) RETURNS public.certificado_trabajador
LANGUAGE sql AS $$
    SELECT * FROM public.certificado_trabajador WHERE id_certificado = p_id;
$$;

-- Nómina m de hace "atras" meses, con su cálculo y su documento (id 992000 + m).
CREATE FUNCTION pg_temp.nomina(m INTEGER, atras INTEGER, p_naturaleza TEXT DEFAULT 'liquidacion_legal',
                               p_origen INTEGER DEFAULT NULL, p_estado TEXT DEFAULT 'borrador')
RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE
    v_mes DATE := TO_DATE(pg_temp.mes(atras), 'YYYY-MM');
    v_id UUID := ('99200000-0000-4000-8000-000000001' || LPAD(m::TEXT, 3, '0'))::UUID;
BEGIN
    INSERT INTO public.nomina_periodo (id, id_empresa, periodo, tipo, naturaleza, nomina_origen_id,
        codigo_ciclo, fecha_inicio, fecha_fin, plantilla_ciclo_id, created_at, estado)
    VALUES (v_id, 992001, pg_temp.mes(atras),
        CASE p_naturaleza WHEN 'pago_extraordinario' THEN 'extraordinaria'
                          WHEN 'anticipo' THEN 'quincenal' ELSE 'mensual' END,
        p_naturaleza,
        ('99200000-0000-4000-8000-000000001' || LPAD(p_origen::TEXT, 3, '0'))::UUID,
        'FICT-C-' || m, v_mes, (v_mes + INTERVAL '1 month - 1 day')::DATE,
        CASE WHEN p_naturaleza IN ('liquidacion_legal', 'rectificacion')
             THEN '99200000-0000-4000-8000-000000000001'::UUID END,
        NOW() + m * INTERVAL '1 second', p_estado);
    INSERT INTO public.nomina_calculo_periodo (id_calculo_periodo, periodo, id_empresa,
        version_motor, id_preparacion_nomina, activo)
    VALUES (992000 + m, pg_temp.mes(atras), 992001, 'FICTICIA', NULL, FALSE);
    INSERT INTO public.nomina_liquidacion_periodo (id_liquidacion_periodo, id_empresa, periodo,
                                                   id_calculo_periodo, id_nomina_periodo)
    VALUES (992000 + m, 992001, pg_temp.mes(atras), 992000 + m, v_id);
END;
$$;

-- Liquidación ficticia de la persona p en la nómina m; el líquido es haberes - descuentos.
CREATE FUNCTION pg_temp.liq(n INTEGER, p INTEGER, m INTEGER, p_haberes NUMERIC, p_descuentos NUMERIC,
                            p_estado TEXT DEFAULT 'pago_registrado')
RETURNS VOID LANGUAGE sql AS $$
    INSERT INTO public.nomina_liquidacion_trabajador (id_liquidacion_trabajador,
        id_liquidacion_periodo, id_calculo_periodo, id_persona, nombre_trabajador,
        total_haberes, total_descuentos, liquido_pagar, estado_revision, dias_trabajados,
        fecha_pago, forma_pago)
    VALUES (992000 + n, 992000 + m, 992000 + m, 992000 + p, 'Persona Ficticia', p_haberes,
            p_descuentos, p_haberes - p_descuentos, p_estado, 30,
            CASE WHEN p_estado = 'pago_registrado' THEN pg_temp.hoy() - 1 END,
            CASE WHEN p_estado = 'pago_registrado' THEN 'cheque' END);
$$;

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA pg_temp TO authenticated, anon;

-- -----------------------------------------------------------------------------
-- Datos ficticios: empresa 992001 (la que se prueba) y 992002 (ajena)
-- -----------------------------------------------------------------------------
INSERT INTO public.empresa (id_empresa, rut, dv, razon_social, ciudad, representante_legal_nombre)
VALUES (992001, '99200101', '1', 'Empresa Ficticia Certificados', ' Ciudad Ficticia ', 'Representante Ficticio'),
       (992002, '99200202', '2', 'Empresa Ficticia Ajena', NULL, NULL);

INSERT INTO public.perfil_acceso (id_perfil, id_empresa, nombre, rol_base, permisos) VALUES
    (992001, 992001, 'Sin liquidaciones', 'operador_remuneraciones',
     '{"liquidaciones":{"ver":false,"editar":false}}'),
    (992002, 992001, 'Solo licencias', 'consulta_remuneraciones', '{"licencias":{"ver":true,"editar":true}}');

INSERT INTO auth.users (id, email, raw_app_meta_data) VALUES
    ('00000000-0000-4000-8000-000000992001', 'admin.cer@ejemplo.test',
     '{"id_empresa":992001,"role":"admin_remuneraciones"}'),
    ('00000000-0000-4000-8000-000000992002', 'consulta.cer@ejemplo.test',
     '{"id_empresa":992001,"role":"consulta"}'),
    ('00000000-0000-4000-8000-000000992003', 'ajeno.cer@ejemplo.test',
     '{"id_empresa":992002,"role":"admin_remuneraciones"}'),
    ('00000000-0000-4000-8000-000000992004', 'parcial.cer@ejemplo.test',
     '{"id_empresa":992001,"role":"operador_remuneraciones","id_perfil":992001}'),
    ('00000000-0000-4000-8000-000000992005', 'licencias.cer@ejemplo.test',
     '{"id_empresa":992001,"role":"consulta","id_perfil":992002}');

-- 1 indefinido, 2 plazo fijo, 3 terminado, 4 honorarios, 5 borrador, 6 futuro, 7 sin sueldos,
-- 8 de la empresa ajena, 9 con nóminas reabiertas.
INSERT INTO public.persona (id_persona, rut, dv, nombres, apellido_paterno, fecha_nacimiento,
                            id_empresa_registro, estado)
SELECT 992000 + n, (99210000 + n)::TEXT, '0', 'Persona', 'Ficticia ' || n, DATE '1990-01-01',
       CASE WHEN n = 8 THEN 992002 ELSE 992001 END, CASE WHEN n = 5 THEN 'BORRADOR' ELSE 'ACTIVO' END::public.tipo_estado_persona_enum
  FROM GENERATE_SERIES(1, 9) AS n;

INSERT INTO public.contrato (id_contrato, id_persona, id_empresa, fecha_inicio, fecha_termino,
                             relacion_laboral, codigo_tipo_contrato, cargo)
SELECT 992000 + n, 992000 + n, CASE WHEN n = 8 THEN 992002 ELSE 992001 END,
       CASE WHEN n = 6 THEN pg_temp.hoy() + 10 ELSE pg_temp.hoy() - 800 END,
       CASE n WHEN 2 THEN pg_temp.hoy() + 90 WHEN 3 THEN pg_temp.hoy() - 20 END,
       CASE WHEN n = 4 THEN 'HONORARIOS' ELSE 'CONTRATO' END,
       CASE WHEN n = 2 THEN 'PLAZO_FIJO' ELSE 'INDEFINIDO' END::public.tipo_contrato_enum,
       CASE WHEN n = 1 THEN 'Cargo Ficticio' ELSE '  ' END
  FROM GENERATE_SERIES(1, 9) AS n;

INSERT INTO public.nomina_plantilla_ciclo (id, id_empresa, codigo, nombre, tipo, naturaleza,
                                           regla_fecha_pago)
VALUES ('99200000-0000-4000-8000-000000000001', 992001, 'MES', 'Mensual', 'mensual',
        'liquidacion_legal', '{"tipo":"ultimo_dia_habil"}');

-- Persona 1. Mes 1: sin pagar. Mes 2: original + rectificación pagada (y otra posterior sin
-- pagar), anticipo y extraordinaria. Mes 3: original con rectificación solo en el cálculo
-- posterior a una pagada. Mes 4: pagado. Mes 5: pagado, queda fuera (solo 3).
SELECT pg_temp.nomina(1, 5);
SELECT pg_temp.nomina(2, 4);
SELECT pg_temp.nomina(3, 3);
SELECT pg_temp.nomina(4, 3, 'rectificacion', 3);
SELECT pg_temp.nomina(5, 3, 'rectificacion', 3);
SELECT pg_temp.nomina(6, 2);
SELECT pg_temp.nomina(7, 2, 'rectificacion', 6);
SELECT pg_temp.nomina(8, 2, 'rectificacion', 6);
SELECT pg_temp.nomina(9, 2, 'anticipo');
SELECT pg_temp.nomina(10, 2, 'pago_extraordinario');
SELECT pg_temp.nomina(11, 1);
SELECT pg_temp.nomina(12, 0, 'liquidacion_legal', NULL, 'anulada');
-- La nómina 2 se reabrió: la versión pagada quedó anulada y hay otra vigente sin pagar.
UPDATE public.nomina_liquidacion_periodo SET activo = FALSE, estado = 'anulada'
 WHERE id_liquidacion_periodo = 992002;
INSERT INTO public.nomina_liquidacion_periodo (id_liquidacion_periodo, id_empresa, periodo,
    id_calculo_periodo, id_nomina_periodo, version)
SELECT 992100, id_empresa, periodo, id_calculo_periodo, id_nomina_periodo, 2
  FROM public.nomina_liquidacion_periodo WHERE id_liquidacion_periodo = 992002;

SELECT pg_temp.liq(1, 1, 1, 100000, 10000);
SELECT pg_temp.liq(2, 1, 2, 400000, 40000);
SELECT pg_temp.liq(3, 1, 3, 500000, 50000);
SELECT pg_temp.liq(4, 1, 4, 30000, 3000);
INSERT INTO public.nomina_calculo_trabajador (id_calculo_periodo, id_persona, rut,
    nombre_completo_snapshot, estado)
VALUES (992005, 992001, '99210001-0', 'Persona Ficticia', 'calculado_preliminar');
SELECT pg_temp.liq(6, 1, 6, 600000, 100000);
SELECT pg_temp.liq(7, 1, 7, 50000, 5000);
SELECT pg_temp.liq(8, 1, 8, 90000, 9000, 'autorizada');
SELECT pg_temp.liq(9, 1, 9, 200000, 0);
SELECT pg_temp.liq(10, 1, 10, 700000, 0);
SELECT pg_temp.liq(11, 1, 11, 800000, 80000, 'autorizada');
SELECT pg_temp.liq(12, 1, 12, 900000, 90000, 'autorizada');
-- Persona 9: pagada y regenerada por otro monto sin pagar; pagada con rectificación a la baja
-- sin autorizar.
SELECT pg_temp.liq(91, 9, 2, 510000, 10000);
SELECT pg_temp.liq(92, 9, 100, 610000, 10000, 'autorizada');
SELECT pg_temp.liq(93, 9, 3, 520000, 20000);
SELECT pg_temp.liq(94, 9, 5, -40000, 0, 'pendiente_autorizar');
-- Terminado: su finiquito dejó la liquidación como pagada.
SELECT pg_temp.liq(31, 3, 1, 300000, 30000);
-- Pagada en una nómina que después se anuló: sigue siendo sueldo pagado.
SELECT pg_temp.liq(32, 3, 12, 200000, 20000);

-- Persona 2. Mes 2: la original quedó con rectificación solicitada, pero un archivo del banco
-- ya la saldó. Mes 3: solo está en la rectificación.
SELECT pg_temp.liq(21, 2, 6, 100000, 10000, 'rectificacion_solicitada');
SELECT pg_temp.liq(22, 2, 7, 20000, 2000);
SELECT pg_temp.liq(23, 2, 4, 70000, 7000);
INSERT INTO public.pago_cuenta_empresa (id_empresa, id_banco, numero) VALUES (992001, 1, '1');
INSERT INTO public.pago_archivo (id_empresa, id_cuenta_empresa, fecha_pago, glosa, estado, total,
                                 cantidad)
SELECT 992001, c.id_cuenta_empresa, pg_temp.hoy() - 1, 'Ficticio', 'conciliado', 108000, 1
  FROM public.pago_cuenta_empresa c WHERE c.id_empresa = 992001;
INSERT INTO public.pago_archivo_detalle (id_archivo, id_empresa, origen, id_liquidacion_trabajador,
    id_cubiertas, id_contrato, id_persona, periodo, grupo, concepto, rut, dv, nombre, id_banco,
    banco_nombre, banco_codigo, tipo_cuenta, numero_cuenta, monto, resultado)
SELECT a.id_archivo, 992001, 'liquidacion', 992022, ARRAY[992021]::BIGINT[], 992002, 992002,
       pg_temp.mes(2), 'mensual', 'Ficticio', '99210002', '0', 'Persona Ficticia', 1, 'Banco',
       '001', 'Vista', '1', 108000, 'pagado'
  FROM public.pago_archivo a WHERE a.id_empresa = 992001;

-- -----------------------------------------------------------------------------
-- Certificados
-- -----------------------------------------------------------------------------
SELECT pg_temp.sesion(992001);
SET LOCAL ROLE authenticated;

DO $$
DECLARE
    v_hoy DATE := pg_temp.hoy();
    a BIGINT;
    r BIGINT;
    v BIGINT;
    c public.certificado_trabajador;
BEGIN
    a := public.certificado_emitir(992001, 'antiguedad', '  Arriendo  ', NULL);
    c := pg_temp.cert(a);
    PERFORM pg_temp.verificar(c.numero = 1 AND c.destino = 'Arriendo' AND c.emitido_el = v_hoy
        AND c.nombre = 'Persona Ficticia 1' AND c.rut = '99210001'
        AND c.creado_por_nombre = 'admin.cer@ejemplo.test', 'antigüedad');
    PERFORM pg_temp.verificar(c.contenido = JSONB_BUILD_OBJECT(
        'empresa', JSONB_BUILD_OBJECT('razonSocial', 'Empresa Ficticia Certificados',
            'rut', '99200101', 'dv', '1', 'ciudad', 'Ciudad Ficticia',
            'representante', 'Representante Ficticio'),
        'trabajador', JSONB_BUILD_OBJECT('nombre', 'Persona Ficticia 1', 'rut', '99210001', 'dv', '0'),
        'contrato', JSONB_BUILD_OBJECT('inicio', v_hoy - 800, 'termino', NULL, 'tipo', 'INDEFINIDO',
            'finContrato', NULL, 'cargo', 'Cargo Ficticio', 'departamento', NULL)), 'claves exactas');

    r := public.certificado_emitir(992001, 'renta', '   ', NULL);
    c := pg_temp.cert(r);
    PERFORM pg_temp.verificar(c.numero = 2 AND c.destino IS NULL, 'correlativo y destino vacío');
    PERFORM pg_temp.verificar(c.contenido -> 'renta' = JSONB_BUILD_ARRAY(
        JSONB_BUILD_OBJECT('periodo', pg_temp.mes(2), 'haberes', 650000, 'descuentos', 105000,
                           'liquido', 545000),
        JSONB_BUILD_OBJECT('periodo', pg_temp.mes(3), 'haberes', 500000, 'descuentos', 50000,
                           'liquido', 450000),
        JSONB_BUILD_OBJECT('periodo', pg_temp.mes(4), 'haberes', 400000, 'descuentos', 40000,
                           'liquido', 360000)), 'renta: ' || (c.contenido ->> 'renta'));

    v := public.certificado_emitir(992001, 'vacaciones', NULL, 12.50);
    c := pg_temp.cert(v);
    PERFORM pg_temp.verificar(c.numero = 3
        AND c.contenido -> 'vacaciones' = JSONB_BUILD_OBJECT('dias', 12.5, 'al', v_hoy)
        AND NOT c.contenido ? 'renta', 'vacaciones');
    PERFORM public.certificado_emitir(992001, 'vacaciones', NULL, 0);
    PERFORM public.certificado_emitir(992001, 'vacaciones', NULL, 999);

    PERFORM pg_temp.falla(pg_temp.emitir(1, 'vacaciones'), 'P0001', 'Indique los días de vacaciones.');
    PERFORM pg_temp.falla(pg_temp.emitir(1, 'vacaciones', q), 'P0001', 'Revise los días de vacaciones.')
       FROM UNNEST(ARRAY['-0.01', '999.01', '1.005', '''NaN''', '''Infinity''']) AS q;
    PERFORM pg_temp.falla(pg_temp.emitir(1, 'antiguedad', '1'), 'P0001',
        'Los días de vacaciones solo van en el certificado de vacaciones.');
    PERFORM pg_temp.falla(pg_temp.emitir(1, 'otro'), 'P0001', 'Elija el certificado.');
    PERFORM pg_temp.falla(FORMAT('SELECT public.certificado_emitir(992001, ''antiguedad'', %L, NULL)',
        REPEAT('x', 121)), 'P0001', 'El motivo del certificado admite hasta 120 caracteres.');

    c := pg_temp.cert(public.certificado_emitir(992002, 'antiguedad', NULL, NULL));
    PERFORM pg_temp.verificar(c.contenido #>> '{contrato,finContrato}' = (v_hoy + 90)::TEXT
        AND c.contenido #>> '{contrato,termino}' IS NULL
        AND c.contenido #>> '{contrato,cargo}' IS NULL, 'plazo fijo');

    c := pg_temp.cert(public.certificado_emitir(992002, 'renta', NULL, NULL));
    PERFORM pg_temp.verificar(c.contenido -> 'renta' = JSONB_BUILD_ARRAY(
        JSONB_BUILD_OBJECT('periodo', pg_temp.mes(2), 'haberes', 120000, 'descuentos', 12000,
                           'liquido', 108000),
        JSONB_BUILD_OBJECT('periodo', pg_temp.mes(3), 'haberes', 70000, 'descuentos', 7000,
                           'liquido', 63000)), 'saldada por archivo y solo rectificación: '
        || (c.contenido ->> 'renta'));

    c := pg_temp.cert(public.certificado_emitir(992003, 'antiguedad', NULL, NULL));
    PERFORM pg_temp.verificar(c.contenido #>> '{contrato,termino}' = (v_hoy - 20)::TEXT
        AND c.contenido #>> '{contrato,finContrato}' IS NULL
        AND NOT (c.contenido -> 'contrato') ? 'causal', 'terminado');
    c := pg_temp.cert(public.certificado_emitir(992003, 'renta', NULL, NULL));
    PERFORM pg_temp.verificar(JSONB_ARRAY_LENGTH(c.contenido -> 'renta') = 2, 'renta de terminado, con la nómina anulada');
    PERFORM pg_temp.falla(pg_temp.emitir(3, 'vacaciones', '1'), 'P0001',
        'Las vacaciones pendientes se pagan en el finiquito.');

    PERFORM pg_temp.falla(pg_temp.emitir(4, 'antiguedad'), 'P0001',
        'Los certificados son solo para trabajadores con contrato.');
    PERFORM pg_temp.falla(pg_temp.emitir(5, 'antiguedad'), 'P0001',
        'Complete la ficha antes de emitir el certificado.');
    PERFORM pg_temp.falla(pg_temp.emitir(6, 'antiguedad'), 'P0001', 'El contrato aún no empieza.');
    PERFORM pg_temp.falla(pg_temp.emitir(7, 'renta'), 'P0001', 'Aún no tiene sueldos pagados.');
    PERFORM pg_temp.falla(pg_temp.emitir(8, 'antiguedad'), 'P0001', 'Trabajador no encontrado.');

    -- Las emisiones fallidas no gastan número.
    PERFORM pg_temp.verificar(
        (SELECT COUNT(*) = 9 AND MIN(numero) = 1 AND MAX(numero) = 9
           FROM public.certificado_trabajador), 'sin saltos');

    PERFORM pg_temp.falla(q, '42501', NULL)
       FROM UNNEST(ARRAY[
            'UPDATE public.certificado_trabajador SET destino = ''x''',
            'DELETE FROM public.certificado_trabajador',
            'INSERT INTO public.certificado_trabajador DEFAULT VALUES',
            'INSERT INTO public.recordatorio (id_empresa, titulo, fecha) VALUES (992001, ''x'', CURRENT_DATE)',
            'UPDATE public.recordatorio SET titulo = ''x''',
            'DELETE FROM public.recordatorio',
            'SELECT public.certificado_renta(992001, 992001, 992001)',
            'SELECT public.recordatorio_exigir_edicion()'
       ]) AS q;
    PERFORM set_config('cer.antiguedad', a::TEXT, TRUE);
END;
$$;

-- Se certifica lo pagado: ni una versión nueva sin pagar ni una rebaja sin autorizar lo cambian.
DO $$
DECLARE
    c public.certificado_trabajador;
BEGIN
    c := pg_temp.cert(public.certificado_emitir(992009, 'renta', NULL, NULL));
    PERFORM pg_temp.verificar(c.contenido -> 'renta' = JSONB_BUILD_ARRAY(
        JSONB_BUILD_OBJECT('periodo', pg_temp.mes(3), 'haberes', 520000, 'descuentos', 20000,
                           'liquido', 500000),
        JSONB_BUILD_OBJECT('periodo', pg_temp.mes(4), 'haberes', 510000, 'descuentos', 10000,
                           'liquido', 500000)), 'reabierta y rebaja: ' || (c.contenido ->> 'renta'));
    RESET ROLE;
    UPDATE public.nomina_liquidacion_trabajador SET estado_revision = 'autorizada'
     WHERE id_liquidacion_trabajador = 992094;
    SET LOCAL ROLE authenticated;
    c := pg_temp.cert(public.certificado_emitir(992009, 'renta', NULL, NULL));
    PERFORM pg_temp.verificar((c.contenido #>> '{renta,0,liquido}')::NUMERIC = 460000,
        'rebaja autorizada');
END;
$$;

-- Cambiar la ficha no cambia lo emitido.
RESET ROLE;
CREATE TEMP TABLE antes AS
    SELECT id_certificado, nombre, contenido FROM public.certificado_trabajador
     WHERE id_empresa = 992001;
UPDATE public.persona SET nombres = 'Otro' WHERE id_persona = 992001;
UPDATE public.contrato SET cargo = 'Otro cargo' WHERE id_contrato = 992001;
UPDATE public.empresa SET razon_social = 'Otra razón' WHERE id_empresa = 992001;
SELECT pg_temp.verificar(NOT EXISTS (
    SELECT 1 FROM antes a JOIN public.certificado_trabajador c USING (id_certificado)
     WHERE ROW(a.nombre, a.contenido) IS DISTINCT FROM ROW(c.nombre, c.contenido)), 'copia fija');

-- Sin permiso de liquidaciones: no emite ni lee los de renta.
SELECT pg_temp.sesion(992004);
SET LOCAL ROLE authenticated;
SELECT pg_temp.falla(pg_temp.emitir(1, 'renta'), '42501',
    'Su perfil no puede emitir certificados de renta.');
SELECT pg_temp.verificar(
    (SELECT COUNT(*) = 6 AND COUNT(*) FILTER (WHERE tipo = 'renta') = 0
       FROM public.certificado_trabajador), 'no lee renta');
SELECT pg_temp.verificar(
    public.certificado_emitir(992001, 'antiguedad', NULL, NULL) > 0, 'sí emite antigüedad');

-- Consulta lee, no escribe.
RESET ROLE;
SELECT pg_temp.sesion(992002);
SET LOCAL ROLE authenticated;
SELECT pg_temp.verificar((SELECT COUNT(*) = 12 FROM public.certificado_trabajador), 'consulta lee');
SELECT pg_temp.falla(q, '42501', 'Su perfil no puede emitir certificados.')
  FROM UNNEST(ARRAY[pg_temp.emitir(1, 'antiguedad'), pg_temp.emitir(1, 'renta')]) AS q;
SELECT pg_temp.falla(q, '42501', 'Su perfil no puede modificar recordatorios.')
  FROM UNNEST(ARRAY[
        'SELECT public.recordatorio_crear(''x'', CURRENT_DATE + 1, NULL)',
        'SELECT public.recordatorio_marcar(1, TRUE)',
        'SELECT public.recordatorio_eliminar(1)'
  ]) AS q;

-- -----------------------------------------------------------------------------
-- Recordatorios: un perfil que solo escribe en licencias
-- -----------------------------------------------------------------------------
RESET ROLE;
SELECT pg_temp.sesion(992005);
SET LOCAL ROLE authenticated;

DO $$
DECLARE
    v_hoy DATE := pg_temp.hoy();
    v BIGINT;
    r public.recordatorio%ROWTYPE;
    r2 public.recordatorio%ROWTYPE;
    c_crear CONSTANT TEXT := 'SELECT public.recordatorio_crear(%L, %L, %L)';
BEGIN
    PERFORM pg_temp.falla(FORMAT(c_crear, 'x', v_hoy - 1, NULL), 'P0001', 'Indique una fecha desde hoy.');
    PERFORM pg_temp.falla(FORMAT(c_crear, 'x', NULL, NULL), 'P0001', 'Indique una fecha desde hoy.');
    PERFORM pg_temp.falla(FORMAT(c_crear, 'x', (v_hoy + INTERVAL '2 years')::DATE + 1, NULL),
        'P0001', 'La fecha puede ser hasta dos años desde hoy.');
    PERFORM pg_temp.falla(FORMAT(c_crear, '  ', v_hoy, NULL), 'P0001', 'Escriba qué hay que hacer.');
    PERFORM pg_temp.falla(FORMAT(c_crear, REPEAT('x', 121), v_hoy, NULL), 'P0001',
        'El título admite hasta 120 caracteres.');
    PERFORM pg_temp.falla(FORMAT(c_crear, 'x', v_hoy, REPEAT('x', 501)), 'P0001',
        'El detalle admite hasta 500 caracteres.');
    PERFORM public.recordatorio_crear('x', (v_hoy + INTERVAL '2 years')::DATE, NULL);
    v := public.recordatorio_crear('  Tarea ficticia ', v_hoy, '   ');
    SELECT * INTO r FROM public.recordatorio WHERE id_recordatorio = v;
    PERFORM pg_temp.verificar(r.titulo = 'Tarea ficticia' AND r.detalle IS NULL AND r.listo_en IS NULL
        AND r.creado_por_nombre = 'licencias.cer@ejemplo.test', 'crear');

    PERFORM public.recordatorio_marcar(v, TRUE);
    SELECT * INTO r FROM public.recordatorio WHERE id_recordatorio = v;
    PERFORM public.recordatorio_marcar(v, TRUE);
    SELECT * INTO r2 FROM public.recordatorio WHERE id_recordatorio = v;
    PERFORM pg_temp.verificar(r.listo_en IS NOT NULL AND r2.listo_en = r.listo_en
        AND r2.listo_por_nombre = 'licencias.cer@ejemplo.test', 'marcar dos veces');
    PERFORM public.recordatorio_marcar(v, FALSE);
    PERFORM public.recordatorio_marcar(v, FALSE);
    PERFORM pg_temp.verificar((SELECT listo_en IS NULL AND listo_por_nombre IS NULL
        FROM public.recordatorio WHERE id_recordatorio = v), 'volver a pendiente');
    PERFORM set_config('cer.recordatorio', v::TEXT, TRUE);
END;
$$;

-- Lo ve toda la empresa.
RESET ROLE;
SELECT pg_temp.sesion(992002);
SET LOCAL ROLE authenticated;
SELECT pg_temp.verificar((SELECT COUNT(*) = 2 FROM public.recordatorio), 'consulta ve recordatorios');

-- Otra empresa: no ve ni toca; su correlativo parte en 1.
RESET ROLE;
SELECT pg_temp.sesion(992003);
SET LOCAL ROLE authenticated;
SELECT pg_temp.verificar(NOT EXISTS (SELECT 1 FROM public.certificado_trabajador)
    AND NOT EXISTS (SELECT 1 FROM public.recordatorio), 'otra empresa no lee');
SELECT pg_temp.falla(pg_temp.emitir(1, 'antiguedad'), 'P0001', 'Trabajador no encontrado.');
SELECT pg_temp.falla(FORMAT(q, current_setting('cer.recordatorio')), 'P0001', 'Recordatorio no encontrado.')
  FROM UNNEST(ARRAY[
        'SELECT public.recordatorio_marcar(%s, TRUE)',
        'SELECT public.recordatorio_eliminar(%s)'
  ]) AS q;
SELECT pg_temp.verificar(
    (SELECT numero = 1 FROM pg_temp.cert(public.certificado_emitir(992008, 'antiguedad', NULL, NULL))),
    'correlativo por empresa');

RESET ROLE;
SELECT pg_temp.sesion(992005);
SET LOCAL ROLE authenticated;
SELECT public.recordatorio_eliminar(current_setting('cer.recordatorio')::BIGINT);
SELECT pg_temp.verificar((SELECT COUNT(*) = 1 FROM public.recordatorio), 'eliminar');
SELECT pg_temp.falla(FORMAT('SELECT public.recordatorio_eliminar(%s)',
    current_setting('cer.recordatorio')), 'P0001', 'Recordatorio no encontrado.');

-- Sin sesión válida y anónimo.
RESET ROLE;
SELECT set_config('request.jwt.claims', '{}', TRUE) AS sin_sesion;
SET LOCAL ROLE authenticated;
SELECT pg_temp.verificar(NOT EXISTS (SELECT 1 FROM public.certificado_trabajador)
    AND NOT EXISTS (SELECT 1 FROM public.recordatorio), 'sin sesión no lee');
SELECT pg_temp.falla(pg_temp.emitir(1, 'antiguedad'), '42501', NULL);

RESET ROLE;
SET LOCAL ROLE anon;
SELECT pg_temp.falla(q, '42501', NULL)
  FROM UNNEST(ARRAY[
        'SELECT id_certificado FROM public.certificado_trabajador',
        'SELECT id_recordatorio FROM public.recordatorio',
        'SELECT public.certificado_emitir(1, ''antiguedad'', NULL, NULL)',
        'SELECT public.recordatorio_crear(''x'', CURRENT_DATE, NULL)',
        'SELECT public.recordatorio_marcar(1, TRUE)',
        'SELECT public.recordatorio_eliminar(1)'
  ]) AS q;

ROLLBACK;

\echo 'CER-01: OK'
