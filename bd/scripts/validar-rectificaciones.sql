-- =============================================================================
-- LIQ-01 — Comprobación de rectificaciones y reapertura. Crea datos ficticios y revierte todo.
-- Uso: psql -v ON_ERROR_STOP=1 -f bd/scripts/validar-rectificaciones.sql
-- Necesita LIQ-01, CALC-SRV-04 y PAG-01. No ejecutar contra producción: aunque revierte, bloquea filas.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '10s';

CREATE FUNCTION pg_temp.verificar(p_ok BOOLEAN, p_caso TEXT) RETURNS VOID
LANGUAGE plpgsql AS $$
BEGIN
    IF p_ok IS NOT TRUE THEN
        RAISE EXCEPTION 'LIQ-01 falló: %', p_caso;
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
            RAISE EXCEPTION 'LIQ-01 falló: se esperaba % «%» y llegó % «%» en: %',
                p_estado, p_mensaje, SQLSTATE, SQLERRM, p_sql;
        END IF;
        RETURN;
    END;
    RAISE EXCEPTION 'LIQ-01 falló: no dio error: %', p_sql;
END;
$$;

CREATE FUNCTION pg_temp.claims(p_usuario INTEGER) RETURNS JSONB
LANGUAGE sql AS $$
    SELECT JSONB_BUILD_OBJECT('sub', u.id, 'role', 'authenticated',
                              'app_metadata', u.raw_app_meta_data)
      FROM auth.users u
     WHERE u.id = ('00000000-0000-4000-8000-000000' || p_usuario)::UUID;
$$;

CREATE FUNCTION pg_temp.sesion(p_usuario INTEGER) RETURNS VOID
LANGUAGE sql AS $$
    SELECT set_config('request.jwt.claims', pg_temp.claims(p_usuario)::TEXT, TRUE);
$$;

CREATE FUNCTION pg_temp.hoy() RETURNS DATE
LANGUAGE sql AS $$ SELECT (NOW() AT TIME ZONE 'America/Santiago')::DATE; $$;

CREATE FUNCTION pg_temp.estado(p_id UUID) RETURNS TEXT
LANGUAGE sql AS $$ SELECT estado FROM public.nomina_periodo WHERE id = p_id; $$;

CREATE FUNCTION pg_temp.pasar(p_id UUID, p_destino TEXT) RETURNS VOID
LANGUAGE sql AS $$
    SELECT public.transicionar_nomina_periodo(p_id, pg_temp.estado(p_id), p_destino, 'Ficticio');
$$;

-- Nómina de hace "atras" meses con su dotación, todavía sin calcular.
CREATE FUNCTION pg_temp.nomina(atras INTEGER, p_personas INTEGER[],
                               p_naturaleza TEXT DEFAULT 'liquidacion_legal') RETURNS UUID
LANGUAGE plpgsql AS $$
DECLARE
    v_mes DATE := DATE_TRUNC('month', pg_temp.hoy() - MAKE_INTERVAL(months => atras))::DATE;
    v_id UUID := gen_random_uuid();
    v_ids INTEGER[] := ARRAY(SELECT 993000 + n FROM UNNEST(p_personas) AS n);
BEGIN
    INSERT INTO public.nomina_periodo (id, id_empresa, periodo, tipo, naturaleza, codigo_ciclo,
                                       fecha_inicio, fecha_fin, plantilla_ciclo_id)
    VALUES (v_id, 993001, TO_CHAR(v_mes, 'YYYY-MM'),
            CASE p_naturaleza WHEN 'pago_extraordinario' THEN 'extraordinaria'
                              WHEN 'anticipo' THEN 'quincenal' ELSE 'mensual' END,
            p_naturaleza, 'FICT-' || LEFT(v_id::TEXT, 8), v_mes,
            (v_mes + INTERVAL '1 month - 1 day')::DATE,
            CASE WHEN p_naturaleza = 'liquidacion_legal'
                 THEN '99300000-0000-4000-8000-000000000001'::UUID END);
    INSERT INTO public.segmento_nomina (id_nomina_periodo, id_empresa, nombre, tipo, estado,
                                        trabajador_ids, total_trabajadores, ordinal)
    VALUES (v_id, 993001, 'Ficticio', 'planta', 'lista', v_ids, CARDINALITY(v_ids), 1);
    PERFORM pg_temp.pasar(v_id, 'dotacion_generada');
    RETURN v_id;
