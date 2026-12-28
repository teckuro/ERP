import { TestBed } from '@angular/core/testing';

import { HaberesDescuentosService } from '../../../haberes-descuentos/services/haberes-descuentos.service';
import { NovedadesMensualesRepository } from '../data-access/novedades-mensuales.repository';
import type { CrearNovedadMensualInput, NovedadMensual } from '../models/novedad-mensual.model';
import { NovedadesMensualesService } from './novedades-mensuales.service';

function novedad(over: Partial<NovedadMensual> = {}): NovedadMensual {
  return {
    idNovedad: 1,
    periodo: '2026-05',
    idPersona: 10,
    idContrato: null,
    idConcepto: 20,
    categoria: 'haber_variable',
    tipoMovimiento: 'haber',
    cantidad: null,
    unidad: null,
    monto: 1000,
    moneda: 'CLP',
    origen: 'manual',
    fechaEvento: null,
    estado: 'borrador',
    observacion: null,
    referenciaExterna: null,
    codigoMotivoAusencia: null,
    idLicencia: null,
    creadoPor: null,
    aprobadoPor: null,
    fechaAprobacion: null,
    fechaCreacion: '2026-05-01T00:00:00.000Z',
    fechaActualizacion: '2026-05-01T00:00:00.000Z',
    ...over,
  };
}

function crearInput(over: Partial<CrearNovedadMensualInput> = {}): CrearNovedadMensualInput {
  return {
    periodo: '2026-05',
    idPersona: 10,
    idConcepto: 20,
    categoria: 'haber_variable',
    tipoMovimiento: 'haber',
    monto: 1000,
    ...over,
  };
}

