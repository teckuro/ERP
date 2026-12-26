-- =============================================================================
-- LIQ-01 — Liquidaciones de rectificación y anulación al reabrir
-- Fecha: 2026-12-26
--
-- Fallas que corrige:
--   - generar_liquidaciones_nomina inserta los tipos 'rectificacion', 'extraordinaria',
--     'quincenal' y 'semanal', y el CHECK no los admitía.
--   - invalidar_liquidaciones_por_reapertura no anulaba nada: la tabla no tiene política
--     UPDATE y el CHECK de estado solo admitía 'generada'.
--   - confirmar_rectificacion_nomina no podía registrar su auditoría y no creaba nada.
--   - Una liquidación anulada se podía autorizar o pagar.
--
-- Una nómina no se reabre si tiene rectificaciones sin anular (su diferencia se calculó
-- contra la versión que se perdería, y Pagos la cobraría de nuevo) ni si un finiquito
-- aprobado o firmado incluye una de sus liquidaciones.
--
-- La función pasa a SECURITY DEFINER para no abrir UPDATE a authenticated. El bloqueo de
-- PAG-01 (trg_pago_proteger) sigue aplicando: los disparadores corren igual.
--
-- No modifica datos. Depende de FIN-01. Se puede aplicar antes o después de PAG-01 y CER-01,
-- y repetir.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '10s';
SET LOCAL search_path = public;
SELECT pg_advisory_xact_lock(hashtext('LIQ-01'));

DO $$
BEGIN
    IF TO_REGCLASS('public.finiquito_contrato') IS NULL THEN
        RAISE EXCEPTION 'LIQ-01 necesita FIN-01: aplique primero 20261226120000_fin01_finiquitos.sql.';
    END IF;
END;
$$;

-- -----------------------------------------------------------------------------
-- 1. CHECK de tipo y estado
--    Se quitan por definición (todo CHECK que solo mire esa columna), no por nombre.
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    c_tipos CONSTANT TEXT[] := ARRAY[
        'mensual', 'complementaria', 'reproceso', 'retroactiva', 'finiquito', 'especial',
        'rectificacion', 'extraordinaria', 'quincenal', 'semanal'];
    c_estados CONSTANT TEXT[] := ARRAY['generada', 'anulada'];
    v_columna TEXT;
    v_valores TEXT[];
    v_nombre TEXT;
    v_sobran TEXT;
BEGIN
    LOCK TABLE public.nomina_liquidacion_periodo IN ACCESS EXCLUSIVE MODE;

    FOR v_columna, v_valores IN
        SELECT 'tipo_liquidacion', c_tipos
        UNION ALL
        SELECT 'estado', c_estados
    LOOP
        EXECUTE FORMAT(
            'SELECT STRING_AGG(DISTINCT COALESCE(%1$I, ''(vacío)''), '', '') '
            'FROM public.nomina_liquidacion_periodo WHERE %1$I IS NULL OR NOT %1$I = ANY ($1)',
            v_columna)
          INTO v_sobran USING v_valores;
        IF v_sobran IS NOT NULL THEN
            RAISE EXCEPTION 'LIQ-01: nomina_liquidacion_periodo tiene filas con % no admitido: %. Corríjalas antes de aplicar la migración.',
                v_columna, v_sobran;
        END IF;

        FOR v_nombre IN
            SELECT k.conname
              FROM pg_constraint k
              JOIN pg_attribute a ON a.attrelid = k.conrelid AND k.conkey = ARRAY[a.attnum]
             WHERE k.conrelid = 'public.nomina_liquidacion_periodo'::REGCLASS
               AND k.contype = 'c' AND a.attname = v_columna
        LOOP
            EXECUTE FORMAT('ALTER TABLE public.nomina_liquidacion_periodo DROP CONSTRAINT %I',
                           v_nombre);
        END LOOP;

        EXECUTE FORMAT(
            'ALTER TABLE public.nomina_liquidacion_periodo ADD CONSTRAINT %I CHECK (%I = ANY (%L::TEXT[]))',
            'nomina_liquidacion_periodo_'
                || CASE v_columna WHEN 'estado' THEN 'estado' ELSE 'tipo' END || '_chk',
            v_columna, v_valores);
    END LOOP;
END;
$$;

-- -----------------------------------------------------------------------------
-- 2. Reapertura: anula las liquidaciones vigentes de la nómina
--    Misma firma y mismo retorno (cantidad de versiones anuladas).
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.invalidar_liquidaciones_por_reapertura(
    p_id_nomina_periodo UUID,
    p_motivo TEXT DEFAULT NULL
)
RETURNS INTEGER
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_empresa INTEGER := public.current_user_empresa_id();
    v_estado TEXT;
    v_motivo TEXT := NULLIF(BTRIM(p_motivo), '');
    v_cantidad INTEGER;