END;
$$;

-- Calcula en el servidor, aprueba y genera las liquidaciones, todo por los RPC de la app.
-- p_montos: {"n": líquido}. Entra y sale con el rol authenticated del administrador.
CREATE FUNCTION pg_temp.liquidar(p_id UUID, p_montos JSONB) RETURNS TEXT
LANGUAGE plpgsql AS $$
DECLARE
    v_periodo TEXT := (SELECT periodo FROM public.nomina_periodo WHERE id = p_id);
    v_claims JSONB := current_setting('request.jwt.claims')::JSONB;
    v_trab JSONB;
    v_conceptos JSONB;
    v_total NUMERIC;
    v_n INTEGER;
    v_calculo INTEGER;
    v_doc public.nomina_liquidacion_periodo%ROWTYPE;
BEGIN
    PERFORM pg_temp.pasar(p_id, 'en_revision');
    SELECT JSONB_AGG(JSONB_BUILD_OBJECT(
               'trabajador_index', i - 1, 'id_persona', 993000 + k::INTEGER,
               'rut', (99310000 + k::INTEGER)::TEXT, 'nombre_completo_snapshot', 'Persona Ficticia',
               'estado', 'calculado_preliminar', 'total_haberes_imponibles', v::NUMERIC,
               'liquido_preliminar', v::NUMERIC)),
           JSONB_AGG(JSONB_BUILD_OBJECT(
               'trabajador_index', i - 1, 'tipo', 'haber', 'nombre_concepto_snapshot', 'Ficticio',
               'monto', v::NUMERIC, 'origen', 'ficticio')),
           SUM(v::NUMERIC), COUNT(*)
      INTO v_trab, v_conceptos, v_total, v_n
      FROM JSONB_EACH_TEXT(p_montos) WITH ORDINALITY AS e(k, v, i);

    RESET ROLE;
    SET LOCAL ROLE service_role;
    v_calculo := public.guardar_nomina_calculo_snapshot_servidor(
        v_claims, v_periodo, 993001,
        JSONB_BUILD_OBJECT('version_motor', 'FICTICIA', 'total_haberes', v_total,
                           'total_liquido', v_total),
        v_trab, v_conceptos, '[]', '[]', '[]', NULL, p_id);
    RESET ROLE;
    SET LOCAL ROLE service_role;
    PERFORM public.transicionar_nomina_periodo_servidor(
        v_claims, p_id, 'en_revision', 'calculada', NULL, v_calculo, v_n, v_total, 0, v_total);
    RESET ROLE;
    -- En la app cada llamada es otra transacción: la marca de «cálculo del servidor» no dura.
    PERFORM set_config('erp.calculo_servidor', '', TRUE);
    SET LOCAL ROLE authenticated;

    PERFORM pg_temp.pasar(p_id, 'validada');
    PERFORM pg_temp.pasar(p_id, 'aprobada');
    v_doc := public.generar_liquidaciones_nomina(p_id);
    RETURN v_doc.tipo_liquidacion;
END;
$$;

-- Lo mismo que hace reabrirNomina en la app.
CREATE FUNCTION pg_temp.reabrir(p_id UUID) RETURNS INTEGER
LANGUAGE plpgsql AS $$
BEGIN
    PERFORM pg_temp.pasar(p_id, 'reabierta');
    UPDATE public.nomina_periodo
       SET calculo_vigente = FALSE, id_calculo_periodo_vigente = NULL,
           validado_at = NULL, aprobado_at = NULL
     WHERE id = p_id;
    RETURN public.invalidar_liquidaciones_por_reapertura(p_id, 'Motivo ficticio');
END;
$$;

