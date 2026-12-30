-- =============================================================================
-- DOC-01 — Documentos del trabajador (REQ-068)
-- Fecha: 2027-01-05
--
-- Cambio:
--   - Bucket privado documentos-trabajador: PDF, JPG y PNG de hasta 10 MB. Un archivo no se
--     puede reemplazar: se elimina y se sube otro.
--   - documento_trabajador: qué es cada archivo. La app solo lee; toda escritura pasa por RPC.
--   - Los de salud se ven solo con permiso para ver Licencias (dato sensible).
--   - Agregar y eliminar queda en el historial de la ficha.
--
-- Orden de las operaciones:
--   - Agregar: se sube el archivo y después se registra. Sin registro, solo lo ve quien lo subió.
--   - Eliminar: se borra el archivo y después el registro, que exige que el archivo ya no esté.
--     Si algo falla entremedio, el documento sigue en la lista y se puede volver a eliminar.
--
-- La ruta es <empresa>/<persona>/<uuid>.<extensión>: sin nombre ni RUT.
-- Depende de SEC-14 (sec_persona_tenant_ok).
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '10s';
SET LOCAL search_path = public;
SELECT pg_advisory_xact_lock(hashtext('DOC-01'));

DO $$
BEGIN
    IF TO_REGPROCEDURE('public.sec_persona_tenant_ok(integer)') IS NULL THEN
        RAISE EXCEPTION 'DOC-01 necesita SEC-14.';
    END IF;
END;
$$;

-- -----------------------------------------------------------------------------
-- 1. Tabla
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.documento_trabajador (
    id_documento      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_empresa        INTEGER NOT NULL REFERENCES public.empresa (id_empresa),
    id_persona        INTEGER NOT NULL REFERENCES public.persona (id_persona),
    tipo              TEXT NOT NULL CHECK (tipo IN (
                          'contrato', 'anexo', 'finiquito', 'identidad', 'prevision', 'estudios',
                          'entrega', 'amonestacion', 'salud', 'otro')),
    detalle           TEXT CHECK (CHAR_LENGTH(detalle) BETWEEN 1 AND 120),
    vence_el          DATE CHECK (vence_el BETWEEN DATE '2000-01-01' AND DATE '2100-12-31'),
    ruta              TEXT NOT NULL CONSTRAINT uq_documento_trabajador_ruta UNIQUE,
    formato           TEXT NOT NULL
                      CHECK (formato IN ('application/pdf', 'image/jpeg', 'image/png')),
    bytes             BIGINT NOT NULL CHECK (bytes > 0),
    creado_en         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    creado_por        UUID,
    creado_por_nombre TEXT
);

CREATE INDEX IF NOT EXISTS idx_documento_trabajador_persona
    ON public.documento_trabajador (id_persona, creado_en DESC);
CREATE INDEX IF NOT EXISTS idx_documento_trabajador_empresa
    ON public.documento_trabajador (id_empresa);

ALTER TABLE public.documento_trabajador ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documento_trabajador FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.documento_trabajador FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.documento_trabajador TO service_role;
GRANT SELECT ON TABLE public.documento_trabajador TO authenticated;
REVOKE ALL ON SEQUENCE public.documento_trabajador_id_documento_seq
    FROM PUBLIC, anon, authenticated;

DROP POLICY IF EXISTS documento_trabajador_select_empresa ON public.documento_trabajador;
CREATE POLICY documento_trabajador_select_empresa ON public.documento_trabajador
    FOR SELECT TO authenticated
    USING (id_empresa = (SELECT public.current_user_empresa_id()));

DROP POLICY IF EXISTS sec12_ver_modulo ON public.documento_trabajador;
CREATE POLICY sec12_ver_modulo ON public.documento_trabajador
    AS RESTRICTIVE FOR SELECT TO authenticated
    USING ((SELECT public.sec_puede_ver('empleados'))
           AND (tipo <> 'salud' OR (SELECT public.sec_puede_ver('licencias'))));

-- -----------------------------------------------------------------------------
-- 2. Auxiliares
-- -----------------------------------------------------------------------------
-- Persona de una ruta donde quien consulta puede guardar; NULL si no puede.
CREATE OR REPLACE FUNCTION public.documento_trabajador_persona_de_ruta(p_ruta TEXT)
RETURNS INTEGER
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_partes TEXT[] := REGEXP_MATCH(p_ruta,
        '^([0-9]{1,9})/([0-9]{1,9})/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(?:pdf|jpg|png)$');
    v_persona INTEGER;
