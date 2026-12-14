-- =============================================================================
-- SEC-14 (backlog K-F) — La persona pertenece a la empresa que la registró
-- Fecha: 2026-12-21
--
-- Problema (verificado en staging con una segunda empresa simulada, transacción revertida):
--   - persona no guardaba empresa: se deducía de sus contratos. Sin contrato, la veían y
--     podían editar todas las empresas.
--   - contrato_insert_modulo solo validaba id_empresa. Un usuario de la empresa B podía crear
--     un contrato sobre una persona de la empresa A y, con eso, pasar a ver su ficha.
--
-- Cambio:
--   - persona.id_empresa_registro: empresa que la registró. La fija un trigger desde el token
--     y no cambia después, aunque el cliente mande otro valor.
--   - Una persona es de la empresa si tiene contrato en ella o, sin contratos, si la registró.
--   - contrato: al crear o modificar, la persona también debe ser de la empresa.
--
-- Sin empresa conocida (NULL), una persona sin contrato queda invisible: se rechaza ante la duda.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '10s';
SET LOCAL search_path = public;
SELECT pg_advisory_xact_lock(hashtext('SEC-14'));

-- -----------------------------------------------------------------------------
-- 1. Columna y datos existentes
-- -----------------------------------------------------------------------------
ALTER TABLE public.persona
    ADD COLUMN IF NOT EXISTS id_empresa_registro INTEGER
        REFERENCES public.empresa (id_empresa) ON DELETE RESTRICT;

COMMENT ON COLUMN public.persona.id_empresa_registro IS
    'Empresa que registró a la persona. Define quién la ve mientras no tiene contrato (SEC-14).';

-- Sin triggers: completar este dato no es un cambio de la ficha ni debe quedar en su historial.
ALTER TABLE public.persona DISABLE TRIGGER USER;

UPDATE public.persona p
   SET id_empresa_registro = (
           SELECT c.id_empresa
             FROM public.contrato c
            WHERE c.id_persona = p.id_persona
            ORDER BY c.id_contrato
            LIMIT 1
       )
 WHERE p.id_empresa_registro IS NULL;

-- Con una sola empresa no hay duda de quién las registró.
UPDATE public.persona
   SET id_empresa_registro = (SELECT e.id_empresa FROM public.empresa e)
 WHERE id_empresa_registro IS NULL
   AND (SELECT COUNT(*) FROM public.empresa) = 1;

ALTER TABLE public.persona ENABLE TRIGGER USER;

CREATE INDEX IF NOT EXISTS idx_persona_id_empresa_registro
    ON public.persona (id_empresa_registro);

-- -----------------------------------------------------------------------------
-- 2. La empresa sale del token, nunca del cliente
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.trg_persona_empresa_registro()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
    v_id_empresa INTEGER := public.current_user_empresa_id();
BEGIN
    -- Sin empresa en el token (service_role, migraciones) se respeta el valor recibido.
    IF v_id_empresa IS NULL THEN
        RETURN NEW;
    END IF;
    IF TG_OP = 'INSERT' THEN
        NEW.id_empresa_registro := v_id_empresa;
    ELSE
        NEW.id_empresa_registro := OLD.id_empresa_registro;
    END IF;
    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.trg_persona_empresa_registro() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_persona_empresa_registro ON public.persona;
CREATE TRIGGER trg_persona_empresa_registro
    BEFORE INSERT OR UPDATE ON public.persona
    FOR EACH ROW EXECUTE FUNCTION public.trg_persona_empresa_registro();

-- -----------------------------------------------------------------------------
-- 3. Regla de pertenencia
--    Las políticas de persona pasan la columna: en INSERT ... RETURNING una función STABLE
--    todavía no ve la fila nueva.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.sec_persona_empresa_ok(p_id_persona INTEGER, p_id_empresa_registro INTEGER)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT p_id_persona IS NOT NULL
       AND public.current_user_empresa_id() IS NOT NULL
       AND (
           EXISTS (
               SELECT 1 FROM public.contrato c
                WHERE c.id_persona = p_id_persona
                  AND c.id_empresa = public.current_user_empresa_id()
           )
           OR (
               COALESCE(p_id_empresa_registro = public.current_user_empresa_id(), FALSE)
               AND NOT EXISTS (
                   SELECT 1 FROM public.contrato c WHERE c.id_persona = p_id_persona
               )
           )
       );
$$;

REVOKE ALL ON FUNCTION public.sec_persona_empresa_ok(INTEGER, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sec_persona_empresa_ok(INTEGER, INTEGER) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.sec_persona_tenant_ok(p_id_persona INTEGER)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT COALESCE((
        SELECT public.sec_persona_empresa_ok(p.id_persona, p.id_empresa_registro)
          FROM public.persona p
         WHERE p.id_persona = p_id_persona
    ), FALSE);
$$;

-- -----------------------------------------------------------------------------
-- 4. Políticas
-- -----------------------------------------------------------------------------
ALTER POLICY persona_select_tenant ON public.persona
    USING (public.sec_persona_empresa_ok(id_persona, id_empresa_registro));

ALTER POLICY persona_insert_modulo ON public.persona
    WITH CHECK (
        id_empresa_registro = (SELECT public.current_user_empresa_id())
        AND (SELECT public.sec_permiso_modulo_escritura_ok('empleados'))
    );

ALTER POLICY persona_update_modulo ON public.persona
    USING (
        public.sec_persona_empresa_ok(id_persona, id_empresa_registro)
        AND (SELECT public.sec_permiso_modulo_escritura_ok('empleados'))
    )
    WITH CHECK (
        public.sec_persona_empresa_ok(id_persona, id_empresa_registro)
        AND (SELECT public.sec_permiso_modulo_escritura_ok('empleados'))
    );

ALTER POLICY persona_delete_modulo ON public.persona
    USING (
        public.sec_persona_empresa_ok(id_persona, id_empresa_registro)
        AND (SELECT public.sec_permiso_modulo_escritura_ok('empleados'))
    );

ALTER POLICY contrato_insert_modulo ON public.contrato
    WITH CHECK (
        id_empresa = (SELECT public.current_user_empresa_id())
        AND public.sec_persona_tenant_ok(id_persona)
        AND (SELECT public.sec_permiso_modulo_escritura_ok('empleados'))
    );

ALTER POLICY contrato_update_modulo ON public.contrato
    USING (
        id_empresa = (SELECT public.current_user_empresa_id())
        AND (SELECT public.sec_permiso_modulo_escritura_ok('empleados'))
    )
    WITH CHECK (
        id_empresa = (SELECT public.current_user_empresa_id())
        AND public.sec_persona_tenant_ok(id_persona)
        AND (SELECT public.sec_permiso_modulo_escritura_ok('empleados'))
    );

-- -----------------------------------------------------------------------------
-- 5. Smoke
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_sin_empresa INTEGER;
BEGIN
    IF has_function_privilege('anon', 'public.sec_persona_empresa_ok(integer, integer)', 'EXECUTE') THEN
        RAISE EXCEPTION 'SEC-14 smoke: anon puede ejecutar sec_persona_empresa_ok';
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
         WHERE schemaname = 'public' AND policyname = 'contrato_insert_modulo'
           AND with_check LIKE '%sec_persona_tenant_ok%'
    ) THEN
        RAISE EXCEPTION 'SEC-14 smoke: contrato_insert_modulo no valida a la persona';
    END IF;
    SELECT COUNT(*) INTO v_sin_empresa FROM public.persona WHERE id_empresa_registro IS NULL;
    RAISE NOTICE 'SEC-14: personas sin empresa de registro: %', v_sin_empresa;
END;
$$;

COMMIT;
