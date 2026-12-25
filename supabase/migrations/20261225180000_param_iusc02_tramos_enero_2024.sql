-- =============================================================================
-- PARAM-IUSC-02 — Tramos del impuesto único de enero de 2024
-- Fecha: 2026-12-25
--
-- Problema: 2024-01 tenía datos de ejemplo: tres tramos en vez de ocho, límites que no son los
-- del SII y, en tramo_impuesto, factores 4 y 8 en vez de 0,04 y 0,08.
--
-- Cambio: reemplaza esos tramos por la tabla general mensual publicada por el SII
-- (https://www.sii.cl/valores_y_fechas/impuesto_2da_categoria/impuesto2024.htm). Solo actúa si
-- sigue el dato de ejemplo (tramo exento hasta 806.250), así que es reejecutable. No hay llaves
-- foráneas hacia estas tablas ni nóminas de ese mes.
-- =============================================================================

BEGIN;

CREATE TEMP TABLE _iusc_2024_01 ON COMMIT DROP AS
SELECT v.*
  FROM (VALUES
    (1,        0.00::NUMERIC,   872991.00::NUMERIC, 0.000::NUMERIC,       0.00::NUMERIC),
    (2,   872991.01,           1939980.00,          0.040,            34919.64),
    (3,  1939980.01,           3233300.00,          0.080,           112518.84),
    (4,  3233300.01,           4526620.00,          0.135,           290350.34),
    (5,  4526620.01,           5819940.00,          0.230,           720379.24),
    (6,  5819940.01,           7759920.00,          0.304,          1151054.80),
    (7,  7759920.01,          20046460.00,          0.350,          1508011.12),
    (8, 20046460.01,                 NULL,          0.400,          2510334.12)
  ) AS v (tramo, desde, hasta, factor, rebaja)
 WHERE EXISTS (
   SELECT 1 FROM public.tramo_impuesto
    WHERE periodo = '2024-01' AND factor = 0 AND hasta = 806250
 );

DELETE FROM public.tabla_impuesto_unico
 WHERE vigencia_inicio = DATE '2024-01-01'
   AND EXISTS (SELECT 1 FROM _iusc_2024_01);

INSERT INTO public.tabla_impuesto_unico (tramo, desde, hasta, factor, rebaja, vigencia_inicio, vigencia_fin)
SELECT tramo, desde, hasta, factor, rebaja, DATE '2024-01-01', NULL
  FROM _iusc_2024_01;

DELETE FROM public.tramo_impuesto
 WHERE periodo = '2024-01'
   AND EXISTS (SELECT 1 FROM _iusc_2024_01);

-- Espejo mensual, con los límites en pesos enteros.
INSERT INTO public.tramo_impuesto (periodo, desde, hasta, factor, rebaja)
SELECT '2024-01', TRUNC(desde), TRUNC(hasta), factor, rebaja
  FROM _iusc_2024_01;

COMMIT;
