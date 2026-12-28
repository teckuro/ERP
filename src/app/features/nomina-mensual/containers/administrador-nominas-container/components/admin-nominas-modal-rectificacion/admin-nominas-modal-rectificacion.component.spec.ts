import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CambiosSinGuardarService } from '../../../../../../core/cambios-sin-guardar/cambios-sin-guardar.service';
import type { NominaPeriodoResumen } from '../../../../models/nomina-periodo.models';
import { NominaPeriodoService } from '../../../../services/nomina-periodo.service';
import { AdminNominasModalRectificacionComponent } from './admin-nominas-modal-rectificacion.component';

const servicio = {
  previsualizarRectificacion: vi.fn(),
  confirmarRectificacion: vi.fn(),
  obtenerCabeceraNomina: vi.fn(),
};

/** Modal con un motivo escrito y listo para confirmar. */
async function conMotivoEscrito() {
  TestBed.configureTestingModule({
    providers: [{ provide: NominaPeriodoService, useValue: servicio }],
  });
  // Se prueba la lógica, no la plantilla.
  TestBed.overrideComponent(AdminNominasModalRectificacionComponent, {
    set: { template: '', imports: [], styles: [], styleUrl: undefined, templateUrl: undefined },
  });
  const fixture = TestBed.createComponent(AdminNominasModalRectificacionComponent);
  fixture.componentRef.setInput('nominaOrigen', { id: 'n1' } as NominaPeriodoResumen);
  fixture.detectChanges();
  const modal = fixture.componentInstance;
  modal.onMotivoInput('Bono omitido');
  await vi.waitFor(() => expect(modal.puedeConfirmar()).toBe(true));
  return { modal, cambios: TestBed.inject(CambiosSinGuardarService) };
}

describe('AdminNominasModalRectificacionComponent: cambios sin guardar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    servicio.previsualizarRectificacion.mockResolvedValue({
      puedeCrear: true,
      fingerprint: 'f1',
      trabajadorIdsSeleccionados: [1],
    });
    servicio.confirmarRectificacion.mockResolvedValue({ idNominaPeriodo: 'n2' });
    servicio.obtenerCabeceraNomina.mockResolvedValue({ id: 'n2' });
  });

  it('al crearla ya está guardada: quien la recibe puede cambiar de pantalla sin pregunta', async () => {
    const { modal, cambios } = await conMotivoEscrito();
    expect(cambios.hayCambios()).toBe(true);
    const alCrear = vi.fn(() => cambios.hayCambios());
    modal.creada.subscribe(alCrear);

    await modal.confirmar();

    expect(alCrear).toHaveReturnedWith(false);
  });

  it('si no se pudo crear, lo escrito sigue contando', async () => {
    const { modal, cambios } = await conMotivoEscrito();
    servicio.confirmarRectificacion.mockRejectedValue(new Error('x'));

    await modal.confirmar();

    expect(modal.error()).toBeTruthy();
    expect(cambios.hayCambios()).toBe(true);
  });
});
