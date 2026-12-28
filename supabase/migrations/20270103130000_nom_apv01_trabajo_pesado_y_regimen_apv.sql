-- =============================================================================
-- NOM-APV-01 — Trabajo pesado en el contrato y régimen tributario del APV
--
-- Falla que corrige (M7): la nómina no cotizaba por trabajo pesado ni descontaba el APV de la
-- ficha, porque no había dónde registrar la calificación del puesto ni el régimen del ahorro.
--
-- Cambio: dos datos opcionales. Vacíos dejan el contrato y el APV como estaban.
--   contrato.tipo_trabajo_pesado: PESADO o MENOS_PESADO (Ley 19.404). Las tasas salen de
--     trabajo_pesado_parametro.
--   apv.regimen_tributario: A (bonificación del Estado) o B (rebaja el impuesto del mes).
--
-- No modifica datos. RLS, permisos e historial son los de cada tabla. La ficha congelada de la
-- nómina guarda la fila completa, así que incluye los dos datos sin más cambios. Se puede repetir.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '10s';

ALTER TABLE public.contrato ADD COLUMN IF NOT EXISTS tipo_trabajo_pesado TEXT;
ALTER TABLE public.contrato DROP CONSTRAINT IF EXISTS contrato_tipo_trabajo_pesado_check;
ALTER TABLE public.contrato ADD CONSTRAINT contrato_tipo_trabajo_pesado_check
    CHECK (tipo_trabajo_pesado IN ('PESADO', 'MENOS_PESADO'));

ALTER TABLE public.apv ADD COLUMN IF NOT EXISTS regimen_tributario TEXT;
ALTER TABLE public.apv DROP CONSTRAINT IF EXISTS apv_regimen_tributario_check;
ALTER TABLE public.apv ADD CONSTRAINT apv_regimen_tributario_check
    CHECK (regimen_tributario IN ('A', 'B'));

COMMENT ON COLUMN public.contrato.tipo_trabajo_pesado IS
    'Puesto calificado como trabajo pesado (Ley 19.404): PESADO o MENOS_PESADO. Vacío: no lo es.';
COMMENT ON COLUMN public.apv.regimen_tributario IS
    'Régimen del APV (DL 3.500, art. 20 L): A con bonificación del Estado, B rebaja el impuesto.';

COMMIT;