CREATE FUNCTION pg_temp.invalidar_sql(p_id UUID) RETURNS TEXT
LANGUAGE sql AS $$
    SELECT FORMAT('SELECT public.invalidar_liquidaciones_por_reapertura(%L)', p_id);
$$;

-- Liquidación vigente de la persona n en la nómina.
CREATE FUNCTION pg_temp.liq(p_id UUID, n INTEGER) RETURNS BIGINT
LANGUAGE sql AS $$
    SELECT t.id_liquidacion_trabajador
      FROM public.nomina_liquidacion_trabajador t
      JOIN public.nomina_liquidacion_periodo l USING (id_liquidacion_periodo)
     WHERE l.id_nomina_periodo = p_id AND l.activo AND t.id_persona = 993000 + n;
$$;

CREATE FUNCTION pg_temp.autorizar(p_id UUID, n INTEGER) RETURNS VOID
LANGUAGE sql AS $$
    SELECT public.actualizar_estado_revision_liquidacion_trabajador(
        pg_temp.liq(p_id, n), 'autorizada', 'autorizar');
$$;

CREATE FUNCTION pg_temp.pagar(p_id UUID, n INTEGER) RETURNS VOID
LANGUAGE plpgsql AS $$
BEGIN
    PERFORM pg_temp.autorizar(p_id, n);
    PERFORM public.actualizar_estado_revision_liquidacion_trabajador(
        pg_temp.liq(p_id, n), 'pago_registrado', 'registrar_pago', 'cheque', pg_temp.hoy());
END;
$$;

CREATE FUNCTION pg_temp.archivo(n INTEGER) RETURNS BIGINT
LANGUAGE sql AS $$
    SELECT public.pago_archivo_crear(
        (SELECT id_cuenta_empresa FROM public.pago_cuenta_empresa LIMIT 1), pg_temp.hoy(),
        'Ficticio', JSONB_BUILD_ARRAY(JSONB_BUILD_OBJECT('origen', origen, 'id', id_origen)), monto)
      FROM public.pago_pendientes() WHERE id_persona = 993000 + n;
$$;

-- Lo pendiente de pago de la persona n, como 'monto estado'; vacío si no se le debe.
CREATE FUNCTION pg_temp.debe(n INTEGER, p_esperado TEXT) RETURNS VOID
LANGUAGE plpgsql AS $$
DECLARE v TEXT;
BEGIN
    SELECT COALESCE(STRING_AGG(monto::INTEGER || ' ' || estado, ' | ' ORDER BY periodo, monto), '')
      INTO v FROM public.pago_pendientes() WHERE id_persona = 993000 + n;
    PERFORM pg_temp.verificar(v = p_esperado,
        FORMAT('persona %s: se esperaba «%s» y llegó «%s»', n, p_esperado, v));
END;
$$;

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA pg_temp TO authenticated, anon, service_role;

-- -----------------------------------------------------------------------------
-- Datos ficticios: empresa 993001 (la que se prueba) y 993002 (ajena)
-- -----------------------------------------------------------------------------
INSERT INTO public.empresa (id_empresa, rut, dv, razon_social, feature_gates) VALUES
    (993001, '99300101', '1', 'Empresa Ficticia Rectificaciones',
     '{"nomina.rectificacion.enabled":true,"nomina.extraordinaria.enabled":true,"nomina.anticipos.enabled":true}'),
    (993002, '99300202', '2', 'Empresa Ficticia Ajena', '{}');

INSERT INTO auth.users (id, email, raw_app_meta_data) VALUES
    ('00000000-0000-4000-8000-000000993001', 'admin.liq@ejemplo.test',
     '{"id_empresa":993001,"role":"admin_remuneraciones"}'),
    ('00000000-0000-4000-8000-000000993002', 'consulta.liq@ejemplo.test',
     '{"id_empresa":993001,"role":"consulta"}'),
    ('00000000-0000-4000-8000-000000993003', 'ajeno.liq@ejemplo.test',
     '{"id_empresa":993002,"role":"admin_remuneraciones"}'),
    ('00000000-0000-4000-8000-000000993004', 'operador.liq@ejemplo.test',
     '{"id_empresa":993001,"role":"operador_remuneraciones"}');

