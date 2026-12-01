import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { NominaMensualV2PasoMarcoComponent } from './nomina-mensual-v2-paso-marco.component';

function crear() {
  const fixture = TestBed.createComponent(NominaMensualV2PasoMarcoComponent);
  fixture.componentRef.setInput('titulo', 'Dotación del período');
  fixture.componentRef.setInput('tituloId', 'titulo-paso');
  return fixture;
}

describe('NominaMensualV2PasoMarcoComponent', () => {
  it('oculta las cifras en cero solo si así se pide', () => {
    const fixture = crear();
    fixture.componentRef.setInput('metricas', [
      { id: 'total', valor: 0, etiqueta: 'trabajadores' },
      { id: 'bloqueados', valor: 0, etiqueta: 'bloqueados', ocultarEnCero: true },
    ]);
    fixture.detectChanges();

    const texto = fixture.nativeElement.textContent as string;
    expect(texto).toContain('trabajadores');
    expect(texto).not.toContain('bloqueados');
  });

  it('anuncia el aviso según su tono y emite su acción', () => {
    const fixture = crear();
    const emitido = vi.fn();
    fixture.componentInstance.avisoAccion.subscribe(emitido);
    fixture.componentRef.setInput('avisos', [
      { id: 'carga', tono: 'bloqueo', texto: 'No se pudo cargar.', accion: 'Reintentar' },
    ]);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
    (fixture.nativeElement.querySelector('button') as HTMLButtonElement).click();
    expect(emitido).toHaveBeenCalledOnce();
  });
});
