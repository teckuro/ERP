import { Component, DestroyRef, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { bindShellPageContext } from '../../../../layout/shell-page-context.binding';
import { ShellPageContextService } from '../../../../layout/shell-page-context.service';
import { PanelLateralComponent } from '../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import { VentanaFlujoContainer } from './ventana-flujo-container';

const cerrarPropio = vi.fn();
const guardar = vi.fn();

@Component({
  template: `<a id="fuera" href="/remuneraciones/conceptos">Conceptos</a>`,
})
class AltaPrueba {
  constructor() {
    bindShellPageContext(
      inject(DestroyRef),
      () => ({
        breadcrumbs: [{ label: 'Empleados' }, { label: 'Ficha nueva' }],
        nota: 'Paso 1 de 10',
        primaryAction: { label: 'Guardar borrador', actionId: 'guardar' },
        cerrar: { label: 'Cerrar el alta', ejecutar: cerrarPropio },
      }),
      { onPrimaryAction: guardar },
    );
  }
}

@Component({
  imports: [PanelLateralComponent],
  template: `<app-panel-lateral titulo="Nuevo finiquito" />`,
})
class ConPanelPrueba {}

@Component({ template: 'Saldos' })
class SaldosPrueba {}

@Component({ template: '' })
class FichaPrueba {}

describe('VentanaFlujoContainer', () => {
  let harness: RouterTestingHarness;

  const host = () => harness.fixture.nativeElement as HTMLElement;
  const por = (id: string) => host().querySelector<HTMLElement>(`[data-testid="${id}"]`);
  const escape = () => {
    const evento = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    document.dispatchEvent(evento);
    return harness.fixture.whenStable();
  };

  async function abrir(url: string): Promise<void> {
    await harness.navigateByUrl(url);
    await harness.fixture.whenStable();
  }

  beforeEach(async () => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: 'empleados/nuevo',
            component: VentanaFlujoContainer,
            children: [{ path: '', component: AltaPrueba }],
          },
          {
            path: 'empleados/:id/vacaciones',
            component: VentanaFlujoContainer,
            data: { titulo: 'Vacaciones', pestana: 'vacaciones' },
            children: [{ path: '', component: SaldosPrueba }],
          },
          {
            path: 'empleados/:id/finiquito',
            component: VentanaFlujoContainer,
            data: { titulo: 'Finiquitos' },
            children: [{ path: '', component: ConPanelPrueba }],
          },
          { path: 'empleados/:id', component: FichaPrueba },
        ]),
      ],
    });
    harness = await RouterTestingHarness.create();
  });

  it('muestra lo que publica la pantalla sin tocar la cabecera de la aplicación', async () => {
    await abrir('/empleados/nuevo');

    expect(host().querySelector('h2')?.textContent).toBe('Ficha nueva');
    expect(por('ventana-nota')?.textContent).toBe('Paso 1 de 10');
    expect(TestBed.inject(ShellPageContextService).breadcrumbs()).toEqual([]);

    por('guardar')?.click();
    expect(guardar).toHaveBeenCalledOnce();
  });

  it('cierra como lo pide la pantalla, para que pregunte por lo escrito', async () => {
    await abrir('/empleados/nuevo');

    expect(por('ventana-cerrar')?.getAttribute('aria-label')).toBe('Cerrar el alta');
    por('ventana-cerrar')?.click();
    expect(cerrarPropio).toHaveBeenCalledOnce();
  });

  it('sin cierre propio vuelve a la ficha, en la pestaña desde la que se abrió', async () => {
    await abrir('/empleados/7/vacaciones?contrato=10');

    expect(host().querySelector('h2')?.textContent).toBe('Vacaciones');
    por('ventana-cerrar')?.click();
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/empleados/7?pestana=vacaciones');
  });

  it('los paneles de adentro van al centro; fuera de la ventana siguen a la derecha', async () => {
    await abrir('/empleados/7/finiquito');
    expect(host().querySelector('.panel-lateral--centrado')).not.toBeNull();

    const suelto = TestBed.createComponent(ConPanelPrueba);
    suelto.detectChanges();
    expect(suelto.nativeElement.querySelector('.panel-lateral--centrado')).toBeNull();
  });

  it('Escape cierra la ventana, salvo que haya un panel abierto adentro', async () => {
    await abrir('/empleados/7/finiquito?contrato=10');
    await escape();
    expect(TestBed.inject(Router).url).toBe('/empleados/7/finiquito?contrato=10');

    await abrir('/empleados/7/vacaciones');
    await escape();
    expect(TestBed.inject(Router).url).toBe('/empleados/7?pestana=vacaciones');
  });

  it('un enlace a otro módulo se abre en otra pestaña del navegador', async () => {
    const abrirPestana = vi.spyOn(window, 'open').mockReturnValue(null);
    await abrir('/empleados/nuevo');

    host().querySelector<HTMLElement>('#fuera')?.click();

    expect(abrirPestana).toHaveBeenCalledWith(
      expect.stringMatching(/\/remuneraciones\/conceptos$/),
      '_blank',
      'noopener',
    );
    abrirPestana.mockRestore();
  });
});
