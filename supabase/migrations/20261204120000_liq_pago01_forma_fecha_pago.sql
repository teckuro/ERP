-- LIQ-PAGO-01: forma y fecha de pago de la liquidación, y acciones de revisión por lote.
--
-- 1. Columnas forma_pago y fecha_pago en nomina_liquidacion_trabajador (filtrables: la
--    planilla bancaria de LIQ-ENTREGA-01 las usa).
-- 2. La RPC por trabajador exige forma y fecha al registrar el pago y las deja en el evento.
-- 3. RPC por lote: aplica la acción fila por fila y devuelve aceptadas y rechazadas con su
--    motivo. Una fila que falla no revierte a las demás (savepoint por fila).

SET search_path = public;

-- ---------------------------------------------------------------------------
-- 1. Columnas
-- ---------------------------------------------------------------------------

ALTER TABLE public.nomina_liquidacion_trabajador
  ADD COLUMN IF NOT EXISTS forma_pago TEXT NULL,
  ADD COLUMN IF NOT EXISTS fecha_pago DATE NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'nomina_liquidacion_trabajador_forma_pago_chk'
  ) THEN
    ALTER TABLE public.nomina_liquidacion_trabajador
      ADD CONSTRAINT nomina_liquidacion_trabajador_forma_pago_chk
      CHECK (forma_pago IS NULL OR forma_pago IN ('efectivo', 'cheque', 'transferencia'));
  END IF;
END $$;

COMMENT ON COLUMN public.nomina_liquidacion_trabajador.forma_pago IS
  'LIQ-PAGO-01: efectivo, cheque o transferencia. Se fija al registrar el pago.';
COMMENT ON COLUMN public.nomina_liquidacion_trabajador.fecha_pago IS
  'LIQ-PAGO-01: fecha en que se pagó la liquidación. No puede ser futura.';

-- ---------------------------------------------------------------------------
-- 2. RPC por trabajador (reemplaza la firma de LIQ-AUDIT-01)
-- ---------------------------------------------------------------------------

DROP FUNCTION IF EXISTS public.actualizar_estado_revision_liquidacion_trabajador(BIGINT, TEXT, TEXT);

CREATE OR REPLACE FUNCTION public.actualizar_estado_revision_liquidacion_trabajador(
  p_id_liquidacion_trabajador BIGINT,
  p_estado_revision TEXT,
  p_accion TEXT DEFAULT NULL,
  p_forma_pago TEXT DEFAULT NULL,
  p_fecha_pago DATE DEFAULT NULL
)
RETURNS public.nomina_liquidacion_trabajador
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_row public.nomina_liquidacion_trabajador%ROWTYPE;
  v_estado_previo TEXT;
  v_usuario_id UUID;
  v_usuario_label TEXT;
  v_registrado_en TIMESTAMPTZ := NOW();
  v_actor JSONB;
  v_metadata_patch JSONB := '{}'::JSONB;
  v_evento_metadata JSONB := '{}'::JSONB;
