-- =============================================================================
-- PARAM-IUSC-01 — Tabla general del impuesto único y AFP PlanVital
-- Fecha: 2026-12-24
--
-- Problema 1: la carga mensual leía la tabla del art. 52 bis de la LIR, que rige solo para
-- autoridades y aplica 40 % desde 150 UTM. La tabla general (art. 43 N° 1) aplica 35 % hasta
-- 310 UTM y 40 % sobre ese monto.
-- Problema 2: faltaba PlanVital (código Previred 29, comisión 1,16 %) y sus vigencias.
--
-- Cambio: corrige los dos últimos tramos solo donde el corte está en 150 UTM (la UTM sale del
-- tramo exento, que llega a 13,5 UTM) y agrega PlanVital con las vigencias de 2026 en adelante
-- que ya tienen las demás AFP. Es reejecutable. No recalcula nóminas existentes.
-- =============================================================================

BEGIN;

CREATE TEMP TABLE _iusc_corregida ON COMMIT DROP AS
SELECT exento.vigencia_inicio,
       ROUND(exento.hasta / 13.5 * 310, 2) AS corte,
       ROUND(t35.rebaja + exento.hasta / 13.5 * 310 * 0.05, 2) AS rebaja_40
  FROM public.tabla_impuesto_unico AS exento
  JOIN public.tabla_impuesto_unico AS t35
    ON t35.vigencia_inicio = exento.vigencia_inicio
   AND t35.factor = 0.35
 WHERE exento.factor = 0
   AND ABS(t35.hasta - exento.hasta / 13.5 * 150) < 1;

UPDATE public.tabla_impuesto_unico AS t
   SET hasta = c.corte
  FROM _iusc_corregida AS c
 WHERE t.vigencia_inicio = c.vigencia_inicio
   AND t.factor = 0.35;

UPDATE public.tabla_impuesto_unico AS t
   SET desde = c.corte + 0.01,
       rebaja = c.rebaja_40
  FROM _iusc_corregida AS c
 WHERE t.vigencia_inicio = c.vigencia_inicio
   AND t.factor = 0.4;

-- tramo_impuesto es el espejo mensual, con los límites en pesos enteros.
UPDATE public.tramo_impuesto AS t
   SET hasta = TRUNC(c.corte)
  FROM _iusc_corregida AS c
 WHERE t.periodo = TO_CHAR(c.vigencia_inicio, 'YYYY-MM')
   AND t.factor = 0.35;

UPDATE public.tramo_impuesto AS t
   SET desde = TRUNC(c.corte),
       rebaja = c.rebaja_40
  FROM _iusc_corregida AS c
 WHERE t.periodo = TO_CHAR(c.vigencia_inicio, 'YYYY-MM')
   AND t.factor = 0.4;

INSERT INTO public.afp (
  codigo, nombre, tasa_obligatoria, comision, sis, tasa_empleador,
  vigente, forma_pago_apvi, vigencia_inicio, vigencia_fin
)
SELECT '29', 'PlanVital', a.tasa_obligatoria, 1.16, a.sis, a.tasa_empleador,
       TRUE, a.forma_pago_apvi, a.vigencia_inicio, a.vigencia_fin
  FROM public.afp AS a
 WHERE a.nombre = 'Modelo'
   AND NOT EXISTS (
     SELECT 1 FROM public.afp AS p WHERE LOWER(REPLACE(p.nombre, ' ', '')) = 'planvital'
   );

INSERT INTO public.afp_vigencia (
  id_afp, tasa_obligatoria, comision, sis, tasa_empleador,
  tope_imponible_uf, forma_pago_apvi, vigente, vigencia_inicio, vigencia_fin
)
SELECT p.id_afp, v.tasa_obligatoria, 1.16, v.sis, v.tasa_empleador,
       v.tope_imponible_uf, v.forma_pago_apvi, v.vigente, v.vigencia_inicio, v.vigencia_fin
  FROM public.afp_vigencia AS v
  JOIN public.afp AS a ON a.id_afp = v.id_afp AND a.nombre = 'Modelo'
 CROSS JOIN public.afp AS p
 WHERE LOWER(REPLACE(p.nombre, ' ', '')) = 'planvital'
   AND v.vigencia_inicio >= DATE '2026-01-01'
ON CONFLICT (id_afp, vigencia_inicio) DO NOTHING;

COMMIT;
