import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { EmpresaActivaService } from '../../../core/services/empresa-activa.service';
import { EmpresasService } from '../../empresas/services/empresas.service';
import type { DatosEmpresaMes } from '../models/parametros-vista.model';
import { catalogosCompletos, crearVista, parametroOficial } from '../testing/parametros.fixtures';
import { DatosEmpresaParametrosService } from './datos-empresa-parametros.service';
import { ParametrosGeneralesService } from './parametros-generales.service';

const DATOS: DatosEmpresaMes = {
  caja: 1,
  idMutual: 1,
  tasaAdicional: 0,
  ausencias: 'DIAS_MES',
  gratificacion: true,
};

describe('DatosEmpresaParametrosService', () => {
  const parametros = {
    listar: vi.fn(),
    listarCatalogos: vi.fn(),
    obtenerClienteConfig: vi.fn(),
    obtenerUltimaClienteConfigHastaPeriodo: vi.fn(),
    obtenerPeriodoRemuneracion: vi.fn(),
    guardarClienteConfig: vi.fn(),
  };
  const empresas = { obtenerPorId: vi.fn(), cambiarReglasCalculo: vi.fn() };
  const empresaActiva = { asegurarCargada: vi.fn() };
  let service: DatosEmpresaParametrosService;

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: ParametrosGeneralesService, useValue: parametros },
        { provide: EmpresasService, useValue: empresas },
        { provide: EmpresaActivaService, useValue: empresaActiva },
      ],
    });
    service = TestBed.inject(DatosEmpresaParametrosService);
  });

  it('carga el mes, el anterior (aunque cambie de año) y la empresa', async () => {
    parametros.listar.mockImplementation(({ periodo }) =>
      Promise.resolve([parametroOficial({ periodo })]),
    );
    parametros.listarCatalogos.mockResolvedValue(catalogosCompletos());
    empresaActiva.asegurarCargada.mockResolvedValue({ idEmpresa: 7 });
    empresas.obtenerPorId.mockResolvedValue({ idEmpresa: 7 });

    const vista = await service.cargar('2027-01');

    expect(vista.actual.oficial?.periodo).toBe('2027-01');
    expect(vista.anterior.periodo).toBe('2026-12');
    expect(vista.empresa?.idEmpresa).toBe(7);
  });

  it('para saber si el mes está listo no pide el mes anterior ni la empresa', async () => {
    parametros.listar.mockResolvedValue([parametroOficial({ periodo: '2026-05' })]);
    parametros.listarCatalogos.mockResolvedValue(catalogosCompletos());
    parametros.obtenerPeriodoRemuneracion.mockResolvedValue({ estado: 'cerrado' });

    const estado = await service.cargarEstado('2026-05');

    expect(estado.actual.oficial?.periodo).toBe('2026-05');
    expect(estado.periodoRemuneracion?.estado).toBe('cerrado');
    expect(parametros.listar.mock.calls).toEqual([[{ periodo: '2026-05' }]]);
    expect(parametros.obtenerUltimaClienteConfigHastaPeriodo).not.toHaveBeenCalled();
    expect(empresas.obtenerPorId).not.toHaveBeenCalled();
  });

  it('guarda primero en la empresa, que es donde lee el cálculo, y después confirma el mes', async () => {
    await service.confirmar(crearVista(), DATOS, true);
    expect(empresas.cambiarReglasCalculo).toHaveBeenCalledWith(1, {
      idMutual: 1,
      tasaAdicional: 0,
      ausencias: 'DIAS_MES',
    });
    expect(parametros.guardarClienteConfig).toHaveBeenCalledWith(
      expect.objectContaining({ periodo: '2026-05', idCcafEntidad: 1, descuentosBasePorDia: true }),
    );
    expect(empresas.cambiarReglasCalculo.mock.invocationCallOrder[0]).toBeLessThan(
      parametros.guardarClienteConfig.mock.invocationCallOrder[0],
    );
  });

  it('si la empresa no se pudo guardar, el mes no queda confirmado', async () => {
    empresas.cambiarReglasCalculo.mockRejectedValue(new Error('42501'));
    await expect(service.confirmar(crearVista(), DATOS, true)).rejects.toThrow();
    expect(parametros.guardarClienteConfig).not.toHaveBeenCalled();
  });

  it('sin permiso de Empresas confirma el mes sin tocar la empresa', async () => {
    await service.confirmar(crearVista(), DATOS, false);
    expect(empresas.cambiarReglasCalculo).not.toHaveBeenCalled();
    expect(parametros.guardarClienteConfig).toHaveBeenCalled();
  });

  it('no confirma un mes sin datos oficiales', async () => {
    const vista = crearVista();
    vista.actual.oficial = null;
    await expect(service.confirmar(vista, DATOS, true)).rejects.toThrow('datos oficiales');
    expect(parametros.guardarClienteConfig).not.toHaveBeenCalled();
  });
});