INSERT INTO public.persona (id_persona, rut, dv, nombres, apellido_paterno, fecha_nacimiento,
                            id_empresa_registro)
SELECT 993000 + n, (99310000 + n)::TEXT, '0', 'Persona', 'Ficticia ' || n, DATE '1990-01-01', 993001
  FROM GENERATE_SERIES(1, 9) AS n;
INSERT INTO public.contrato (id_contrato, id_persona, id_empresa, fecha_inicio, relacion_laboral)
SELECT 993000 + n, 993000 + n, 993001, pg_temp.hoy() - 800, 'CONTRATO'
  FROM GENERATE_SERIES(1, 9) AS n;
INSERT INTO public.cuenta_bancaria (id_persona, id_banco, id_tipo_cuenta_bancaria, numero_cuenta)
SELECT 993000 + n, 1, 1, '000993' || n FROM GENERATE_SERIES(1, 9) AS n;
INSERT INTO public.nomina_plantilla_ciclo (id, id_empresa, codigo, nombre, tipo, naturaleza,
                                           regla_fecha_pago)
VALUES ('99300000-0000-4000-8000-000000000001', 993001, 'MES', 'Mensual', 'mensual',
        'liquidacion_legal', '{"tipo":"ultimo_dia_habil"}');

-- Como en la empresa real con CALC-SRV-03: el cálculo y sus totales solo los guarda el servidor.
INSERT INTO public.nomina_politica_calculo (id_empresa, calculo_solo_servidor) VALUES (993001, TRUE);

-- -----------------------------------------------------------------------------
-- Rectificación de punta a punta, extraordinaria y anticipo
-- -----------------------------------------------------------------------------
SELECT pg_temp.sesion(993001);
SET LOCAL ROLE authenticated;

DO $$
DECLARE
    v_origen UUID;
    v_rect UUID;
    v_otra UUID;
    v_previa JSONB;
BEGIN
    PERFORM public.pago_cuenta_guardar(1, 1, '00-9930001');

    v_origen := pg_temp.nomina(6, ARRAY[1, 2]);
    PERFORM pg_temp.verificar(pg_temp.liquidar(v_origen, '{"1":500000,"2":400000}') = 'mensual',
        'tipo mensual');
    PERFORM pg_temp.pagar(v_origen, 1);
    PERFORM pg_temp.pasar(v_origen, 'cerrada');

    v_previa := public.previsualizar_rectificacion_nomina(v_origen, ARRAY[993001], 'Bono ficticio');
    v_rect := (public.confirmar_rectificacion_nomina(
        v_origen, v_previa ->> 'fingerprint', 'Bono ficticio', ARRAY[993001])
        ->> 'idNominaPeriodo')::UUID;
    PERFORM pg_temp.verificar(pg_temp.liquidar(v_rect, '{"1":50000}') = 'rectificacion',
        'tipo rectificacion');
    PERFORM pg_temp.verificar(pg_temp.estado(v_rect) = 'liquidada', 'rectificación liquidada');
    PERFORM pg_temp.debe(1, '50000 por_autorizar');
    PERFORM pg_temp.autorizar(v_rect, 1);
    PERFORM pg_temp.debe(1, '50000 listo');

    v_otra := pg_temp.nomina(6, ARRAY[3], 'pago_extraordinario');
    PERFORM pg_temp.verificar(pg_temp.liquidar(v_otra, '{"3":70000}') = 'extraordinaria',
        'tipo extraordinaria');
    PERFORM pg_temp.debe(3, '');
    v_otra := pg_temp.nomina(6, ARRAY[3], 'anticipo');
    PERFORM pg_temp.verificar(pg_temp.liquidar(v_otra, '{"3":80000}') = 'quincenal',
        'tipo quincenal');
END;
$$;

