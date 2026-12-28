-- SALUD-01 — Plan de isapre y GES con decimales
--
-- Problema: salud_trabajador.valor_plan y adicional_auge_ges eran NUMERIC(12,0). Un plan de
-- 4,2 UF se guardaba como 4, y un GES de 0,785 UF como 1.
--
-- Cambio: ambas pasan a NUMERIC(12,4). Los montos en pesos no cambian.
--
-- El decimal ya perdido no se recupera: después hay que volver a escribir en la ficha el plan y
-- el GES de quienes los tienen en UF, y recalcular sus nóminas abiertas.
--
-- Postgres no cambia el tipo de una columna que usa una vista. Cada vista se vuelve a crear con
-- la definición que tiene en esta base, y con sus mismas opciones, dueño, permisos y comentario.
-- Si otra vista dependiera de ellas, el DROP falla y no se aplica nada.

BEGIN;

SET LOCAL lock_timeout = '10s';

DO $$
DECLARE
    v_vistas JSONB;
    v_vista JSONB;
    v_permiso RECORD;
BEGIN
    IF (SELECT COUNT(*)
          FROM information_schema.columns
         WHERE table_schema = 'public'
           AND table_name = 'salud_trabajador'
           AND column_name IN ('valor_plan', 'adicional_auge_ges')
           AND numeric_scale = 4) = 2 THEN
        RETURN;
    END IF;

    SELECT COALESCE(JSONB_AGG(JSONB_BUILD_OBJECT(
               'nombre', d.nombre,
               'definicion', PG_GET_VIEWDEF(d.oid),
               'opciones', ARRAY_TO_STRING(d.reloptions, ', '),
               'dueno', PG_GET_USERBYID(d.relowner),
               'comentario', OBJ_DESCRIPTION(d.oid, 'pg_class'),
               'permisos', (
                   SELECT JSONB_AGG(JSONB_BUILD_OBJECT(
                              'privilegio', a.privilege_type,
                              'rol', CASE WHEN a.grantee = 0 THEN NULL ELSE PG_GET_USERBYID(a.grantee) END,
                              'delega', a.is_grantable))
                     FROM ACLEXPLODE(COALESCE(d.relacl, ACLDEFAULT('r', d.relowner))) a)
           )), '[]'::JSONB)
      INTO v_vistas
      FROM (
          SELECT DISTINCT ON (c.oid) c.oid, FORMAT('%I.%I', n.nspname, c.relname) AS nombre,
                 c.reloptions, c.relowner, c.relacl
            FROM pg_depend dep
            JOIN pg_rewrite r ON r.oid = dep.objid
            JOIN pg_class c ON c.oid = r.ev_class AND c.relkind = 'v'
            JOIN pg_namespace n ON n.oid = c.relnamespace
            JOIN pg_attribute att ON att.attrelid = dep.refobjid AND att.attnum = dep.refobjsubid
           WHERE dep.classid = 'pg_rewrite'::REGCLASS
             AND dep.refobjid = 'public.salud_trabajador'::REGCLASS
             AND att.attname IN ('valor_plan', 'adicional_auge_ges')
      ) d;

    FOR v_vista IN SELECT * FROM JSONB_ARRAY_ELEMENTS(v_vistas) LOOP
        EXECUTE 'DROP VIEW ' || (v_vista ->> 'nombre');
    END LOOP;

    ALTER TABLE public.salud_trabajador
        ALTER COLUMN valor_plan TYPE NUMERIC(12,4),
        ALTER COLUMN adicional_auge_ges TYPE NUMERIC(12,4);

    FOR v_vista IN SELECT * FROM JSONB_ARRAY_ELEMENTS(v_vistas) LOOP
        EXECUTE FORMAT('CREATE VIEW %s %s AS %s',
            v_vista ->> 'nombre',
            COALESCE('WITH (' || NULLIF(v_vista ->> 'opciones', '') || ')', ''),
            v_vista ->> 'definicion');
        EXECUTE FORMAT('ALTER VIEW %s OWNER TO %I', v_vista ->> 'nombre', v_vista ->> 'dueno');
        IF v_vista ->> 'comentario' IS NOT NULL THEN
            EXECUTE FORMAT('COMMENT ON VIEW %s IS %L', v_vista ->> 'nombre', v_vista ->> 'comentario');
        END IF;

        -- Fuera los permisos por defecto de la vista nueva: quedan solo los que tenía.
        FOR v_permiso IN
            SELECT DISTINCT CASE WHEN a.grantee = 0 THEN 'PUBLIC'
                                 ELSE QUOTE_IDENT(PG_GET_USERBYID(a.grantee)) END AS rol
              FROM pg_class c
             CROSS JOIN LATERAL ACLEXPLODE(COALESCE(c.relacl, ACLDEFAULT('r', c.relowner))) a
             WHERE c.oid = (v_vista ->> 'nombre')::REGCLASS
        LOOP
            EXECUTE FORMAT('REVOKE ALL ON %s FROM %s', v_vista ->> 'nombre', v_permiso.rol);
        END LOOP;
        FOR v_permiso IN
            SELECT p ->> 'privilegio' AS privilegio, p ->> 'rol' AS rol, (p ->> 'delega')::BOOLEAN AS delega
              FROM JSONB_ARRAY_ELEMENTS(v_vista -> 'permisos') p
        LOOP
            EXECUTE FORMAT('GRANT %s ON %s TO %s%s',
                v_permiso.privilegio, v_vista ->> 'nombre',
                COALESCE(QUOTE_IDENT(v_permiso.rol), 'PUBLIC'),
                CASE WHEN v_permiso.delega THEN ' WITH GRANT OPTION' ELSE '' END);
        END LOOP;
    END LOOP;
END;
$$;

COMMENT ON COLUMN public.salud_trabajador.valor_plan IS
    'Valor del plan de isapre sin GES, en la moneda de id_moneda_plan.';
COMMENT ON COLUMN public.salud_trabajador.adicional_auge_ges IS
    'Precio GES del grupo familiar, siempre en UF.';

COMMIT;

NOTIFY pgrst, 'reload schema';
