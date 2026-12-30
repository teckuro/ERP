-- LIQ-02 (L7 y L8): centro de costo guardado en la liquidación y límite de la fecha de pago.
--
-- 1. nomina_liquidacion_trabajador.centro_costo existía, pero nadie lo llenaba: el listado, el
--    filtro y los reportes usaban el centro de costo que la persona tiene HOY. Ahora se guarda al
--    generar la liquidación, desde los datos congelados de la nómina. Las ya generadas no cambian.
-- 2. Un pago no puede ser anterior al día en que se autorizó la liquidación ni posterior a hoy,
--    en hora de Chile. Se valida en un trigger para cubrir también el pago por archivo, el de un
--    finiquito y cualquier escritura directa.

BEGIN;

SET LOCAL search_path = public;

-- ---------------------------------------------------------------------------
-- 1. Centro de costo al generar la liquidación
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.trg_nomina_liquidacion_trabajador_centro_costo()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
    IF NEW.centro_costo IS NOT NULL OR NEW.id_persona IS NULL THEN
        RETURN NEW;
    END IF;

    SELECT cc.nombre
      INTO NEW.centro_costo
      FROM public.nomina_liquidacion_periodo lp
      JOIN public.nomina_insumo_trabajador i
        ON i.id_nomina_periodo = lp.id_nomina_periodo
       AND i.id_persona = NEW.id_persona
      JOIN public.centro_costo cc
        ON cc.id_centro_costo = (i.datos #>> '{contrato_centro_costo,id_centro_costo}')::INTEGER
     WHERE lp.id_liquidacion_periodo = NEW.id_liquidacion_periodo
     LIMIT 1;

    RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.trg_nomina_liquidacion_trabajador_centro_costo() IS
    'LIQ-02: guarda en la liquidación el centro de costo congelado con la nómina.';

DROP TRIGGER IF EXISTS trg_nomina_liquidacion_trabajador_centro_costo
    ON public.nomina_liquidacion_trabajador;

CREATE TRIGGER trg_nomina_liquidacion_trabajador_centro_costo
    BEFORE INSERT ON public.nomina_liquidacion_trabajador
    FOR EACH ROW
    EXECUTE FUNCTION public.trg_nomina_liquidacion_trabajador_centro_costo();

-- ---------------------------------------------------------------------------
-- 2. Fecha de pago entre la autorización y hoy
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.trg_nomina_liquidacion_trabajador_fecha_pago()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
    v_autorizada DATE;
BEGIN
    IF NEW.fecha_pago > (NOW() AT TIME ZONE 'America/Santiago')::DATE THEN
        RAISE EXCEPTION 'La fecha de pago no puede ser posterior a hoy.';
    END IF;

    -- La última autorización: una liquidación rectificada puede tener más de una.
    SELECT (MAX(e.registrado_en) AT TIME ZONE 'America/Santiago')::DATE
      INTO v_autorizada
      FROM public.nomina_liquidacion_revision_evento e
     WHERE e.id_liquidacion_trabajador = NEW.id_liquidacion_trabajador
       AND e.accion = 'autorizar';

    IF NEW.fecha_pago < v_autorizada THEN
        RAISE EXCEPTION 'La fecha de pago no puede ser anterior a la autorización de la liquidación (%).',
            TO_CHAR(v_autorizada, 'DD-MM-YYYY');
    END IF;

    RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.trg_nomina_liquidacion_trabajador_fecha_pago() IS
    'LIQ-02: un pago se registra entre el día de la autorización y hoy, en hora de Chile.';

DROP TRIGGER IF EXISTS trg_nomina_liquidacion_trabajador_fecha_pago
    ON public.nomina_liquidacion_trabajador;

CREATE TRIGGER trg_nomina_liquidacion_trabajador_fecha_pago
    BEFORE UPDATE OF fecha_pago ON public.nomina_liquidacion_trabajador
    FOR EACH ROW
    WHEN (NEW.fecha_pago IS NOT NULL AND NEW.fecha_pago IS DISTINCT FROM OLD.fecha_pago)
    EXECUTE FUNCTION public.trg_nomina_liquidacion_trabajador_fecha_pago();

REVOKE ALL ON FUNCTION public.trg_nomina_liquidacion_trabajador_centro_costo() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.trg_nomina_liquidacion_trabajador_fecha_pago() FROM PUBLIC, anon, authenticated;

COMMIT;