-- -----------------------------------------------------------------------------
-- Reapertura: sin pagar, pagada a mano, pagada por banco y con archivo
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v UUID;
    v_archivo BIGINT;
    v_viejo BIGINT;
    c_archivo CONSTANT TEXT := 'Este pago está en un archivo del banco. Registre su resultado o anule el archivo.';
    c_nomina CONSTANT TEXT := 'Esta nómina tiene pagos en un archivo del banco. Registre su resultado o anule el archivo.';
BEGIN
    -- Sin pagar: la versión anterior deja de deberse y vale solo la nueva.
    v := pg_temp.nomina(5, ARRAY[4]);
    PERFORM pg_temp.liquidar(v, '{"4":300000}');
    PERFORM pg_temp.pasar(v, 'cerrada');
    PERFORM pg_temp.falla(pg_temp.invalidar_sql(v), 'P0001',
        'Solo se anulan liquidaciones de una nómina reabierta.');
    v_viejo := pg_temp.liq(v, 4);
    PERFORM pg_temp.verificar(pg_temp.reabrir(v) = 1, 'anula una versión');
    PERFORM pg_temp.verificar(
        (SELECT BOOL_AND(NOT activo AND estado = 'anulada'
                         AND metadata ->> 'motivo_reapertura' = 'Motivo ficticio')
           FROM public.nomina_liquidacion_periodo WHERE id_nomina_periodo = v), 'quedó anulada');
    PERFORM pg_temp.verificar(public.invalidar_liquidaciones_por_reapertura(v) = 0, 'idempotente');
    PERFORM pg_temp.debe(4, '');
    PERFORM pg_temp.liquidar(v, '{"4":320000}');
    PERFORM pg_temp.debe(4, '320000 por_autorizar');
    PERFORM pg_temp.verificar(
        (SELECT COUNT(*) = 2 AND COUNT(*) FILTER (WHERE activo AND version = 2) = 1
           FROM public.listar_liquidaciones_nomina(v)), 'versión 2 vigente');

    -- Pagadas a mano: tras reabrir solo aparece la diferencia.
    v := pg_temp.nomina(4, ARRAY[5, 6, 7]);
    PERFORM pg_temp.liquidar(v, '{"5":500000,"6":500000,"7":500000}');
    PERFORM pg_temp.pagar(v, 5);
    PERFORM pg_temp.pagar(v, 6);
    PERFORM pg_temp.pagar(v, 7);
    PERFORM pg_temp.pasar(v, 'cerrada');
    PERFORM pg_temp.reabrir(v);
    PERFORM pg_temp.liquidar(v, '{"5":530000,"6":500000,"7":470000}');
    PERFORM pg_temp.debe(5, '30000 por_autorizar');
    PERFORM pg_temp.debe(6, '');
    PERFORM pg_temp.debe(7, '');
    PERFORM pg_temp.autorizar(v, 5);
    PERFORM pg_temp.debe(5, '30000 listo');
    -- Segunda reapertura: tampoco vuelve el sueldo completo.
    PERFORM pg_temp.pasar(v, 'cerrada');
    PERFORM pg_temp.reabrir(v);
    PERFORM pg_temp.liquidar(v, '{"5":540000,"6":500000,"7":500000}');
    PERFORM pg_temp.debe(5, '40000 por_autorizar');
    PERFORM pg_temp.debe(6, '');
    PERFORM pg_temp.debe(7, '');

    -- Pagada por archivo del banco.
    v := pg_temp.nomina(3, ARRAY[8]);
    PERFORM pg_temp.liquidar(v, '{"8":600000}');
    PERFORM pg_temp.autorizar(v, 8);
    PERFORM pg_temp.pasar(v, 'cerrada');
    v_archivo := pg_temp.archivo(8);
    -- Archivo sin resultado: la reapertura se rechaza y nada cambia.
    PERFORM pg_temp.falla(FORMAT('SELECT pg_temp.reabrir(%L)', v), 'P0001', c_nomina);
    BEGIN
        PERFORM pg_temp.reabrir(v);
    EXCEPTION WHEN OTHERS THEN
        DECLARE v_hint TEXT;
        BEGIN
            GET STACKED DIAGNOSTICS v_hint = PG_EXCEPTION_HINT;
            PERFORM pg_temp.verificar(v_hint = 'NOMINA_CON_PAGO_EN_ARCHIVO', 'HINT del archivo');
        END;
    END;
    PERFORM pg_temp.verificar(pg_temp.estado(v) = 'cerrada' AND pg_temp.liq(v, 8) IS NOT NULL,
        'con archivo sigue igual');
    PERFORM public.pago_archivo_resultado(v_archivo, '[]');
    PERFORM pg_temp.reabrir(v);
    PERFORM pg_temp.liquidar(v, '{"8":625000}');
    PERFORM pg_temp.debe(8, '25000 por_autorizar');

    -- Archivo creado entre el cambio de estado y la anulación: la anulación se rechaza.
    v := pg_temp.nomina(2, ARRAY[9]);
    PERFORM pg_temp.liquidar(v, '{"9":200000}');
    PERFORM pg_temp.autorizar(v, 9);
    PERFORM pg_temp.pasar(v, 'cerrada');
    PERFORM pg_temp.pasar(v, 'reabierta');
    PERFORM pg_temp.archivo(9);
    PERFORM pg_temp.falla(pg_temp.invalidar_sql(v), 'P0001', c_archivo);
    PERFORM pg_temp.verificar(pg_temp.liq(v, 9) IS NOT NULL, 'sigue vigente');
    PERFORM set_config('liq.abierta', v::TEXT, TRUE);

    -- Sin política UPDATE: la app no anula por su cuenta.
    UPDATE public.nomina_liquidacion_periodo SET activo = FALSE WHERE id_nomina_periodo = v;
    PERFORM pg_temp.verificar(pg_temp.liq(v, 9) IS NOT NULL, 'sin UPDATE directo');
