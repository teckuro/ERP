-- =============================================================================
-- CON-04 — Listas de contratos y anexos sin punto y coma
-- Fecha: 2026-12-31
--
-- Cambio:
--   - Las listas a), b), c) que arma el sistema terminan cada línea en punto y parten con mayúscula.
--     Antes cada línea terminaba en «;».
--   - Lo mismo en «Obligaciones» y «Prohibiciones» del texto base.
--   - Un «;» al final de lo que se escribe ya no queda pegado al punto de la cláusula («;.»).
--   - Al crear un anexo, lo pactado con la forma antigua se compara con la nueva: que cambie la
--     puntuación no es un cambio del contrato.
--
-- No toca tablas ni permisos. Los documentos ya emitidos y las plantillas guardadas no cambian.
-- De las funciones largas se cambian solo las líneas necesarias; si no están, la migración falla.
--
-- Depende de CON-03.
-- =============================================================================
BEGIN;

SET LOCAL lock_timeout = '10s';

-- Un texto con líneas que terminan en «;», con la forma nueva. El resto queda como se escribió.
CREATE OR REPLACE FUNCTION public.contrato_lista_con_puntos(p_texto TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
    SELECT CASE WHEN p_texto !~ ';[ \t\r]*(\n|$)' THEN p_texto
                ELSE RTRIM(STRING_AGG(
                    CASE WHEN l.marca IS NULL THEN l.linea
                         ELSE l.marca || UPPER(SUBSTR(l.linea, CHAR_LENGTH(l.marca) + 1, 1))
                              || SUBSTR(l.linea, CHAR_LENGTH(l.marca) + 2) END,
                    E'\n' ORDER BY l.orden), '.; ') END
      FROM (SELECT REGEXP_REPLACE(k.linea, ';[ \t\r]*$', '.') AS linea, k.orden,
                   SUBSTRING(k.linea FROM '^(?:[a-zñ]\)|-) ') AS marca
              FROM REGEXP_SPLIT_TO_TABLE(p_texto, E'\n') WITH ORDINALITY AS k (linea, orden)) AS l;
$$;

-- Una cosa queda dentro de la frase; varias, como en un contrato: a), b), c), una por línea.
CREATE OR REPLACE FUNCTION public.contrato_lista(p_cosas TEXT[])
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
    SELECT CASE WHEN CARDINALITY(p_cosas) = 1 THEN p_cosas[1]
                ELSE E'\n' || STRING_AGG(
                    CASE WHEN k.orden <= 26 THEN CHR(96 + k.orden::INTEGER) || ') ' ELSE '- ' END
                    || UPPER(LEFT(k.cosa, 1)) || SUBSTR(k.cosa, 2), E'.\n' ORDER BY k.orden) END
      FROM UNNEST(p_cosas) WITH ORDINALITY AS k (cosa, orden);
$$;

-- Lo escrito en varias líneas sale como lista. Si ya trae letras, números o guiones, se respetan.
CREATE OR REPLACE FUNCTION public.contrato_lista_escrita(p_texto TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
    SELECT CASE WHEN COUNT(*) < 2 THEN RTRIM(p_texto, '.; ')
                WHEN BOOL_OR(l.linea ~* '^([a-zñ]\)|[0-9]{1,2}[.)]|[-•–])')
                THEN E'\n' || public.contrato_lista_con_puntos(STRING_AGG(l.linea, E'\n' ORDER BY l.orden))
                ELSE public.contrato_lista(ARRAY_AGG(RTRIM(l.linea, '.;, ') ORDER BY l.orden)) END
      FROM (SELECT BTRIM(k.linea, E' \t\r') AS linea, k.orden
              FROM REGEXP_SPLIT_TO_TABLE(p_texto, E'\n') WITH ORDINALITY AS k (linea, orden)) AS l
     WHERE l.linea <> '';
$$;

-- Cambia un texto dentro de una función que ya existe, solo si está las veces que se espera.
CREATE FUNCTION pg_temp.cambiar(p_funcion REGPROCEDURE, p_antes TEXT, p_ahora TEXT, p_veces INTEGER)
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
        RAISE EXCEPTION 'CON-04: % no es la función esperada.', p_funcion;
    END IF;
    EXECUTE REPLACE(v_def, p_antes, p_ahora);
END;
$$;

SELECT pg_temp.cambiar('public.contrato_documento_armar(integer,integer,jsonb)',
    $a$c_blancos), '. ')$a$, $a$c_blancos), '.; ')$a$, 7);
