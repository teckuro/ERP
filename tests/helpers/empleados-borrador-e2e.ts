import type { Locator, Page } from '@playwright/test';
import { expect } from '@playwright/test';

import {
  createSupabaseScriptClient,
  limpiarEmpleadosPorPersonas,
} from '../../scripts/lib/empleados-cleanup.mjs';
import { ensureLoggedIn } from './e2e-auth';

/** Correo de todas las fichas que crean estos specs: la limpieza borra solo las que lo tienen. */
export const EMAIL_E2E_ALTA = 'e2e.alta@erp-staging.test';

export interface PersonaE2e {
  id_persona: number;
  nombres: string;
  estado: string;
  estado_ficha: string;
  apto_para_remuneraciones: boolean;
}

export async function leerPersonasE2e(): Promise<PersonaE2e[]> {
  const supabase = await createSupabaseScriptClient();
  const { data, error } = await supabase
    .from('persona')
    .select('id_persona,nombres,estado,estado_ficha,apto_para_remuneraciones')
    .eq('email', EMAIL_E2E_ALTA);
  if (error) throw new Error(`No se pudieron leer las fichas E2E: ${error.message}`);
  return data;
}

/** Borra las fichas creadas por estos specs (psql contra staging: la app no borra a un activo). */
export async function limpiarPersonasE2e(): Promise<void> {
  const ids = (await leerPersonasE2e()).map((persona) => persona.id_persona);
  if (ids.length === 0) return;
  const supabase = await createSupabaseScriptClient();
  await limpiarEmpleadosPorPersonas(supabase, ids, { log: () => undefined });
}

/** DV modulo 11 para cuerpo numérico del RUT (sin puntos ni guión). */
export function computeChileRutDv(body: string): string {
  let sum = 0;
  let mult = 2;
  for (let i = body.length - 1; i >= 0; i -= 1) {
    sum += Number(body[i]) * mult;
    mult = mult === 7 ? 2 : mult + 1;
  }
  const v = 11 - (sum % 11);
  if (v === 11) return '0';
  if (v === 10) return 'K';
  return String(v);
}

/** RUT único formateado para E2E (datos ficticios). */
export function uniqueFormattedRut(): string {
  const base = String((Date.now() % 99_000_000) + 1_000_000).padStart(8, '0');
  const dv = computeChileRutDv(base);
  return `${base.slice(0, 2)}.${base.slice(2, 5)}.${base.slice(5, 8)}-${dv}`;
}

export function parseIdPersonaFromUrl(url: string): number | null {
  const m = url.match(/[?&]idPersona=(\d+)/);
  return m ? Number(m[1]) : null;
}

/** Abre el alta de empleado; `query` va sin `?` (por ejemplo `idPersona=10`). */
export async function gotoAltaAvanzada(page: Page, query = ''): Promise<void> {
  await page.goto(`/empleados/nuevo${query ? `?${query}` : ''}`);
  await page.waitForLoadState('networkidle');
  await ensureLoggedIn(page);
}

export async function waitAdvancedFormReady(page: Page): Promise<void> {
  await expect(page.getByText('Preparando campos')).toBeHidden({ timeout: 60_000 });
  await expect(page.locator('.advanced-wizard-content')).toBeVisible({ timeout: 60_000 });
}

/** Convierte `YYYY-MM-DD` al texto que espera el mask dd/mm/aaaa del calendar-input. */
function calendarDisplayValueFromIsoOrPassThrough(value: string): string {
  const iso = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) {
    const [, y, m, d] = iso;
    return `${d}/${m}/${y}`;
  }
  return value;
}

/**
 * Rellena fechas en `app-calendar-input`: el mismo `id` suele proyectarse al host y al `<input>`,
 * lo que rompe el strict mode de Playwright con `#id` a secas.
 * Usar `YYYY-MM-DD` o ya `dd/mm/aaaa`: el mask del componente no acepta ISO literal en el input.
 */
export async function fillCalendarInputByHostId(
  page: Page,
  hostId: string,
  value: string,
): Promise<void> {
  const input = page.locator(`app-calendar-input input#${hostId}`);
  await expect(input).toBeVisible({ timeout: 15_000 });
  await input.fill(calendarDisplayValueFromIsoOrPassThrough(value));
  // Cierra el calendario: abierto tapa los campos de abajo.
  await input.press('Escape');
  await input.blur();
  await expect(input).not.toHaveValue('');
}

/** Botón disparador del `app-search-select`: el `id` queda solo en `button.select-field`. */
function searchSelectTrigger(page: Page, triggerId: string) {
  return page.locator(`button.select-field#${triggerId}`).first();
}

/** Abre el panel del `app-search-select` con `id` en el trigger y elige la primera opción que coincida con el texto. */
export async function pickSearchSelectOption(
  page: Page,
  triggerId: string,
  optionMatcher: string | RegExp,
): Promise<void> {
  const trigger = searchSelectTrigger(page, triggerId);
  await expect(trigger).toBeVisible({ timeout: 15_000 });
  await trigger.click();
  const opt =
    typeof optionMatcher === 'string'
      ? page.getByRole('option', { name: optionMatcher, exact: false }).first()
      : page.getByRole('option', { name: optionMatcher }).first();
  await expect(opt).toBeVisible({ timeout: 10_000 });
  await opt.click();
}