BEGIN
    IF public.erp_nomina_permiso_efectivo('nomina.reabrir') IS NOT TRUE OR v_empresa IS NULL THEN
        RAISE EXCEPTION 'No tiene permiso para reabrir nóminas.' USING ERRCODE = '42501';
    END IF;

    -- Corre como dueña de la tabla: la empresa se exige aquí, no con RLS.
    SELECT np.estado INTO v_estado
      FROM public.nomina_periodo np
     WHERE np.id = p_id_nomina_periodo AND np.id_empresa = v_empresa
       FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Nómina no encontrada';
    END IF;
    IF v_estado <> 'reabierta' THEN
        RAISE EXCEPTION 'Solo se anulan liquidaciones de una nómina reabierta.';
    END IF;

    UPDATE public.nomina_liquidacion_periodo l
       SET activo = FALSE,
           estado = 'anulada',
           metadata = l.metadata || JSONB_BUILD_OBJECT(
               'invalidada_por_reapertura', TRUE,
               'invalidada_at', NOW(),
               'invalidada_por', auth.uid(),
               'motivo_reapertura', COALESCE(v_motivo, 'Reapertura de nómina')),
           updated_at = NOW()
     WHERE l.id_nomina_periodo = p_id_nomina_periodo
       AND l.activo;
    GET DIAGNOSTICS v_cantidad = ROW_COUNT;
    RETURN v_cantidad;
END;
$$;

COMMENT ON FUNCTION public.invalidar_liquidaciones_por_reapertura(UUID, TEXT) IS
    'LIQ-01: anula las liquidaciones vigentes de una nómina reabierta de la empresa del JWT.';

