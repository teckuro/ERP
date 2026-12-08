-- CONC-02: atributos del concepto, moneda del haber/descuento recurrente y método de
-- descuento de ausencias por empresa (brechas B12 y B13 del plan DESISWS).
--
-- 1. concepto: proporcional_dias, afecto_semana_corrida y afecto_horas_extra. El código LRE
--    ya existe (id_catalogo_lre). Por defecto FALSE: ningún cálculo existente cambia.
-- 2. haberdescuento_persona: el campo tipo admite UF y UTM además de FIJO (pesos) y
--    PORCENTAJE (del sueldo base); valor_moneda guarda la cantidad en UF o UTM, que el motor
--    convierte con la UF y UTM del período.
-- 3. movimiento_recurrente (copia que mantiene el trigger) y movimiento_nomina (copia en la
--    nómina): unidad admite 'uf' y 'utm'.
-- 4. empresa: metodo_descuento_ausencias BASE_30 (actual) o DIAS_MES.

SET search_path = public;

-- ---------------------------------------------------------------------------
-- 1. Atributos del concepto
-- ---------------------------------------------------------------------------

ALTER TABLE public.concepto
  ADD COLUMN IF NOT EXISTS proporcional_dias BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS afecto_semana_corrida BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS afecto_horas_extra BOOLEAN NOT NULL DEFAULT FALSE;

COMMENT ON COLUMN public.concepto.proporcional_dias IS
  'CONC-02: el monto recurrente se prorratea por los días trabajados del período, igual que el sueldo base.';
COMMENT ON COLUMN public.concepto.afecto_semana_corrida IS
  'CONC-02: el concepto forma parte de la base de la semana corrida.';
COMMENT ON COLUMN public.concepto.afecto_horas_extra IS
  'CONC-02: el concepto forma parte de la base del valor de la hora extra.';

-- ---------------------------------------------------------------------------
-- 2. Moneda del haber o descuento recurrente
-- ---------------------------------------------------------------------------

ALTER TABLE public.haberdescuento_persona
  ADD COLUMN IF NOT EXISTS valor_moneda NUMERIC(12,4) NULL;

COMMENT ON COLUMN public.haberdescuento_persona.valor_moneda IS
  'CONC-02: cantidad en UF o UTM cuando tipo es UF o UTM. El motor la convierte a pesos con el valor del período.';

