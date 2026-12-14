-- =============================================================================
-- SEC-12 — «Ver» lo exige el servidor
-- Fecha: 2026-12-19
--
-- Problema (verificado con una sesión simulada, en transacción revertida): quitar «Ver» a
-- un módulo solo escondía el menú. La API seguía entregando trabajadores, sueldos, cuentas
-- bancarias y liquidaciones.
--
-- Criterio:
--   - «Ver Nóminas» permite leer lo que hace falta para calcular: persona, contrato,
--     remuneración, previsión, novedades y liquidaciones.
--   - Las cuentas bancarias y el historial de la ficha requieren Empleados.
--   - Las licencias médicas requieren Licencias.
--   - Los catálogos, parámetros, conceptos y los datos de la empresa no cambian: los usa
--     toda la aplicación y no tienen datos de trabajadores.
--
-- Cómo: una política RESTRICTIVE de lectura por tabla, que se suma a la de empresa.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '10s';
SELECT pg_advisory_xact_lock(hashtext('SEC-12'));

-- -----------------------------------------------------------------------------
-- 1. ¿Puede ver alguno de estos módulos?
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.sec_puede_ver(VARIADIC p_modulos TEXT[])
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM UNNEST(p_modulos) m WHERE public.sec_permiso_modulo(m, 'ver')
  );
$$;