SELECT pg_temp.cambiar('public.contrato_anexo_armar(integer,integer,jsonb)',
    $a$c_blancos), '. ')$a$, $a$c_blancos), '.; ')$a$, 1);
SELECT pg_temp.cambiar('public.contrato_anexo_armar(integer,integer,jsonb)',
    $a$v_pactado := public.contrato_anexo_pactado(p_empresa, p_id_contrato);$a$,
    $a$SELECT JSONB_OBJECT_AGG(p.key, public.contrato_lista_con_puntos(p.value #>> '{}')) INTO v_pactado
      FROM JSONB_EACH(public.contrato_anexo_pactado(p_empresa, p_id_contrato)) AS p;
    v_pactado := COALESCE(v_pactado, '{}');$a$, 1);

-- «Obligaciones» y «Prohibiciones» del texto base.
SELECT pg_temp.cambiar('public.contrato_plantilla_base(text)', t.antes, t.ahora, 1)
  FROM (VALUES
    ('a:\na) realizar', 'a:\na) Realizar'),
    ('jefatura;\nb) cumplir', 'jefatura.\nb) Cumplir'),
    ('empresa;\nc) avisar', 'empresa.\nc) Avisar'),
    ('atrasos;\nd) usar', 'atrasos.\nd) Usar'),
    ('seguridad;\ne) tratar', 'seguridad.\ne) Tratar'),
    ('clientes;\nf) informar', 'clientes.\nf) Informar'),
    ('trabajadora:\na) ejecutar', 'trabajadora:\na) Ejecutar'),
    ('empleador;\nb) trabajar', 'empleador.\nb) Trabajar'),
    ('lugar de trabajo;\nc) usar', 'lugar de trabajo.\nc) Usar'),
    ('ajenos al trabajo;\nd) dejar', 'ajenos al trabajo.\nd) Dejar'),
    ('justificada;\ne) incurrir', 'justificada.\ne) Incurrir')
  ) AS t (antes, ahora);

-- Interna: la app no la llama.
REVOKE ALL ON FUNCTION public.contrato_lista_con_puntos(TEXT) FROM PUBLIC, anon, authenticated;

NOTIFY pgrst, 'reload schema';

-- -----------------------------------------------------------------------------
-- Smoke
-- -----------------------------------------------------------------------------
DO $$
BEGIN
    IF public.contrato_plantilla_base('INDEFINIDO')::TEXT LIKE '%;%' THEN
        RAISE EXCEPTION 'CON-04 smoke: queda un punto y coma en el texto base';
    END IF;
    IF public.contrato_lista(ARRAY['de lunes a jueves', 'el viernes'])
       IS DISTINCT FROM public.contrato_lista_con_puntos(E'\na) de lunes a jueves;\nb) el viernes') THEN
        RAISE EXCEPTION 'CON-04 smoke: lo pactado antes no calza con la forma nueva';
    END IF;
    IF has_function_privilege('authenticated', 'public.contrato_lista_con_puntos(text)', 'EXECUTE')
       OR has_function_privilege('authenticated', 'public.contrato_documento_armar(integer,integer,jsonb)', 'EXECUTE')
       OR has_function_privilege('authenticated', 'public.contrato_anexo_armar(integer,integer,jsonb)', 'EXECUTE') THEN
        RAISE EXCEPTION 'CON-04 smoke: permisos de más en las funciones';
    END IF;
END;
$$;

COMMIT;
