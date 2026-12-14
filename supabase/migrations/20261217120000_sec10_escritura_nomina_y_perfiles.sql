-- =============================================================================
-- SEC-10 — Escritura por módulo en las tablas que SEC-08 no cubrió
-- Fecha: 2026-12-17
--
-- Problema (verificado con sesiones simuladas, en transacción revertida): 11 tablas
-- de nómina solo validaban la empresa. Un perfil de consulta podía crear una
-- liquidación oficial de período o una consolidación, aceptar o borrar incidencias
-- críticas, y registrar auditoría y emisiones a nombre de otra persona.
--
-- Cambio:
--   1. Las tablas operativas exigen el permiso de edición de su módulo.
--   2. Auditoría, emisiones y exportaciones solo se escriben con su función, que toma
--      el autor de la sesión. Un perfil de consulta que ve o imprime una liquidación
--      sigue dejando registro: por eso no piden permiso de edición.
--   3. perfil_acceso.permisos se valida: un valor mal formado hacía fallar cada
--      escritura de los usuarios de ese perfil.
--   4. erp_etiqueta_usuario() solo informa personas de la misma empresa.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '10s';
SELECT pg_advisory_xact_lock(hashtext('SEC-10'));

-- -----------------------------------------------------------------------------
-- 1. Permiso de módulo en las políticas de escritura
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_map CONSTANT JSONB := JSONB_BUILD_OBJECT(
    'nomina_consolidacion', 'nominas',
    'incidencia_nomina', 'nominas',
    'nomina_calculo_parametro', 'nominas',
    'nomina_preparacion_trabajador', 'nominas',
    'nomina_liquidacion_periodo', 'liquidaciones',
    'nomina_liquidacion_revision_evento', 'liquidaciones',
    'licencia_medica_ingreso_correo', 'licencias'
  );
  v_pol RECORD;
  v_guard TEXT;
  v_sql TEXT;
BEGIN
  FOR v_pol IN
    SELECT p.tablename, p.policyname, p.cmd, p.qual, p.with_check
    FROM pg_policies p
    WHERE p.schemaname = 'public'
      AND v_map ? p.tablename::TEXT
      AND p.cmd <> 'SELECT'
      AND COALESCE(p.qual, '') || COALESCE(p.with_check, '') NOT LIKE '%sec_permiso_modulo_escritura_ok%'
  LOOP
    v_guard := FORMAT('public.sec_permiso_modulo_escritura_ok(%L)', v_map ->> v_pol.tablename);
    v_sql := FORMAT('ALTER POLICY %I ON public.%I', v_pol.policyname, v_pol.tablename);
    IF v_pol.qual IS NOT NULL THEN
      v_sql := v_sql || FORMAT(' USING ((%s) AND %s)', v_pol.qual, v_guard);
    END IF;
    IF v_pol.with_check IS NOT NULL THEN
      v_sql := v_sql || FORMAT(' WITH CHECK ((%s) AND %s)', v_pol.with_check, v_guard);
    END IF;
    EXECUTE v_sql;
  END LOOP;
END;
$$;

-- El historial de revisión queda a nombre de quien lo hace.
DROP POLICY IF EXISTS nomina_liquidacion_revision_evento_insert_tenant
  ON public.nomina_liquidacion_revision_evento;
CREATE POLICY nomina_liquidacion_revision_evento_insert_tenant
  ON public.nomina_liquidacion_revision_evento
  FOR INSERT TO authenticated
  WITH CHECK (
    public.sec_liquidacion_periodo_tenant_ok(id_liquidacion_periodo)
    AND public.sec_permiso_modulo_escritura_ok('liquidaciones')
    AND usuario_id = (SELECT auth.uid())
  );

