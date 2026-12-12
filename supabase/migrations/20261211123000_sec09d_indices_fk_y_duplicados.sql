-- SEC-09d (AUDIT-SEC-2026-12) — Rendimiento: índices de id_empresa y FK, y fuera los duplicados
--
-- Problema (verificado 2026-12-11 en staging):
--   - 6 tablas con id_empresa sin índice que empiece por esa columna. Las políticas RLS filtran
--     por empresa en cada SELECT, así que esas consultas recorrían la tabla completa.
--   - 52 claves foráneas sin índice que las cubra: cada DELETE/UPDATE del padre recorre la tabla
--     hija entera, y los joins por esas columnas no tienen índice.
--   - 17 índices duplicados (misma tabla, columnas, opclass, expresión y predicado). Ocupan
--     espacio y encarecen cada escritura sin aportar nada.
--
-- Cambio:
--   1. Un índice de una columna por cada FK sin cubrir (incluye las 6 de id_empresa).
--      Las tablas son chicas: CREATE INDEX dentro de la transacción, sin CONCURRENTLY.
--   2. Se quita el índice sobrante de cada par. Se conserva siempre el que respalda una
--      restricción (PK o UNIQUE). Antes de borrar se verifica que el gemelo siga existiendo
--      con la misma firma y que en pg_depend nada dependa del índice que se borra.
--   3. Smoke: ninguna FK de public queda sin índice y no quedan índices duplicados.

BEGIN;

SET search_path = public;

SELECT pg_advisory_xact_lock(hashtext('SEC-09d-indices'));

-- ---------------------------------------------------------------------------
-- 1. Índices de FK (y de id_empresa)
-- ---------------------------------------------------------------------------
-- id_empresa (filtro de RLS)
CREATE INDEX IF NOT EXISTS idx_nomina_preparacion_id_empresa ON public.nomina_preparacion (id_empresa);
CREATE INDEX IF NOT EXISTS idx_nomina_calculo_periodo_id_empresa ON public.nomina_calculo_periodo (id_empresa);
CREATE INDEX IF NOT EXISTS idx_nomina_liquidacion_periodo_id_empresa ON public.nomina_liquidacion_periodo (id_empresa);
CREATE INDEX IF NOT EXISTS idx_movimiento_nomina_id_empresa ON public.movimiento_nomina (id_empresa);
CREATE INDEX IF NOT EXISTS idx_nomina_insumo_trabajador_id_empresa ON public.nomina_insumo_trabajador (id_empresa);
CREATE INDEX IF NOT EXISTS idx_nomina_calculo_verificacion_id_empresa ON public.nomina_calculo_verificacion (id_empresa);