-- Filas antiguas: tipo vacío o con otro texto se normaliza según la columna con valor.
UPDATE public.haberdescuento_persona
   SET tipo = CASE WHEN porcentaje IS NOT NULL THEN 'PORCENTAJE' ELSE 'FIJO' END
 WHERE tipo IS NULL
    OR UPPER(TRIM(tipo)) NOT IN ('FIJO', 'PORCENTAJE', 'UF', 'UTM');

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_hd_tipo_valor') THEN
    ALTER TABLE public.haberdescuento_persona
      ADD CONSTRAINT chk_hd_tipo_valor
      CHECK (tipo IN ('FIJO', 'PORCENTAJE', 'UF', 'UTM'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_hd_valor_moneda') THEN
    ALTER TABLE public.haberdescuento_persona
      ADD CONSTRAINT chk_hd_valor_moneda
      CHECK (
        tipo NOT IN ('UF', 'UTM')
        OR (valor_moneda IS NOT NULL AND valor_moneda >= 0 AND monto IS NULL AND porcentaje IS NULL)
      );
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 3. Copia en movimiento_recurrente
-- ---------------------------------------------------------------------------

ALTER TABLE public.movimiento_recurrente
  DROP CONSTRAINT IF EXISTS movimiento_recurrente_unidad_check;
ALTER TABLE public.movimiento_recurrente
  ADD CONSTRAINT movimiento_recurrente_unidad_check
  CHECK (unidad IS NULL OR unidad IN ('pesos', 'horas', 'dias', 'porcentaje', 'uf', 'utm'));

-- La nómina copia los recurrentes a movimiento_nomina con su unidad.
ALTER TABLE public.movimiento_nomina
  DROP CONSTRAINT IF EXISTS movimiento_nomina_unidad_check;
ALTER TABLE public.movimiento_nomina
  ADD CONSTRAINT movimiento_nomina_unidad_check
  CHECK (unidad IS NULL OR unidad IN ('pesos', 'horas', 'dias', 'porcentaje', 'uf', 'utm'));

-- Igual al de F08 (20260702150000), más UF y UTM como cantidad con su unidad.
CREATE OR REPLACE FUNCTION public.tg_haberdescuento_persona_sync()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $tg$
DECLARE
  v_empresa     INTEGER;
  v_codigo      TEXT;
  v_tipo_con    TEXT;
  v_categoria   TEXT;
  v_frecuencia  TEXT;
  v_monto       NUMERIC(14,2);
  v_cantidad    NUMERIC(14,4);
  v_unidad      TEXT;
  v_desde       DATE;
  v_hasta       DATE;
  v_estado      TEXT;
  v_glosa       TEXT;
  v_tipo_valor  TEXT;
BEGIN
  IF tg_op = 'DELETE' THEN
    DELETE FROM public.movimiento_recurrente
     WHERE id_haberdescuento_origen = old.id_asignacion;
    RETURN old;
  END IF;

  SELECT c.id_empresa INTO v_empresa
    FROM public.contrato c
   WHERE c.id_contrato = new.id_contrato;

  SELECT cc.codigo, cc.tipo INTO v_codigo, v_tipo_con
    FROM public.concepto cc
   WHERE cc.id_concepto = new.id_concepto;

  v_frecuencia := CASE UPPER(COALESCE(new.periodicidad, 'MENSUAL'))
                    WHEN 'MENSUAL'   THEN 'mensual'
                    WHEN 'QUINCENAL' THEN 'quincenal'
                    ELSE                  NULL
                  END;

  IF new.id_contrato IS NULL
     OR v_empresa IS NULL
     OR v_codigo  IS NULL
     OR v_frecuencia IS NULL
  THEN
    DELETE FROM public.movimiento_recurrente
     WHERE id_haberdescuento_origen = new.id_asignacion;
    RETURN new;
  END IF;

  v_categoria := CASE UPPER(COALESCE(v_tipo_con, ''))
                   WHEN 'HABER'            THEN 'haber'
                   WHEN 'DESCUENTO'        THEN 'descuento'
                   ELSE                         'informativo'
                 END;

  v_tipo_valor := CASE
                    WHEN UPPER(COALESCE(new.tipo, '')) IN ('UF', 'UTM') THEN UPPER(new.tipo)
                    WHEN new.porcentaje IS NOT NULL THEN 'PORCENTAJE'
                    ELSE 'FIJO'
                  END;

  v_monto    := CASE WHEN v_tipo_valor = 'FIJO' THEN new.monto ELSE NULL END;
  v_cantidad := CASE v_tipo_valor
                  WHEN 'PORCENTAJE' THEN new.porcentaje
                  WHEN 'UF'         THEN new.valor_moneda
                  WHEN 'UTM'        THEN new.valor_moneda
                  ELSE NULL
                END;
  v_unidad   := CASE v_tipo_valor
                  WHEN 'PORCENTAJE' THEN 'porcentaje'
                  WHEN 'UF'         THEN 'uf'
                  WHEN 'UTM'        THEN 'utm'
                  ELSE NULL
                END;
  v_desde    := COALESCE(new.vigencia_inicio, CURRENT_DATE);
  v_hasta    := new.vigencia_fin;
  v_estado   := CASE WHEN new.estado IS DISTINCT FROM FALSE THEN 'activo' ELSE 'finalizado' END;
  v_glosa    := new.observacion;

  INSERT INTO public.movimiento_recurrente (
    id_empresa, id_persona, tipo, categoria,
    monto, cantidad, unidad, frecuencia,
    activo_desde, activo_hasta, estado, glosa,
    id_haberdescuento_origen, id_concepto
  ) VALUES (
    v_empresa, new.id_persona, v_codigo, v_categoria,
    v_monto, v_cantidad, v_unidad, v_frecuencia,
    v_desde, v_hasta, v_estado, v_glosa,
    new.id_asignacion, new.id_concepto
  )
  ON CONFLICT (id_haberdescuento_origen) WHERE id_haberdescuento_origen IS NOT NULL
  DO UPDATE SET
    id_empresa   = excluded.id_empresa,
    id_persona   = excluded.id_persona,
    tipo         = excluded.tipo,
    categoria    = excluded.categoria,
    monto        = excluded.monto,
    cantidad     = excluded.cantidad,
    unidad       = excluded.unidad,
    frecuencia   = excluded.frecuencia,
    activo_desde = excluded.activo_desde,
    activo_hasta = excluded.activo_hasta,
    estado       = excluded.estado,
    glosa        = excluded.glosa,
    id_concepto  = excluded.id_concepto,
    updated_at   = NOW();

  RETURN new;
END;
$tg$;

REVOKE ALL ON FUNCTION public.tg_haberdescuento_persona_sync() FROM PUBLIC;

-- ---------------------------------------------------------------------------
-- 4. Método de descuento de ausencias por empresa
-- ---------------------------------------------------------------------------

ALTER TABLE public.empresa
  ADD COLUMN IF NOT EXISTS metodo_descuento_ausencias VARCHAR(20) NOT NULL DEFAULT 'BASE_30';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_empresa_metodo_descuento_ausencias') THEN
    ALTER TABLE public.empresa
      ADD CONSTRAINT chk_empresa_metodo_descuento_ausencias
      CHECK (metodo_descuento_ausencias IN ('BASE_30', 'DIAS_MES'));
  END IF;
END $$;

COMMENT ON COLUMN public.empresa.metodo_descuento_ausencias IS
  'CONC-02: BASE_30 prorratea el sueldo sobre 30 días; DIAS_MES sobre los días calendario del mes (28 a 31).';
