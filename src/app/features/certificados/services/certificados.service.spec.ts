import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { VacacionesService } from '../../vacaciones/services/vacaciones.service';
import { datosFicticios, personaFicticia } from '../../vacaciones/testing/vacaciones.fixtures';
import { CertificadosRepository } from '../data-access/certificados.repository';
import { CertificadosService } from './certificados.service';

describe('CertificadosService', () => {
  const vacaciones = { cargarPersona: vi.fn() };
  let servicio: CertificadosService;

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: CertificadosRepository, useValue: {} },
        { provide: VacacionesService, useValue: vacaciones },
      ],
    });
    servicio = TestBed.inject(CertificadosService);
  });

  it('calcula el saldo con las reglas de Vacaciones', async () => {
    vacaciones.cargarPersona.mockResolvedValue(datosFicticios({ solicitudes: [] }));
    const saldo = await servicio.saldo(10, '2026-12-22');
    expect(vacaciones.cargarPersona).toHaveBeenCalledWith(10, '2026-12-22');
    expect(saldo.dias).toBeGreaterThan(0);
  });

  it('dice si falta el saldo de partida', async () => {
    vacaciones.cargarPersona.mockResolvedValue(
      datosFicticios({
        personas: [personaFicticia({ fechaInicio: '2015-01-01' })],
        solicitudes: [],
      }),
    );
    expect((await servicio.saldo(10, '2026-12-22')).faltaSaldo).toBe(true);
  });

  it('sin la persona no inventa un saldo', async () => {
    vacaciones.cargarPersona.mockResolvedValue(datosFicticios({ personas: [] }));
    await expect(servicio.saldo(10, '2026-12-22')).rejects.toThrow('saldo de vacaciones');
  });
});
