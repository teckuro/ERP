-- LRE-DT: datos de identificación que la Dirección del Trabajo exige en el Libro de
-- Remuneraciones Electrónico y que el ERP no guardaba.
--
-- 1. 1115 días trabajados: el motor deja en la trazabilidad del cálculo la traza
--    DIAS_TRABAJADOS (base 30 según ingreso y retiro, menos ausencias y licencias). Al generar
--    las liquidaciones, un trigger copia ese valor a nomina_liquidacion_trabajador.dias_trabajados,
--    que hasta ahora llegaba NULL. Las liquidaciones ya generadas no cambian.
-- 2. 1104 causal de término: contrato.causal_termino_lre guarda el código de la Tabla N°1 del
--    suplemento LRE (Arts. 159, 160, 161 y 163 bis del Código del Trabajo).
-- 3. 1142 IPS (ex INP): el código sale de la ex caja y el régimen de la previsión del trabajador
--    (Tabla N°10). Se completa el catálogo de ex cajas y regímenes con las filas de esa tabla
--    que faltaban, para que se puedan elegir en la ficha.

SET search_path = public;

-- ---------------------------------------------------------------------------
-- 1. Días trabajados de la liquidación desde la trazabilidad del cálculo
-- ---------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_nomina_calc_trazabilidad_trabajador_codigo
    ON public.nomina_calculo_trazabilidad (id_calculo_trabajador, codigo);

CREATE OR REPLACE FUNCTION public.trg_nomina_liquidacion_trabajador_dias_trabajados()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
    v_dias JSONB;