-- Nómina
CREATE INDEX IF NOT EXISTS idx_nomina_liquidacion_trabajador_id_persona ON public.nomina_liquidacion_trabajador (id_persona);
CREATE INDEX IF NOT EXISTS idx_nomina_preparacion_id_calculo_origen ON public.nomina_preparacion (id_calculo_origen);
CREATE INDEX IF NOT EXISTS idx_nomina_preparacion_id_liquidacion_origen ON public.nomina_preparacion (id_liquidacion_origen);
CREATE INDEX IF NOT EXISTS idx_nomina_calculo_periodo_reemplazado_por ON public.nomina_calculo_periodo (reemplazado_por);
CREATE INDEX IF NOT EXISTS idx_nomina_liquidacion_periodo_id_liquidacion_origen ON public.nomina_liquidacion_periodo (id_liquidacion_origen);
CREATE INDEX IF NOT EXISTS idx_nomina_liquidacion_periodo_id_liquidacion_reemplazada ON public.nomina_liquidacion_periodo (id_liquidacion_reemplazada);
CREATE INDEX IF NOT EXISTS idx_incidencia_nomina_id_segmento_nomina ON public.incidencia_nomina (id_segmento_nomina);
CREATE INDEX IF NOT EXISTS idx_movimiento_nomina_id_persona ON public.movimiento_nomina (id_persona);
CREATE INDEX IF NOT EXISTS idx_movimiento_nomina_id_segmento_nomina ON public.movimiento_nomina (id_segmento_nomina);
CREATE INDEX IF NOT EXISTS idx_movimiento_recurrente_id_centro_costo ON public.movimiento_recurrente (id_centro_costo);
CREATE INDEX IF NOT EXISTS idx_movimiento_recurrente_id_segmento_nomina ON public.movimiento_recurrente (id_segmento_nomina);
CREATE INDEX IF NOT EXISTS idx_nomina_calculo_concepto_id_concepto ON public.nomina_calculo_concepto (id_concepto);
CREATE INDEX IF NOT EXISTS idx_nomina_calculo_issue_id_calculo_trabajador ON public.nomina_calculo_issue (id_calculo_trabajador);
CREATE INDEX IF NOT EXISTS idx_nomina_liquidacion_concepto_id_concepto ON public.nomina_liquidacion_concepto (id_concepto);
CREATE INDEX IF NOT EXISTS idx_novedad_remuneracion_periodo_codigo_motivo_ausencia ON public.novedad_remuneracion_periodo (codigo_motivo_ausencia);
CREATE INDEX IF NOT EXISTS idx_novedad_remuneracion_periodo_id_licencia ON public.novedad_remuneracion_periodo (id_licencia);

-- Licencias médicas
CREATE INDEX IF NOT EXISTS idx_licencia_medica_id_contrato ON public.licencia_medica (id_contrato);
CREATE INDEX IF NOT EXISTS idx_licencia_medica_id_ingreso ON public.licencia_medica (id_ingreso);
CREATE INDEX IF NOT EXISTS idx_licencia_medica_id_persona ON public.licencia_medica (id_persona);
CREATE INDEX IF NOT EXISTS idx_licencia_medica_ingreso_correo_id_licencia ON public.licencia_medica_ingreso_correo (id_licencia);

-- Ficha del trabajador y contrato
CREATE INDEX IF NOT EXISTS idx_apv_id_forma_pago_apv ON public.apv (id_forma_pago_apv);
CREATE INDEX IF NOT EXISTS idx_apv_id_institucion_apv ON public.apv (id_institucion_apv);
CREATE INDEX IF NOT EXISTS idx_apv_id_moneda ON public.apv (id_moneda);
CREATE INDEX IF NOT EXISTS idx_contrato_centro_costo_id_centro_costo ON public.contrato_centro_costo (id_centro_costo);
CREATE INDEX IF NOT EXISTS idx_contrato_centro_costo_id_contrato ON public.contrato_centro_costo (id_contrato);
CREATE INDEX IF NOT EXISTS idx_cuenta2_afp_id_moneda ON public.cuenta2_afp (id_moneda);
CREATE INDEX IF NOT EXISTS idx_persona_id_tramo_carga ON public.persona (id_tramo_carga);
CREATE INDEX IF NOT EXISTS idx_persona_tramo_carga_id_tramo ON public.persona_tramo_carga (id_tramo);
CREATE INDEX IF NOT EXISTS idx_prevision_id_afp ON public.prevision (id_afp);
CREATE INDEX IF NOT EXISTS idx_prevision_id_entidad_previsional_ips ON public.prevision (id_entidad_previsional_ips);
CREATE INDEX IF NOT EXISTS idx_prevision_id_regimen_ex_caja ON public.prevision (id_regimen_ex_caja);
CREATE INDEX IF NOT EXISTS idx_prevision_id_regimen_previsional ON public.prevision (id_regimen_previsional);
CREATE INDEX IF NOT EXISTS idx_remuneracion_id_moneda ON public.remuneracion (id_moneda);
CREATE INDEX IF NOT EXISTS idx_salud_trabajador_id_moneda_plan ON public.salud_trabajador (id_moneda_plan);
CREATE INDEX IF NOT EXISTS idx_salud_trabajador_id_salud ON public.salud_trabajador (id_salud);
CREATE INDEX IF NOT EXISTS idx_zona_extrema_id_zona_extrema_catalogo ON public.zona_extrema (id_zona_extrema_catalogo);

