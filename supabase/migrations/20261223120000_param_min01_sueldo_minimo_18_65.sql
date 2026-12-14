-- =============================================================================
-- PARAM-MIN-01 — El sueldo mínimo de 18 a 65 años es el general
-- Fecha: 2026-12-23
--
-- Problema: la carga mensual guardaba como «18 a 65 años» el monto de menores de 18 y mayores
-- de 65 (Previred lo publica junto al tope del ex INP) y dejaba vacío el de ese tramo. El motor
-- usa el de 18 a 65 para el tope de gratificación (art. 50) y para validar el sueldo base.
--
-- Cambio: mueve cada monto a su columna. Solo toca filas con el cruce: mínimo de 18 a 65 menor
-- que el general, y el otro tramo vacío o con ese mismo monto. Es reejecutable.
-- No recalcula nóminas existentes.
-- =============================================================================

BEGIN;

UPDATE public.parametros_generales
   SET sueldo_minimo_menor18_mayor65 = sueldo_minimo18_65,
       sueldo_minimo18_65 = sueldo_minimo
 WHERE sueldo_minimo18_65 < sueldo_minimo
   AND COALESCE(sueldo_minimo_menor18_mayor65, sueldo_minimo18_65) = sueldo_minimo18_65;

UPDATE public.parametros_generales_cliente
   SET sueldo_minimo_menor18_mayor65 = sueldo_minimo18_65,
       sueldo_minimo18_65 = sueldo_minimo
 WHERE sueldo_minimo18_65 < sueldo_minimo
   AND COALESCE(sueldo_minimo_menor18_mayor65, sueldo_minimo18_65) = sueldo_minimo18_65;

UPDATE public.parametros_legales AS tramo
   SET valor_entero = general.valor_entero
  FROM public.parametros_legales AS general
 WHERE tramo.nombre = 'SUELDO_MINIMO_18_65'
   AND general.nombre = 'SUELDO_MINIMO'
   AND general.periodo = tramo.periodo
   AND general.vigencia_inicio = tramo.vigencia_inicio
   AND tramo.valor_entero < general.valor_entero;

COMMIT;
