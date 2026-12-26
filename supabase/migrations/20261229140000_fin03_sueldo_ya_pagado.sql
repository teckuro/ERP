-- =============================================================================
-- FIN-03 — Un sueldo ya pagado con una versión anterior no se paga completo otra vez
-- Fecha: 2026-12-29
--
-- Cambio: al reabrir una nómina pagada, la liquidación nueva nace por el total y sin
-- pago. Pagos descuenta lo que ya se pagó; faltaban:
--   - Finiquitos: ya no puede incluir esa liquidación.
--   - liquidaciones_con_pago_previo(): Liquidaciones avisa antes de registrar el pago.
--
-- Depende de PAG-01 (20261227120000_pag01_pagos.sql).
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '10s';

DO $$
BEGIN
    IF TO_REGPROCEDURE('public.pago_grupo(bigint)') IS NULL THEN
        RAISE EXCEPTION 'FIN-03 necesita PAG-01: aplique primero 20261227120000_pag01_pagos.sql.';
    END IF;
END;
$$;

-- ¿El mismo sueldo (persona, contrato, mes y tipo de pago) ya se pagó con otra liquidación?
-- Una rectificación trae solo la diferencia: esa sí se paga aparte.
CREATE OR REPLACE FUNCTION public.liquidacion_pagada_antes(p_id BIGINT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1
          FROM public.pago_grupo(p_id) g
          JOIN public.nomina_liquidacion_trabajador t
            ON t.id_persona = g.id_persona AND t.id_liquidacion_trabajador <> p_id
          JOIN public.nomina_liquidacion_periodo l
            ON l.id_liquidacion_periodo = t.id_liquidacion_periodo AND l.periodo::TEXT = g.periodo
         CROSS JOIN LATERAL public.pago_grupo(t.id_liquidacion_trabajador) o
         WHERE (t.fecha_pago IS NOT NULL
                OR t.estado_revision IN ('pago_registrado', 'documento_enviado'))
           AND o.id_empresa = g.id_empresa AND o.grupo = g.grupo
           AND o.id_contrato IS NOT DISTINCT FROM g.id_contrato)
       AND NOT EXISTS (
        SELECT 1
          FROM public.nomina_liquidacion_trabajador t
          JOIN public.nomina_liquidacion_periodo l USING (id_liquidacion_periodo)
          JOIN public.nomina_periodo n ON n.id = l.id_nomina_periodo
         WHERE t.id_liquidacion_trabajador = p_id AND n.naturaleza = 'rectificacion');
$$;

CREATE OR REPLACE FUNCTION public.finiquito_sueldo_pagado_proteger()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF NEW.id_liquidacion_trabajador IS NOT NULL
       AND (NEW.estado IN ('aprobado', 'firmado')
            OR (NEW.estado = 'revision' AND (TG_OP = 'INSERT'
                OR NEW.id_liquidacion_trabajador IS DISTINCT FROM OLD.id_liquidacion_trabajador)))
       AND public.liquidacion_pagada_antes(NEW.id_liquidacion_trabajador) THEN
        RAISE EXCEPTION 'El sueldo de ese mes ya se pagó con una versión anterior. Quítelo del finiquito; si falta una diferencia, está en Pagos.';
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_finiquito_sueldo_pagado ON public.finiquito_contrato;
CREATE TRIGGER trg_finiquito_sueldo_pagado
    BEFORE INSERT OR UPDATE OF id_liquidacion_trabajador, estado ON public.finiquito_contrato
    FOR EACH ROW EXECUTE FUNCTION public.finiquito_sueldo_pagado_proteger();

CREATE OR REPLACE FUNCTION public.liquidaciones_con_pago_previo(p_ids BIGINT[])
RETURNS SETOF BIGINT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_empresa CONSTANT INTEGER := public.current_user_empresa_id();
BEGIN
    IF public.sec_puede_ver('liquidaciones') IS NOT TRUE OR v_empresa IS NULL THEN
        RAISE EXCEPTION 'Su perfil no puede ver liquidaciones.' USING ERRCODE = '42501';
    END IF;
    RETURN QUERY
    SELECT i.id FROM UNNEST(p_ids) AS i (id)
     WHERE EXISTS (SELECT 1 FROM public.pago_grupo(i.id) g WHERE g.id_empresa = v_empresa)
       AND public.liquidacion_pagada_antes(i.id);
END;
$$;

REVOKE ALL ON FUNCTION public.liquidacion_pagada_antes(BIGINT),
    public.finiquito_sueldo_pagado_proteger(), public.liquidaciones_con_pago_previo(BIGINT[])
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.liquidaciones_con_pago_previo(BIGINT[]) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';

COMMIT;
