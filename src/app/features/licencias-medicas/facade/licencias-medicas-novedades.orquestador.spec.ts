import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { NovedadesMensualesService } from '../../nomina-mensual/novedades/services/novedades-mensuales.service';
import type { NovedadDeLicencia } from '../models/licencia-medica.model';
import { LicenciasMedicasService } from '../services/licencias-medicas.service';
import { licenciaFicticia } from '../testing/licencias.fixtures';
import { LicenciasMedicasNovedadesOrquestador } from './licencias-medicas-novedades.orquestador';

const USUARIO = 'usuario-1';
const novedad = (datos: Partial<NovedadDeLicencia> = {}): NovedadDeLicencia => ({
  idNovedad: 50,
  idPersona: 1,
  periodo: '2026-12',
  cantidad: 12,
  fechaEvento: '2026-12-04',
  codigoMotivoAusencia: 'LICENCIA_MEDICA',
  estado: 'aprobada',
  ...datos,
});

describe('LicenciasMedicasNovedadesOrquestador', () => {
  const licencias = {
    obtener: vi.fn(),
    guardar: vi.fn(),
    confirmar: vi.fn(),
    marcarVinculadaNomina: vi.fn(),
    listarNovedadesVigentes: vi.fn(),
  };
  const novedades = { crearNovedad: vi.fn(), autorizarNovedad: vi.fn(), anularNovedad: vi.fn() };
  let orquestador: LicenciasMedicasNovedadesOrquestador;

  beforeEach(() => {
    vi.resetAllMocks();
    licencias.obtener.mockResolvedValue(licenciaFicticia());
    licencias.listarNovedadesVigentes.mockResolvedValue([]);
    TestBed.configureTestingModule({
      providers: [
        { provide: LicenciasMedicasService, useValue: licencias },
        { provide: NovedadesMensualesService, useValue: novedades },
      ],
    });
    orquestador = TestBed.inject(LicenciasMedicasNovedadesOrquestador);
  });

  it('crea un movimiento ya autorizado por cada mes y al final la marca en la nómina', async () => {
    licencias.obtener.mockResolvedValue(
      licenciaFicticia({
        tipo: 'accidente',
        fechaInicio: '2026-12-28',
        fechaTermino: '2027-01-03',
      }),
    );
    await orquestador.vincular(1, USUARIO);
    expect(novedades.crearNovedad.mock.calls).toEqual([
      [
        expect.objectContaining({
          periodo: '2026-12',
          cantidad: 4,
          tipoMovimiento: 'informativo',
          codigoMotivoAusencia: 'LICENCIA_ACCIDENTE',
          idLicencia: 1,
        }),
        { estado: 'aprobada', aprobadoPor: USUARIO },
      ],
      [expect.objectContaining({ periodo: '2027-01', cantidad: 3 }), expect.anything()],
    ]);
    expect(licencias.marcarVinculadaNomina).toHaveBeenCalledWith(1);
  });

  it('al reintentar no duplica: usa el que sirve, autoriza el pendiente y anula el viejo', async () => {
    licencias.listarNovedadesVigentes.mockResolvedValue([
      novedad({ estado: 'pendiente_revision' }),
      novedad({ idNovedad: 51, cantidad: 9 }),
    ]);
    await orquestador.vincular(1, USUARIO);
    expect(novedades.crearNovedad).not.toHaveBeenCalled();
    expect(novedades.autorizarNovedad).toHaveBeenCalledWith(50, USUARIO);
    expect(novedades.anularNovedad.mock.calls).toEqual([[51]]);
  });

  it('si un movimiento falla, no queda marcada en la nómina', async () => {
    novedades.crearNovedad.mockRejectedValue(new Error('sin red'));
    await expect(orquestador.vincular(1, USUARIO)).rejects.toThrow('sin red');
    expect(licencias.marcarVinculadaNomina).not.toHaveBeenCalled();
  });

  it('no vincula una cerrada por otra persona ni una incompleta', async () => {
    licencias.obtener.mockResolvedValueOnce(licenciaFicticia({ estado: 'rechazada' }));
    await expect(orquestador.vincular(1, USUARIO)).rejects.toThrow('ya está cerrada');
    licencias.obtener.mockResolvedValueOnce(licenciaFicticia({ folio: null }));
    await expect(orquestador.vincular(1, USUARIO)).rejects.toThrow('Complete');
    expect(licencias.confirmar).not.toHaveBeenCalled();
  });

  it('desvincular y rechazar quitan primero los movimientos', async () => {
    licencias.listarNovedadesVigentes.mockResolvedValue([novedad()]);
    await orquestador.desvincular(1);
    expect(licencias.guardar).toHaveBeenLastCalledWith({
      idLicencia: 1,
      estado: 'pendiente_revision',
    });
    await orquestador.rechazar(1, 'Duplicada');
    expect(licencias.guardar).toHaveBeenLastCalledWith({
      idLicencia: 1,
      estado: 'rechazada',
      observacion: 'Duplicada',
    });
    expect(novedades.anularNovedad).toHaveBeenCalledTimes(2);

    licencias.guardar.mockClear();
    novedades.anularNovedad.mockRejectedValueOnce(new Error('sin permiso'));
    await expect(orquestador.desvincular(1)).rejects.toThrow();
    expect(licencias.guardar).not.toHaveBeenCalled();
  });

  it('el subsidio se anota sin sacarla de la nómina', async () => {
    await orquestador.informarSubsidio(licenciaFicticia({ estado: 'vinculada_nomina' }), 150000);
    expect(licencias.guardar).toHaveBeenCalledWith({
      idLicencia: 1,
      estado: 'vinculada_nomina',
      montoSubsidio: 150000,
    });
  });
});