-- Empresa y catálogos
CREATE INDEX IF NOT EXISTS idx_departamento_empresa_id_sucursal ON public.departamento_empresa (id_sucursal);
CREATE INDEX IF NOT EXISTS idx_empresa_id_organismo_administrador_ley_16744 ON public.empresa (id_organismo_administrador_ley_16744);
CREATE INDEX IF NOT EXISTS idx_zona_extrema_catalogo_id_comuna ON public.zona_extrema_catalogo (id_comuna);
CREATE INDEX IF NOT EXISTS idx_zona_extrema_catalogo_id_provincia ON public.zona_extrema_catalogo (id_provincia);

-- Tablas legacy (SEC-09b)
CREATE INDEX IF NOT EXISTS idx_finiquito_id_contrato ON public.finiquito (id_contrato);
CREATE INDEX IF NOT EXISTS idx_liquidacion_id_periodo ON public.liquidacion (id_periodo);
CREATE INDEX IF NOT EXISTS idx_liquidacion_id_persona ON public.liquidacion (id_persona);
CREATE INDEX IF NOT EXISTS idx_movimiento_id_concepto ON public.movimiento (id_concepto);
CREATE INDEX IF NOT EXISTS idx_movimiento_id_motivo_inasistencia ON public.movimiento (id_motivo_inasistencia);
CREATE INDEX IF NOT EXISTS idx_vacacion_movimiento_id_contrato ON public.vacacion_movimiento (id_contrato);

-- ---------------------------------------------------------------------------
-- 2. Índices duplicados: se borra el sobrante, se conserva el de la restricción
-- ---------------------------------------------------------------------------
DO $$
DECLARE
    -- sobrante → gemelo que se conserva
    v_pares CONSTANT TEXT[][] := ARRAY[
        ['uq_afp_nombre', 'afp_nombre_key'],
        ['idx_catalogo_lre_codigo', 'catalogo_lre_codigo_lre_key'],
        ['uq_concepto_codigo', 'concepto_codigo_key'],
        ['idx_configuracion_clave', 'configuracion_clave_key'],
        ['uq_entidad_previsional_ips_nombre', 'entidad_previsional_ips_nombre_key'],
        ['idx_hd_concepto', 'idx_haberdescuento_concepto'],
        ['uq_motivo_inasistencia_id_motivo_inasistencia', 'motivo_inasistencia_pkey'],
        ['idx_parametros_generales_periodo', 'parametros_generales_pkey'],
        ['idx_prevision_contrato', 'uq_prevision'],
        ['idx_remuneracion_contrato', 'uq_remuneracion'],
        ['uq_salud_nombre', 'salud_nombre_key'],
        ['idx_salud_trabajador_contrato', 'uq_salud_trabajador'],
        ['idx_tipo_condicion_trabajador_codigo', 'tipo_condicion_trabajador_codigo_key'],
        ['uq_tipo_movimiento_id_tipo_movimiento', 'tipo_movimiento_pkey'],
        ['idx_vacacion_saldo_contrato', 'uq_vacacion_saldo'],
        ['idx_valores_flexibles_codigo', 'valores_flexibles_codigo_key'],
        ['idx_zona_extrema_contrato', 'uq_zona_extrema']
    ];
    v_sobrante REGCLASS;
    v_gemelo REGCLASS;
    v_borrados INTEGER := 0;
    i INTEGER;