/** Identificación del paso 1, sin correo ni teléfono. */
export async function fillPaso0SinContacto(
  page: Page,
  rut: string,
  nombres = 'Test Borrador',
  apellido = 'Automatizado',
): Promise<void> {
  await page.locator('#empleado-rut').fill(rut);
  await fillCalendarInputByHostId(page, 'empleado-fecha-nacimiento', '1990-01-01');
  await page.locator('#empleado-nombres').fill(nombres);
  await page.locator('#empleado-apellido-paterno').fill(apellido);
  await pickSearchSelectOption(page, 'empleado-idPais', /Chile/i);
  /** Obligatorios para `validateBorradorAvanzadoFormMinimo` (selects con fila vacía inicial). */
  await pickSearchSelectOption(page, 'empleado-sexo', /Femenino|Masculino|Otro/i);
  await pickSearchSelectOption(page, 'empleado-estadoCivil', /Soltero/i);
}

export async function fillPaso0BorradorMinimo(
  page: Page,
  rut: string,
  nombres = 'Test Borrador',
  apellido = 'Automatizado',
): Promise<void> {
  await fillPaso0SinContacto(page, rut, nombres, apellido);
  await page.locator('#empleado-email').fill(EMAIL_E2E_ALTA);
  await page.locator('#empleado-telefono').fill('+56 9 1234 5678');
}

export async function openEmpleadosListado(page: Page): Promise<void> {
  await page.goto('/empleados');
  await page.waitForLoadState('networkidle');
  await ensureLoggedIn(page);
  await expect(page.locator('tbody tr').first()).toBeVisible({ timeout: 60_000 });
}

/** El listado abre en «Activos»; los borradores están en otra vista. */
export async function abrirVistaListado(
  page: Page,
  vista: 'activos' | 'alta' | 'todos',
): Promise<void> {
  await page.getByTestId(`vista-${vista}`).click();
}

/** «Buscar trabajador» en la grilla: nombre o RUT (contiene). */
export async function applyRutContainsFilter(page: Page, rutDigits: string): Promise<void> {
  const rutBlock = page.locator('label.data-grid-filter-field').filter({ hasText: 'Buscar trabajador' });
  await rutBlock.locator('input.data-grid-filter-control').fill(rutDigits);
  await rutBlock.locator('input.data-grid-filter-control').press('Enter');
  await page.waitForLoadState('networkidle');
}

export function pasosDelMapa(page: Page): Locator {
  return page.locator('aside.advanced-wizard-map button.advanced-wizard-map__item');
}

/** Usa el mapa lateral (siempre en el DOM); los `paso-alta` horizontales pueden quedar no visibles por layout. */
export async function selectWizardStepByIndex(page: Page, zeroBasedIndex: number): Promise<void> {
  const tab = pasosDelMapa(page).nth(zeroBasedIndex);
  await expect(tab).toBeAttached({ timeout: 15_000 });
  await tab.evaluate((el: HTMLElement) => {
    el.click();
  });
  await page.waitForTimeout(200);
}

/**
 * Primera opción con valor real del panel (salta filas «Seleccione…» / «Sin seleccionar» del catálogo).
 * Sin esto, el primer `.select-option` puede ser la opción vacía y dejar el FormControl en null con `Validators.required`.
 */
export async function pickFirstSearchSelectOption(page: Page, triggerId: string): Promise<void> {
  const trigger = searchSelectTrigger(page, triggerId);
  await expect(trigger).toBeVisible({ timeout: 15_000 });
  await trigger.click();
  const options = page.locator('.select-panel .select-option:not([disabled])');
  await expect(options.first()).toBeVisible({ timeout: 10_000 });
  const conValor = options.filter({
    hasNotText: /^(Seleccione|Sin seleccionar|Selecciona|—)/i,
  });
  const target = (await conValor.count()) > 0 ? conValor.first() : options.first();
  await expect(target).toBeVisible({ timeout: 10_000 });
  await target.click();
  await page.waitForTimeout(200);
}

export async function clickWizardSiguiente(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await page.waitForTimeout(250);
}

/** «Guardar borrador» de la cabecera: aparece cuando hay algo escrito. */
export function accionPrincipal(page: Page): Locator {
  return page.getByTestId('empleado-alta-avanzada-guardar');
}

/** Botón del pie en el último paso: «Finalizar alta» o «Completar lo que falta». */
export function accionFinal(page: Page): Locator {
  return page.getByTestId('empleado-alta-finalizar');
}

/** Elige una opción de los grupos de botones (relación, tipo de contrato, régimen). */
export async function elegirOpcion(page: Page, nombre: string | RegExp): Promise<void> {
  await page.getByRole('radio', { name: nombre }).check({ force: true });
}

