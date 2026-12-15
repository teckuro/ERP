-- =============================================================================
-- 20261224120000_conc02_metodo_ausencias_por_periodo.sql
-- CONC-02: el método de descuento de ausencias pasa a ser configurable por período.
--
-- Hasta ahora el cálculo leía el método de la ficha de la empresa
-- (empresa.metodo_descuento_ausencias) e ignoraba la columna
-- parametros_generales_cliente.descuentos_base_por_dia. Desde este cambio manda la
-- configuración del período, y la ficha de la empresa es solo el valor inicial.
--
-- Las filas existentes tienen descuentos_base_por_dia = TRUE (días del mes), un valor que
-- nunca se aplicó: todas las nóminas se calcularon con el método de la ficha (BASE_30).
-- Para que el cambio no altere los sueldos, se alinea la columna con lo que realmente usó
-- el cálculo.
--
-- La configuración aún no es por empresa (su clave es solo el período). Por eso se alinea
-- solo si hay exactamente una empresa. Con más de una, no se toca nada y se avisa.
--
-- Se desactiva el trigger de fecha_actualizacion durante la corrección: no es una edición
-- del usuario y no debe invalidar las decisiones de reconciliación ya registradas.
-- =============================================================================

SET search_path = public;

DO $$
DECLARE
  v_empresas INTEGER;
  v_dias_mes BOOLEAN;
  v_filas INTEGER;
BEGIN
  SELECT COUNT(*) INTO v_empresas FROM public.empresa;

  IF v_empresas <> 1 THEN
    RAISE NOTICE 'CONC-02: hay % empresas; no se alinea descuentos_base_por_dia (revisar a mano).', v_empresas;
    RETURN;
  END IF;

  SELECT metodo_descuento_ausencias = 'DIAS_MES' INTO v_dias_mes FROM public.empresa;

  ALTER TABLE public.parametros_generales_cliente
    DISABLE TRIGGER trg_parametros_generales_cliente_update_timestamp;

  UPDATE public.parametros_generales_cliente
  SET descuentos_base_por_dia = v_dias_mes
  WHERE descuentos_base_por_dia IS DISTINCT FROM v_dias_mes;
  GET DIAGNOSTICS v_filas = ROW_COUNT;

  ALTER TABLE public.parametros_generales_cliente
    ENABLE TRIGGER trg_parametros_generales_cliente_update_timestamp;

  RAISE NOTICE 'CONC-02: % filas alineadas con el método de la empresa.', v_filas;
END $$;

COMMENT ON COLUMN public.parametros_generales_cliente.descuentos_base_por_dia IS
  'CONC-02: método de ausencias del período. TRUE = días del mes (28 a 31), FALSE = base 30. Manda sobre empresa.metodo_descuento_ausencias, que es solo el valor inicial.';