REVOKE ALL ON FUNCTION public.invalidar_liquidaciones_por_reapertura(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.invalidar_liquidaciones_por_reapertura(UUID, TEXT)
    TO authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 3. Crear la rectificación
--    Es la función de F17 con dos arreglos:
--    - La auditoría escribía columnas que no existen y sin permiso de INSERT (SEC-10):
--      fallaba siempre.
--    - Los totales van en el INSERT: el UPDATE posterior lo rechaza CALC-SRV-03.
-- -----------------------------------------------------------------------------
create or replace function public.confirmar_rectificacion_nomina(
  p_nomina_origen_id uuid,
  p_fingerprint text,
  p_motivo text,
  p_trabajador_ids integer[] default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_preview jsonb;
  v_origen_id uuid;
  v_origen public.nomina_periodo%rowtype;
  v_nueva public.nomina_periodo%rowtype;
  v_ids integer[];
  v_estado_destino text := 'dotacion_generada';
  v_siguiente_paso text := 'parameters';
  v_codigo_ciclo text;
begin
  if not public.erp_nomina_feature_habilitado('nomina.rectificacion.enabled') then
    raise exception 'confirmar_rectificacion_nomina: la rectificación no está habilitada' using errcode = '42501';
  end if;

  if not public.erp_nomina_permiso_efectivo('nomina.rectificacion') then
    raise exception 'confirmar_rectificacion_nomina: no tienes permiso' using errcode = '42501';
  end if;

  if p_motivo is null or btrim(p_motivo) = '' then
    raise exception 'confirmar_rectificacion_nomina: el motivo es obligatorio' using errcode = '23514';
  end if;

  v_preview := public.previsualizar_rectificacion_nomina(p_nomina_origen_id, p_trabajador_ids, p_motivo);

  if (v_preview ->> 'fingerprint') is distinct from p_fingerprint then
    raise exception 'confirmar_rectificacion_nomina: la vista previa cambió, recarga e intenta otra vez' using errcode = '40001';
  end if;

  if coalesce((v_preview ->> 'puedeCrear')::boolean, false) is not true then
    raise exception 'confirmar_rectificacion_nomina: hay conflictos que impiden crear la rectificación' using errcode = '23514';
  end if;

  v_origen_id := (v_preview ->> 'nominaOrigenId')::uuid;

  select * into v_origen from public.nomina_periodo where id = v_origen_id for update;

  -- Pudo reabrirse mientras se esperaba la fila.
  if v_origen.estado <> 'cerrada' then
    raise exception 'confirmar_rectificacion_nomina: la nómina origen debe estar cerrada (actual: %)', v_origen.estado using errcode = '23514';
  end if;

  select coalesce(array_agg((elem)::integer order by (elem)::integer), '{}')
  into v_ids from jsonb_array_elements_text(v_preview -> 'trabajadorIdsSeleccionados') as elem;

  v_codigo_ciclo := v_origen.codigo_ciclo || '-RECT-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);

  insert into public.nomina_periodo (
    id_empresa, empresa_nombre, periodo, tipo, naturaleza, nomina_origen_id,
    codigo_ciclo, fecha_inicio, fecha_fin, plantilla_ciclo_id,
    total_trabajadores, total_segmentos
  )
  values (
    v_origen.id_empresa, v_origen.empresa_nombre, v_origen.periodo, v_origen.tipo,
    'rectificacion', v_origen_id, v_codigo_ciclo, v_origen.fecha_inicio, v_origen.fecha_fin,
    v_origen.plantilla_ciclo_id,
    array_length(v_ids, 1), 1
  )
  returning * into v_nueva;

  insert into public.segmento_nomina (
    id_nomina_periodo, id_empresa, nombre, tipo, estado, trabajador_ids, total_trabajadores, ordinal
  )
  values (
    v_nueva.id, v_origen.id_empresa, 'Rectificación — subset', 'planta', 'lista',
    v_ids, array_length(v_ids, 1), 1
  );

  perform public.transicionar_nomina_periodo(
    v_nueva.id, 'borrador', v_estado_destino, btrim(p_motivo), null,
    array_length(v_ids, 1), null, null, null, v_nueva.version_estado
  );

  perform public.registrar_evento_auditoria_nomina(
    v_nueva.id, 'creada', btrim(p_motivo), null, v_estado_destino, null, null,
    jsonb_build_object(
      'naturaleza', 'rectificacion',
      'nominaOrigenId', v_origen_id,
      'versionCalculoOrigen', v_origen.version_calculo,
      'trabajadores', to_jsonb(v_ids)
    )
  );

  select * into v_nueva from public.nomina_periodo where id = v_nueva.id;

  return jsonb_build_object(
    'idNominaPeriodo', v_nueva.id,
    'nominaOrigenId', v_origen_id,
    'estado', v_nueva.estado,
    'versionEstado', v_nueva.version_estado,
    'codigoCiclo', v_nueva.codigo_ciclo,
    'fechaInicio', v_nueva.fecha_inicio,
    'fechaFin', v_nueva.fecha_fin,
    'tipo', v_nueva.tipo,
    'naturaleza', v_nueva.naturaleza,
    'totalTrabajadores', v_nueva.total_trabajadores,
    'siguientePaso', v_siguiente_paso,
    'motivo', btrim(p_motivo)
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- 4. Qué impide reabrir, y liquidaciones anuladas sin más cambios
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.nomina_reapertura_proteger()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF NEW.estado IS NOT DISTINCT FROM OLD.estado
       OR NEW.estado NOT IN ('reabierta', 'en_revision', 'anulada') THEN
        RETURN NEW;
    END IF;

    IF EXISTS (
        SELECT 1 FROM public.nomina_periodo r
         WHERE r.nomina_origen_id = OLD.id AND r.naturaleza = 'rectificacion'
           AND r.estado <> 'anulada') THEN
        RAISE EXCEPTION 'Esta nómina tiene rectificaciones. Corríjala con una nueva rectificación.'
            USING HINT = 'NOMINA_CON_RECTIFICACION';
    END IF;

    IF EXISTS (
        SELECT 1 FROM public.finiquito_contrato f
          JOIN public.nomina_liquidacion_trabajador t
            ON t.id_liquidacion_trabajador = f.id_liquidacion_trabajador
          JOIN public.nomina_liquidacion_periodo l
            ON l.id_liquidacion_periodo = t.id_liquidacion_periodo
         WHERE l.id_nomina_periodo = OLD.id AND f.estado IN ('aprobado', 'firmado')) THEN
        RAISE EXCEPTION 'Un finiquito sin pagar incluye una liquidación de esta nómina. Páguelo o anúlelo, o corrija la nómina con una rectificación.'
            USING HINT = 'NOMINA_CON_FINIQUITO';
    END IF;
    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.liquidacion_anulada_proteger()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF ROW(NEW.estado_revision, NEW.fecha_pago, NEW.forma_pago)
       IS DISTINCT FROM ROW(OLD.estado_revision, OLD.fecha_pago, OLD.forma_pago)
       AND EXISTS (
        SELECT 1 FROM public.nomina_liquidacion_periodo l
         WHERE l.id_liquidacion_periodo = OLD.id_liquidacion_periodo AND l.estado = 'anulada') THEN
        RAISE EXCEPTION 'Esta liquidación está anulada. Use la versión vigente.'
            USING HINT = 'LIQUIDACION_ANULADA';
    END IF;
    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.nomina_reapertura_proteger(), public.liquidacion_anulada_proteger()
    FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_reapertura_proteger ON public.nomina_periodo;
CREATE TRIGGER trg_reapertura_proteger
    BEFORE UPDATE OF estado ON public.nomina_periodo
    FOR EACH ROW EXECUTE FUNCTION public.nomina_reapertura_proteger();

DROP TRIGGER IF EXISTS trg_liquidacion_anulada_proteger ON public.nomina_liquidacion_trabajador;
CREATE TRIGGER trg_liquidacion_anulada_proteger
    BEFORE UPDATE OF estado_revision, fecha_pago, forma_pago ON public.nomina_liquidacion_trabajador
    FOR EACH ROW EXECUTE FUNCTION public.liquidacion_anulada_proteger();

NOTIFY pgrst, 'reload schema';

COMMIT;
