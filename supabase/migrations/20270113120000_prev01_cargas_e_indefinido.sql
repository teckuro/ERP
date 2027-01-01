-- =============================================================================
-- PREV-01 — Cargas maternales e inválidas, y fecha del paso a contrato indefinido
--
-- Falla que corrige: la ficha guardaba solo el total de cargas, así que Previred y el Libro las
-- recibían todas como simples y la nómina pagaba una carga inválida como una simple. Tampoco
-- había dónde anotar desde cuándo un contrato a plazo fijo pasó a indefinido, que Previred pide
-- como movimiento de personal 8 (formato v101, Tabla N° 7).
--
-- Cambio: tres datos opcionales. Vacíos o en 0 dejan la ficha como estaba.
--   persona.cargas_maternales y persona.cargas_invalidas: cuántas del total (persona.cargas) son de
--     cada tipo. Las demás son simples.
--   contrato.indefinido_desde: solo en contratos indefinidos que partieron con plazo u obra.
--
-- No modifica datos. RLS, permisos e historial son los de cada tabla. La ficha congelada de la
-- nómina guarda la fila completa, así que incluye los tres datos sin más cambios. Se puede repetir.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '10s';

ALTER TABLE public.persona ADD COLUMN IF NOT EXISTS cargas_maternales SMALLINT NOT NULL DEFAULT 0;
ALTER TABLE public.persona ADD COLUMN IF NOT EXISTS cargas_invalidas SMALLINT NOT NULL DEFAULT 0;
ALTER TABLE public.persona DROP CONSTRAINT IF EXISTS persona_cargas_por_tipo_check;
ALTER TABLE public.persona ADD CONSTRAINT persona_cargas_por_tipo_check
    CHECK (cargas_maternales >= 0 AND cargas_invalidas >= 0
           AND (cargas_maternales + cargas_invalidas = 0
                OR cargas_maternales + cargas_invalidas <= COALESCE(cargas, 0)));

ALTER TABLE public.contrato ADD COLUMN IF NOT EXISTS indefinido_desde DATE;
ALTER TABLE public.contrato DROP CONSTRAINT IF EXISTS contrato_indefinido_desde_check;
ALTER TABLE public.contrato ADD CONSTRAINT contrato_indefinido_desde_check
    CHECK (indefinido_desde IS NULL
           OR (codigo_tipo_contrato IS NOT DISTINCT FROM 'INDEFINIDO'
               AND indefinido_desde >= fecha_inicio));

COMMENT ON COLUMN public.persona.cargas_maternales IS
    'Cuántas de las cargas familiares son maternales. Incluidas en cargas.';
COMMENT ON COLUMN public.persona.cargas_invalidas IS
    'Cuántas de las cargas familiares son inválidas: su asignación se paga doble. Incluidas en cargas.';
COMMENT ON COLUMN public.contrato.indefinido_desde IS
    'Desde cuándo es indefinido un contrato que partió con plazo fijo u obra. Vacío: siempre lo fue.';

COMMIT;