END;
$$;

-- -----------------------------------------------------------------------------
-- Lo que impide reabrir: rectificación viva y finiquito sin pagar
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v UUID;
    r UUID;
    p JSONB;
    f public.finiquito_contrato%ROWTYPE;
    h DATE := pg_temp.hoy();
    v_liq BIGINT;
    c_rect CONSTANT TEXT := 'Esta nómina tiene rectificaciones. Corríjala con una nueva rectificación.';
    c_fini CONSTANT TEXT := 'Un finiquito sin pagar incluye una liquidación de esta nómina. Páguelo o anúlelo, o corrija la nómina con una rectificación.';
BEGIN
    -- Original y diferencia pagadas: reabrir la original ofrecería pagar la diferencia otra vez.
    v := (SELECT id FROM public.nomina_periodo
           WHERE id_empresa = 993001 AND naturaleza = 'liquidacion_legal'
             AND id IN (SELECT nomina_origen_id FROM public.nomina_periodo));
    r := (SELECT id FROM public.nomina_periodo WHERE nomina_origen_id = v);
    PERFORM public.actualizar_estado_revision_liquidacion_trabajador(
        pg_temp.liq(r, 1), 'pago_registrado', 'registrar_pago', 'cheque', h);
    PERFORM pg_temp.pasar(r, 'cerrada');
    PERFORM pg_temp.debe(1, '');
    PERFORM pg_temp.falla(FORMAT('SELECT pg_temp.reabrir(%L)', v), 'P0001', c_rect);
    PERFORM pg_temp.verificar(pg_temp.estado(v) = 'cerrada', 'la original sigue cerrada');
    -- La rectificación sí se reabre, y lo ya pagado no vuelve a aparecer.
    PERFORM pg_temp.reabrir(r);
    PERFORM pg_temp.liquidar(r, '{"1":60000}');
    PERFORM pg_temp.debe(1, '10000 por_autorizar');
    -- Una segunda rectificación reemplaza a la primera: solo se debe lo que falta.
    p := public.previsualizar_rectificacion_nomina(v, ARRAY[993001], 'Otra');
    r := (public.confirmar_rectificacion_nomina(v, p ->> 'fingerprint', 'Otra', ARRAY[993001])
          ->> 'idNominaPeriodo')::UUID;
    PERFORM pg_temp.liquidar(r, '{"1":75000}');
    PERFORM pg_temp.debe(1, '25000 por_autorizar');

    -- Finiquito firmado que incluye la liquidación.
    v := pg_temp.nomina(0, ARRAY[2, 3]);
    PERFORM pg_temp.liquidar(v, '{"2":500000,"3":300000}');
    v_liq := pg_temp.liq(v, 2);
    RESET ROLE;
    UPDATE public.nomina_liquidacion_trabajador SET dias_trabajados = 1
     WHERE id_liquidacion_trabajador = v_liq;
    SET LOCAL ROLE authenticated;
    f := public.finiquito_guardar(NULL, 993002, JSONB_BUILD_OBJECT(
        'causal', 4, 'termino', h, 'fecha_pago_prevista', h, 'otro_pago', 100000,
        'otro_pago_glosa', 'Ficticio', 'id_liquidacion_trabajador', v_liq), 600000);
    PERFORM public.finiquito_comprobar(f.id_finiquito, TRUE, TRUE, TRUE);
    PERFORM pg_temp.autorizar(v, 2);
    PERFORM public.finiquito_aprobar(f.id_finiquito, f.total);
    PERFORM pg_temp.falla(FORMAT('SELECT pg_temp.pasar(%L, %L)', v, 'en_revision'), 'P0001', c_fini);
    PERFORM public.finiquito_firmar(f.id_finiquito, h, 'notario');
    PERFORM pg_temp.pasar(v, 'cerrada');
    PERFORM pg_temp.falla(FORMAT('SELECT pg_temp.reabrir(%L)', v), 'P0001', c_fini);
    -- Pagado, la nómina se puede reabrir y el sueldo no vuelve a aparecer.
    PERFORM public.finiquito_pagar(f.id_finiquito, h, 'cheque');
    PERFORM pg_temp.reabrir(v);
    PERFORM pg_temp.liquidar(v, '{"2":500000,"3":300000}');
    PERFORM pg_temp.debe(2, '400000 por_autorizar'); -- Solo el mes antiguo sin pagar.

    -- La versión anulada ya no admite cambios.
    PERFORM pg_temp.falla(FORMAT(
        'SELECT public.actualizar_estado_revision_liquidacion_trabajador(%s, %L, %L)',
        (SELECT t.id_liquidacion_trabajador FROM public.nomina_liquidacion_trabajador t
           JOIN public.nomina_liquidacion_periodo l USING (id_liquidacion_periodo)
          WHERE l.id_nomina_periodo = v AND NOT l.activo AND t.id_persona = 993003),
        'autorizada', 'autorizar'), 'P0001', 'Esta liquidación está anulada. Use la versión vigente.');

    -- FIN-03: sueldo pagado, nómina reabierta y liquidación nueva por más. El finiquito no la toma.
    PERFORM pg_temp.pagar(v, 3);
    PERFORM pg_temp.pasar(v, 'cerrada');
    PERFORM pg_temp.verificar(
        (SELECT COUNT(*) = 0 FROM public.liquidaciones_con_pago_previo(ARRAY[pg_temp.liq(v, 3)])),
        'sin pago previo');
    PERFORM pg_temp.reabrir(v);
    PERFORM pg_temp.liquidar(v, '{"2":500000,"3":330000}');
    v_liq := pg_temp.liq(v, 3);
    PERFORM pg_temp.verificar(
        (SELECT COUNT(*) = 1 FROM public.liquidaciones_con_pago_previo(ARRAY[v_liq])), 'avisa el pago previo');
    RESET ROLE;
    UPDATE public.nomina_liquidacion_trabajador SET dias_trabajados = 1
     WHERE id_liquidacion_trabajador = v_liq;
    SET LOCAL ROLE authenticated;
    PERFORM pg_temp.falla(FORMAT('SELECT public.finiquito_guardar(NULL, 993003, %L, 430000)',
        JSONB_BUILD_OBJECT('causal', 4, 'termino', h, 'fecha_pago_prevista', h, 'otro_pago', 100000,
            'otro_pago_glosa', 'Ficticio', 'id_liquidacion_trabajador', v_liq)), 'P0001',
        'El sueldo de ese mes ya se pagó con una versión anterior. Quítelo del finiquito; si falta una diferencia, está en Pagos.');
    PERFORM pg_temp.debe(3, '80000 por_autorizar | 30000 por_autorizar');
