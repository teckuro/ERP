import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { HojasImpresionComponent } from './hojas-impresion.component';

describe('HojasImpresionComponent', () => {
  afterEach(() => vi.restoreAllMocks());

  it('imprime con un nombre sin datos personales, avisa al terminar y deja la página como estaba', async () => {
    const print = vi.fn();
    window.print = print;
    document.title = 'ERP';
    const fixture = TestBed.createComponent(HojasImpresionComponent);
    fixture.componentRef.setInput('hojas', []);
    fixture.componentRef.setInput('nombre', 'Liquidaciones 2026-11');
    const terminado = vi.fn();
    fixture.componentInstance.terminado.subscribe(terminado);
    fixture.detectChanges();
    await vi.waitFor(() => expect(print).toHaveBeenCalledOnce());

    expect(document.title).toBe('Liquidaciones 2026-11');
    expect(document.body.classList).toContain('imprimiendo-liquidaciones');
    window.dispatchEvent(new Event('afterprint'));
    expect(terminado).toHaveBeenCalledOnce();

    fixture.destroy();
    expect(document.title).toBe('ERP');
    expect(document.body.classList).not.toContain('imprimiendo-liquidaciones');
  });
});
