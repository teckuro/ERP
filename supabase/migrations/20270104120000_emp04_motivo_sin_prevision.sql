-- =============================================================================
-- EMP-04 — «Sin previsión» vale solo con un motivo legal
-- Fecha: 2027-01-04
--
-- Problema:
--   La lista de Empleados marcaba siempre como incompleta la ficha «Sin previsión», aunque la
--   persona estuviera exenta por edad o pensión (art. 69 del DL 3.500) o fuera técnico
--   extranjero (Ley 18.156), y no revisaba su salud.
--
-- Cambio, en empleados_evaluados():
--   - Con uno de esos motivos en sus condiciones, el régimen ya no figura como dato que falta.
--   - «Sin previsión» pide la salud, menos al técnico extranjero exento.
--   Es la misma regla de src/app/features/empleados/rules/empleado-ficha-validacion.rules.ts.
--
-- Requiere EMP-03. No cambia datos ni permisos.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '10s';

SELECT PG_ADVISORY_XACT_LOCK(HASHTEXT('EMP-04-motivo-sin-prevision'));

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
-- Motivo legal de «Sin previsión» (EMP-04): exento por edad o pensión, o técnico extranjero.
motivos AS (
    SELECT pct.id_contrato, BOOL_OR(tct.codigo = 'TECNICO_EXTRANJERO_EXENTO') AS tecnico
      FROM public.persona_condicion_trabajador pct
      JOIN public.tipo_condicion_trabajador tct USING (id_tipo_condicion_trabajador)
      JOIN contratos c USING (id_contrato)
     WHERE pct.activa
       AND tct.codigo IN ('EXENTO_COTIZACION_PENSION', 'TECNICO_EXTRANJERO_EXENTO')
     GROUP BY pct.id_contrato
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
                     AND (pv.id_contrato IS NULL OR mt.id_contrato IS NULL)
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
               CASE WHEN x.con_salud AND COALESCE(sa.id_salud, 0) <= 0 THEN 'prevision.health' END,
               CASE WHEN x.con_salud AND COALESCE(sa.id_moneda_plan, 0) <= 0
                     AND NOT (sa.id_moneda_plan IS NULL AND COALESCE(sa.es_fonasa, FALSE) AND pesos.hay)
                    THEN 'prevision.health-currency' END,
               CASE WHEN x.con_salud AND NOT COALESCE(sa.es_fonasa, FALSE)
                     AND COALESCE(sa.valor_plan, -1) < 0 THEN 'prevision.health-plan' END,
               CASE WHEN x.con_salud AND NOT COALESCE(sa.es_fonasa, FALSE)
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
      LEFT JOIN motivos mt ON mt.id_contrato = c.id_contrato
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
                -- Todos cotizan salud, menos el técnico extranjero sin previsión chilena.
                d.es AND pv.tipo_prevision IS NOT NULL
                    AND NOT (pv.tipo_prevision = 'NINGUNA' AND COALESCE(mt.tecnico, FALSE)) AS con_salud,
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

COMMIT;