BEGIN
    FOR i IN 1 .. array_length(v_pares, 1) LOOP
        v_sobrante := to_regclass('public.' || v_pares[i][1]);
        v_gemelo := to_regclass('public.' || v_pares[i][2]);

        IF v_sobrante IS NULL THEN
            RAISE NOTICE 'SEC-09d: % ya no existe, se omite', v_pares[i][1];
            CONTINUE;
        END IF;
        IF v_gemelo IS NULL THEN
            RAISE EXCEPTION 'SEC-09d: falta el gemelo % de %', v_pares[i][2], v_pares[i][1];
        END IF;

        -- Misma tabla, columnas, opclass, expresión y predicado.
        IF NOT EXISTS (
            SELECT 1
              FROM pg_index a, pg_index b
             WHERE a.indexrelid = v_sobrante
               AND b.indexrelid = v_gemelo
               AND a.indrelid = b.indrelid
               AND a.indkey::TEXT = b.indkey::TEXT
               AND a.indclass::TEXT = b.indclass::TEXT
               AND COALESCE(pg_get_expr(a.indexprs, a.indrelid), '') = COALESCE(pg_get_expr(b.indexprs, b.indrelid), '')
               AND COALESCE(pg_get_expr(a.indpred, a.indrelid), '') = COALESCE(pg_get_expr(b.indpred, b.indrelid), '')
               -- Si el sobrante es UNIQUE, el gemelo también: no se pierde unicidad.
               AND (NOT a.indisunique OR b.indisunique)
        ) THEN
            RAISE EXCEPTION 'SEC-09d: % y % no son equivalentes', v_pares[i][1], v_pares[i][2];
        END IF;

        -- Nada depende del sobrante (FK, restricción, vista).
        IF EXISTS (SELECT 1 FROM pg_constraint WHERE conindid = v_sobrante)
           OR EXISTS (SELECT 1 FROM pg_depend WHERE refobjid = v_sobrante AND classid <> 'pg_class'::REGCLASS) THEN
            RAISE EXCEPTION 'SEC-09d: % tiene dependencias, no se borra', v_pares[i][1];
        END IF;

        EXECUTE format('DROP INDEX public.%I', v_pares[i][1]);
        v_borrados := v_borrados + 1;
    END LOOP;
    RAISE NOTICE 'SEC-09d: % índices duplicados borrados', v_borrados;
END;
$$;

-- ---------------------------------------------------------------------------
-- 3. Smoke
-- ---------------------------------------------------------------------------
DO $$
DECLARE
    v_lista TEXT;
BEGIN
    SELECT string_agg(c.conrelid::REGCLASS::TEXT || '.' || c.conname, ', ')
      INTO v_lista
      FROM pg_constraint c
      JOIN pg_namespace n ON n.oid = c.connamespace
     WHERE n.nspname = 'public'
       AND c.contype = 'f'
       AND NOT EXISTS (
           SELECT 1
             FROM pg_index i
            WHERE i.indrelid = c.conrelid
              AND (i.indkey::INT2[])[0:array_length(c.conkey, 1) - 1] @> c.conkey
              AND (i.indkey::INT2[])[0:array_length(c.conkey, 1) - 1] <@ c.conkey
       );
    IF v_lista IS NOT NULL THEN
        RAISE EXCEPTION 'SEC-09d smoke: FK sin índice: %', v_lista;
    END IF;

    SELECT string_agg(clave, ', ')
      INTO v_lista
      FROM (
          SELECT i.indrelid::REGCLASS::TEXT || '(' || i.indkey::TEXT || ')' AS clave
            FROM pg_index i
            JOIN pg_class c ON c.oid = i.indexrelid
            JOIN pg_namespace n ON n.oid = c.relnamespace
           WHERE n.nspname = 'public'
           GROUP BY i.indrelid, i.indkey::TEXT, i.indclass::TEXT,
                    COALESCE(pg_get_expr(i.indexprs, i.indrelid), ''),
                    COALESCE(pg_get_expr(i.indpred, i.indrelid), '')
          HAVING COUNT(*) > 1
      ) d;
    IF v_lista IS NOT NULL THEN
        RAISE EXCEPTION 'SEC-09d smoke: índices duplicados: %', v_lista;
    END IF;
END;
$$;

COMMIT;
