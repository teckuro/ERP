-- =============================================================================
-- TXT-01 — Mensajes de la base sin punto y coma
-- Fecha: 2026-12-31
--
-- Cambio: tres mensajes que ve la persona, dos de Finiquitos y uno de Movimientos, separan sus
-- frases con punto. Solo cambia el texto del mensaje: ni reglas, ni tablas, ni permisos.
--
-- Depende de FIN-01, FIN-03 y F08.
-- =============================================================================
BEGIN;

SET LOCAL lock_timeout = '10s';

-- Cambia un texto dentro de una función que ya existe, solo si está las veces que se espera.
-- OR REPLACE: CON-04 deja una igual, y el pooler puede reutilizar su sesión.
CREATE OR REPLACE FUNCTION pg_temp.cambiar(p_funcion REGPROCEDURE, p_antes TEXT, p_ahora TEXT, p_veces INTEGER)
RETURNS VOID
LANGUAGE plpgsql
AS $$
DECLARE
    v_def TEXT := pg_get_functiondef(p_funcion);
    v_hay INTEGER := (CHAR_LENGTH(v_def) - CHAR_LENGTH(REPLACE(v_def, p_antes, ''))) / CHAR_LENGTH(p_antes);
BEGIN
    IF v_hay = 0 AND POSITION(p_ahora IN v_def) > 0 THEN
        RETURN; -- Ya se aplicó.
    END IF;
    IF v_hay <> p_veces THEN
        RAISE EXCEPTION 'TXT-01: % no es la función esperada.', p_funcion;
    END IF;
    EXECUTE REPLACE(v_def, p_antes, p_ahora);
END;
$$;

SELECT pg_temp.cambiar('public.finiquito_pagar(bigint,date,text)',
    'Revísela; si no corresponde', 'Revísela. Si no corresponde', 1);
SELECT pg_temp.cambiar('public.finiquito_sueldo_pagado_proteger()',
    'Quítelo del finiquito; si falta', 'Quítelo del finiquito. Si falta', 1);
SELECT pg_temp.cambiar('public.tg_movimiento_nomina_concepto_guard()',
    'del catálogo; selecciona un', 'del catálogo. Seleccione un', 1);

DROP FUNCTION pg_temp.cambiar(REGPROCEDURE, TEXT, TEXT, INTEGER);

COMMIT;