END;
$$;

-- -----------------------------------------------------------------------------
-- CALC-SRV-04: con el cálculo solo en el servidor se crea la nómina y se cambia su dotación
-- -----------------------------------------------------------------------------
RESET ROLE;
UPDATE public.persona
   SET apto_para_remuneraciones = TRUE, estado = 'ACTIVO', estado_ficha = 'VALIDO',
       fecha_activacion = pg_temp.hoy()
 WHERE id_empresa_registro = 993001 AND id_persona <> 993002;
SET LOCAL ROLE authenticated;
DO $$
DECLARE
    v_mes TEXT := TO_CHAR(pg_temp.hoy() - INTERVAL '7 months', 'YYYY-MM');
    v_id UUID;
BEGIN
    v_id := (public.confirmar_creacion_nomina(v_mes, 'mensual',
        public.previsualizar_creacion_nomina(v_mes, 'mensual') ->> 'fingerprint')
        ->> 'idNominaPeriodo')::UUID;
    PERFORM pg_temp.verificar(
        (SELECT estado = 'dotacion_generada' AND total_trabajadores = 8
           FROM public.nomina_periodo WHERE id = v_id), 'nómina creada con su dotación');
    UPDATE public.nomina_periodo SET total_trabajadores = 7 WHERE id = v_id;
    PERFORM pg_temp.verificar(
        (SELECT total_trabajadores = 7 FROM public.nomina_periodo WHERE id = v_id), 'quitar persona');
    PERFORM pg_temp.falla(FORMAT(
        'UPDATE public.nomina_periodo SET total_liquido = 1 WHERE id = %L', v_id), 'P0001',
        'El cálculo de la nómina lo hace el servidor. Use «Calcular nómina» en el paso Cálculo.');
