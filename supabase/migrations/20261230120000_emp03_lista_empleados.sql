-- =============================================================================
-- EMP-03 — La lista de Empleados busca, filtra y pagina en la base
-- Fecha: 2026-12-30
--
-- Problema:
--   1) El navegador leía la ficha completa de todas las personas (unas 12 tablas) y ahí
--      evaluaba qué falta, buscaba y filtraba. Con miles de personas la lista tarda.
--   2) Un perfil que edita Empleados y no ve Nóminas recibía cero nóminas al revisar si
--      podía desactivar a alguien: la pantalla lo dejaba salir de una nómina abierta.
--
-- Cambio:
--   - listar_empleados(): una página ya filtrada y ordenada, con las cantidades de las
--     pestañas y de cada filtro. No entrega la cuenta bancaria, solo si falta.
--   - empleados_evaluados(): qué le falta a cada ficha. Es la misma regla de
--     src/app/features/empleados/rules/empleado-ficha-validacion.rules.ts. Si una cambia,
--     cambia la otra (lo revisa emp03-lista-empleados.migracion.spec.ts). Registrar la
--     aptitud sigue a cargo de la regla de la aplicación: esta función no escribe.
--   - nominas_abiertas_de_personas(): responde también a quien no ve Nóminas.
--   - Un trigger en persona impide sacar de Activo a quien está en una nómina sin cerrar.
--
-- No cambia datos. En las tablas solo agrega el trigger de persona.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '10s';

SELECT PG_ADVISORY_XACT_LOCK(HASHTEXT('EMP-03-lista-empleados'));

