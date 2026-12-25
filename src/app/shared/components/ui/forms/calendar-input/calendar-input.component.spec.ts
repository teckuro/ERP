import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CalendarInputComponent } from './calendar-input.component';

function crear(min = ''): { componente: CalendarInputComponent; elemento: HTMLElement } {
  const fixture = TestBed.createComponent(CalendarInputComponent);
  fixture.componentRef.setInput('min', min);
  fixture.detectChanges();
  return { componente: fixture.componentInstance, elemento: fixture.nativeElement as HTMLElement };
}

const escape = (): KeyboardEvent => new KeyboardEvent('keydown', { key: 'Escape', bubbles: true });

describe('CalendarInputComponent', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 25, 12));
  });
  afterEach(() => vi.useRealTimers());

  it('abre en el primer mes que se puede elegir', () => {
    const { componente } = crear('2027-01-04');
    componente.openCalendar();
    expect([componente.visibleDate.getFullYear(), componente.visibleDate.getMonth()]).toEqual([
      2027, 0,
    ]);
  });

  it('abre en el mes de la fecha escrita, aunque haya un mínimo', () => {
    const { componente } = crear('2027-01-04');
    componente.writeValue('2027-03-10');
    componente.openCalendar();
    expect(componente.visibleDate.getMonth()).toBe(2);
  });

  it('sin fecha ni mínimo futuro abre en el mes actual', () => {
    const { componente } = crear('2020-01-01');
    componente.openCalendar();
    expect(componente.visibleDate.getMonth()).toBe(11);
  });

  it('Escape cierra solo el calendario abierto y no llega al panel', () => {
    const { componente, elemento } = crear();
    const panel = vi.fn();
    document.body.appendChild(elemento);
    document.addEventListener('keydown', panel);
    try {
      componente.openCalendar();
      elemento.querySelector('input')?.dispatchEvent(escape());
      expect(componente.open).toBe(false);
      expect(panel).not.toHaveBeenCalled();

      elemento.querySelector('input')?.dispatchEvent(escape());
      expect(panel).toHaveBeenCalledTimes(1);
    } finally {
      document.removeEventListener('keydown', panel);
      elemento.remove();
    }
  });
});
