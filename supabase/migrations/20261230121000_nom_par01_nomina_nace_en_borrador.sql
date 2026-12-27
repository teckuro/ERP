-- =============================================================================
-- NOM-PAR-01 — Una nómina nueva nace en «Borrador»
-- Fecha: 2026-12-26
--
-- Falla que corrige: confirmar_creacion_nomina y confirmar_rectificacion_nomina pasaban la
-- nómina recién creada a dotacion_generada. Ese estado significa que los parámetros ya se
-- confirmaron, así que la app los mostraba «Confirmados» sin que nadie lo hiciera.
--
-- Ahora queda en borrador, con su dotación cargada, y pasa a dotacion_generada cuando alguien
-- confirma los parámetros. Son las funciones de 20261212120000 y 20261226140000 (LIQ-01) sin esa
-- transición; el primer paso es siempre Parámetros, también si la nómina ya existía.
--
-- No modifica datos y se puede repetir. Las nóminas ya creadas conservan su estado.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '10s';

CREATE OR REPLACE FUNCTION public.confirmar_creacion_nomina(
    p_periodo TEXT,
    p_tipo TEXT,
    p_fingerprint TEXT,
    p_codigo_ciclo TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
    v_id_empresa INTEGER;
    v_preview JSONB;
    v_fingerprint_vigente TEXT;
    v_puede_crear BOOLEAN;
    v_total_conflictos INTEGER;
    v_total_incluidos INTEGER;
    v_existente public.nomina_periodo%ROWTYPE;
    v_nueva public.nomina_periodo%ROWTYPE;
    v_codigo_ciclo TEXT;
    v_ids_incluidos INTEGER[] := '{}';
    v_ids_pagina INTEGER[];
    v_pagina INTEGER := 1;
BEGIN
    IF p_periodo IS NULL OR p_periodo !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' THEN
        RAISE EXCEPTION 'confirmar_creacion_nomina: período inválido (esperado YYYY-MM): %', p_periodo
            USING ERRCODE = '22023';
    END IF;

    IF p_tipo IS NULL OR p_tipo NOT IN ('mensual', 'quincenal', 'semanal', 'extraordinaria') THEN
        RAISE EXCEPTION 'confirmar_creacion_nomina: tipo no soportado: %', p_tipo
            USING ERRCODE = '22023';
    END IF;

    IF p_fingerprint IS NULL OR BTRIM(p_fingerprint) = '' THEN
        RAISE EXCEPTION 'confirmar_creacion_nomina: fingerprint requerido'
            USING ERRCODE = '22023';
    END IF;

    v_id_empresa := public.current_user_empresa_id();
    IF v_id_empresa IS NULL THEN
        RAISE EXCEPTION 'confirmar_creacion_nomina: sin empresa activa en la sesión'
            USING ERRCODE = '42501';
    END IF;

    v_preview := public.previsualizar_creacion_nomina(p_periodo, p_tipo, p_codigo_ciclo);
    v_codigo_ciclo := v_preview ->> 'codigoCiclo';

    IF p_tipo = 'mensual' THEN
        SELECT * INTO v_existente
        FROM public.nomina_periodo
        WHERE id_empresa = v_id_empresa
          AND periodo = p_periodo
          AND naturaleza = 'liquidacion_legal'
          AND estado <> 'anulada'
        LIMIT 1;
    ELSE
        SELECT * INTO v_existente
        FROM public.nomina_periodo
        WHERE id_empresa = v_id_empresa
          AND codigo_ciclo = v_codigo_ciclo
          AND estado <> 'anulada'
        LIMIT 1;
    END IF;

    IF FOUND THEN
        RETURN JSONB_BUILD_OBJECT(
            'idNominaPeriodo', v_existente.id,
            'estado', v_existente.estado,
            'versionEstado', v_existente.version_estado,
            'codigoCiclo', v_existente.codigo_ciclo,
            'fechaInicio', v_existente.fecha_inicio,
            'fechaFin', v_existente.fecha_fin,
            'tipo', v_existente.tipo,
            'naturaleza', v_existente.naturaleza,
            'siguientePaso', 'parameters',
            'reutilizada', TRUE
        );
    END IF;

    v_fingerprint_vigente := v_preview ->> 'fingerprint';
    v_puede_crear := (v_preview ->> 'puedeCrear')::BOOLEAN;
    v_total_conflictos := COALESCE((v_preview -> 'totales' ->> 'conflictos')::INTEGER, 0);
    v_total_incluidos := COALESCE((v_preview -> 'totales' ->> 'incluidos')::INTEGER, 0);

    IF v_fingerprint_vigente IS NULL OR v_fingerprint_vigente <> p_fingerprint THEN
        RAISE EXCEPTION 'confirmar_creacion_nomina: el universo cambió desde la vista previa, recarga e intenta otra vez'
            USING ERRCODE = '40001';
    END IF;

    IF v_total_conflictos > 0 THEN
        RAISE EXCEPTION 'confirmar_creacion_nomina: hay conflictos pendientes que impiden crear la nómina'
            USING ERRCODE = '23514';
    END IF;

    IF NOT v_puede_crear THEN
        RAISE EXCEPTION 'confirmar_creacion_nomina: la previsualización no permite crear la nómina'
            USING ERRCODE = '23514';
    END IF;

    IF p_tipo = 'mensual' THEN
        INSERT INTO public.nomina_periodo (
            id_empresa,
            empresa_nombre,
            periodo,
            tipo
        )
        VALUES (
            v_id_empresa,
            v_preview ->> 'empresaNombre',
            p_periodo,
            p_tipo
        )
        RETURNING * INTO v_nueva;
    ELSE
        INSERT INTO public.nomina_periodo (
            id_empresa,
            empresa_nombre,
            periodo,
            tipo,
            naturaleza,
            codigo_ciclo,
            fecha_inicio,
            fecha_fin,
            plantilla_ciclo_id
        )
        VALUES (
            v_id_empresa,
            v_preview ->> 'empresaNombre',
            p_periodo,
            p_tipo,
            v_preview ->> 'naturaleza',
            v_preview ->> 'codigoCiclo',
            (v_preview ->> 'fechaInicio')::DATE,
            (v_preview ->> 'fechaFin')::DATE,
            NULLIF(v_preview ->> 'plantillaCicloId', '')::UUID
        )
        RETURNING * INTO v_nueva;
    END IF;

    IF v_total_incluidos > 0 THEN
        -- Dotación inicial: los mismos incluidos que mostró la vista previa (máx. 200 por página).
        LOOP
            SELECT COALESCE(ARRAY_AGG(t.id_persona), '{}')
            INTO v_ids_pagina
            FROM public.listar_preview_creacion_trabajadores(
                p_periodo => p_periodo,
                p_tipo => p_tipo,
                p_clasificacion => 'incluidos',
                p_page => v_pagina,
                p_page_size => 200,
                p_busqueda => NULL,
                p_codigo_ciclo => p_codigo_ciclo
            ) AS t;

            EXIT WHEN COALESCE(ARRAY_LENGTH(v_ids_pagina, 1), 0) = 0;
            v_ids_incluidos := v_ids_incluidos || v_ids_pagina;
            EXIT WHEN ARRAY_LENGTH(v_ids_pagina, 1) < 200;
            v_pagina := v_pagina + 1;
        END LOOP;

        SELECT COALESCE(ARRAY_AGG(DISTINCT id ORDER BY id), '{}')
        INTO v_ids_incluidos
        FROM UNNEST(v_ids_incluidos) AS id;

        IF COALESCE(ARRAY_LENGTH(v_ids_incluidos, 1), 0) <> v_total_incluidos THEN
            RAISE EXCEPTION 'confirmar_creacion_nomina: el universo cambió desde la vista previa, recarga e intenta otra vez'
                USING ERRCODE = '40001';
        END IF;

        INSERT INTO public.segmento_nomina (
            id_nomina_periodo,
            id_empresa,
            nombre,
            tipo,
            estado,
            trabajador_ids,
            total_trabajadores,
            ordinal
        )
        VALUES (
            v_nueva.id,
            v_id_empresa,
            'Dotación general',
            'planta',
            'lista',
            v_ids_incluidos,
            v_total_incluidos,
            1
        );

        UPDATE public.nomina_periodo
        SET total_trabajadores = v_total_incluidos,
            total_segmentos = 1,
            updated_at = NOW()
        WHERE id = v_nueva.id;
    END IF;

    SELECT * INTO v_nueva
    FROM public.nomina_periodo
    WHERE id = v_nueva.id;

    RETURN JSONB_BUILD_OBJECT(
        'idNominaPeriodo', v_nueva.id,
        'estado', v_nueva.estado,
        'versionEstado', v_nueva.version_estado,
        'codigoCiclo', v_nueva.codigo_ciclo,
        'fechaInicio', v_nueva.fecha_inicio,
        'fechaFin', v_nueva.fecha_fin,
        'tipo', v_nueva.tipo,
        'naturaleza', v_nueva.naturaleza,
        'totalTrabajadores', v_nueva.total_trabajadores,
        'siguientePaso', 'parameters',
        'reutilizada', FALSE
    );
END;
$$;

COMMENT ON FUNCTION public.confirmar_creacion_nomina(TEXT, TEXT, TEXT, TEXT) IS
    'Crea la nómina en borrador, con ciclos explícitos y el segmento «Dotación general» (F05/F10/F11, NOM-PAR-01).';

REVOKE ALL ON FUNCTION public.confirmar_creacion_nomina(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.confirmar_creacion_nomina(TEXT, TEXT, TEXT, TEXT) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.confirmar_rectificacion_nomina(
    p_nomina_origen_id UUID,
    p_fingerprint TEXT,
    p_motivo TEXT,
    p_trabajador_ids INTEGER[] DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
    v_preview JSONB;
    v_origen_id UUID;
    v_origen public.nomina_periodo%ROWTYPE;
    v_nueva public.nomina_periodo%ROWTYPE;
    v_ids INTEGER[];
    v_codigo_ciclo TEXT;
BEGIN
    IF NOT public.erp_nomina_feature_habilitado('nomina.rectificacion.enabled') THEN
        RAISE EXCEPTION 'confirmar_rectificacion_nomina: la rectificación no está habilitada' USING ERRCODE = '42501';
    END IF;

    IF NOT public.erp_nomina_permiso_efectivo('nomina.rectificacion') THEN
        RAISE EXCEPTION 'confirmar_rectificacion_nomina: no tienes permiso' USING ERRCODE = '42501';
    END IF;

    IF p_motivo IS NULL OR BTRIM(p_motivo) = '' THEN
        RAISE EXCEPTION 'confirmar_rectificacion_nomina: el motivo es obligatorio' USING ERRCODE = '23514';
    END IF;

    v_preview := public.previsualizar_rectificacion_nomina(p_nomina_origen_id, p_trabajador_ids, p_motivo);

    IF (v_preview ->> 'fingerprint') IS DISTINCT FROM p_fingerprint THEN
        RAISE EXCEPTION 'confirmar_rectificacion_nomina: la vista previa cambió, recarga e intenta otra vez' USING ERRCODE = '40001';
    END IF;

    IF COALESCE((v_preview ->> 'puedeCrear')::BOOLEAN, FALSE) IS NOT TRUE THEN
        RAISE EXCEPTION 'confirmar_rectificacion_nomina: hay conflictos que impiden crear la rectificación' USING ERRCODE = '23514';
    END IF;

    v_origen_id := (v_preview ->> 'nominaOrigenId')::UUID;

    SELECT * INTO v_origen FROM public.nomina_periodo WHERE id = v_origen_id FOR UPDATE;

    -- Pudo reabrirse mientras se esperaba la fila.
    IF v_origen.estado <> 'cerrada' THEN
        RAISE EXCEPTION 'confirmar_rectificacion_nomina: la nómina origen debe estar cerrada (actual: %)', v_origen.estado USING ERRCODE = '23514';
    END IF;

    SELECT COALESCE(ARRAY_AGG((elem)::INTEGER ORDER BY (elem)::INTEGER), '{}')
    INTO v_ids FROM JSONB_ARRAY_ELEMENTS_TEXT(v_preview -> 'trabajadorIdsSeleccionados') AS elem;

    v_codigo_ciclo := v_origen.codigo_ciclo || '-RECT-' || SUBSTR(REPLACE(GEN_RANDOM_UUID()::TEXT, '-', ''), 1, 8);

    INSERT INTO public.nomina_periodo (
        id_empresa, empresa_nombre, periodo, tipo, naturaleza, nomina_origen_id,
        codigo_ciclo, fecha_inicio, fecha_fin, plantilla_ciclo_id,
        total_trabajadores, total_segmentos
    )
    VALUES (
        v_origen.id_empresa, v_origen.empresa_nombre, v_origen.periodo, v_origen.tipo,
        'rectificacion', v_origen_id, v_codigo_ciclo, v_origen.fecha_inicio, v_origen.fecha_fin,
        v_origen.plantilla_ciclo_id,
        ARRAY_LENGTH(v_ids, 1), 1
    )
    RETURNING * INTO v_nueva;

    INSERT INTO public.segmento_nomina (
        id_nomina_periodo, id_empresa, nombre, tipo, estado, trabajador_ids, total_trabajadores, ordinal
    )
    VALUES (
        v_nueva.id, v_origen.id_empresa, 'Rectificación — subset', 'planta', 'lista',
        v_ids, ARRAY_LENGTH(v_ids, 1), 1
    );

    PERFORM public.registrar_evento_auditoria_nomina(
        v_nueva.id, 'creada', BTRIM(p_motivo), NULL, v_nueva.estado, NULL, NULL,
        JSONB_BUILD_OBJECT(
            'naturaleza', 'rectificacion',
            'nominaOrigenId', v_origen_id,
            'versionCalculoOrigen', v_origen.version_calculo,
            'trabajadores', TO_JSONB(v_ids)
        )
    );

    SELECT * INTO v_nueva FROM public.nomina_periodo WHERE id = v_nueva.id;

    RETURN JSONB_BUILD_OBJECT(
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
        'siguientePaso', 'parameters',
        'motivo', BTRIM(p_motivo)
    );
END;
$$;

COMMENT ON FUNCTION public.confirmar_rectificacion_nomina(UUID, TEXT, TEXT, INTEGER[]) IS
    'Crea la rectificación de una nómina cerrada en borrador, con los trabajadores elegidos (F17, LIQ-01, NOM-PAR-01).';

REVOKE ALL ON FUNCTION public.confirmar_rectificacion_nomina(UUID, TEXT, TEXT, INTEGER[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirmar_rectificacion_nomina(UUID, TEXT, TEXT, INTEGER[])
    TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';

COMMIT;