END;
$$;

-- -----------------------------------------------------------------------------
-- Permisos: consulta, operador, otra empresa, sin sesión y anónimo
-- -----------------------------------------------------------------------------
RESET ROLE;
SELECT pg_temp.sesion(993002);
SET LOCAL ROLE authenticated;
SELECT pg_temp.falla(pg_temp.invalidar_sql(current_setting('liq.abierta')::UUID), '42501',
    'No tiene permiso para reabrir nóminas.');

RESET ROLE;
SELECT pg_temp.sesion(993004);
SET LOCAL ROLE authenticated;
SELECT pg_temp.falla(pg_temp.invalidar_sql(current_setting('liq.abierta')::UUID), '42501',
    'No tiene permiso para reabrir nóminas.');

RESET ROLE;
SELECT pg_temp.sesion(993003);
SET LOCAL ROLE authenticated;
SELECT pg_temp.falla(pg_temp.invalidar_sql(current_setting('liq.abierta')::UUID), 'P0001',
    'Nómina no encontrada');

RESET ROLE;
SELECT set_config('request.jwt.claims', '{}', TRUE) AS sin_sesion;
SET LOCAL ROLE authenticated;
SELECT pg_temp.falla(pg_temp.invalidar_sql(current_setting('liq.abierta')::UUID), '42501', NULL);

RESET ROLE;
SET LOCAL ROLE anon;
SELECT pg_temp.falla(pg_temp.invalidar_sql(current_setting('liq.abierta')::UUID), '42501', NULL);

RESET ROLE;
SELECT pg_temp.verificar(
    (SELECT BOOL_AND(activo AND estado = 'generada') FROM public.nomina_liquidacion_periodo
      WHERE id_nomina_periodo = current_setting('liq.abierta')::UUID), 'nadie la anuló');

SELECT 'LIQ-01: OK' AS resultado;

ROLLBACK;