/** Guarda el borrador y espera que la cabecera lo confirme. Devuelve el id de la ficha. */
export async function guardarBorrador(page: Page): Promise<number> {
  await accionPrincipal(page).click();
  await expect(page.locator('.erp-shell-header__nota')).toContainText('borrador guardado', {
    timeout: 45_000,
  });
  await expect(page).toHaveURL(/idPersona=\d+/);
  return parseIdPersonaFromUrl(page.url())!;
}

/** Domicilio, contrato, jornada, previsión y banco de un trabajador dependiente. */
export async function fillWizardDependienteCompleto(page: Page): Promise<void> {
  await fillDomicilio(page);

  // Un alta nueva trae la fecha de hoy; un borrador retomado sin fechas las pide.
  await selectWizardStepByIndex(page, 2);
  const hoy = new Date().toLocaleDateString('en-CA');
  await fillCalendarInputByHostId(page, 'empleado-fecha-ingreso', hoy);
  await fillCalendarInputByHostId(page, 'empleado-fecha-contrato', hoy);
  await elegirOpcion(page, /Indefinido/i);
  await pickFirstSearchSelectOption(page, 'empleado-departamento');
  await pickFirstSearchSelectOption(page, 'empleado-sucursal');
  await pickFirstSearchSelectOption(page, 'empleado-centro-costo');
  await page.locator('#empleado-cargo').fill('Analista de prueba');

  await selectWizardStepByIndex(page, 3);
  await pickFirstSearchSelectOption(page, 'empleado-tipo-jornada');
  await page.locator('#empleado-horas-semanales').fill('42');
  await page.locator('#empleado-dias-semanales').fill('5');
  await page.locator('#empleado-distribucion-jornada').fill('Lunes a viernes');
  await page.locator('#empleado-tiempo-colacion').fill('60');
  await page.locator('#empleado-sueldo-base').fill('850000');
  await pickFirstSearchSelectOption(page, 'empleado-id-moneda');
  await pickFirstSearchSelectOption(page, 'empleado-tipo-gratificacion');

  await selectWizardStepByIndex(page, 5);
  await elegirOpcion(page, /^AFP/i);
  await pickFirstSearchSelectOption(page, 'empleado-afp');
  await pickSearchSelectOption(page, 'empleado-salud', /Fonasa/i);

  await fillBanco(page);
}

/** Cambia a boleta de honorarios y completa servicio, monto, domicilio y banco. */
export async function fillWizardHonorariosMinimo(page: Page): Promise<void> {
  await fillDomicilio(page);
  await selectRelacionHonorarios(page);
  await pickFirstSearchSelectOption(page, 'empleado-sucursal');
  await pickFirstSearchSelectOption(page, 'empleado-centro-costo');
  await page.locator('#empleado-cargo').fill('Asesoría de prueba');
  await selectWizardStepByIndex(page, 3);
  await page.locator('#empleado-sueldo-base').fill('500000');
  await pickFirstSearchSelectOption(page, 'empleado-id-moneda');
  await fillBanco(page);
}

export async function selectRelacionHonorarios(page: Page): Promise<void> {
  await selectWizardStepByIndex(page, 2);
  await elegirOpcion(page, 'Boleta de honorarios');
  const dialogo = page.getByRole('dialog', { name: 'Cambiar a boleta de honorarios' });
  await dialogo.getByRole('button', { name: 'Confirmar cambio' }).click();
  await expect(dialogo).toBeHidden();
}

export async function selectWizardResumenStep(page: Page): Promise<void> {
  await selectWizardStepByIndex(page, (await pasosDelMapa(page).count()) - 1);
}

/** Va al resumen, pide finalizar y confirma. */
export async function finalizarAlta(page: Page): Promise<void> {
  await selectWizardResumenStep(page);
  await accionFinal(page).click();
  const dialogo = page.getByRole('dialog', { name: /^Finalizar/ });
  await dialogo.getByRole('button', { name: /^Finalizar/ }).click();
}

export async function expectFinalizarAltaExito(page: Page): Promise<void> {
  await expect(page.getByRole('dialog', { name: 'Empleado registrado correctamente' })).toBeVisible(
    { timeout: 60_000 },
  );
}

async function fillDomicilio(page: Page): Promise<void> {
  await selectWizardStepByIndex(page, 1);
  await page.locator('#empleado-direccion').fill('Calle Ficticia');
  await page.locator('#empleado-numero-direccion').fill('200');
  await pickFirstSearchSelectOption(page, 'empleado-comuna');
}

async function fillBanco(page: Page): Promise<void> {
  await selectWizardStepByIndex(page, 7);
  await pickFirstSearchSelectOption(page, 'empleado-banco');
  await pickFirstSearchSelectOption(page, 'empleado-tipo-cuenta');
  // Único por corrida: `uq_cuenta_bancaria_numero` rechaza repetidos.
  const numero = String(Date.now() % 1_000_000_000).padStart(9, '0');
  await page.locator('#empleado-numero-cuenta').fill(numero);
}
