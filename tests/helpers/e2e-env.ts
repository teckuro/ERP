import { cargarEntornoStaging } from '../../scripts/lib/entorno-staging.mjs';

/**
 * Deja el proceso apuntando a staging (misma convención que `playwright.config.ts`).
 * Idempotente: respeta las opciones E2E ya definidas en la terminal.
 */
cargarEntornoStaging();

/** Activa E2E de empleados con persistencia Supabase (`tests/empleados-borrador-persistencia.spec.ts`). */
export function isE2eEmpleadosBorradorEnabled(): boolean {
  const v = (process.env['E2E_EMPLEADOS_BORRADOR'] ?? '').trim().toLowerCase();
  return v === '1' || v === 'true' || v === 'yes' || v === 'on';
}

/** Activa E2E real de Preparar nomina con sesion Supabase authenticated. */
export function isE2eNominaRealEnabled(): boolean {
  const v = (process.env['E2E_NOMINA_REAL'] ?? '').trim().toLowerCase();
  return v === '1' || v === 'true' || v === 'yes' || v === 'on';
}
