import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';

import type { PlazoMensual } from '../../../vencimientos/rules/plazos-regla.rules';
import type { PrincipalResumen } from '../../rules/resumen-principal.rules';
import { LineaPlazosComponent } from './linea-plazos.component';

const SUELDOS: PlazoMensual = {
  id: 'sueldos-2026-12',
  fecha: '2026-12-31',
  dias: 2,
  titulo: 'Pagar los sueldos de diciembre',
  corto: 'Pagar los sueldos de diciembre',
  obligacion: 'sueldos',
  periodo: '2026-12',
  destino: { ruta: '/pagos', queryParams: {} },
};
const PRINCIPAL: PrincipalResumen = {
  titulo: 'Quedan 2 días',
  monto: 2_744_821,
  detalle: 'Líquido total del mes.',
  accion: { label: 'Ir a Pagos', ruta: '/pagos' },
  etapa: 'pagos',
};

async function crear(entradas: {
  plazos: readonly PlazoMensual[] | null;
  principal: PrincipalResumen | null;
  error?: boolean;
}) {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(LineaPlazosComponent);
  fixture.componentRef.setInput('hoy', '2026-12-29');
  for (const [nombre, valor] of Object.entries(entradas)) {
    fixture.componentRef.setInput(nombre, valor);
  }
  await fixture.whenStable();
  return { fixture, el: fixture.nativeElement as HTMLElement };
}

describe('LineaPlazosComponent', () => {
  it('pone el principal sobre su día, con monto y botón', async () => {
    const { el } = await crear({ plazos: [SUELDOS], principal: PRINCIPAL });
    expect(el.querySelector<HTMLElement>('.principal')!.style.gridColumn).toBe('3 / -1');
    expect(el.querySelector('.monto')?.textContent).toBe('$2.744.821');
    expect(el.querySelector('.accion')?.getAttribute('href')).toBe('/pagos');
  });

  it('mientras lee no afirma nada', async () => {
    const { el } = await crear({ plazos: null, principal: PRINCIPAL });
    expect(el.textContent).toContain('Revisando los plazos');
    expect(el.querySelector('.accion')).toBeNull();
  });

  it('si falla lo dice, deja reintentar y mantiene la tarea del mes', async () => {
    const { fixture, el } = await crear({ plazos: null, principal: PRINCIPAL, error: true });
    const reintentar = vi.fn();
    fixture.componentInstance.reintentar.subscribe(reintentar);
    el.querySelector<HTMLButtonElement>('.reintentar')!.click();
    expect(reintentar).toHaveBeenCalledOnce();
    expect(el.querySelector('.accion')).not.toBeNull();
    expect(el.querySelector('app-regla-dias')).toBeNull();
  });

  it('sin plazos ni tareas lo dice', async () => {
    const { el } = await crear({ plazos: [], principal: null });
    expect(el.textContent).toContain('No quedan plazos');
  });
});
