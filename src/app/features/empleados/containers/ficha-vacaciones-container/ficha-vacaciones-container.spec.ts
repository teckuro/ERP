import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { datosFicticios, solicitudFicticia } from '../../../vacaciones/testing/vacaciones.fixtures';
import { VacacionesService } from '../../../vacaciones/services/vacaciones.service';
import { FichaVacacionesContainer } from './ficha-vacaciones-container';

describe('FichaVacacionesContainer', () => {
  const servicio = { cargarPersona: vi.fn() };

  async function abrir(idContrato = 10): Promise<HTMLElement> {
    const fixture = TestBed.createComponent(FichaVacacionesContainer);
    fixture.componentRef.setInput('idPersona', 7);
    fixture.componentRef.setInput('idContrato', idContrato);
    await fixture.whenStable();
    fixture.changeDetectorRef.markForCheck();
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(() => {
    servicio.cargarPersona.mockReset();
    TestBed.configureTestingModule({
      imports: [FichaVacacionesContainer],
      providers: [provideRouter([]), { provide: VacacionesService, useValue: servicio }],
    });
  });

  it('muestra saldo, cómo se forma, solicitudes y el enlace con el contrato', async () => {
    servicio.cargarPersona.mockResolvedValue(datosFicticios());
    const host = await abrir();

    expect(host.querySelector('[data-testid="ficha-vacaciones-saldo"]')?.textContent).toContain(
      'días hábiles',
    );
    expect(host.textContent).toContain('Ganados desde su ingreso');
    expect(host.textContent).toContain('Tomados o aprobados');
    expect(host.textContent).toContain('Por responder');
    expect(host.querySelector('a')?.getAttribute('href')).toBe('/empleados/7/vacaciones?contrato=10');
    // Solo el ícono que explica un aviso; ningún botón que cambie datos.
    expect(host.querySelector('button:not([popovertarget])')).toBeNull();
    expect(servicio.cargarPersona).toHaveBeenCalledWith(10);
  });

  it('sin vacaciones lo dice', async () => {
    servicio.cargarPersona.mockResolvedValue(datosFicticios({ solicitudes: [] }));
    const host = await abrir();

    expect(host.textContent).toContain('No tiene vacaciones programadas.');
    expect(host.textContent).toContain('No tiene solicitudes registradas.');
  });

  it('no mezcla las solicitudes de otro contrato', async () => {
    servicio.cargarPersona.mockResolvedValue(
      datosFicticios({ solicitudes: [solicitudFicticia({ idContrato: 99 })] }),
    );
    expect((await abrir()).textContent).toContain('No tiene solicitudes registradas.');
  });

  it('un contrato que Vacaciones no lista muestra el estado vacío', async () => {
    servicio.cargarPersona.mockResolvedValue(datosFicticios());
    expect((await abrir(55)).textContent).toContain('No hay vacaciones que mostrar.');
  });

  it('traduce el error de carga y permite reintentar', async () => {
    servicio.cargarPersona.mockRejectedValue({
      code: 'PGRST205',
      message: "Could not find the table 'public.vacacion_contrato'",
    });
    const host = await abrir();

    expect(host.querySelector('[role="alert"]')?.textContent).toContain('tablas necesarias');
    expect(host.textContent).not.toContain('public.vacacion_contrato');
    expect(host.querySelector('button')?.textContent?.trim()).toBe('Reintentar');
  });
});