-- -----------------------------------------------------------------------------
-- 2. Registros que solo escribe su función
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS evento_auditoria_nomina_insert ON public.evento_auditoria_nomina;
DROP POLICY IF EXISTS nomina_liquidacion_emision_insert_tenant ON public.nomina_liquidacion_emision;
DROP POLICY IF EXISTS nomina_lre_exportacion_insert_tenant ON public.nomina_lre_exportacion;
DROP POLICY IF EXISTS nomina_previred_exportacion_insert_tenant ON public.nomina_previred_exportacion;

REVOKE INSERT, UPDATE, DELETE ON TABLE
  public.evento_auditoria_nomina,
  public.nomina_liquidacion_emision,
  public.nomina_lre_exportacion,
  public.nomina_previred_exportacion,
  public.perfil_acceso,
  public.empresa_config_documento
FROM authenticated;

CREATE OR REPLACE FUNCTION public.registrar_evento_auditoria_nomina(
  p_id_nomina_periodo UUID,
  p_accion TEXT,
  p_motivo TEXT DEFAULT NULL,
  p_estado_previo TEXT DEFAULT NULL,
  p_estado_nuevo TEXT DEFAULT NULL,
  p_version_estado_esperada INTEGER DEFAULT NULL,
  p_version_estado_resultante INTEGER DEFAULT NULL,
  p_payload JSONB DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_event_id UUID;
BEGIN
  IF NOT public.sec_nomina_periodo_uuid_tenant_ok(p_id_nomina_periodo) THEN
    RAISE EXCEPTION 'registrar_evento_auditoria_nomina: nómina no pertenece a la empresa del usuario'
      USING ERRCODE = '42501';
  END IF;
  IF NOT public.sec_permiso_modulo_escritura_ok('nominas') THEN
    RAISE EXCEPTION 'registrar_evento_auditoria_nomina: sin permiso para modificar nóminas'
      USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.evento_auditoria_nomina (
    id_nomina_periodo, accion, id_usuario, motivo, estado_previo, estado_nuevo,
    version_estado_esperada, version_estado_resultante, payload
  ) VALUES (
    p_id_nomina_periodo, p_accion, auth.uid(), p_motivo, p_estado_previo, p_estado_nuevo,
    p_version_estado_esperada, p_version_estado_resultante, p_payload
  )
  RETURNING id INTO v_event_id;

  RETURN v_event_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.emitir_liquidacion_trabajador(
  p_id_liquidacion_trabajador BIGINT,
  p_canal TEXT DEFAULT 'vista_oficial',
  p_metadata JSONB DEFAULT '{}'::JSONB
)
RETURNS public.nomina_liquidacion_emision
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_trabajador public.nomina_liquidacion_trabajador%ROWTYPE;
  v_periodo public.nomina_liquidacion_periodo%ROWTYPE;
  v_emision public.nomina_liquidacion_emision%ROWTYPE;
  v_canal TEXT := COALESCE(NULLIF(TRIM(p_canal), ''), 'vista_oficial');
BEGIN
  IF v_canal NOT IN ('vista_oficial', 'impresion_navegador') THEN
    RAISE EXCEPTION 'Canal de emisión no válido: %', v_canal;
  END IF;

  SELECT * INTO v_trabajador
  FROM public.nomina_liquidacion_trabajador
  WHERE id_liquidacion_trabajador = p_id_liquidacion_trabajador;

  -- Corre como dueño de la tabla: la empresa se valida aquí, no con RLS.
  IF NOT FOUND
    OR NOT public.sec_liquidacion_periodo_tenant_ok(v_trabajador.id_liquidacion_periodo) THEN
    RAISE EXCEPTION 'Liquidación de trabajador no encontrada';
  END IF;

  SELECT * INTO v_periodo
  FROM public.nomina_liquidacion_periodo
  WHERE id_liquidacion_periodo = v_trabajador.id_liquidacion_periodo;

  INSERT INTO public.nomina_liquidacion_emision (
    id_liquidacion_trabajador, id_liquidacion_periodo, version_liquidacion,
    usuario_id, usuario_label, canal, metadata
  ) VALUES (
    v_trabajador.id_liquidacion_trabajador, v_periodo.id_liquidacion_periodo, v_periodo.version,
    auth.uid(), public.erp_usuario_sesion_label(), v_canal, COALESCE(p_metadata, '{}'::JSONB)
  )
  RETURNING * INTO v_emision;

  UPDATE public.nomina_liquidacion_trabajador
  SET
    metadata = COALESCE(metadata, '{}'::JSONB) || JSONB_BUILD_OBJECT(
      'ultimaEmision',
      JSONB_BUILD_OBJECT(
        'idLiquidacionEmision', v_emision.id_liquidacion_emision,
        'canal', v_emision.canal,
        'emitidoEn', v_emision.emitido_en,
        'usuarioLabel', v_emision.usuario_label,
        'versionLiquidacion', v_emision.version_liquidacion
      )
    ),
    updated_at = NOW()
  WHERE id_liquidacion_trabajador = v_trabajador.id_liquidacion_trabajador;

  RETURN v_emision;
END;
$$;

CREATE OR REPLACE FUNCTION public.registrar_exportacion_lre(
  p_id_liquidacion_periodo BIGINT,
  p_id_nomina_periodo UUID DEFAULT NULL,
  p_total_lineas INTEGER DEFAULT 0,
  p_total_trabajadores INTEGER DEFAULT 0,
  p_conceptos_sin_codigo INTEGER DEFAULT 0,
  p_canal TEXT DEFAULT 'csv_borrador',
  p_metadata JSONB DEFAULT '{}'::JSONB
)
RETURNS public.nomina_lre_exportacion
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_periodo public.nomina_liquidacion_periodo%ROWTYPE;
  v_exportacion public.nomina_lre_exportacion%ROWTYPE;
  v_canal TEXT := COALESCE(NULLIF(TRIM(p_canal), ''), 'csv_borrador');
BEGIN
  IF v_canal NOT IN ('csv_borrador', 'formato_dt_v1', 'formato_oficial_dt') THEN
    RAISE EXCEPTION 'Canal de exportación LRE no válido: %', v_canal;
  END IF;

  IF NOT public.sec_liquidacion_periodo_tenant_ok(p_id_liquidacion_periodo)
    OR (p_id_nomina_periodo IS NOT NULL
        AND NOT public.sec_nomina_periodo_uuid_tenant_ok(p_id_nomina_periodo)) THEN
    RAISE EXCEPTION 'Versión de liquidación no encontrada';
  END IF;

  SELECT * INTO v_periodo
  FROM public.nomina_liquidacion_periodo
  WHERE id_liquidacion_periodo = p_id_liquidacion_periodo;

  INSERT INTO public.nomina_lre_exportacion (
    id_liquidacion_periodo, id_nomina_periodo, periodo, version_liquidacion,
    usuario_id, usuario_label, canal, total_lineas, total_trabajadores,
    conceptos_sin_codigo, metadata
  ) VALUES (
    v_periodo.id_liquidacion_periodo,
    COALESCE(p_id_nomina_periodo, v_periodo.id_nomina_periodo),
    v_periodo.periodo,
    COALESCE(v_periodo.version, 1),
    auth.uid(),
    COALESCE(NULLIF(auth.jwt() ->> 'email', ''), 'Usuario no disponible en esta sesión'),
    v_canal,
    GREATEST(COALESCE(p_total_lineas, 0), 0),
    GREATEST(COALESCE(p_total_trabajadores, 0), 0),
    GREATEST(COALESCE(p_conceptos_sin_codigo, 0), 0),
    COALESCE(p_metadata, '{}'::JSONB)
  )
  RETURNING * INTO v_exportacion;

  UPDATE public.nomina_liquidacion_periodo
  SET metadata = COALESCE(metadata, '{}'::JSONB) || JSONB_BUILD_OBJECT(
    'ultimaExportacionLre',
    JSONB_BUILD_OBJECT(
      'idLreExportacion', v_exportacion.id_lre_exportacion,
      'canal', v_exportacion.canal,
      'exportadoEn', v_exportacion.exportado_en,
      'usuarioLabel', v_exportacion.usuario_label,
      'totalLineas', v_exportacion.total_lineas
    )
  )
  WHERE id_liquidacion_periodo = v_periodo.id_liquidacion_periodo;

  RETURN v_exportacion;
END;
$$;

CREATE OR REPLACE FUNCTION public.registrar_exportacion_previred(
  p_id_liquidacion_periodo BIGINT,
  p_id_nomina_periodo UUID DEFAULT NULL,
  p_total_lineas INTEGER DEFAULT 0,
  p_total_trabajadores INTEGER DEFAULT 0,
  p_conceptos_sin_mapeo INTEGER DEFAULT 0,
  p_conceptos_sin_codigo INTEGER DEFAULT 0,
  p_canal TEXT DEFAULT 'csv_borrador',
  p_metadata JSONB DEFAULT '{}'::JSONB
)
RETURNS public.nomina_previred_exportacion
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_periodo public.nomina_liquidacion_periodo%ROWTYPE;
  v_exportacion public.nomina_previred_exportacion%ROWTYPE;
  v_canal TEXT := COALESCE(NULLIF(TRIM(p_canal), ''), 'csv_borrador');
BEGIN
  IF v_canal NOT IN ('csv_borrador', 'archivo_oficial_rem_v1', 'archivo_oficial_105_posicion') THEN
    RAISE EXCEPTION 'Canal de exportación no válido: %', v_canal;
  END IF;

  IF NOT public.sec_liquidacion_periodo_tenant_ok(p_id_liquidacion_periodo)
    OR (p_id_nomina_periodo IS NOT NULL
        AND NOT public.sec_nomina_periodo_uuid_tenant_ok(p_id_nomina_periodo)) THEN
    RAISE EXCEPTION 'Versión de liquidación no encontrada';
  END IF;

  SELECT * INTO v_periodo
  FROM public.nomina_liquidacion_periodo
  WHERE id_liquidacion_periodo = p_id_liquidacion_periodo;

  INSERT INTO public.nomina_previred_exportacion (
    id_liquidacion_periodo, id_nomina_periodo, periodo, version_liquidacion,
    usuario_id, usuario_label, canal, total_lineas, total_trabajadores,
    conceptos_sin_mapeo, conceptos_sin_codigo, metadata
  ) VALUES (
    v_periodo.id_liquidacion_periodo,
    COALESCE(p_id_nomina_periodo, v_periodo.id_nomina_periodo),
    v_periodo.periodo,
    COALESCE(v_periodo.version, 1),
    auth.uid(),
    COALESCE(NULLIF(auth.jwt() ->> 'email', ''), 'Usuario no disponible en esta sesión'),
    v_canal,
    GREATEST(COALESCE(p_total_lineas, 0), 0),
    GREATEST(COALESCE(p_total_trabajadores, 0), 0),
    GREATEST(COALESCE(p_conceptos_sin_mapeo, 0), 0),
    GREATEST(COALESCE(p_conceptos_sin_codigo, 0), 0),
    COALESCE(p_metadata, '{}'::JSONB)
  )
  RETURNING * INTO v_exportacion;

  UPDATE public.nomina_liquidacion_periodo
  SET
    metadata = COALESCE(metadata, '{}'::JSONB) || JSONB_BUILD_OBJECT(
      'ultimaExportacionPrevired',
      JSONB_BUILD_OBJECT(
        'idPreviredExportacion', v_exportacion.id_previred_exportacion,
        'canal', v_exportacion.canal,
        'exportadoEn', v_exportacion.exportado_en,
        'usuarioLabel', v_exportacion.usuario_label,
        'versionLiquidacion', v_exportacion.version_liquidacion,
        'totalLineas', v_exportacion.total_lineas
      )
    ),
    updated_at = NOW()
  WHERE id_liquidacion_periodo = v_periodo.id_liquidacion_periodo;

  RETURN v_exportacion;
END;
$$;

REVOKE ALL ON FUNCTION
  public.registrar_evento_auditoria_nomina(UUID, TEXT, TEXT, TEXT, TEXT, INTEGER, INTEGER, JSONB),
  public.emitir_liquidacion_trabajador(BIGINT, TEXT, JSONB),
  public.registrar_exportacion_lre(BIGINT, UUID, INTEGER, INTEGER, INTEGER, TEXT, JSONB),
  public.registrar_exportacion_previred(BIGINT, UUID, INTEGER, INTEGER, INTEGER, INTEGER, TEXT, JSONB)
FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION
  public.registrar_evento_auditoria_nomina(UUID, TEXT, TEXT, TEXT, TEXT, INTEGER, INTEGER, JSONB),
  public.emitir_liquidacion_trabajador(BIGINT, TEXT, JSONB),
  public.registrar_exportacion_lre(BIGINT, UUID, INTEGER, INTEGER, INTEGER, TEXT, JSONB),
  public.registrar_exportacion_previred(BIGINT, UUID, INTEGER, INTEGER, INTEGER, INTEGER, TEXT, JSONB)
TO authenticated;

-- -----------------------------------------------------------------------------
-- 2b. Abrir una nómina sincroniza sus incidencias. Sin permiso de edición no hay nada
--     que sincronizar: se devuelve vacío, para que el perfil de consulta pueda verla.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.sincronizar_incidencias_nomina(p_nomina_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SET search_path = 'public'
AS $$
DECLARE
  v_nomina public.nomina_periodo%ROWTYPE;
  v_invalidadas INTEGER;
  v_insertadas INTEGER := 0;
BEGIN
  SELECT * INTO v_nomina FROM public.nomina_periodo np WHERE np.id = p_nomina_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nomina no encontrada';
  END IF;

  IF NOT public.sec_permiso_modulo_escritura_ok('nominas') THEN
    RETURN JSONB_BUILD_OBJECT('invalidadas', 0, 'insertadas', 0);
  END IF;

  v_invalidadas := public.invalidar_decisiones_incidencias_nomina(p_nomina_id);

  DELETE FROM public.incidencia_nomina i
  WHERE i.id_nomina_periodo = p_nomina_id
    AND i.tipo IN ('trabajador-duplicado-en-segmentos', 'dotacion-vacia');

  IF COALESCE(v_nomina.total_trabajadores, 0) = 0 THEN
    INSERT INTO public.incidencia_nomina (
      id_nomina_periodo, severidad, tipo, mensaje, bloqueante, estado_decision
    ) VALUES (
      p_nomina_id, 'critica', 'dotacion-vacia',
      'La dotación no incluye trabajadores. Confirma la dotación antes de validar.',
      TRUE, 'pendiente'
    );
    v_insertadas := 1;
  ELSE
    INSERT INTO public.incidencia_nomina (
      id_nomina_periodo, id_persona, severidad, tipo, mensaje, bloqueante, estado_decision
    )
    SELECT
      p_nomina_id, d.persona_id, 'critica', 'trabajador-duplicado-en-segmentos',
      FORMAT('Trabajador está en %s segmentos activos. Debe quedar en uno solo.', d.cantidad),
      TRUE, 'pendiente'
    FROM (
      SELECT base.persona_id, COUNT(DISTINCT base.segmento_id) AS cantidad
      FROM (
        SELECT UNNEST(s.trabajador_ids) AS persona_id, s.id AS segmento_id
        FROM public.segmento_nomina s
        WHERE s.id_nomina_periodo = p_nomina_id
          AND s.estado <> 'bloqueada'
      ) base
      GROUP BY base.persona_id
      HAVING COUNT(DISTINCT base.segmento_id) > 1
    ) d;
    GET DIAGNOSTICS v_insertadas = ROW_COUNT;
  END IF;

  RETURN JSONB_BUILD_OBJECT('invalidadas', v_invalidadas, 'insertadas', v_insertadas);
END;
$$;

-- -----------------------------------------------------------------------------
-- 3. Forma válida de perfil_acceso.permisos
--    La lista de módulos es la de MODULOS_PERMISO (erp-permisos-modulos.rules.ts):
--    un módulo nuevo se agrega en los dos lados.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.perfil_permisos_validos(p_permisos JSONB)
RETURNS BOOLEAN
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT CASE
    WHEN p_permisos IS NULL OR JSONB_TYPEOF(p_permisos) <> 'object' THEN FALSE
    ELSE NOT EXISTS (
      SELECT 1
      FROM JSONB_EACH(p_permisos) AS m(modulo, ajuste)
      WHERE m.modulo NOT IN (
          'parametros', 'movimientos', 'nominas', 'liquidaciones', 'empleados', 'licencias',
          'conceptos', 'empresas', 'reportes', 'asistente', 'administracion'
        )
        OR JSONB_TYPEOF(m.ajuste) <> 'object'
        OR CASE
          WHEN JSONB_TYPEOF(m.ajuste) <> 'object' THEN TRUE
          ELSE (m.ajuste - 'ver' - 'editar') <> '{}'::JSONB
            OR COALESCE(JSONB_TYPEOF(m.ajuste -> 'ver'), 'boolean') <> 'boolean'
            OR COALESCE(JSONB_TYPEOF(m.ajuste -> 'editar'), 'boolean') <> 'boolean'
            -- Editar sin ver no tiene sentido.
            OR (m.ajuste -> 'editar' = 'true'::JSONB AND m.ajuste -> 'ver' = 'false'::JSONB)
        END
    )
  END;
$$;

REVOKE ALL ON FUNCTION public.perfil_permisos_validos(JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.perfil_permisos_validos(JSONB) TO authenticated;

ALTER TABLE public.perfil_acceso DROP CONSTRAINT IF EXISTS perfil_acceso_permisos_validos;
ALTER TABLE public.perfil_acceso
  ADD CONSTRAINT perfil_acceso_permisos_validos CHECK (public.perfil_permisos_validos(permisos));

-- -----------------------------------------------------------------------------
-- 4. Nombre o correo de otra persona: solo de la misma empresa
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.erp_etiqueta_usuario(p_id UUID)
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE(
    NULLIF(TRIM(u.raw_user_meta_data ->> 'full_name'), ''),
    NULLIF(TRIM(u.raw_user_meta_data ->> 'name'), ''),
    NULLIF(TRIM(u.email), ''),
    'Usuario no informado'
  )
  FROM auth.users u
  WHERE u.id = p_id
    AND u.raw_app_meta_data ->> 'id_empresa' = public.current_user_empresa_id()::TEXT;
$$;

-- -----------------------------------------------------------------------------
-- 5. Verificación: ninguna tabla con datos de empresa se escribe sin permiso
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_pendientes TEXT;
BEGIN
  SELECT STRING_AGG(p.tablename || '.' || p.policyname, ', ')
  INTO v_pendientes
  FROM pg_policies p
  WHERE p.schemaname = 'public'
    AND p.cmd <> 'SELECT'
    AND p.tablename <> 'usuario_preferencia_ui' -- cada persona escribe solo sus preferencias
    AND COALESCE(p.qual, '') || COALESCE(p.with_check, '')
      !~ 'sec_permiso_modulo_escritura_ok|sec_movvar_escritura_ok';
  IF v_pendientes IS NOT NULL THEN
    RAISE EXCEPTION 'SEC-10: políticas de escritura sin permiso de módulo: %', v_pendientes;
  END IF;
END;
$$;

COMMIT;