describe('NovedadesMensualesService', () => {
  let service: NovedadesMensualesService;
  let repository: {
    listarPorPeriodo: ReturnType<typeof vi.fn>;
    listarPorPeriodoYPersona: ReturnType<typeof vi.fn>;
    obtenerPorId: ReturnType<typeof vi.fn>;
    crear: ReturnType<typeof vi.fn>;
    actualizar: ReturnType<typeof vi.fn>;
    cambiarEstado: ReturnType<typeof vi.fn>;
    anular: ReturnType<typeof vi.fn>;
    eliminarSoloBorrador: ReturnType<typeof vi.fn>;
  };
  let haberesDescuentosService: {
    resolverSnapshotConceptoParaMovimientoVariableManual: ReturnType<typeof vi.fn>;
    esConceptoDeHorasExtra: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    repository = {
      listarPorPeriodo: vi.fn().mockResolvedValue([]),
      listarPorPeriodoYPersona: vi.fn().mockResolvedValue([]),
      obtenerPorId: vi.fn(),
      crear: vi.fn(),
      actualizar: vi.fn(),
      cambiarEstado: vi.fn(),
      anular: vi.fn(),
      eliminarSoloBorrador: vi.fn(),
    };
    haberesDescuentosService = {
      esConceptoDeHorasExtra: vi.fn().mockResolvedValue(false),
      resolverSnapshotConceptoParaMovimientoVariableManual: vi.fn().mockResolvedValue({
        tipo: 'HABER',
        calculoAutomatico: false,
        esSistema: false,
        codigo: 'BONO',
        nombre: 'Bono',
      }),
    };

    TestBed.configureTestingModule({
      providers: [
        NovedadesMensualesService,
        { provide: NovedadesMensualesRepository, useValue: repository },
        { provide: HaberesDescuentosService, useValue: haberesDescuentosService },
      ],
    });
    service = TestBed.inject(NovedadesMensualesService);
  });

  it('listar por periodo delega en repository', async () => {
    repository.listarPorPeriodo.mockResolvedValue([novedad()]);

    const result = await service.listarNovedadesPeriodo('2026-05');

    expect(repository.listarPorPeriodo).toHaveBeenCalledWith('2026-05');
    expect(result).toHaveLength(1);
  });

  it('crear novedad llama repository con datos normalizados', async () => {
    repository.crear.mockImplementation(async (input: CrearNovedadMensualInput) =>
      novedad({ periodo: input.periodo, moneda: input.moneda ?? 'CLP' }),
    );

    await service.crearNovedad(crearInput({ periodo: ' 2026-05 ', moneda: 'clp' }));

    const arg = repository.crear.mock.calls[0][0] as CrearNovedadMensualInput;
    expect(arg.periodo).toBe('2026-05');
    expect(arg.moneda).toBe('CLP');
    expect(haberesDescuentosService.resolverSnapshotConceptoParaMovimientoVariableManual).toHaveBeenCalled();
  });

  it('sin monto solo autoriza horas si el concepto es de horas extra', async () => {
    const enHoras = { monto: null, cantidad: 6, unidad: 'horas' };
    const aprobada = { estado: 'aprobada' as const, aprobadoPor: 'usuario-1' };
    repository.obtenerPorId.mockResolvedValue(
      novedad({ ...enHoras, estado: 'pendiente_revision' }),
    );

    await expect(service.crearNovedad(crearInput(enHoras), aprobada)).rejects.toThrow('monto');
    await expect(service.autorizarNovedad(1, 'usuario-1')).rejects.toThrow('monto');
    await expect(service.aprobarNovedad(1, 'usuario-1')).rejects.toThrow('monto');
    expect(repository.crear).not.toHaveBeenCalled();
    expect(repository.cambiarEstado).not.toHaveBeenCalled();

    haberesDescuentosService.esConceptoDeHorasExtra.mockResolvedValue(true);
    await service.crearNovedad(crearInput(enHoras), aprobada);
    await service.autorizarNovedad(1, 'usuario-1');
    expect(haberesDescuentosService.esConceptoDeHorasExtra).toHaveBeenCalledWith(20);
    expect(repository.crear).toHaveBeenCalledTimes(1);
    expect(repository.cambiarEstado).toHaveBeenCalledTimes(1);
  });

  it('aprobar valida transicion', async () => {
    repository.obtenerPorId.mockResolvedValue(novedad({ estado: 'pendiente_revision', monto: 1000 }));
    repository.cambiarEstado.mockResolvedValue(novedad({ estado: 'aprobada' }));

    await service.aprobarNovedad(1, '00000000-0000-0000-0000-000000000001');

    expect(repository.cambiarEstado).toHaveBeenCalledWith(1, 'aprobada', {
      aprobadoPor: '00000000-0000-0000-0000-000000000001',
    });
  });

  it('autoriza un movimiento observado pasando por los estados que exige la base', async () => {
    let actual = novedad({ estado: 'rechazada', observacion: 'Monto repetido' });
    repository.obtenerPorId.mockImplementation(async () => actual);
    repository.cambiarEstado.mockImplementation(async (_id: number, estado: NovedadMensual['estado']) => {
      actual = { ...actual, estado };
      return actual;
    });

    await service.autorizarNovedad(1, 'usuario-1', 'Está correcto');

    expect(repository.cambiarEstado.mock.calls.map((llamada) => llamada[1])).toEqual([
      'borrador',
      'pendiente_revision',
      'aprobada',
    ]);
  });

  it('rechazar exige observacion', async () => {
    repository.obtenerPorId.mockResolvedValue(novedad({ estado: 'pendiente_revision' }));

    await expect(service.rechazarNovedad(1, '')).rejects.toThrow(/por qué observa/);
    expect(repository.cambiarEstado).not.toHaveBeenCalled();
  });

  it('anular no permite calculada', async () => {
    repository.obtenerPorId.mockResolvedValue(novedad({ estado: 'calculada' }));

    await expect(service.anularNovedad(1, 'error')).rejects.toThrow(/ya calculado/);
    expect(repository.anular).not.toHaveBeenCalled();
  });

  it('actualizar no permite editar calculada', async () => {
    repository.obtenerPorId.mockResolvedValue(novedad({ estado: 'calculada' }));

    await expect(service.actualizarNovedad(1, { monto: 2000 })).rejects.toThrow(/ya calculado/);
    expect(repository.actualizar).not.toHaveBeenCalled();
  });

  it('eliminar borra una novedad en borrador', async () => {
    repository.obtenerPorId.mockResolvedValue(novedad({ estado: 'borrador' }));

    await service.eliminarSoloBorrador(1);

    expect(repository.eliminarSoloBorrador).toHaveBeenCalledWith(1);
  });

  it('eliminar no permite una novedad aprobada', async () => {
    repository.obtenerPorId.mockResolvedValue(novedad({ estado: 'aprobada' }));

    await expect(service.eliminarSoloBorrador(1)).rejects.toThrow(/borrador/);
    expect(repository.eliminarSoloBorrador).not.toHaveBeenCalled();
  });
});
