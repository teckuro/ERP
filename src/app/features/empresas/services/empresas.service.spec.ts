import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { EmpresaActivaService } from '../../../core/services/empresa-activa.service';
import { EmpresasRepository, type EmpresaLey16744Datos } from '../data-access/empresas.repository';
import { EmpresasService } from './empresas.service';

const datosMutual: EmpresaLey16744Datos = {
  id_empresa: 7,
  aplica_ley_16744: true,
  id_organismo_administrador_ley_16744: 4,
  tasa_adicional_diferenciada: 0,
  vigencia_inicio: null,
  vigencia_fin: null,
};

function crearServicio(opciones: {
  empresa: { idEmpresa: number } | null;
  datos?: EmpresaLey16744Datos | null;
  error?: Error;
}) {
  const obtenerDatosLey16744 = opciones.error
    ? vi.fn().mockRejectedValue(opciones.error)
    : vi.fn().mockResolvedValue(opciones.datos ?? null);
  TestBed.configureTestingModule({
    providers: [
      EmpresasService,
      { provide: EmpresasRepository, useValue: { obtenerDatosLey16744 } },
      {
        provide: EmpresaActivaService,
        useValue: { asegurarCargada: vi.fn().mockResolvedValue(opciones.empresa) },
      },
    ],
  });
  return { servicio: TestBed.inject(EmpresasService), obtenerDatosLey16744 };
}

describe('EmpresasService.obtenerIdMutualEmpresaActiva', () => {
  it('devuelve el organismo de la empresa activa vigente en el período', async () => {
    const { servicio, obtenerDatosLey16744 } = crearServicio({
      empresa: { idEmpresa: 7 },
      datos: datosMutual,
    });

    await expect(servicio.obtenerIdMutualEmpresaActiva('2026-05')).resolves.toBe(4);
    expect(obtenerDatosLey16744).toHaveBeenCalledWith(7);
  });

  it('null si la empresa no aplica Ley 16.744 o el período cae fuera de su vigencia', async () => {
    const noAplica = crearServicio({
      empresa: { idEmpresa: 7 },
      datos: { ...datosMutual, aplica_ley_16744: false },
    });
    await expect(noAplica.servicio.obtenerIdMutualEmpresaActiva('2026-05')).resolves.toBeNull();

    TestBed.resetTestingModule();
    const fueraDeVigencia = crearServicio({
      empresa: { idEmpresa: 7 },
      datos: { ...datosMutual, vigencia_fin: '2026-04-30' },
    });
    await expect(
      fueraDeVigencia.servicio.obtenerIdMutualEmpresaActiva('2026-05'),
    ).resolves.toBeNull();
  });

  it('sin empresa activa no consulta la base', async () => {
    const { servicio, obtenerDatosLey16744 } = crearServicio({ empresa: null });

    await expect(servicio.obtenerIdMutualEmpresaActiva('2026-05')).resolves.toBeNull();
    expect(obtenerDatosLey16744).not.toHaveBeenCalled();
  });

  it('propaga el error de lectura (quien llama decide cómo degradar)', async () => {
    const { servicio } = crearServicio({
      empresa: { idEmpresa: 7 },
      error: new Error('No tiene permisos para consultar los datos de mutual de la empresa.'),
    });

    await expect(servicio.obtenerIdMutualEmpresaActiva('2026-05')).rejects.toThrow();
  });
});

describe('EmpresasService.obtenerDatosLaboralesEmpresaActiva', () => {
  function crear(metodo: string | null) {
    TestBed.configureTestingModule({
      providers: [
        EmpresasService,
        {
          provide: EmpresasRepository,
          useValue: {
            obtenerDatosLey16744: vi.fn().mockResolvedValue(datosMutual),
            obtenerMetodoDescuentoAusencias: vi.fn().mockResolvedValue(metodo),
          },
        },
        {
          provide: EmpresaActivaService,
          useValue: { asegurarCargada: vi.fn().mockResolvedValue({ idEmpresa: 7 }) },
        },
      ],
    });
    return TestBed.inject(EmpresasService);
  }

  it('devuelve la mutual vigente y el método de ausencias de la empresa', async () => {
    await expect(crear('DIAS_MES').obtenerDatosLaboralesEmpresaActiva('2026-05')).resolves.toEqual({
      idMutual: 4,
      metodoDescuentoAusencias: 'DIAS_MES',
    });
  });

  it('sin método guardado usa base 30, igual que el cálculo', async () => {
    const datos = await crear(null).obtenerDatosLaboralesEmpresaActiva('2026-05');
    expect(datos?.metodoDescuentoAusencias).toBe('BASE_30');
  });
});
