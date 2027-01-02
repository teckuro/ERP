import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { NominaPeriodoRepository } from '../data-access/nomina-periodo.repository';
import { crearNomina } from '../models/nomina-periodo.models';
import { NominaVigenciaCalculoService } from './nomina-vigencia-calculo.service';

describe('NominaVigenciaCalculoService', () => {
  const repo = {
    listarNominasDePersona: vi.fn(),
    obtenerNominaCompleta: vi.fn(),
    transicionarEstado: vi.fn(),
    invalidarCalculo: vi.fn(),
    registrarEventoAuditoria: vi.fn(),
  };
  const fila = { id: 'n1', estado: 'calculada', naturaleza: 'liquidacion_legal', calculoVigente: true };
  let servicio: NominaVigenciaCalculoService;

  beforeEach(() => {
    vi.resetAllMocks();
    repo.listarNominasDePersona.mockResolvedValue([fila]);
    repo.obtenerNominaCompleta.mockResolvedValue({
      ...crearNomina({ id: 'n1', periodo: '2026-12', empresaId: '1', empresaNombre: 'Demo' }),
      estado: 'calculada',
      versionEstado: 4,
      evidenciaCalculo: { versionCalculo: 1, calculoVigente: true },
    });
    TestBed.configureTestingModule({
      providers: [{ provide: NominaPeriodoRepository, useValue: repo }],
    });
    servicio = TestBed.inject(NominaVigenciaCalculoService);
  });

  it('una nómina calculada vuelve a revisión y pierde su cálculo', async () => {
    await servicio.prepararCambio('2026-12', 7, 'Movimiento nuevo.');
    expect(repo.listarNominasDePersona).toHaveBeenCalledWith('2026-12', 7);
    expect(repo.transicionarEstado).toHaveBeenCalledWith('n1', {
      estadoEsperado: 'calculada',
      estadoDestino: 'en_revision',
      versionEstadoEsperada: 4,
      motivo: 'Movimiento nuevo.',
    });
    expect(repo.invalidarCalculo).toHaveBeenCalledWith('n1');
    expect(repo.registrarEventoAuditoria).toHaveBeenCalledWith(
      expect.objectContaining({ accion: 'calculo_invalidado' }),
    );
  });

  it('con el mes cerrado no cambia nada y dice qué hacer', async () => {
    repo.listarNominasDePersona.mockResolvedValue([{ ...fila, estado: 'cerrada' }]);
    await expect(servicio.prepararCambio('2026-12', 7, 'x')).rejects.toThrow('Reabra la nómina');
    await servicio.recalcularAbiertas('2026-12', 7, 'x');
    expect(repo.invalidarCalculo).not.toHaveBeenCalled();
  });

  it('sin cálculo vigente no escribe nada', async () => {
    repo.listarNominasDePersona.mockResolvedValue([{ ...fila, calculoVigente: false }]);
    await servicio.prepararCambio('2026-12', 7, 'x');
    expect(repo.obtenerNominaCompleta).not.toHaveBeenCalled();
  });
});