BEGIN
    IF v_partes IS NULL
       OR v_partes[1] IS DISTINCT FROM public.current_user_empresa_id()::TEXT
       OR public.sec_permiso_modulo_escritura_ok('empleados') IS NOT TRUE THEN
        RETURN NULL;
    END IF;
    v_persona := v_partes[2]::INTEGER;
    IF public.sec_persona_tenant_ok(v_persona) IS NOT TRUE
       -- Un alta sin terminar se puede descartar entera: aún no guarda documentos.
       OR EXISTS (SELECT 1 FROM public.persona p
                   WHERE p.id_persona = v_persona
                     AND (p.estado::TEXT = 'BORRADOR' OR p.paso_alta_avanzada IS NOT NULL)) THEN
        RETURN NULL;
    END IF;
    RETURN v_persona;
END;
$$;

-- Sin mirar permisos: distingue un archivo sin registrar de uno que la persona no puede ver.
CREATE OR REPLACE FUNCTION public.documento_trabajador_registrado(p_ruta TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT EXISTS (SELECT 1 FROM public.documento_trabajador d WHERE d.ruta = p_ruta);
$$;

-- -----------------------------------------------------------------------------
-- 3. RPC
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.documento_trabajador_registrar(
    p_ruta TEXT, p_tipo TEXT, p_detalle TEXT, p_vence_el DATE
)
RETURNS BIGINT
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_persona INTEGER;
    v_detalle TEXT := NULLIF(BTRIM(p_detalle, E' \t\r\n'), '');
    v_metadata JSONB;
    v_id BIGINT;
BEGIN
    IF public.sec_permiso_modulo_escritura_ok('empleados') IS NOT TRUE THEN
        RAISE EXCEPTION 'Su perfil no puede guardar documentos.' USING ERRCODE = '42501';
    END IF;
    IF p_tipo IS NULL OR p_tipo NOT IN (
        'contrato', 'anexo', 'finiquito', 'identidad', 'prevision', 'estudios',
        'entrega', 'amonestacion', 'salud', 'otro') THEN
        RAISE EXCEPTION 'Elija el tipo de documento.';
    END IF;
    IF p_tipo = 'salud' AND public.sec_puede_ver('licencias') IS NOT TRUE THEN
        RAISE EXCEPTION 'Su perfil no puede guardar documentos de salud.' USING ERRCODE = '42501';
    END IF;
    IF CHAR_LENGTH(v_detalle) > 120 THEN
        RAISE EXCEPTION 'El detalle admite hasta 120 caracteres.';
    END IF;
    IF p_vence_el NOT BETWEEN DATE '2000-01-01' AND DATE '2100-12-31' THEN
        RAISE EXCEPTION 'Revise la fecha de vencimiento.';
    END IF;
    v_persona := public.documento_trabajador_persona_de_ruta(p_ruta);
    IF v_persona IS NULL THEN
        RAISE EXCEPTION 'No se pueden guardar documentos en esta ficha.';
    END IF;

    -- Tamaño y formato salen del archivo guardado, no de lo que diga la app.
    SELECT o.metadata INTO v_metadata
      FROM storage.objects o
     WHERE o.bucket_id = 'documentos-trabajador' AND o.name = p_ruta
       AND o.owner_id = auth.uid()::TEXT;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'El archivo no se terminó de subir. Intente de nuevo.';
    END IF;

    INSERT INTO public.documento_trabajador (
        id_empresa, id_persona, tipo, detalle, vence_el, ruta, formato, bytes,
        creado_por, creado_por_nombre
    ) VALUES (
        public.current_user_empresa_id(), v_persona, p_tipo, v_detalle, p_vence_el, p_ruta,
        v_metadata ->> 'mimetype', (v_metadata ->> 'size')::BIGINT,
        auth.uid(), public.erp_usuario_sesion_label()
    ) RETURNING id_documento INTO v_id;

    -- El detalle de un documento de salud no se copia al historial, que ven más perfiles.
    INSERT INTO public.empleado_historial (
        id_persona, seccion, evento, tabla_origen, id_registro, operacion, datos_despues, usuario
    ) VALUES (
        v_persona, 'documentos', 'Documento agregado', 'documento_trabajador', v_id, 'INSERT',
        JSONB_STRIP_NULLS(JSONB_BUILD_OBJECT(
            'tipo', p_tipo, 'detalle', CASE WHEN p_tipo <> 'salud' THEN v_detalle END)),
        public.erp_usuario_sesion_label()
    );
    RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.documento_trabajador_eliminar(p_id BIGINT)
RETURNS VOID
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    d public.documento_trabajador%ROWTYPE;
BEGIN
    IF public.sec_permiso_modulo_escritura_ok('empleados') IS NOT TRUE THEN
        RAISE EXCEPTION 'Su perfil no puede eliminar documentos.' USING ERRCODE = '42501';
    END IF;
    SELECT * INTO d FROM public.documento_trabajador x
     WHERE x.id_documento = p_id AND x.id_empresa = public.current_user_empresa_id()
       AND (x.tipo <> 'salud' OR public.sec_puede_ver('licencias'))
       FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Documento no encontrado.';
    END IF;
    IF EXISTS (SELECT 1 FROM storage.objects o
                WHERE o.bucket_id = 'documentos-trabajador' AND o.name = d.ruta) THEN
        RAISE EXCEPTION 'No se pudo borrar el archivo. Intente de nuevo.';
    END IF;

    DELETE FROM public.documento_trabajador x WHERE x.id_documento = d.id_documento;
    INSERT INTO public.empleado_historial (
        id_persona, seccion, evento, tabla_origen, id_registro, operacion, datos_antes, usuario
    ) VALUES (
        d.id_persona, 'documentos', 'Documento eliminado', 'documento_trabajador', d.id_documento,
        'DELETE',
        JSONB_STRIP_NULLS(JSONB_BUILD_OBJECT(
            'tipo', d.tipo, 'detalle', CASE WHEN d.tipo <> 'salud' THEN d.detalle END)),
        public.erp_usuario_sesion_label()
    );
END;
$$;

DO $$
DECLARE
    f RECORD;
BEGIN
    FOR f IN
        SELECT p.oid::REGPROCEDURE AS firma FROM pg_proc p
         WHERE p.pronamespace = 'public'::REGNAMESPACE
           AND p.proname LIKE 'documento\_trabajador\_%'
    LOOP
        EXECUTE FORMAT('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f.firma);
        EXECUTE FORMAT('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', f.firma);
    END LOOP;
END;
$$;

-- -----------------------------------------------------------------------------
-- 4. Archivos
-- -----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('documentos-trabajador', 'documentos-trabajador', FALSE, 10485760,
        ARRAY['application/pdf', 'image/jpeg', 'image/png'])
ON CONFLICT (id) DO UPDATE
   SET public = EXCLUDED.public,
       file_size_limit = EXCLUDED.file_size_limit,
       allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Quien ve el registro ve el archivo (misma regla, por RLS). El que aún no tiene registro lo ve
-- solo quien lo subió, para poder borrarlo si el registro falla.
DROP POLICY IF EXISTS documentos_trabajador_select ON storage.objects;
CREATE POLICY documentos_trabajador_select ON storage.objects
    FOR SELECT TO authenticated
    USING (
        bucket_id = 'documentos-trabajador'
        AND (EXISTS (SELECT 1 FROM public.documento_trabajador d WHERE d.ruta = objects.name)
             OR (owner_id = (SELECT auth.uid())::TEXT
                 AND NOT public.documento_trabajador_registrado(name)))
    );

DROP POLICY IF EXISTS documentos_trabajador_insert ON storage.objects;
CREATE POLICY documentos_trabajador_insert ON storage.objects
    FOR INSERT TO authenticated
    WITH CHECK (
        bucket_id = 'documentos-trabajador'
        AND public.documento_trabajador_persona_de_ruta(name) IS NOT NULL
    );

DROP POLICY IF EXISTS documentos_trabajador_delete ON storage.objects;
CREATE POLICY documentos_trabajador_delete ON storage.objects
    FOR DELETE TO authenticated
    USING (
        bucket_id = 'documentos-trabajador'
        AND (SELECT public.sec_permiso_modulo_escritura_ok('empleados'))
        AND (EXISTS (SELECT 1 FROM public.documento_trabajador d WHERE d.ruta = objects.name)
             OR (owner_id = (SELECT auth.uid())::TEXT
                 AND NOT public.documento_trabajador_registrado(name)))
    );

NOTIFY pgrst, 'reload schema';

-- -----------------------------------------------------------------------------
-- 5. Smoke
-- -----------------------------------------------------------------------------
DO $$
BEGIN
    IF has_table_privilege('authenticated', 'public.documento_trabajador',
                           'INSERT, UPDATE, DELETE, TRUNCATE')
       OR has_any_column_privilege('anon', 'public.documento_trabajador', 'SELECT') THEN
        RAISE EXCEPTION 'DOC-01 smoke: permisos de más en documento_trabajador';
    END IF;
    IF (SELECT b.public FROM storage.buckets b WHERE b.id = 'documentos-trabajador') THEN
        RAISE EXCEPTION 'DOC-01 smoke: el bucket quedó público';
    END IF;
    IF EXISTS (SELECT 1 FROM pg_proc p
                WHERE p.pronamespace = 'public'::REGNAMESPACE
                  AND p.proname LIKE 'documento\_trabajador\_%'
                  AND has_function_privilege('anon', p.oid, 'EXECUTE')) THEN
        RAISE EXCEPTION 'DOC-01 smoke: anon puede ejecutar funciones';
    END IF;
END;
$$;

COMMIT;