-- ---------------------------------------------------------------------
-- 1. Texto para buscar: sin tildes y en minúsculas
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.texto_buscable(p_texto TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = ''
AS $$
    SELECT LOWER(REGEXP_REPLACE(NORMALIZE(COALESCE(p_texto, ''), NFD), '[\u0300-\u036f]', '', 'g'));
$$;

-- Orden alfabético en español, con «Operario 2» antes que «Operario 10».
CREATE COLLATION IF NOT EXISTS public.es_con_numeros (PROVIDER = icu, LOCALE = 'es-u-kn-true');

-- ---------------------------------------------------------------------
-- 2. Evaluación de las fichas de una empresa. Interna: no se expone.
-- ---------------------------------------------------------------------
-- Una fila por persona, con su último contrato. `faltan` trae los ids de la regla, en su
-- orden; `claves`, los mismos agrupados como los nombra la pantalla (afp, salud, cuenta,
-- jornada).
CREATE OR REPLACE FUNCTION public.empleados_evaluados(p_id_empresa INTEGER, p_periodo TEXT)
RETURNS TABLE (
    id_persona INTEGER,
    id_contrato INTEGER,
    rut TEXT,
    dv TEXT,
    nombres TEXT,
    apellido_paterno TEXT,
    apellido_materno TEXT,
    cargo TEXT,
    departamento TEXT,
    centro_costo TEXT,
    fecha_inicio DATE,
    sueldo_base NUMERIC,
    moneda TEXT,
    estado TEXT,
    estado_ficha TEXT,
    apto_registrado BOOLEAN,
    paso_alta SMALLINT,
    honorarios BOOLEAN,
    tipo_contrato TEXT,
    jornada TEXT,
    regimen_previsional TEXT,
    salud TEXT,
    faltan TEXT[],
    claves TEXT[]
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
WITH periodo AS (
    SELECT COALESCE(pr.fecha_inicio, i.inicio) AS inicio,
           COALESCE(pr.fecha_fin, (i.inicio + INTERVAL '1 month - 1 day')::DATE) AS fin
      FROM (SELECT TO_DATE(p_periodo || '-01', 'YYYY-MM-DD') AS inicio) i
      LEFT JOIN public.periodo_remuneracion pr ON pr.codigo = p_periodo
),
contratos AS MATERIALIZED (
    SELECT DISTINCT ON (c.id_persona) c.*
      FROM public.contrato c
     WHERE c.id_empresa = p_id_empresa
     ORDER BY c.id_persona, c.id_contrato DESC
),
-- La última fila de cada tabla por contrato, igual que al abrir la ficha.
remuneraciones AS (
    SELECT DISTINCT ON (t.id_contrato) t.*
      FROM public.remuneracion t JOIN contratos c USING (id_contrato)
     ORDER BY t.id_contrato, t.id_remuneracion DESC
),
sueldos_vigentes AS (
    SELECT DISTINCT ON (t.id_contrato) t.id_contrato, t.sueldo_base
      FROM public.remuneracion t JOIN contratos c USING (id_contrato)
     WHERE t.vigencia_inicio <= CURRENT_DATE
       AND (t.vigencia_fin IS NULL OR t.vigencia_fin >= CURRENT_DATE)
     ORDER BY t.id_contrato, t.vigencia_inicio DESC
),
monedas AS (
    SELECT DISTINCT ON (t.id_contrato) t.id_contrato, m.codigo
      FROM public.remuneracion t
      JOIN contratos c USING (id_contrato)
      JOIN public.moneda m ON m.id_moneda = t.id_moneda
     ORDER BY t.id_contrato, t.id_remuneracion DESC
),
previsiones AS (
    SELECT DISTINCT ON (t.id_contrato) t.*
      FROM public.prevision t JOIN contratos c USING (id_contrato)
     ORDER BY t.id_contrato, t.id_prevision DESC
),
saludes AS (
    SELECT DISTINCT ON (t.id_contrato) t.*, s.nombre,
           COALESCE(s.tipo::TEXT = 'FONASA' OR s.nombre ILIKE '%fonasa%', FALSE) AS es_fonasa
      FROM public.salud_trabajador t
      JOIN contratos c USING (id_contrato)
      LEFT JOIN public.salud s ON s.id_salud = t.id_salud
     ORDER BY t.id_contrato, t.id_salud_trabajador DESC
),
semanas AS (
    SELECT DISTINCT ON (t.id_contrato) t.*
      FROM public.semana_corrida t JOIN contratos c USING (id_contrato)
     ORDER BY t.id_contrato, t.id_semana_corrida DESC
),
zonas AS (
    SELECT DISTINCT ON (t.id_contrato) t.*
      FROM public.zona_extrema t JOIN contratos c USING (id_contrato)
     ORDER BY t.id_contrato, t.id_zona_extrema DESC
),
apvs AS (
    SELECT DISTINCT ON (t.id_contrato) t.*
      FROM public.apv t JOIN contratos c USING (id_contrato)
     ORDER BY t.id_contrato, t.id_apv DESC
),
cuentas2 AS (
    SELECT DISTINCT ON (t.id_contrato) t.*
      FROM public.cuenta2_afp t JOIN contratos c USING (id_contrato)
     ORDER BY t.id_contrato, t.id_cuenta2_afp DESC
),
centros AS (
    SELECT DISTINCT ON (t.id_contrato) t.id_contrato, cc.nombre
      FROM public.contrato_centro_costo t
      JOIN contratos c USING (id_contrato)
      JOIN public.centro_costo cc ON cc.id_centro_costo = t.id_centro_costo
     WHERE cc.nombre <> ''
     ORDER BY t.id_contrato, t.id_contrato_centro_costo
),
-- SEC-12: de la cuenta solo sale si cada dato está, nunca cuál es.
cuentas AS (
    SELECT DISTINCT ON (cb.id_persona) cb.id_persona,
           COALESCE(cb.id_banco, 0) > 0 AS con_banco,
           COALESCE(cb.id_tipo_cuenta_bancaria, 0) > 0 AS con_tipo,
           COALESCE(cb.numero_cuenta ~ '\S'
                AND UPPER(BTRIM(cb.numero_cuenta)) NOT LIKE 'DRAFT-%', FALSE) AS con_numero
      FROM public.cuenta_bancaria cb
     ORDER BY cb.id_persona, cb.id_cuenta DESC
),
-- Protección o autorización de un menor: en su último contrato o vigente en el período.
permisos_menor AS (
    SELECT DISTINCT pct.id_persona
      FROM public.persona_condicion_trabajador pct
      JOIN public.tipo_condicion_trabajador tct USING (id_tipo_condicion_trabajador)
     CROSS JOIN periodo pe
      LEFT JOIN contratos c ON c.id_contrato = pct.id_contrato
     WHERE pct.activa
       AND tct.codigo IN ('TRABAJADOR_ADOLESCENTE_PROTEGIDO', 'AUTORIZACION_MENOR_REGISTRADA')
       AND (c.id_contrato IS NOT NULL
            OR (tct.vigente
                AND pct.vigencia_inicio <= pe.fin
                AND (pct.vigencia_fin IS NULL OR pct.vigencia_fin >= pe.inicio)))
),
base AS (
    SELECT p.id_persona,
           c.id_contrato,
           p.rut::TEXT AS rut,
           p.dv::TEXT AS dv,
           p.nombres::TEXT AS nombres,
           p.apellido_paterno::TEXT AS apellido_paterno,
           p.apellido_materno::TEXT AS apellido_materno,
           c.cargo::TEXT AS cargo,
           de.nombre::TEXT AS departamento,
           ce.nombre::TEXT AS centro_costo,
           c.fecha_inicio,
           sv.sueldo_base AS sueldo_vigente,
           mo.codigo::TEXT AS moneda,
           p.estado::TEXT AS estado,
           p.estado_ficha::TEXT AS estado_ficha,
           p.apto_para_remuneraciones,
           p.paso_alta_avanzada,
           NOT d.es AS honorarios,
           CASE WHEN NOT d.es THEN 'Honorarios'
                ELSE CASE c.codigo_tipo_contrato::TEXT
                         WHEN 'INDEFINIDO' THEN 'Indefinido'
                         WHEN 'PLAZO_FIJO' THEN 'Plazo fijo'
                         WHEN 'OBRA_SERVICIO' THEN 'Obra o servicio'
                         WHEN 'CASA_PARTICULAR' THEN 'Casa particular'
                     END
           END AS tipo_contrato,
           CASE WHEN d.es AND r.horas_semanales > 0 THEN
                REPLACE(TRIM_SCALE(r.horas_semanales)::TEXT, '.', ',')
                || CASE WHEN r.horas_semanales = 1 THEN ' hora' ELSE ' horas' END
                || CASE WHEN r.dias_semanales > 0
                        THEN ' en ' || REPLACE(TRIM_SCALE(r.dias_semanales)::TEXT, '.', ',')
                             || CASE WHEN r.dias_semanales = 1 THEN ' día' ELSE ' días' END
                        ELSE ' a la semana' END
           END AS jornada,
           CASE pv.tipo_prevision::TEXT
               WHEN 'AFP' THEN 'AFP'
               WHEN 'IPS' THEN 'IPS o ex caja'
               WHEN 'NINGUNA' THEN 'Sin previsión'
           END AS regimen_previsional,
           sa.nombre::TEXT AS salud,
           ARRAY_REMOVE(ARRAY[
               CASE WHEN NOT (p.rut ~ '^[0-9]{7,9}$' AND p.dv ~* '^[0-9K]$')
                     AND NOT COALESCE(p.pasaporte ~ '\S', FALSE) THEN 'personal.identity' END,
               CASE WHEN p.fecha_nacimiento IS NULL THEN 'personal.birthdate' END,
               CASE WHEN NOT COALESCE(p.nombres ~ '\S', FALSE) THEN 'personal.names' END,
               CASE WHEN NOT COALESCE(p.apellido_paterno ~ '\S', FALSE) THEN 'personal.lastname' END,
               CASE WHEN NOT COALESCE(p.sexo ~ '\S', FALSE) THEN 'personal.sex' END,
               CASE WHEN COALESCE(p.id_pais, 0) <= 0 THEN 'personal.country' END,
               CASE WHEN p.estado_civil IS NULL THEN 'personal.marital-status' END,
               CASE WHEN d.es AND NOT COALESCE(p.email ~ '\S', FALSE) THEN 'personal.email-empty' END,
               CASE WHEN d.es AND COALESCE(p.id_comuna, 0) <= 0 THEN 'contact.commune' END,

               CASE WHEN NOT COALESCE(c.cargo ~ '\S', FALSE)
                      OR public.texto_buscable(BTRIM(c.cargo)) = 'sin cargo'
                    THEN CASE WHEN d.es THEN 'contract.position' ELSE 'honorarios.service' END END,
               CASE WHEN d.es AND COALESCE(c.id_sucursal, 0) <= 0 THEN 'contract.branch' END,
               CASE WHEN d.es AND COALESCE(c.id_tipo_trabajador, 0) <= 0 THEN 'contract.worker-type' END,
               CASE WHEN d.es AND COALESCE(c.id_tipo_jornada, 0) <= 0 THEN 'contract.schedule-type' END,
               CASE WHEN d.es AND c.codigo_tipo_contrato IS NULL THEN 'contract.contract-type' END,
               CASE WHEN c.fecha_inicio IS NULL THEN 'contract.start-date' END,
               CASE WHEN d.es AND c.fecha_contrato IS NULL THEN 'contract.document-date' END,
               CASE WHEN x.casa AND c.casa_particular_modalidad IS NULL
                    THEN 'contract.household.modality' END,
               CASE WHEN x.casa AND NOT COALESCE(c.casa_particular_labores ~ '\S', FALSE)
                    THEN 'contract.household.duties' END,
               CASE WHEN x.casa AND NOT COALESCE(c.casa_particular_domicilio_especifico ~ '\S', FALSE)
                    THEN 'contract.household.work-address' END,
               CASE WHEN x.casa AND c.casa_particular_registro_dt_estado IS NULL
                    THEN 'contract.household.dt-status' END,
               CASE WHEN x.casa AND c.casa_particular_registro_dt_estado = 'REGISTRADO'
                     AND c.casa_particular_registro_dt_fecha IS NULL
                    THEN 'contract.household.dt-date' END,
               CASE WHEN x.casa AND c.casa_particular_registro_dt_estado = 'REGISTRADO'
                     AND NOT COALESCE(c.casa_particular_registro_dt_folio ~ '\S', FALSE)
                    THEN 'contract.household.dt-folio' END,
               CASE WHEN x.con_plazo AND c.fecha_termino IS NULL THEN 'contract.end-date' END,
               CASE WHEN x.con_plazo AND c.fecha_termino < c.fecha_inicio
                    THEN 'contract.end-date-after-start' END,
               -- Un ingreso el 29 de febrero cumple dos años el 1 de marzo.
               CASE WHEN d.es AND c.codigo_tipo_contrato = 'PLAZO_FIJO'
                     AND c.fecha_termino > (c.fecha_inicio + INTERVAL '2 years')::DATE
                         + CASE WHEN TO_CHAR(c.fecha_inicio, 'MMDD') = '0229' THEN 1 ELSE 0 END
                    THEN 'contract.fixed-term-max-two-years' END,
               CASE WHEN COALESCE(r.sueldo_base, 0) <= 0
                    THEN CASE WHEN d.es THEN 'contract.salary' ELSE 'honorarios.amount' END END,
               CASE WHEN COALESCE(r.id_moneda, 0) <= 0
                    THEN CASE WHEN d.es THEN 'contract.currency' ELSE 'honorarios.currency' END END,
               CASE WHEN d.es AND COALESCE(r.horas_semanales, 0) <= 0 THEN 'contract.weekly-hours' END,
               CASE WHEN x.con_limite AND r.horas_semanales > 42
                    THEN 'contract.weekly-hours-current-limit' END,
               CASE WHEN x.excluida AND c.causal_exclusion_jornada IS NULL
                    THEN 'contract.schedule-exclusion-causal' END,
               CASE WHEN x.excluida AND NOT COALESCE(c.justificacion_exclusion_jornada ~ '\S', FALSE)
                    THEN 'contract.schedule-exclusion-justification' END,
               CASE WHEN x.puertas_adentro AND NOT COALESCE(r.distribucion_jornada ~ '\S', FALSE)
                    THEN 'contract.household.live-in-distribution' END,
               CASE WHEN d.es AND COALESCE(r.dias_semanales, 0) <= 0 THEN 'contract.weekly-days' END,
               CASE WHEN x.con_limite AND r.dias_semanales > 6 THEN 'contract.weekly-days-limit' END,
               CASE WHEN d.es AND COALESCE(se.activa, r.semana_corrida_activa, FALSE)
                     AND COALESCE(CARDINALITY(se.dias_laborables), 0) = 0
                    THEN 'contract.week-run' END,
               CASE WHEN d.es AND x.con_zona AND NOT COALESCE(zo.territorio ~ '\S', FALSE)
                    THEN 'contract.extreme-zone-area' END,
               CASE WHEN d.es AND x.con_zona AND COALESCE(zo.porcentaje, 0) <= 0
                    THEN 'contract.extreme-zone-rate' END,
               -- Entró siendo menor y sigue siéndolo al cierre del período.
               CASE WHEN d.es
                     AND p.fecha_nacimiento <= COALESCE(c.fecha_inicio, CURRENT_DATE)
                     AND EXTRACT(YEAR FROM AGE(COALESCE(c.fecha_inicio, CURRENT_DATE), p.fecha_nacimiento)) < 18
                     AND EXTRACT(YEAR FROM AGE(pe.fin, p.fecha_nacimiento)) < 18
                     AND pm.id_persona IS NULL
                    THEN 'profile-laboral.minor-review' END,

               CASE WHEN d.es AND COALESCE(pv.tipo_prevision::TEXT, 'NINGUNA') = 'NINGUNA'
                    THEN 'prevision.regime' END,
               CASE WHEN x.afp AND COALESCE(pv.id_afp, 0) <= 0 THEN 'prevision.afp' END,
               CASE WHEN x.ips
                     AND NOT (COALESCE(pv.id_entidad_previsional_ips, 0) > 0
                          AND COALESCE(pv.id_ex_caja_previsional, 0) > 0
                          AND COALESCE(pv.id_regimen_ex_caja, 0) > 0)
                     AND NOT (COALESCE(pv.nombre_ex_caja ~ '\S', FALSE)
                          AND COALESCE(pv.regimen_ex_caja ~ '\S', FALSE)
                          AND COALESCE(pv.tasa_ex_caja, 0) > 0)
                    THEN 'prevision.ips-data' END,
               CASE WHEN (x.afp OR x.ips) AND COALESCE(sa.id_salud, 0) <= 0 THEN 'prevision.health' END,
               CASE WHEN (x.afp OR x.ips) AND COALESCE(sa.id_moneda_plan, 0) <= 0
                     AND NOT (sa.id_moneda_plan IS NULL AND COALESCE(sa.es_fonasa, FALSE) AND pesos.hay)
                    THEN 'prevision.health-currency' END,
               CASE WHEN (x.afp OR x.ips) AND NOT COALESCE(sa.es_fonasa, FALSE)
                     AND COALESCE(sa.valor_plan, -1) < 0 THEN 'prevision.health-plan' END,
               CASE WHEN (x.afp OR x.ips) AND NOT COALESCE(sa.es_fonasa, FALSE)
                     AND COALESCE(sa.adicional_auge_ges, -1) < 0 THEN 'prevision.health-ges' END,
               CASE WHEN x.con_cuenta2 AND COALESCE(c2.id_moneda, 0) <= 0
                    THEN 'prevision.account2-currency' END,
               CASE WHEN x.con_cuenta2 AND COALESCE(c2.monto, 0) <= 0
                    THEN 'prevision.account2-value' END,
               CASE WHEN x.con_apv AND COALESCE(ap.id_institucion_apv, 0) <= 0
                    THEN 'prevision.apv-institution' END,
               CASE WHEN x.con_apv AND COALESCE(ap.id_moneda, 0) <= 0
                    THEN 'prevision.apv-currency' END,
               CASE WHEN x.con_apv AND COALESCE(ap.monto, 0) <= 0 THEN 'prevision.apv-amount' END,
               CASE WHEN x.con_apv AND COALESCE(ap.id_forma_pago_apv, 0) <= 0
                    THEN 'prevision.apv-payment' END,
               CASE WHEN x.con_apv AND COALESCE(ap.deposito_convenido_apvi, -1) < 0
                    THEN 'prevision.apv-agreement' END,

               CASE WHEN d.es AND NOT COALESCE(cu.con_banco, FALSE) THEN 'bank.bank' END,
               CASE WHEN d.es AND NOT COALESCE(cu.con_tipo, FALSE) THEN 'bank.account-type' END,
               CASE WHEN d.es AND NOT COALESCE(cu.con_numero, FALSE) THEN 'bank.account-number' END
           ], NULL) AS faltan
      FROM public.persona p
      LEFT JOIN contratos c ON c.id_persona = p.id_persona
     CROSS JOIN periodo pe
     CROSS JOIN LATERAL (
         SELECT EXISTS (
             SELECT 1 FROM public.moneda m
              WHERE COALESCE(m.codigo, '') || ' ' || m.nombre ~* '(clp|peso)'
         ) AS hay
     ) pesos
      LEFT JOIN public.departamento_empresa de ON de.id_departamento_empresa = c.id_departamento_empresa
      LEFT JOIN centros ce ON ce.id_contrato = c.id_contrato
      LEFT JOIN remuneraciones r ON r.id_contrato = c.id_contrato
      LEFT JOIN sueldos_vigentes sv ON sv.id_contrato = c.id_contrato
      LEFT JOIN monedas mo ON mo.id_contrato = c.id_contrato
      LEFT JOIN previsiones pv ON pv.id_contrato = c.id_contrato
      LEFT JOIN saludes sa ON sa.id_contrato = c.id_contrato
      LEFT JOIN semanas se ON se.id_contrato = c.id_contrato
      LEFT JOIN zonas zo ON zo.id_contrato = c.id_contrato
      LEFT JOIN apvs ap ON ap.id_contrato = c.id_contrato
      LEFT JOIN cuentas2 c2 ON c2.id_contrato = c.id_contrato
      LEFT JOIN cuentas cu ON cu.id_persona = p.id_persona
      LEFT JOIN permisos_menor pm ON pm.id_persona = p.id_persona
     CROSS JOIN LATERAL (SELECT COALESCE(c.relacion_laboral, 'CONTRATO') <> 'HONORARIOS' AS es) d
     CROSS JOIN LATERAL (
         SELECT d.es AND COALESCE(c.codigo_tipo_contrato = 'CASA_PARTICULAR', FALSE) AS casa,
                d.es AND COALESCE(c.codigo_tipo_contrato = 'CASA_PARTICULAR'
                    AND c.casa_particular_modalidad = 'PUERTAS_ADENTRO', FALSE) AS puertas_adentro,
                d.es AND COALESCE(c.codigo_tipo_contrato NOT IN ('INDEFINIDO', 'CASA_PARTICULAR'), FALSE)
                    AS con_plazo,
                d.es AND COALESCE(c.excluido_limite_jornada, FALSE) AS excluida,
                d.es AND NOT COALESCE(c.excluido_limite_jornada, FALSE)
                    AND NOT COALESCE(c.codigo_tipo_contrato = 'CASA_PARTICULAR'
                        AND c.casa_particular_modalidad = 'PUERTAS_ADENTRO', FALSE) AS con_limite,
                zo.id_contrato IS NOT NULL OR COALESCE(r.zona_extrema_activa, FALSE) AS con_zona,
                d.es AND COALESCE(pv.tipo_prevision = 'AFP', FALSE) AS afp,
                d.es AND COALESCE(pv.tipo_prevision = 'IPS', FALSE) AS ips,
                d.es AND COALESCE(pv.tipo_prevision = 'AFP', FALSE)
                    AND (c2.id_moneda IS NOT NULL OR c2.monto IS NOT NULL) AS con_cuenta2,
                d.es AND COALESCE(pv.tipo_prevision = 'AFP', FALSE)
                    AND ap.id_contrato IS NOT NULL AS con_apv
     ) x
     -- Quien tiene contrato en la empresa o, sin ningún contrato, fue registrado en ella (SEC-14).
     WHERE c.id_contrato IS NOT NULL
        OR (p.id_empresa_registro = p_id_empresa
            AND NOT EXISTS (SELECT 1 FROM public.contrato o WHERE o.id_persona = p.id_persona))
)
SELECT b.id_persona, b.id_contrato, b.rut, b.dv, b.nombres, b.apellido_paterno, b.apellido_materno,
       b.cargo, b.departamento, b.centro_costo, b.fecha_inicio, b.sueldo_vigente, b.moneda, b.estado,
       b.estado_ficha, b.apto_para_remuneraciones, b.paso_alta_avanzada, b.honorarios,
       b.tipo_contrato, b.jornada, b.regimen_previsional, b.salud, b.faltan,
       CASE WHEN b.faltan = '{}' THEN b.faltan ELSE ARRAY(
           SELECT DISTINCT CASE
                      WHEN f.id = 'prevision.afp' THEN 'afp'
                      WHEN f.id LIKE 'prevision.health%' THEN 'salud'
                      WHEN f.id LIKE 'bank.%' THEN 'cuenta'
                      WHEN f.id IN ('contract.weekly-hours', 'contract.weekly-days') THEN 'jornada'
                      -- Una jornada sobre el máximo se ajusta; si además falta un dato, va junta.
                      WHEN f.id IN ('contract.weekly-hours-current-limit', 'contract.weekly-days-limit')
                          THEN CASE WHEN CARDINALITY(ARRAY(
                                        SELECT 1 FROM UNNEST(b.faltan) j(id) WHERE j.id LIKE 'contract.weekly-%'
                                    )) > 1 THEN 'jornada' ELSE f.id END
                      -- Los datos del APVI se piden como uno solo: el primero que falta.
                      WHEN f.id LIKE 'prevision.apv-%'
                          THEN (SELECT a.id FROM UNNEST(b.faltan) WITH ORDINALITY a(id, n)
                                 WHERE a.id LIKE 'prevision.apv-%' ORDER BY a.n LIMIT 1)
                      ELSE f.id
                  END
             FROM UNNEST(b.faltan) f(id)
       ) END
  FROM base b;
$$;

COMMENT ON FUNCTION public.empleados_evaluados(INTEGER, TEXT) IS
    'EMP-03: qué le falta a cada ficha de una empresa. Interna: la llama listar_empleados, que revisa el permiso.';

-- ---------------------------------------------------------------------
-- 3. Una página de la lista, con sus cantidades
-- ---------------------------------------------------------------------
-- p_filtros: { "busqueda": "texto", "cargo": ["a", "b"], "fechaIngreso": { "from", "to" } }.
-- p_rangos: rangos sugeridos de fechaIngreso y sueldoBase, para contar cuántos trae cada uno.
-- p_limite NULL: todas las filas del resultado (descargar o cambiar el estado de todos).
CREATE OR REPLACE FUNCTION public.listar_empleados(
    p_periodo TEXT,
    p_vista TEXT DEFAULT 'activos',
    p_filtros JSONB DEFAULT '{}',
    p_rangos JSONB DEFAULT '{}',
    p_orden TEXT DEFAULT 'nombre',
    p_descendente BOOLEAN DEFAULT FALSE,
    p_limite INTEGER DEFAULT 50,
    p_desde INTEGER DEFAULT 0
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    c_listas CONSTANT TEXT[] := ARRAY['situacionFicha', 'departamento', 'cargo', 'centroCosto',
        'estado', 'tipoContrato', 'jornada', 'regimenPrevisional', 'salud'];
    c_rangos CONSTANT TEXT[] := ARRAY['fechaIngreso', 'sueldoBase'];
    v_id_empresa INTEGER := public.current_user_empresa_id();
    v_filtro RECORD;
    v_rut TEXT;
    v_palabras TEXT[];
    v_resultado JSONB;
BEGIN
    IF v_id_empresa IS NULL OR NOT public.sec_puede_ver('empleados') THEN
        RAISE EXCEPTION 'Su perfil no tiene acceso a los empleados.' USING ERRCODE = '42501';
    END IF;

    IF COALESCE(p_periodo, '') !~ '^[0-9]{4}-(0[1-9]|1[0-2])$'
       OR COALESCE(p_vista, '') NOT IN ('activos', 'alta', 'todos')
       OR COALESCE(p_orden, '') NOT IN ('nombre', 'rut', 'cargo', 'departamento', 'centroCosto',
            'fechaIngreso', 'estado', 'sueldoBase')
       OR p_descendente IS NULL
       OR p_limite < 1
       OR COALESCE(p_desde, -1) < 0
       OR COALESCE(JSONB_TYPEOF(p_filtros), '') <> 'object'
       OR COALESCE(JSONB_TYPEOF(p_rangos), '') <> 'object' THEN
        RAISE EXCEPTION 'La consulta de empleados no es válida.' USING ERRCODE = '22023';
    END IF;

    FOR v_filtro IN SELECT f.key AS id, f.value AS valor FROM JSONB_EACH(p_filtros) f LOOP
        IF NOT (CASE
            WHEN v_filtro.id = 'busqueda' THEN JSONB_TYPEOF(v_filtro.valor) = 'string'
            WHEN v_filtro.id = ANY (c_listas) THEN JSONB_TYPEOF(v_filtro.valor) = 'array'
            WHEN v_filtro.id = ANY (c_rangos) THEN JSONB_TYPEOF(v_filtro.valor) = 'object'
            ELSE FALSE
        END) THEN
            RAISE EXCEPTION 'El filtro no es válido.' USING ERRCODE = '22023';
        END IF;
    END LOOP;

    -- Por palabras del nombre, sin tildes, o por parte del RUT con o sin puntos.
    v_rut := LOWER(REGEXP_REPLACE(COALESCE(p_filtros ->> 'busqueda', ''), '[.\s-]', '', 'g'));
    v_palabras := ARRAY_REMOVE(
        REGEXP_SPLIT_TO_ARRAY(public.texto_buscable(p_filtros ->> 'busqueda'), '\s+'), '');

    WITH evaluadas AS MATERIALIZED (
        SELECT e.*,
               e.estado = 'BORRADOR' OR e.estado = 'EN_PROCESO' OR e.paso_alta IS NOT NULL AS en_alta,
               e.faltan = '{}' AS completa,
               COALESCE(NULLIF(BTRIM(e.cargo), ''), 'Sin cargo') AS cargo_texto,
               COALESCE(e.departamento, 'Sin departamento') AS departamento_texto,
               COALESCE(e.centro_costo, 'Sin centro de costo') AS centro_texto,
               COALESCE(NULLIF(BTRIM(CONCAT_WS(' ', NULLIF(e.nombres, ''), NULLIF(e.apellido_paterno, ''),
                   NULLIF(e.apellido_materno, ''))), ''), 'Nuevo Colaborador') AS nombre
          FROM public.empleados_evaluados(v_id_empresa, p_periodo) e
    ),
    clasificadas AS (
        SELECT e.*,
               CASE WHEN e.paso_alta IS NOT NULL THEN 'borrador'
                    WHEN e.estado IN ('BORRADOR', 'EN_PROCESO') AND e.estado_ficha = 'INCOMPLETO'
                        THEN 'en_proceso'
                    ELSE LOWER(e.estado) END AS estado_visible,
               CASE WHEN e.honorarios THEN 'no_aplica'
                    WHEN e.paso_alta IS NOT NULL OR e.estado_ficha = 'BORRADOR' OR NOT e.completa
                        THEN 'no_apta'
                    WHEN e.estado = 'ACTIVO' AND e.estado_ficha = 'VALIDO' AND e.apto_registrado
                        THEN 'apta'
                    WHEN e.estado IN ('ACTIVO', 'EN_PROCESO') THEN 'por_validar'
                    ELSE 'no_apta' END AS aptitud
          FROM evaluadas e
    ),
    situaciones AS (
        SELECT e.*,
               p_vista = 'todos' OR (p_vista = 'alta' AND e.en_alta)
                   OR (p_vista = 'activos' AND e.estado = 'ACTIVO' AND NOT e.en_alta) AS en_vista,
               ARRAY_REMOVE(ARRAY[
                   CASE WHEN a.atencion THEN 'incompletas' END,
                   CASE WHEN e.aptitud = 'por_validar' THEN 'por_validar' END,
                   CASE WHEN e.aptitud = 'apta' THEN 'aptas' END
               ], NULL) || CASE WHEN a.atencion AND e.paso_alta IS NULL THEN e.claves ELSE '{}' END
                   AS situacion
          FROM clasificadas e
         CROSS JOIN LATERAL (
             SELECT e.estado IN ('BORRADOR', 'EN_PROCESO', 'ACTIVO')
                AND e.aptitud IN ('no_apta', 'por_validar') AS atencion
         ) a
    ),
    -- Los filtros llegan como texto y se comparan como datos: nunca se arma SQL con ellos.
    puestos AS (
        SELECT f.key AS id,
               CASE WHEN JSONB_TYPEOF(f.value) = 'array'
                    THEN ARRAY(SELECT JSONB_ARRAY_ELEMENTS_TEXT(f.value)) END AS valores,
               NULLIF(BTRIM(f.value ->> 'from'), '') AS desde,
               NULLIF(BTRIM(f.value ->> 'to'), '') AS hasta
          FROM JSONB_EACH(p_filtros) f
         WHERE f.key <> 'busqueda'
    ),
    activos AS (
        SELECT COALESCE(JSONB_OBJECT_AGG(p.id, TO_JSONB(p.valores)) FILTER (WHERE p.valores IS NOT NULL), '{}')
                   AS listas,
               MAX(p.desde) FILTER (WHERE p.id = 'fechaIngreso')::DATE AS ingreso_desde,
               MAX(p.hasta) FILTER (WHERE p.id = 'fechaIngreso')::DATE AS ingreso_hasta,
               MAX(p.desde) FILTER (WHERE p.id = 'sueldoBase')::NUMERIC AS sueldo_desde,
               MAX(p.hasta) FILTER (WHERE p.id = 'sueldoBase')::NUMERIC AS sueldo_hasta
          FROM puestos p
         WHERE CARDINALITY(p.valores) > 0 OR p.desde IS NOT NULL OR p.hasta IS NOT NULL
    ),
    marcadas AS MATERIALIZED (
        SELECT s.*,
               (s.sueldo_base > 0 AND COALESCE(s.moneda, 'CLP') = 'CLP') IS TRUE AS sueldo_en_pesos,
               v_rut = ''
                   OR POSITION(v_rut IN LOWER(s.rut || s.dv)) > 0
                   OR NOT EXISTS (
                       SELECT 1 FROM UNNEST(v_palabras) w
                        WHERE POSITION(w IN b.nombre_buscable) = 0
                   ) AS coincide,
               ARRAY_REMOVE(ARRAY[
                   CASE WHEN a.listas ? 'situacionFicha'
                         AND NOT a.listas -> 'situacionFicha' ?| s.situacion THEN 'situacionFicha' END,
                   CASE WHEN a.listas ? 'departamento'
                         AND NOT a.listas -> 'departamento' ? s.departamento_texto THEN 'departamento' END,
                   CASE WHEN a.listas ? 'cargo'
                         AND NOT a.listas -> 'cargo' ? s.cargo_texto THEN 'cargo' END,
                   CASE WHEN a.listas ? 'centroCosto'
                         AND NOT a.listas -> 'centroCosto' ? s.centro_texto THEN 'centroCosto' END,
                   CASE WHEN a.listas ? 'estado'
                         AND NOT a.listas -> 'estado' ? s.estado_visible THEN 'estado' END,
                   CASE WHEN a.listas ? 'tipoContrato'
                         AND NOT a.listas -> 'tipoContrato' ? COALESCE(s.tipo_contrato, '') THEN 'tipoContrato' END,
                   CASE WHEN a.listas ? 'jornada'
                         AND NOT a.listas -> 'jornada' ? COALESCE(s.jornada, '') THEN 'jornada' END,
                   CASE WHEN a.listas ? 'regimenPrevisional'
                         AND NOT a.listas -> 'regimenPrevisional' ? COALESCE(s.regimen_previsional, '')
                        THEN 'regimenPrevisional' END,
                   CASE WHEN a.listas ? 'salud'
                         AND NOT a.listas -> 'salud' ? COALESCE(s.salud, '') THEN 'salud' END,
                   CASE WHEN COALESCE(a.ingreso_desde, a.ingreso_hasta) IS NOT NULL
                         AND (s.fecha_inicio >= COALESCE(a.ingreso_desde, s.fecha_inicio)
                          AND s.fecha_inicio <= COALESCE(a.ingreso_hasta, s.fecha_inicio)) IS NOT TRUE
                        THEN 'fechaIngreso' END,
                   -- Los sueldos en UF no se comparan con montos en pesos.
                   CASE WHEN COALESCE(a.sueldo_desde, a.sueldo_hasta) IS NOT NULL
                         AND (s.sueldo_base > 0 AND COALESCE(s.moneda, 'CLP') = 'CLP'
                          AND s.sueldo_base >= COALESCE(a.sueldo_desde, s.sueldo_base)
                          AND s.sueldo_base <= COALESCE(a.sueldo_hasta, s.sueldo_base)) IS NOT TRUE
                        THEN 'sueldoBase' END
               ], NULL) AS fallas
          FROM situaciones s
         CROSS JOIN activos a
         CROSS JOIN LATERAL (
             SELECT CASE WHEN v_rut <> '' THEN public.texto_buscable(s.nombre) END AS nombre_buscable
         ) b
    ),
    ordenadas AS (
        SELECT m.*,
               ROW_NUMBER() OVER (ORDER BY
                   (o.texto IS NULL AND o.numero IS NULL),
                   CASE WHEN NOT p_descendente THEN o.texto END COLLATE public.es_con_numeros,
                   CASE WHEN p_descendente THEN o.texto END COLLATE public.es_con_numeros DESC,
                   CASE WHEN NOT p_descendente THEN o.numero END,
                   CASE WHEN p_descendente THEN o.numero END DESC,
                   m.id_persona DESC) AS posicion
          FROM marcadas m
         CROSS JOIN LATERAL (
             SELECT CASE p_orden
                        -- El tabulador va antes que un espacio: «Soto» antes que «Soto Araya».
                        WHEN 'nombre' THEN CASE
                            WHEN BTRIM(CONCAT(m.apellido_paterno, m.apellido_materno)) = '' THEN m.nombre
                            ELSE BTRIM(m.apellido_paterno) || E'\t' || BTRIM(COALESCE(m.apellido_materno, ''))
                                 || E'\t' || BTRIM(m.nombres) END
                        WHEN 'cargo' THEN m.cargo_texto
                        WHEN 'departamento' THEN m.departamento_texto
                        WHEN 'centroCosto' THEN m.centro_texto
                        WHEN 'estado' THEN LOWER(m.estado)
                    END AS texto,
                    CASE p_orden
                        WHEN 'rut' THEN m.rut::NUMERIC
                        WHEN 'fechaIngreso' THEN (m.fecha_inicio - DATE '1900-01-01')::NUMERIC
                        WHEN 'sueldoBase' THEN COALESCE(m.sueldo_base, 0)
                    END AS numero
         ) o
         WHERE m.en_vista AND m.coincide AND m.fallas = '{}'
    ),
    -- Cada opción cuenta con los demás filtros puestos, sin el suyo. Las que quedan en cero siguen.
    opciones AS (
        SELECT v.filtro, v.valor,
               COUNT(*) FILTER (WHERE m.coincide AND (m.fallas = '{}' OR m.fallas = ARRAY[v.filtro])) AS personas
          FROM marcadas m
         CROSS JOIN LATERAL (
             VALUES ('departamento', m.departamento_texto), ('cargo', m.cargo_texto),
                    ('centroCosto', m.centro_texto), ('estado', m.estado_visible),
                    ('tipoContrato', m.tipo_contrato), ('jornada', m.jornada),
                    ('regimenPrevisional', m.regimen_previsional), ('salud', m.salud)
             UNION ALL
             SELECT 'situacionFicha', s FROM UNNEST(m.situacion) s
             UNION ALL
             SELECT 'fechaIngreso', 'rango-' || (r.n - 1)
               FROM JSONB_ARRAY_ELEMENTS(COALESCE(p_rangos -> 'fechaIngreso', '[]')) WITH ORDINALITY r(rango, n)
              WHERE m.fecha_inicio >= COALESCE(NULLIF(r.rango ->> 'from', '')::DATE, m.fecha_inicio)
                AND m.fecha_inicio <= COALESCE(NULLIF(r.rango ->> 'to', '')::DATE, m.fecha_inicio)
             UNION ALL
             SELECT 'sueldoBase', 'rango-' || (r.n - 1)
               FROM JSONB_ARRAY_ELEMENTS(COALESCE(p_rangos -> 'sueldoBase', '[]')) WITH ORDINALITY r(rango, n)
              WHERE m.sueldo_en_pesos
                AND m.sueldo_base >= COALESCE(NULLIF(r.rango ->> 'from', '')::NUMERIC, m.sueldo_base)
                AND m.sueldo_base <= COALESCE(NULLIF(r.rango ->> 'to', '')::NUMERIC, m.sueldo_base)
         ) v(filtro, valor)
         WHERE m.en_vista AND v.valor <> ''
         GROUP BY v.filtro, v.valor
    )
    SELECT JSONB_BUILD_OBJECT(
        'total', (SELECT COUNT(*) FROM ordenadas),
        'ids', (SELECT COALESCE(JSONB_AGG(o.id_persona ORDER BY o.posicion), '[]') FROM ordenadas o),
        'filas', (
            SELECT COALESCE(JSONB_AGG(JSONB_BUILD_OBJECT(
                       'id_persona', o.id_persona, 'id_contrato', o.id_contrato, 'rut', o.rut, 'dv', o.dv,
                       'nombres', o.nombres, 'apellido_paterno', o.apellido_paterno,
                       'apellido_materno', o.apellido_materno, 'cargo', o.cargo,
                       'departamento', o.departamento, 'centro_costo', o.centro_costo,
                       'fecha_inicio', o.fecha_inicio, 'sueldo_base', o.sueldo_base, 'moneda', o.moneda,
                       'estado', o.estado, 'estado_ficha', o.estado_ficha,
                       'apto_registrado', o.apto_registrado, 'paso_alta', o.paso_alta,
                       'honorarios', o.honorarios, 'tipo_contrato', o.tipo_contrato, 'jornada', o.jornada,
                       'regimen_previsional', o.regimen_previsional, 'salud', o.salud, 'faltan', o.faltan
                   ) ORDER BY o.posicion), '[]')
              FROM ordenadas o
             WHERE o.posicion > p_desde AND (p_limite IS NULL OR o.posicion <= p_desde::BIGINT + p_limite)
        ),
        'vistas', (
            SELECT JSONB_BUILD_OBJECT(
                'activos', COUNT(*) FILTER (WHERE m.estado = 'ACTIVO' AND NOT m.en_alta),
                'alta', COUNT(*) FILTER (WHERE m.en_alta),
                'todos', COUNT(*))
              FROM marcadas m
        ),
        'opciones', (
            SELECT COALESCE(JSONB_OBJECT_AGG(g.filtro, g.valores), '{}')
              FROM (SELECT o.filtro, JSONB_OBJECT_AGG(o.valor, o.personas) AS valores
                      FROM opciones o GROUP BY o.filtro) g
        ),
        -- Lo que falta hoy en toda la empresa: con eso se arma el filtro «Pendientes».
        'pendientes', (
            SELECT COALESCE(JSONB_OBJECT_AGG(g.clave, g.personas), '{}')
              FROM (SELECT s.clave, COUNT(*) AS personas
                      FROM marcadas m CROSS JOIN LATERAL UNNEST(m.situacion) s(clave)
                     WHERE s.clave NOT IN ('incompletas', 'por_validar', 'aptas')
                     GROUP BY s.clave) g
        ),
        -- Suma por moneda: los sueldos en UF no se mezclan con los pesos.
        'sueldos', (
            SELECT COALESCE(JSONB_OBJECT_AGG(g.moneda, g.total), '{}')
              FROM (SELECT COALESCE(o.moneda, 'CLP') AS moneda, SUM(o.sueldo_base) AS total
                      FROM ordenadas o WHERE o.sueldo_base <> 0 GROUP BY 1) g
        ),
        -- Para explicar una lista vacía: qué filtro quitar o en qué pestaña está.
        'fuera_solo_por', (
            SELECT COALESCE(JSONB_OBJECT_AGG(g.filtro, g.personas), '{}')
              FROM (SELECT m.fallas[1] AS filtro, COUNT(*) AS personas
                      FROM marcadas m
                     WHERE m.en_vista AND m.coincide AND CARDINALITY(m.fallas) = 1
                     GROUP BY 1) g
        ),
        'sin_filtros', (SELECT COUNT(*) FROM marcadas m WHERE m.en_vista AND m.coincide),
        'busqueda_en_todos', (SELECT COUNT(*) FROM marcadas m WHERE m.coincide),
        'situacion_en_todos', (
            SELECT COUNT(*) FROM marcadas m WHERE NOT 'situacionFicha' = ANY (m.fallas)),
        'situacion_en_alta', (
            SELECT COUNT(*) FROM marcadas m WHERE m.en_alta AND NOT 'situacionFicha' = ANY (m.fallas)),
        -- El registro dice apta y la regla ya no: la aplicación las vuelve a evaluar y corrige.
        'desactualizadas', (
            SELECT COALESCE(JSONB_AGG(m.id_persona), '[]')
              FROM marcadas m
             WHERE m.estado_ficha = 'VALIDO' AND m.apto_registrado
               AND NOT (m.completa AND m.paso_alta IS NULL AND m.estado IN ('ACTIVO', 'EN_PROCESO')))
    ) INTO v_resultado;

    RETURN v_resultado;
END;
$$;

COMMENT ON FUNCTION public.listar_empleados(TEXT, TEXT, JSONB, JSONB, TEXT, BOOLEAN, INTEGER, INTEGER) IS
    'EMP-03: una página de Empleados, filtrada y ordenada en la base, con cantidades por pestaña y filtro.';

-- ---------------------------------------------------------------------
-- 4. Nóminas sin cerrar de unas personas, aunque el perfil no vea Nóminas
-- ---------------------------------------------------------------------
-- Interna. Solo «cerrada» y «anulada» dejan de bloquear (periodosQueBloqueanDesactivacion).
CREATE OR REPLACE FUNCTION public.nominas_que_bloquean(p_ids INTEGER[])
RETURNS TABLE (id_persona INTEGER, id_empresa INTEGER, periodo TEXT, estado TEXT)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT DISTINCT t.id, n.id_empresa, n.periodo, n.estado
      FROM public.nomina_periodo n
      JOIN public.segmento_nomina s ON s.id_nomina_periodo = n.id
     CROSS JOIN LATERAL UNNEST(s.trabajador_ids) t(id)
     WHERE n.estado NOT IN ('cerrada', 'anulada')
       AND s.trabajador_ids && p_ids
       AND t.id = ANY (p_ids);
$$;

CREATE OR REPLACE FUNCTION public.nominas_abiertas_de_personas(p_ids INTEGER[])
RETURNS TABLE (id_persona INTEGER, periodo TEXT, estado TEXT)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF public.current_user_empresa_id() IS NULL OR NOT public.sec_puede_ver('empleados') THEN
        RAISE EXCEPTION 'Su perfil no tiene acceso a los empleados.' USING ERRCODE = '42501';
    END IF;

    RETURN QUERY
    SELECT b.id_persona, b.periodo, b.estado
      FROM public.nominas_que_bloquean(p_ids) b
     WHERE b.id_empresa = public.current_user_empresa_id()
     ORDER BY b.id_persona, b.periodo;
END;
$$;

COMMENT ON FUNCTION public.nominas_abiertas_de_personas(INTEGER[]) IS
    'EMP-03: nóminas sin cerrar que impiden sacar a una persona de Activo. Responde a quien ve Empleados.';

CREATE OR REPLACE FUNCTION public.trg_persona_en_nomina_abierta()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF EXISTS (SELECT 1 FROM public.nominas_que_bloquean(ARRAY[NEW.id_persona])) THEN
        RAISE EXCEPTION 'La persona está en una nómina sin cerrar. Retírela de la dotación o cierre esa nómina.'
            USING ERRCODE = 'P0001';
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_persona_en_nomina_abierta ON public.persona;
CREATE TRIGGER trg_persona_en_nomina_abierta
    BEFORE UPDATE OF estado ON public.persona
    FOR EACH ROW
    WHEN (OLD.estado = 'ACTIVO' AND NEW.estado IS DISTINCT FROM OLD.estado)
    EXECUTE FUNCTION public.trg_persona_en_nomina_abierta();

-- ---------------------------------------------------------------------
-- 5. Quién puede llamar a cada función
-- ---------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.texto_buscable(TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.empleados_evaluados(INTEGER, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.nominas_que_bloquean(INTEGER[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.trg_persona_en_nomina_abierta() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.listar_empleados(TEXT, TEXT, JSONB, JSONB, TEXT, BOOLEAN, INTEGER, INTEGER)
    FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.nominas_abiertas_de_personas(INTEGER[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.listar_empleados(TEXT, TEXT, JSONB, JSONB, TEXT, BOOLEAN, INTEGER, INTEGER)
    TO authenticated;
GRANT EXECUTE ON FUNCTION public.nominas_abiertas_de_personas(INTEGER[]) TO authenticated;

-- ---------------------------------------------------------------------
-- 6. Comprobación: si algo quedó mal, no se aplica nada
-- ---------------------------------------------------------------------
DO $$
DECLARE
    v_funcion REGPROCEDURE;
BEGIN
    FOREACH v_funcion IN ARRAY ARRAY[
        'public.listar_empleados(text,text,jsonb,jsonb,text,boolean,integer,integer)',
        'public.nominas_abiertas_de_personas(integer[])',
        'public.empleados_evaluados(integer,text)',
        'public.nominas_que_bloquean(integer[])'
    ]::REGPROCEDURE[] LOOP
        IF HAS_FUNCTION_PRIVILEGE('anon', v_funcion, 'EXECUTE') THEN
            RAISE EXCEPTION 'EMP-03: % quedó abierta a anon.', v_funcion;
        END IF;
    END LOOP;
    IF HAS_FUNCTION_PRIVILEGE('authenticated', 'public.empleados_evaluados(integer,text)', 'EXECUTE')
       OR HAS_FUNCTION_PRIVILEGE('authenticated', 'public.nominas_que_bloquean(integer[])', 'EXECUTE') THEN
        RAISE EXCEPTION 'EMP-03: una función interna quedó abierta a los usuarios.';
    END IF;
    -- Recorre la evaluación completa con los datos reales, sin mostrar ninguno.
    PERFORM COUNT(*) FROM public.empresa e
      CROSS JOIN LATERAL public.empleados_evaluados(e.id_empresa, TO_CHAR(CURRENT_DATE, 'YYYY-MM'));
END;
$$;

NOTIFY pgrst, 'reload schema';

COMMIT;