BEGIN
  IF p_estado_revision IS NOT NULL AND p_estado_revision NOT IN (
    'pendiente_autorizar',
    'autorizada',
    'pago_registrado',
    'documento_enviado',
    'rectificacion_solicitada'
  ) THEN
    RAISE EXCEPTION 'Estado de revisión no válido: %', p_estado_revision;
  END IF;

  IF p_accion IS NOT NULL AND p_accion NOT IN (
    'autorizar',
    'registrar_pago',
    'enviar_documento',
    'solicitar_rectificacion'
  ) THEN
    RAISE EXCEPTION 'Acción de revisión no válida: %', p_accion;
  END IF;

  IF p_accion = 'registrar_pago' THEN
    IF p_forma_pago IS NULL OR p_forma_pago NOT IN ('efectivo', 'cheque', 'transferencia') THEN
      RAISE EXCEPTION 'Indique la forma de pago (efectivo, cheque o transferencia).';
    END IF;
    IF p_fecha_pago IS NULL THEN
      RAISE EXCEPTION 'Indique la fecha de pago.';
    END IF;
    IF p_fecha_pago > CURRENT_DATE THEN
      RAISE EXCEPTION 'La fecha de pago no puede ser posterior a hoy.';
    END IF;
  END IF;

  SELECT *
  INTO v_row
  FROM public.nomina_liquidacion_trabajador
  WHERE id_liquidacion_trabajador = p_id_liquidacion_trabajador
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Liquidación de trabajador no encontrada';
  END IF;

  v_estado_previo := COALESCE(
    v_row.estado_revision,
    NULLIF(v_row.metadata ->> 'estadoRevision', ''),
    'pendiente_autorizar'
  );

  IF p_accion IS NOT NULL THEN
    IF p_accion = 'autorizar'
      AND NOT (v_estado_previo = 'pendiente_autorizar' AND p_estado_revision = 'autorizada') THEN
      RAISE EXCEPTION 'Transición no válida para autorizar: % -> %', v_estado_previo, p_estado_revision;
    ELSIF p_accion = 'registrar_pago'
      AND NOT (v_estado_previo = 'autorizada' AND p_estado_revision = 'pago_registrado') THEN
      RAISE EXCEPTION 'Transición no válida para registrar pago: % -> %', v_estado_previo, p_estado_revision;
    ELSIF p_accion = 'enviar_documento'
      AND NOT (v_estado_previo = 'pago_registrado' AND p_estado_revision = 'documento_enviado') THEN
      RAISE EXCEPTION 'Transición no válida para marcar entregado: % -> %', v_estado_previo, p_estado_revision;
    ELSIF p_accion = 'solicitar_rectificacion'
      AND NOT (
        p_estado_revision = 'rectificacion_solicitada'
        AND v_estado_previo IN ('autorizada', 'pago_registrado', 'documento_enviado')
      ) THEN
      RAISE EXCEPTION 'Transición no válida para solicitar rectificación: % -> %', v_estado_previo, p_estado_revision;
    END IF;

    v_usuario_id := public.current_user_id();
    v_usuario_label := public.erp_usuario_sesion_label();

    v_actor := JSONB_BUILD_OBJECT(
      'usuarioId', v_usuario_id,
      'usuarioNombre', v_usuario_label,
      'registradoEn', v_registrado_en
    );

    IF p_accion = 'registrar_pago' THEN
      v_evento_metadata := JSONB_BUILD_OBJECT(
        'formaPago', p_forma_pago,
        'fechaPago', p_fecha_pago
      );
    END IF;

    INSERT INTO public.nomina_liquidacion_revision_evento (
      id_liquidacion_trabajador,
      id_liquidacion_periodo,
      accion,
      estado_previo,
      estado_nuevo,
      usuario_id,
      usuario_label,
      registrado_en,
      metadata
    )
    VALUES (
      v_row.id_liquidacion_trabajador,
      v_row.id_liquidacion_periodo,
      p_accion,
      v_estado_previo,
      p_estado_revision,
      v_usuario_id,
      v_usuario_label,
      v_registrado_en,
      v_evento_metadata
    );

    IF p_accion = 'autorizar' THEN
      v_metadata_patch := v_metadata_patch || JSONB_BUILD_OBJECT(
        'autorizacion', v_actor,
        'autorizadoPor', v_usuario_label
      );
    ELSIF p_accion = 'registrar_pago' THEN
      v_metadata_patch := v_metadata_patch || JSONB_BUILD_OBJECT(
        'pago', v_actor || v_evento_metadata
      );
    ELSIF p_accion = 'enviar_documento' THEN
      v_metadata_patch := v_metadata_patch || JSONB_BUILD_OBJECT('documentoEntrega', v_actor);
    ELSIF p_accion = 'solicitar_rectificacion' THEN
      v_metadata_patch := v_metadata_patch || JSONB_BUILD_OBJECT('rectificacionSolicitada', v_actor);
    END IF;
  END IF;

  UPDATE public.nomina_liquidacion_trabajador
  SET
    estado_revision = p_estado_revision,
    forma_pago = CASE WHEN p_accion = 'registrar_pago' THEN p_forma_pago ELSE forma_pago END,
    fecha_pago = CASE WHEN p_accion = 'registrar_pago' THEN p_fecha_pago ELSE fecha_pago END,
    metadata = COALESCE(metadata, '{}'::JSONB)
      || JSONB_BUILD_OBJECT('estadoRevision', p_estado_revision)
      || v_metadata_patch,
    updated_at = NOW()
  WHERE id_liquidacion_trabajador = p_id_liquidacion_trabajador
  RETURNING * INTO v_row;

  -- RLS de escritura (SEC-08) filtra el UPDATE sin error: sin esta guarda quedaría
  -- un evento de auditoría para un cambio que no ocurrió.
  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'insufficient_privilege',
      MESSAGE = 'Su perfil no permite modificar liquidaciones.';
  END IF;

  RETURN v_row;
