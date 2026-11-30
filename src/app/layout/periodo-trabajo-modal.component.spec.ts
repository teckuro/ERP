import { vi } from 'vitest';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { etiquetaPeriodoDesdeYm, PeriodoActivoService } from '../core/services/periodo-activo.service';
import { PeriodoTrabajoModalComponent } from './periodo-trabajo-modal.component';

describe('PeriodoTrabajoModalComponent', () => {
  let fixture: ComponentFixture<PeriodoTrabajoModalComponent>;
  let periodoYm: ReturnType<typeof signal<string>>;
  let setPeriodoYm: ReturnType<typeof vi.fn>;
  let cierres = 0;

  beforeEach(async () => {
    periodoYm = signal('2026-05');
    setPeriodoYm = vi.fn((ym: string) => periodoYm.set(ym));
    await TestBed.configureTestingModule({
      imports: [PeriodoTrabajoModalComponent],
      providers: [
        provideRouter([]),
        {
          provide: PeriodoActivoService,
          useValue: {
            periodoYm,
            etiqueta: () => etiquetaPeriodoDesdeYm(periodoYm()),
            setPeriodoYm,
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PeriodoTrabajoModalComponent);
    cierres = 0;
    fixture.componentInstance.cerrado.subscribe(() => cierres++);
    fixture.detectChanges();
    await new Promise((r) => setTimeout(r));
  });

  const query = <T extends Element>(selector: string): T | null =>
    fixture.nativeElement.querySelector(selector) as T | null;
  const mes = (indice: number) => query<HTMLButtonElement>(`[data-mes-index="${indice}"]`)!;
  const aplicar = () => query<HTMLButtonElement>('.erp-periodo-modal__btn.is-primario')!;

  it('abre como diálogo con el mes activo seleccionado y enfocado', () => {
    const dialogo = query<HTMLDialogElement>('dialog')!;
    expect(dialogo.hasAttribute('open')).toBe(true);
    expect(dialogo.getAttribute('aria-labelledby')).toBe('erp-periodo-modal-titulo');
    expect(mes(4).getAttribute('aria-pressed')).toBe('true');
    expect(document.activeElement).toBe(mes(4));
    expect(fixture.nativeElement.querySelectorAll('.erp-periodo-modal__trimestre')).toHaveLength(4);
  });

  it('Aplicar queda deshabilitado hasta elegir otro mes y no aplica al seleccionar', () => {
    expect(aplicar().disabled).toBe(true);
    mes(1).click();
    fixture.detectChanges();
    expect(setPeriodoYm).not.toHaveBeenCalled();
    expect(aplicar().disabled).toBe(false);
    expect(query('.erp-periodo-modal__resumen')?.textContent).toContain('Febrero 2026');
  });

  it('cambia de año, elige mes y aplica', () => {
    query<HTMLButtonElement>('[aria-label="Año anterior"]')!.click();
    fixture.detectChanges();
    expect(mes(4).getAttribute('aria-pressed')).toBe('false');
    mes(3).click();
    fixture.detectChanges();
    aplicar().click();
    expect(setPeriodoYm).toHaveBeenCalledWith('2025-04');
    expect(cierres).toBe(1);
  });

  it('Cancelar cierra sin aplicar', () => {
    mes(1).click();
    fixture.detectChanges();
    query<HTMLButtonElement>('.erp-periodo-modal__btn.is-secundario')!.click();
    expect(setPeriodoYm).not.toHaveBeenCalled();
    expect(cierres).toBe(1);
  });

  it('Escape (cancel nativo) cierra sin aplicar', () => {
    query('dialog')!.dispatchEvent(new Event('cancel', { cancelable: true }));
    expect(setPeriodoYm).not.toHaveBeenCalled();
    expect(cierres).toBe(1);
  });

  it('navega la grilla con flechas (abajo = siguiente trimestre)', async () => {
    mes(4).dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    fixture.detectChanges();
    await new Promise((r) => setTimeout(r));
    expect(document.activeElement).toBe(mes(7));
    expect(mes(7).getAttribute('tabindex')).toBe('0');
  });

  it('marca el mes de hoy con aria-current', () => {
    const hoy = new Date();
    if (hoy.getFullYear() === 2026) {
      expect(mes(hoy.getMonth()).getAttribute('aria-current')).toBe('date');
    }
  });
});