REVOKE ALL ON FUNCTION public.sec_puede_ver(TEXT[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sec_puede_ver(TEXT[]) TO authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 2. Pertenencia a la empresa, sin depender de lo que la persona puede ver.
--    Con los permisos de quien llama, sec_persona_tenant_ok() no veía los contratos de
--    otra empresa, los daba por inexistentes y aceptaba a la persona.
-- -----------------------------------------------------------------------------
ALTER FUNCTION public.sec_contrato_tenant_ok(INTEGER) SECURITY DEFINER;
ALTER FUNCTION public.sec_persona_tenant_ok(INTEGER) SECURITY DEFINER;
ALTER FUNCTION public.sec_nomina_periodo_uuid_tenant_ok(UUID) SECURITY DEFINER;
ALTER FUNCTION public.sec_liquidacion_periodo_tenant_ok(BIGINT) SECURITY DEFINER;
ALTER FUNCTION public.sec_preparacion_nomina_tenant_ok(BIGINT) SECURITY DEFINER;
ALTER FUNCTION public.nomina_calculo_periodo_tenant_ok(INTEGER) SECURITY DEFINER;
ALTER FUNCTION public.nomina_calculo_trabajador_tenant_ok(INTEGER) SECURITY DEFINER;

-- -----------------------------------------------------------------------------
-- 3. Políticas de lectura por módulo
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  g RECORD;
  v_tabla TEXT;
BEGIN
  FOR g IN
    SELECT * FROM (VALUES
      -- Identidad del trabajador: la usa toda pantalla que muestra su nombre.
      (ARRAY['empleados', 'nominas', 'liquidaciones', 'movimientos', 'licencias'],
       ARRAY['persona', 'contrato']),
      -- Ficha que entra al cálculo y a la revisión de aptitud.
      (ARRAY['empleados', 'nominas', 'liquidaciones', 'movimientos'],
       ARRAY['remuneracion', 'prevision', 'salud_trabajador', 'apv', 'cuenta2_afp',
             'semana_corrida', 'zona_extrema', 'contrato_centro_costo',
             'persona_condicion_trabajador', 'persona_tramo_carga', 'anexo_contrato',
             'finiquito', 'prestamo', 'vacacion_movimiento', 'vacacion_saldo',
             'ficha_validacion_resumen', 'ficha_validacion_detalle']),
      (ARRAY['empleados'],
       ARRAY['cuenta_bancaria', 'empleado_historial']),
      (ARRAY['licencias'],
       ARRAY['licencia_medica', 'licencia_medica_ingreso_correo']),
      (ARRAY['movimientos', 'nominas', 'liquidaciones'],
       ARRAY['haberdescuento_persona', 'movimiento', 'movimiento_nomina',
             'movimiento_recurrente', 'movimiento_variable_mensual',
             'nomina_periodo', 'segmento_nomina', 'nomina_plantilla_ciclo']),
      (ARRAY['movimientos', 'nominas', 'liquidaciones', 'licencias'],
       ARRAY['novedad_remuneracion_periodo']),
      (ARRAY['nominas', 'liquidaciones'],
       ARRAY['evento_auditoria_nomina', 'incidencia_nomina', 'nomina_calculo_concepto',
             'nomina_calculo_issue', 'nomina_calculo_parametro', 'nomina_calculo_periodo',
             'nomina_calculo_trabajador', 'nomina_calculo_trazabilidad',
             'nomina_calculo_verificacion', 'nomina_consolidacion',
             'nomina_insumo_trabajador', 'nomina_periodo_diagnostico', 'nomina_preparacion',
             'nomina_preparacion_evento', 'nomina_preparacion_trabajador',
             -- Cerrar, reabrir y validar la nómina consultan sus liquidaciones.
             'nomina_liquidacion_periodo', 'nomina_liquidacion_trabajador',
             'nomina_liquidacion_concepto', 'liquidacion', 'liquidacion_detalle']),
      (ARRAY['liquidaciones'],
       ARRAY['nomina_liquidacion_emision', 'nomina_liquidacion_revision_evento',
             'nomina_lre_exportacion', 'nomina_previred_exportacion']),
      (ARRAY['administracion'],
       ARRAY['perfil_acceso'])
    ) AS t (modulos, tablas)
  LOOP
    FOREACH v_tabla IN ARRAY g.tablas LOOP
      EXECUTE FORMAT('DROP POLICY IF EXISTS sec12_ver_modulo ON public.%I', v_tabla);
      -- (SELECT …): se evalúa una vez por consulta, no por fila.
      EXECUTE FORMAT(
        'CREATE POLICY sec12_ver_modulo ON public.%I AS RESTRICTIVE FOR SELECT TO authenticated '
        'USING ((SELECT public.sec_puede_ver(VARIADIC %L::TEXT[])))',
        v_tabla, g.modulos
      );
    END LOOP;
  END LOOP;
END;
$$;

-- -----------------------------------------------------------------------------
-- 4. Funciones que leían por fuera de las políticas
-- -----------------------------------------------------------------------------
-- Solo leen: con los permisos de quien llama, las políticas hacen el filtro.
ALTER FUNCTION public.listar_licencias_medicas(TEXT, DATE, DATE) SECURITY INVOKER;
ALTER FUNCTION public.obtener_licencia_medica(INTEGER) SECURITY INVOKER;
ALTER FUNCTION public.listar_perfiles_acceso(BOOLEAN) SECURITY INVOKER;

-- Emitir y exportar siguen como dueñas de la tabla (SEC-10): comprueban «Ver» aquí.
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
  IF NOT public.sec_puede_ver('liquidaciones') THEN
    RAISE EXCEPTION 'Su perfil no tiene acceso a Liquidaciones.' USING ERRCODE = '42501';
  END IF;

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
  IF NOT public.sec_puede_ver('liquidaciones') THEN
    RAISE EXCEPTION 'Su perfil no tiene acceso a Liquidaciones.' USING ERRCODE = '42501';
  END IF;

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
  IF NOT public.sec_puede_ver('liquidaciones') THEN
    RAISE EXCEPTION 'Su perfil no tiene acceso a Liquidaciones.' USING ERRCODE = '42501';
  END IF;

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

-- -----------------------------------------------------------------------------
-- 5. Cuenta bancaria fuera de los insumos de nómina
--    El cálculo no la usa y quedaba a la vista de quien solo ve Nóminas. La cuenta vigente
--    sigue en la ficha y sus cambios en empleado_historial.
-- -----------------------------------------------------------------------------
create or replace function public.congelar_insumos_nomina(p_nomina_periodo_id uuid)
returns table (id_persona integer, datos jsonb)
language plpgsql
security invoker
set search_path = public
as $$
#variable_conflict use_column
declare
  v_empresa integer;
begin
  select np.id_empresa into v_empresa
  from public.nomina_periodo np
  where np.id = p_nomina_periodo_id;

  if v_empresa is null then
    raise exception 'No se encontró la nómina para congelar sus insumos.' using errcode = 'P0002';
  end if;

  delete from public.nomina_insumo_trabajador t
  where t.id_nomina_periodo = p_nomina_periodo_id;

  return query
  with dotacion as (
    select distinct unnest(s.trabajador_ids) as id_persona
    from public.segmento_nomina s
    where s.id_nomina_periodo = p_nomina_periodo_id
  ),
  insumos as (
    select
      d.id_persona,
      c.id_contrato,
      jsonb_build_object(
        'resumen', (
          select to_jsonb(v) from public.vw_persona_factores v
          where v.id_persona = d.id_persona
          limit 1
        ),
        'departamento', (
          select cc.nombre
          from public.vw_persona_factores v
          join public.contrato_centro_costo ccc on ccc.id_contrato = v.id_contrato
          join public.centro_costo cc on cc.id_centro_costo = ccc.id_centro_costo
          where v.id_persona = d.id_persona
          limit 1
        ),
        'persona', to_jsonb(p),
        'contrato', to_jsonb(c),
        'remuneracion', (
          select to_jsonb(x) from public.remuneracion x
          where x.id_contrato = c.id_contrato order by x.id_remuneracion desc limit 1
        ),
        'prevision', (
          select to_jsonb(x) from public.prevision x
          where x.id_contrato = c.id_contrato order by x.id_prevision desc limit 1
        ),
        'salud_trabajador', (
          select to_jsonb(x) from public.salud_trabajador x
          where x.id_contrato = c.id_contrato order by x.id_salud_trabajador desc limit 1
        ),
        'contrato_centro_costo', (
          select to_jsonb(x) from public.contrato_centro_costo x
          where x.id_contrato = c.id_contrato order by x.id_contrato_centro_costo desc limit 1
        ),
        'semana_corrida', (
          select to_jsonb(x) from public.semana_corrida x
          where x.id_contrato = c.id_contrato order by x.id_semana_corrida desc limit 1
        ),
        'zona_extrema', (
          select to_jsonb(x) from public.zona_extrema x
          where x.id_contrato = c.id_contrato order by x.id_zona_extrema desc limit 1
        ),
        'apv', (
          select to_jsonb(x) from public.apv x
          where x.id_contrato = c.id_contrato order by x.id_apv desc limit 1
        ),
        'cuenta2_afp', (
          select to_jsonb(x) from public.cuenta2_afp x
          where x.id_contrato = c.id_contrato order by x.id_cuenta2_afp desc limit 1
        ),
        'condiciones', coalesce((
          select jsonb_agg(jsonb_build_object(
            'codigo', tc.codigo,
            'vigencia_inicio', pc.vigencia_inicio,
            'vigencia_fin', pc.vigencia_fin,
            'respaldo_registrado', pc.respaldo_registrado,
            'observacion', pc.observacion
          ))
          from public.persona_condicion_trabajador pc
          join public.tipo_condicion_trabajador tc
            on tc.id_tipo_condicion_trabajador = pc.id_tipo_condicion_trabajador
          where pc.id_persona = d.id_persona
            and pc.id_contrato = c.id_contrato
            and pc.activa
        ), '[]'::jsonb)
      ) as datos
    from dotacion d
    join public.persona p on p.id_persona = d.id_persona
    left join lateral (
      select c2.* from public.contrato c2
      where c2.id_persona = d.id_persona
      order by c2.id_contrato desc
      limit 1
    ) c on true
  ),
  guardados as (
    insert into public.nomina_insumo_trabajador
      (id_empresa, id_nomina_periodo, id_persona, id_contrato, datos, huella)
    select v_empresa, p_nomina_periodo_id, i.id_persona, i.id_contrato, i.datos, md5(i.datos::text)
    from insumos i
    returning nomina_insumo_trabajador.id_persona, nomina_insumo_trabajador.datos
  )
  select g.id_persona, g.datos from guardados g;
end;
$$;

UPDATE public.nomina_insumo_trabajador
SET
  datos = datos - 'cuenta_bancaria',
  huella = MD5((datos - 'cuenta_bancaria')::TEXT)
WHERE datos ? 'cuenta_bancaria';

-- La aptitud para nómina exige una cuenta registrada: se informa si existe, no cuál es.
CREATE OR REPLACE FUNCTION public.estado_cuentas_bancarias(p_ids_persona INTEGER[])
RETURNS TABLE (
  id_persona INTEGER,
  tiene_banco BOOLEAN,
  tiene_tipo_cuenta BOOLEAN,
  estado_numero TEXT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.sec_puede_ver('empleados', 'nominas', 'liquidaciones', 'movimientos') THEN
    RAISE EXCEPTION 'Su perfil no tiene acceso a los datos de trabajadores.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT DISTINCT ON (cb.id_persona)
    cb.id_persona,
    COALESCE(cb.id_banco, 0) > 0,
    COALESCE(cb.id_tipo_cuenta_bancaria, 0) > 0,
    CASE
      WHEN NULLIF(BTRIM(cb.numero_cuenta), '') IS NULL THEN 'vacio'
      WHEN UPPER(BTRIM(cb.numero_cuenta)) LIKE 'DRAFT-%' THEN 'borrador'
      ELSE 'registrado'
    END
  FROM public.cuenta_bancaria cb
  WHERE cb.id_persona = ANY (p_ids_persona)
    AND public.sec_persona_tenant_ok(cb.id_persona)
  ORDER BY cb.id_persona, cb.id_cuenta DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.estado_cuentas_bancarias(INTEGER[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.estado_cuentas_bancarias(INTEGER[]) TO authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 6. Verificación: ninguna tabla con datos de trabajadores queda sin la política
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_faltan TEXT;
BEGIN
  SELECT STRING_AGG(c.relname, ', ' ORDER BY c.relname) INTO v_faltan
  FROM pg_class c
  WHERE c.relnamespace = 'public'::REGNAMESPACE
    AND c.relkind = 'r'
    AND EXISTS (
      SELECT 1 FROM pg_attribute a
      WHERE a.attrelid = c.oid AND NOT a.attisdropped
        AND a.attname IN ('id_persona', 'id_contrato', 'id_nomina_periodo', 'id_calculo_periodo',
                          'id_calculo_trabajador', 'id_liquidacion_periodo', 'id_liquidacion_trabajador')
    )
    AND NOT EXISTS (
      SELECT 1 FROM pg_policy p WHERE p.polrelid = c.oid AND p.polname = 'sec12_ver_modulo'
    );
  IF v_faltan IS NOT NULL THEN
    RAISE EXCEPTION 'SEC-12: tablas sin permiso de lectura por módulo: %', v_faltan;
  END IF;
END;
$$;

COMMIT;
