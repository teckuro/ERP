-- =============================================================================
-- CON-05 — El historial guarda qué cambió en cada cláusula de las plantillas de contrato
-- Fecha: 2027-01-09
--
-- Antes solo quedaba «Cláusulas: Con detalle». Ahora queda la lista de cláusulas de antes y de
-- después, en su orden. El texto va solo en las que cambiaron, se agregaron o se quitaron.
-- La primera vez que la empresa guarda se compara con el texto de partida del sistema.
--
-- Solo cambia el trigger de contrato_plantilla. Lo ya registrado queda como está.
-- Depende de CON-01 (20270108120000_con01_contratos.sql) e HIST-01.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '10s';
SET LOCAL search_path = public;
SELECT pg_advisory_xact_lock(hashtext('CON-05'));

-- La lista, sin el texto de las cláusulas que en la otra dicen lo mismo.
CREATE OR REPLACE FUNCTION public.contrato_clausulas_distintas(p_lista JSONB, p_otra JSONB)
RETURNS JSONB
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
    SELECT COALESCE(JSONB_AGG(
               CASE WHEN EXISTS (SELECT 1 FROM JSONB_ARRAY_ELEMENTS(p_otra) AS o
                                  WHERE o ->> 'clave' = k.c ->> 'clave' AND o ->> 'texto' = k.c ->> 'texto')
                    THEN k.c - 'texto' ELSE k.c END ORDER BY k.orden), '[]')
      FROM JSONB_ARRAY_ELEMENTS(p_lista) WITH ORDINALITY AS k (c, orden);
$$;

CREATE OR REPLACE FUNCTION public.contrato_plantilla_historial()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_fila     public.contrato_plantilla%ROWTYPE;
    v_viejas   JSONB;
    v_nuevas   JSONB;
    v_antes    JSONB := '{}';
    v_despues  JSONB := '{}';
BEGIN
    IF TG_OP = 'DELETE' THEN v_fila := OLD; ELSE v_fila := NEW; END IF;
    -- Sin fila rige el texto de partida.
    v_viejas := public.contrato_plantilla_base(v_fila.tipo);
    v_nuevas := v_viejas;
    IF TG_OP <> 'INSERT' THEN
        v_viejas := OLD.clausulas;
        v_antes := JSONB_BUILD_OBJECT('version', OLD.version, 'revisada_el', OLD.revisada_el,
                                      'revisada_por', OLD.revisada_por);
    END IF;
    IF TG_OP <> 'DELETE' THEN
        v_nuevas := NEW.clausulas;
        v_despues := JSONB_BUILD_OBJECT('version', NEW.version, 'revisada_el', NEW.revisada_el,
                                        'revisada_por', NEW.revisada_por);
    END IF;
    -- Solo los campos que cambiaron.
    SELECT COALESCE(JSONB_OBJECT_AGG(k.campo, v_antes -> k.campo), '{}'),
           COALESCE(JSONB_OBJECT_AGG(k.campo, v_despues -> k.campo), '{}')
      INTO v_antes, v_despues
      FROM JSONB_OBJECT_KEYS(v_antes || v_despues) AS k (campo)
     WHERE COALESCE(v_antes -> k.campo, 'null') IS DISTINCT FROM COALESCE(v_despues -> k.campo, 'null');
    IF v_viejas IS DISTINCT FROM v_nuevas THEN
        v_antes := v_antes || JSONB_BUILD_OBJECT('clausulas',
            public.contrato_clausulas_distintas(v_viejas, v_nuevas));
        v_despues := v_despues || JSONB_BUILD_OBJECT('clausulas',
            public.contrato_clausulas_distintas(v_nuevas, v_viejas));
    END IF;
    v_antes := JSONB_STRIP_NULLS(v_antes);
    v_despues := JSONB_STRIP_NULLS(v_despues);
    IF TG_OP = 'UPDATE' AND v_antes = '{}' AND v_despues = '{}' THEN
        RETURN NULL;
    END IF;

    INSERT INTO public.historial_cambio
        (id_empresa, id_actor, pantalla, tabla, operacion, id_registro, sobre, antes, despues)
    VALUES (v_fila.id_empresa, auth.uid(), 'Administrador', TG_TABLE_NAME,
            CASE TG_OP WHEN 'INSERT' THEN 'crear' WHEN 'UPDATE' THEN 'editar' ELSE 'eliminar' END,
            v_fila.tipo, v_fila.tipo, v_antes, v_despues);
    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_historial_cambio ON public.contrato_plantilla;
CREATE TRIGGER trg_historial_cambio AFTER INSERT OR UPDATE OR DELETE ON public.contrato_plantilla
    FOR EACH ROW EXECUTE FUNCTION public.contrato_plantilla_historial();

REVOKE ALL ON FUNCTION public.contrato_clausulas_distintas(JSONB, JSONB)
    FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.contrato_plantilla_historial()
    FROM PUBLIC, anon, authenticated, service_role;

DO $$
BEGIN
    IF public.contrato_clausulas_distintas(
           '[{"clave": "a", "texto": "x"}, {"clave": "b", "texto": "y"}]',
           '[{"clave": "b", "texto": "z"}, {"clave": "a", "texto": "x"}]')
       <> '[{"clave": "a"}, {"clave": "b", "texto": "y"}]' THEN
        RAISE EXCEPTION 'CON-05 smoke: no separa lo que cambió';
    END IF;
    IF has_function_privilege('authenticated', 'public.contrato_plantilla_historial()', 'EXECUTE')
       OR has_function_privilege('anon', 'public.contrato_clausulas_distintas(jsonb,jsonb)', 'EXECUTE') THEN
        RAISE EXCEPTION 'CON-05 smoke: permisos de más';
    END IF;
END;
$$;

COMMIT;
