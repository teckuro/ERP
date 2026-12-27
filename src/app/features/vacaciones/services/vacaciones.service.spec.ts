import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { VacacionesRepository } from '../data-access/vacaciones.repository';
import { VacacionesService } from './vacaciones.service';

const contrato = {
  id_contrato: 10,
  id_sucursal: 1,
  fecha_inicio: '2022-03-01',
  fecha_termino: null,
  persona: {
    rut: '11111111',
    dv: '1',
    nombres: 'Ana',
    apellido_paterno: 'Prueba',
    apellido_materno: 'Rojas',
  },
};
const solicitud = {
  id_solicitud: 1,
  id_contrato: 10,
  desde: '2026-03-02',
  hasta: '2026-03-06',
  dias_habiles: 5,
  dias_anticipo: 0,
  acuerdo_anticipo: false,
  estado: 'aprobada',
  comentario: null,
  motivo: null,
  solicitada_el: '2026-02-01',
  comprobante_firmado_el: null,
};

describe('VacacionesService', () => {
  const repo = {
    listarContratos: vi.fn(),
    listarDatos: vi.fn(),
    listarSolicitudes: vi.fn(),
    listarFeriados: vi.fn(),
    listarSucursales: vi.fn(),
    listarAreas: vi.fn(),
    listarDiasPorMes: vi.fn(),
  };

  beforeEach(() => {
    vi.resetAllMocks();
    repo.listarContratos.mockResolvedValue([contrato]);
    repo.listarDatos.mockResolvedValue([]);
    repo.listarSolicitudes.mockResolvedValue([solicitud]);
    repo.listarFeriados.mockResolvedValue([]);
    repo.listarSucursales.mockResolvedValue([]);
    repo.listarAreas.mockResolvedValue(new Map([[10, 'Bodega']]));
    repo.listarDiasPorMes.mockResolvedValue([
      { id_solicitud: 1, id_contrato: 10, mes: '2026-03', dias: 3, suspendidos: 2 },
    ]);
    TestBed.configureTestingModule({
      providers: [{ provide: VacacionesRepository, useValue: repo }],
    });
  });

  it('une los datos y descuenta del saldo solo los días efectivos', async () => {
    const datos = await TestBed.inject(VacacionesService).cargar('2026-12-25');
    expect(repo.listarDiasPorMes).toHaveBeenCalledWith('2026-03-02', '2026-03-06', undefined);
    expect(datos.personas[0]).toMatchObject({ area: 'Bodega', nombre: 'Ana Prueba Rojas' });
    expect(datos.solicitudes[0]).toMatchObject({ diasHabiles: 5, diasEfectivos: 3 });
  });

  it('sin aprobadas no pide los días por mes', async () => {
    repo.listarSolicitudes.mockResolvedValue([{ ...solicitud, estado: 'pendiente' }]);
    await TestBed.inject(VacacionesService).cargar('2026-12-25');
    expect(repo.listarDiasPorMes).not.toHaveBeenCalled();
  });

  it('para una persona lee solo su contrato y los feriados', async () => {
    const datos = await TestBed.inject(VacacionesService).cargarPersona(10);
    expect(repo.listarContratos).toHaveBeenCalledWith(expect.any(String), 10);
    expect(repo.listarDatos).toHaveBeenCalledWith(10);
    expect(repo.listarSolicitudes).toHaveBeenCalledWith(10);
    expect(repo.listarDiasPorMes).toHaveBeenCalledWith('2026-03-02', '2026-03-06', 10);
    expect(repo.listarFeriados).toHaveBeenCalled();
    expect(repo.listarSucursales).not.toHaveBeenCalled();
    expect(datos.solicitudes[0].diasEfectivos).toBe(3);
  });
});
