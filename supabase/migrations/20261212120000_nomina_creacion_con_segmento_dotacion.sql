-- Dotación vacía en nóminas nuevas.
--
-- F05 (20260615140000) creaba, junto con la nómina, el segmento «Dotación general» con los
-- trabajadores incluidos en la vista previa. F10/F11 (20260702210000) reescribió
-- confirmar_creacion_nomina para los ciclos y la vista previa paginada, y en ese cambio se
-- perdió el INSERT del segmento: la nómina queda con total_trabajadores > 0 pero sin filas en
-- segmento_nomina, y el paso Dotación (listar_dotacion_nomina) la muestra vacía. Así quedó
-- Julio 2026 en staging (13 trabajadores, 0 segmentos).
--
-- Esta versión vuelve a crear el segmento. Como la vista previa ya no trae los ids
-- (detallePaginado), se leen de listar_preview_creacion_trabajadores, la misma fuente que la
-- grilla de la vista previa, en páginas de 200. El fingerprint ya garantiza que el universo no
-- cambió entre la vista previa y la confirmación.
--
-- Las nóminas ya creadas sin segmento no se reparan aquí: la migración no tiene la sesión del
-- usuario (empresa del JWT). En staging se elimina y se vuelve a crear la de Julio 2026.

SET search_path = public;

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
    v_estado_destino TEXT;
    v_siguiente_paso TEXT;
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
        v_estado_destino := v_existente.estado;
        v_siguiente_paso := CASE
            WHEN v_existente.estado = 'borrador' THEN 'dotacion'
            ELSE 'parameters'
        END;

        RETURN JSONB_BUILD_OBJECT(
            'idNominaPeriodo', v_existente.id,
            'estado', v_existente.estado,
            'versionEstado', v_existente.version_estado,
            'codigoCiclo', v_existente.codigo_ciclo,
            'fechaInicio', v_existente.fecha_inicio,
            'fechaFin', v_existente.fecha_fin,
            'tipo', v_existente.tipo,
            'naturaleza', v_existente.naturaleza,
            'siguientePaso', v_siguiente_paso,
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

        PERFORM public.transicionar_nomina_periodo(
            p_nomina_id => v_nueva.id,
            p_estado_esperado => 'borrador',
            p_estado_destino => 'dotacion_generada',
            p_motivo => NULL,
            p_id_calculo_periodo => NULL,
            p_total_trabajadores => v_total_incluidos,
            p_total_haberes => NULL,
            p_total_descuentos => NULL,
            p_total_liquido => NULL,
            p_version_estado_esperada => v_nueva.version_estado
        );
        v_estado_destino := 'dotacion_generada';
        v_siguiente_paso := 'parameters';
    ELSE
        v_estado_destino := 'borrador';
        v_siguiente_paso := 'dotacion';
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
        'siguientePaso', v_siguiente_paso,
        'reutilizada', FALSE
    );
END;
$$;

COMMENT ON FUNCTION public.confirmar_creacion_nomina(TEXT, TEXT, TEXT, TEXT) IS
    'Crea nómina transaccional F05/F10/F11 con feature gates, ciclos explícitos y el segmento «Dotación general».';

REVOKE ALL ON FUNCTION public.confirmar_creacion_nomina(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.confirmar_creacion_nomina(TEXT, TEXT, TEXT, TEXT) TO authenticated, service_role;
