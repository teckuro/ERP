-- =============================================================================
-- NOM-REC-01: prueba de regresión. Corre en una transacción y termina en ROLLBACK.
--   npm run db:dev -- scripts/sql/prueba-nom-rec01-recalculo-interrumpido.sql
-- Necesita en dev una nómina mensual calculada (y, para el último caso, una liquidada).
-- =============================================================================
BEGIN;

CREATE TEMP TABLE rec01_ctx ON COMMIT DROP AS
SELECT np.id AS nomina, np.id_empresa AS empresa, np.periodo, np.version_calculo,
  np.id_calculo_periodo_vigente AS calculo, u.id AS usuario,
  (SELECT l.id FROM public.nomina_periodo l
    WHERE l.id_empresa = np.id_empresa AND l.estado = 'liquidada'
      AND l.id_calculo_periodo_vigente IS NOT NULL LIMIT 1) AS liquidada
FROM public.nomina_periodo np
JOIN auth.users u ON u.raw_app_meta_data ->> 'id_empresa' = np.id_empresa::TEXT
JOIN public.perfil_acceso p ON p.id_perfil::TEXT = u.raw_app_meta_data ->> 'id_perfil'
WHERE np.estado = 'calculada' AND np.id_calculo_periodo_vigente IS NOT NULL
  AND p.rol_base = 'admin_sistema' AND p.activo
LIMIT 1;
GRANT SELECT ON rec01_ctx TO authenticated;

SELECT SET_CONFIG('request.jwt.claims', JSONB_BUILD_OBJECT(
  'sub', usuario, 'role', 'authenticated',
  'app_metadata', JSONB_BUILD_OBJECT('id_empresa', empresa, 'role', 'admin_sistema')
)::TEXT, TRUE) IS NOT NULL AS sesion_lista FROM rec01_ctx;
SET LOCAL ROLE authenticated;

DO $$
DECLARE
  v rec01_ctx;
  n public.nomina_periodo;
  v_cabecera JSONB;
  v_trabajadores JSONB;
  v_nuevo INTEGER;
  v_vigente_antes BIGINT;
BEGIN
  SELECT * INTO STRICT v FROM rec01_ctx;
  -- Mismos resultados que el cálculo vigente, sin conceptos: basta para probar el guardado.
  SELECT TO_JSONB(c) INTO v_cabecera
    FROM public.nomina_calculo_periodo c WHERE c.id_calculo_periodo = v.calculo;
  SELECT JSONB_AGG(TO_JSONB(t)) INTO v_trabajadores
    FROM public.nomina_calculo_trabajador t WHERE t.id_calculo_periodo = v.calculo;

  -- 1. Se guarda el cálculo nuevo y el proceso se corta ahí.
  v_nuevo := public.guardar_nomina_calculo_snapshot(
    p_periodo => v.periodo, p_id_empresa => v.empresa, p_cabecera => v_cabecera,
    p_trabajadores => v_trabajadores, p_id_nomina_periodo => v.nomina);
  SELECT * INTO n FROM public.nomina_periodo WHERE id = v.nomina;
  ASSERT NOT (SELECT activo FROM public.nomina_calculo_periodo WHERE id_calculo_periodo = v.calculo),
    'el cálculo anterior debía quedar anulado';
  ASSERT n.id_calculo_periodo_vigente IS NULL AND NOT n.calculo_vigente,
    'la nómina quedó apuntando a un cálculo anulado';
  ASSERT n.estado = 'en_revision', FORMAT('estado %s en vez de en_revision', n.estado);

  -- 2. Se vuelve a calcular y esta vez termina.
  v_nuevo := public.guardar_nomina_calculo_snapshot(
    p_periodo => v.periodo, p_id_empresa => v.empresa, p_cabecera => v_cabecera,
    p_trabajadores => v_trabajadores, p_id_nomina_periodo => v.nomina);
  PERFORM public.transicionar_nomina_periodo(
    p_nomina_id => v.nomina, p_estado_esperado => 'en_revision', p_estado_destino => 'calculada',
    p_id_calculo_periodo => v_nuevo);
  SELECT * INTO n FROM public.nomina_periodo WHERE id = v.nomina;
  ASSERT n.estado = 'calculada' AND n.calculo_vigente AND n.id_calculo_periodo_vigente = v_nuevo,
    'el recálculo completo no quedó vigente';
  ASSERT n.version_calculo = v.version_calculo + 1, 'la versión debía subir una sola vez';

  -- 3. Una nómina liquidada no acepta otro cálculo y conserva el suyo.
  IF v.liquidada IS NULL THEN
    RAISE NOTICE 'Sin nómina liquidada: no se probó el rechazo.';
  ELSE
    SELECT * INTO n FROM public.nomina_periodo WHERE id = v.liquidada;
    v_vigente_antes := n.id_calculo_periodo_vigente;
    BEGIN
      PERFORM public.guardar_nomina_calculo_snapshot(
        p_periodo => n.periodo, p_id_empresa => v.empresa, p_cabecera => v_cabecera,
        p_trabajadores => v_trabajadores, p_id_nomina_periodo => v.liquidada);
      ASSERT FALSE, 'aceptó un cálculo en una nómina liquidada';
    EXCEPTION WHEN check_violation THEN NULL; END;
    ASSERT (SELECT activo FROM public.nomina_calculo_periodo
             WHERE id_calculo_periodo = v_vigente_antes), 'se anuló el cálculo de una liquidada';
  END IF;

  RAISE NOTICE 'NOM-REC-01: correcto';
END;
$$;

ROLLBACK;