BEGIN
    IF NEW.dias_trabajados IS NOT NULL OR NEW.id_persona IS NULL OR NEW.id_calculo_periodo IS NULL THEN
        RETURN NEW;
    END IF;

    SELECT tz.valor_resultado
      INTO v_dias
      FROM public.nomina_calculo_trazabilidad tz
      JOIN public.nomina_calculo_trabajador ct
        ON ct.id_calculo_trabajador = tz.id_calculo_trabajador
     WHERE ct.id_calculo_periodo = NEW.id_calculo_periodo
       AND ct.id_persona = NEW.id_persona
       AND tz.codigo = 'DIAS_TRABAJADOS'
     ORDER BY tz.id_trazabilidad DESC
     LIMIT 1;

    IF v_dias IS NOT NULL AND JSONB_TYPEOF(v_dias) = 'number' THEN
        NEW.dias_trabajados := LEAST(31, GREATEST(0, (v_dias #>> '{}')::NUMERIC));
    END IF;

    RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.trg_nomina_liquidacion_trabajador_dias_trabajados() IS
    'LRE-DT: completa dias_trabajados de la liquidación con la traza DIAS_TRABAJADOS del cálculo (columna 1115 del LRE).';

DROP TRIGGER IF EXISTS trg_nomina_liquidacion_trabajador_dias_trabajados
    ON public.nomina_liquidacion_trabajador;

CREATE TRIGGER trg_nomina_liquidacion_trabajador_dias_trabajados
    BEFORE INSERT ON public.nomina_liquidacion_trabajador
    FOR EACH ROW
    EXECUTE FUNCTION public.trg_nomina_liquidacion_trabajador_dias_trabajados();

-- ---------------------------------------------------------------------------
-- 2. Causal de término del contrato (código LRE 1104)
-- ---------------------------------------------------------------------------

ALTER TABLE public.contrato
    ADD COLUMN IF NOT EXISTS causal_termino_lre SMALLINT NULL;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_contrato_causal_termino_lre') THEN
        ALTER TABLE public.contrato
            ADD CONSTRAINT chk_contrato_causal_termino_lre CHECK (
                causal_termino_lre IS NULL
                OR causal_termino_lre IN (3, 4, 5, 6, 7, 8, 11, 12, 13, 14, 15, 16, 18, 19, 20, 24, 25, 26, 27, 28, 29)
            );
    END IF;
END $$;

COMMENT ON COLUMN public.contrato.causal_termino_lre IS
    'LRE-DT: causal de término del contrato según la Tabla N°1 del suplemento LRE de la DT (columna 1104).';

-- ---------------------------------------------------------------------------
-- 3. Catálogo de ex cajas y regímenes del IPS (Tabla N°10, columna 1142)
-- ---------------------------------------------------------------------------

INSERT INTO public.ex_caja_previsional (nombre, vigente) VALUES
    ('Canaempu: Públicos', TRUE),
    ('Caprebech', TRUE),
    ('Capremer', TRUE),
    ('Copremusa EE', TRUE),
    ('Diomp', TRUE),
    ('EE Municipales de la Republica', TRUE),
    ('EE Salitre', TRUE)
ON CONFLICT (nombre) DO NOTHING;

INSERT INTO public.regimen_ex_caja (id_ex_caja_previsional, nombre, tasa_cotizacion_referencia, vigente)
SELECT excaja.id_ex_caja_previsional, seed.nombre_regimen, NULL::NUMERIC(7, 4), TRUE
FROM (
    VALUES
        ('Canaempu: Periodistas', 'Régimen 11'),
        ('Canaempu: Periodistas', 'Régimen 12'),
        ('Canaempu: Periodistas', 'Régimen 13'),
        ('Canaempu: Periodistas', 'Régimen 14'),
        ('Canaempu: Periodistas', 'Régimen 15'),
        ('Canaempu: Periodistas', 'Régimen 16'),
        ('Canaempu: Periodistas', 'Régimen 17'),
        ('Canaempu: Periodistas', 'Régimen 18'),
        ('Canaempu: Periodistas', 'Régimen 21'),
        ('Canaempu: Periodistas', 'Régimen 22'),
        ('Canaempu: Periodistas', 'Régimen 23'),
        ('Canaempu: Periodistas', 'Régimen 24'),
        ('Canaempu: Periodistas', 'Régimen 25'),
        ('Canaempu: Periodistas', 'Régimen 26'),
        ('Canaempu: Periodistas', 'Régimen 31'),
        ('Canaempu: Periodistas', 'Régimen 32'),
        ('Canaempu: Periodistas', 'Régimen 33'),
        ('Canaempu: Periodistas', 'Régimen 34'),
        ('Canaempu: Públicos', 'Régimen 1'),
        ('Canaempu: Públicos', 'Régimen 2'),
        ('Canaempu: Públicos', 'Régimen 3'),
        ('Canaempu: Públicos', 'Régimen 5'),
        ('Canaempu: Públicos', 'Régimen 6'),
        ('Canaempu: Públicos', 'Régimen 8'),
        ('Canaempu: Públicos', 'Régimen 9'),
        ('Canaempu: Públicos', 'Régimen 10'),
        ('Canaempu: Públicos', 'Régimen 11'),
        ('Canaempu: Públicos', 'Régimen 12'),
        ('Canaempu: Públicos', 'Régimen 21'),
        ('Canaempu: Públicos', 'Régimen 22'),
        ('Canaempu: Públicos', 'Régimen 23'),
        ('Canaempu: Públicos', 'Régimen 25'),
        ('Canaempu: Públicos', 'Régimen 26'),
        ('Canaempu: Públicos', 'Régimen 28'),
        ('Canaempu: Públicos', 'Régimen 29'),
        ('Canaempu: Públicos', 'Régimen 30'),
        ('Canaempu: Públicos', 'Régimen 31'),
        ('Canaempu: Públicos', 'Régimen 32'),
        ('Canaempu: Públicos', 'Régimen 38'),
        ('Caprebech', 'Régimen 1'),
        ('Caprebech', 'Régimen 3'),
        ('Caprebech', 'Régimen 14'),
        ('Caprebech', 'Régimen 21'),
        ('Caprebech', 'Régimen 34'),
        ('Capremer', 'Régimen 1'),
        ('Capremer', 'Régimen 2'),
        ('Capremer', 'Régimen 3'),
        ('Capremer', 'Régimen 4'),
        ('Capremer', 'Régimen 5'),
        ('Capremer', 'Régimen 6'),
        ('Capremer', 'Régimen 8'),
        ('Copremusa EE', 'Régimen 1'),
        ('Copremusa EE', 'Régimen 2'),
        ('Copremusa EE', 'Régimen 3'),
        ('Diomp', 'Régimen 1'),
        ('EE Municipales de la Republica', 'Régimen 1'),
        ('EE Municipales de la Republica', 'Régimen 2'),
        ('EE Municipales de la Republica', 'Régimen 3'),
        ('EE Municipales de la Republica', 'Régimen 4'),
        ('EE Salitre', 'Régimen 1'),
        ('EE Salitre', 'Régimen 2'),
        ('Empart', 'Régimen 1'),
        ('Empart', 'Régimen 2'),
        ('Empart', 'Régimen 3')
) AS seed(nombre_ex_caja, nombre_regimen)
JOIN public.ex_caja_previsional excaja
    ON excaja.nombre = seed.nombre_ex_caja
ON CONFLICT (id_ex_caja_previsional, nombre) DO NOTHING;