END;
$$;

COMMENT ON FUNCTION public.actualizar_estado_revision_liquidacion_trabajador(BIGINT, TEXT, TEXT, TEXT, DATE) IS
  'LIQ-AUDIT-01 + LIQ-PAGO-01: estado de revisión RRHH con actor en servidor, evento append-only y forma/fecha de pago.';

REVOKE ALL ON FUNCTION public.actualizar_estado_revision_liquidacion_trabajador(BIGINT, TEXT, TEXT, TEXT, DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.actualizar_estado_revision_liquidacion_trabajador(BIGINT, TEXT, TEXT, TEXT, DATE) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3. RPC por lote
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.actualizar_estado_revision_liquidaciones_lote(
  p_ids BIGINT[],
  p_estado_revision TEXT,
  p_accion TEXT,
  p_forma_pago TEXT DEFAULT NULL,
  p_fecha_pago DATE DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_id BIGINT;
  v_aceptadas BIGINT[] := '{}';
  v_rechazadas JSONB := '[]'::JSONB;
  v_motivo TEXT;
BEGIN
  IF p_accion IS NULL THEN
    RAISE EXCEPTION 'Indique la acción a aplicar.';
  END IF;

  IF COALESCE(CARDINALITY(p_ids), 0) = 0 THEN
    RAISE EXCEPTION 'Seleccione al menos una liquidación.';
  END IF;

  IF CARDINALITY(p_ids) > 500 THEN
    RAISE EXCEPTION 'Se pueden procesar hasta 500 liquidaciones por vez.';
  END IF;

  FOREACH v_id IN ARRAY (SELECT ARRAY_AGG(DISTINCT x) FROM UNNEST(p_ids) AS x)
  LOOP
    BEGIN
      PERFORM public.actualizar_estado_revision_liquidacion_trabajador(
        v_id,
        p_estado_revision,
        p_accion,
        p_forma_pago,
        p_fecha_pago
      );
      v_aceptadas := v_aceptadas || v_id;
    EXCEPTION
      WHEN INSUFFICIENT_PRIVILEGE THEN
        v_rechazadas := v_rechazadas || JSONB_BUILD_OBJECT(
          'id', v_id,
          'motivo', 'Su perfil no permite modificar liquidaciones.'
        );
      WHEN RAISE_EXCEPTION THEN
        GET STACKED DIAGNOSTICS v_motivo = MESSAGE_TEXT;
        v_rechazadas := v_rechazadas || JSONB_BUILD_OBJECT('id', v_id, 'motivo', v_motivo);
      WHEN OTHERS THEN
        v_rechazadas := v_rechazadas || JSONB_BUILD_OBJECT(
          'id', v_id,
          'motivo', 'No se pudo actualizar esta liquidación.'
        );
    END;
  END LOOP;

  RETURN JSONB_BUILD_OBJECT(
    'aceptadas', TO_JSONB(v_aceptadas),
    'rechazadas', v_rechazadas
  );
END;
$$;

COMMENT ON FUNCTION public.actualizar_estado_revision_liquidaciones_lote(BIGINT[], TEXT, TEXT, TEXT, DATE) IS
  'LIQ-PAGO-01: aplica una acción de revisión a varias liquidaciones; cada fila se valida y audita por separado.';

REVOKE ALL ON FUNCTION public.actualizar_estado_revision_liquidaciones_lote(BIGINT[], TEXT, TEXT, TEXT, DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.actualizar_estado_revision_liquidaciones_lote(BIGINT[], TEXT, TEXT, TEXT, DATE) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
