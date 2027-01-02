import { TestBed } from '@angular/core/testing';

import { HaberesDescuentosService } from '../../../haberes-descuentos/services/haberes-descuentos.service';
import { NominaVigenciaCalculoService } from '../../services/nomina-vigencia-calculo.service';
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

  const vigencia = { prepararCambio: vi.fn(), exigirMesAbierto: vi.fn() };

  beforeEach(() => {
    vigencia.prepararCambio.mockReset();
    vigencia.exigirMesAbierto.mockReset();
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
        { provide: NominaVigenciaCalculoService, useValue: vigencia },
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

  describe('la nómina del mes', () => {
    const aprobada = { estado: 'aprobada' as const, aprobadoPor: 'usuario-1' };

    it('lo ya autorizado pide calcular de nuevo; lo pendiente, solo que el mes esté abierto', async () => {
      await service.crearNovedad(crearInput(), aprobada);
      expect(vigencia.prepararCambio).toHaveBeenCalledWith('2026-05', 10, expect.any(String));

      vigencia.prepararCambio.mockClear();
      await service.crearNovedad(crearInput(), { estado: 'pendiente_revision' });
      expect(vigencia.prepararCambio).not.toHaveBeenCalled();
      expect(vigencia.exigirMesAbierto).toHaveBeenCalledWith('2026-05', 10);
    });

    it('editar, observar, anular y autorizar también', async () => {
      repository.obtenerPorId.mockResolvedValue(novedad({ estado: 'aprobada' }));
      await service.actualizarNovedad(1, { monto: 2000 });
      await service.rechazarNovedad(1, 'Monto repetido');
      await service.anularNovedad(1);
      repository.obtenerPorId.mockResolvedValue(novedad({ estado: 'pendiente_revision' }));
      await service.autorizarNovedad(1, 'usuario-1');
      expect(vigencia.prepararCambio).toHaveBeenCalledTimes(4);
    });

    it('con el mes cerrado no guarda', async () => {
      vigencia.prepararCambio.mockRejectedValue(new Error('La nómina ya está cerrada'));
      await expect(service.crearNovedad(crearInput(), aprobada)).rejects.toThrow('cerrada');
      expect(repository.crear).not.toHaveBeenCalled();
    });

    it('lo que nunca entró al sueldo se puede anular igual', async () => {
      repository.obtenerPorId.mockResolvedValue(novedad({ estado: 'pendiente_revision' }));
      await service.anularNovedad(1);
      expect(vigencia.prepararCambio).not.toHaveBeenCalled();
      expect(repository.anular).toHaveBeenCalled();
    });
  });

  describe('dos ausencias en los mismos días', () => {
    const ausencia = {
      idConcepto: null,
      categoria: 'ausencia_descuento_tiempo' as const,
      tipoMovimiento: 'descuento' as const,
      monto: null,
      cantidad: 2,
      unidad: 'dias',
      fechaEvento: '2026-05-05',
      codigoMotivoAusencia: 'AUSENCIA_INJUSTIFICADA',
    };

    it('no guarda la segunda ni toca la nómina', async () => {
      repository.listarPorPeriodoYPersona.mockResolvedValue([
        novedad({ ...ausencia, estado: 'aprobada' }),
      ]);
      await expect(service.crearNovedad(crearInput(ausencia))).rejects.toThrow(
        'Ya tiene registrado «Ausencia injustificada» del 05-05-2026 al 06-05-2026',
      );
      expect(repository.crear).not.toHaveBeenCalled();
      expect(vigencia.exigirMesAbierto).not.toHaveBeenCalled();
    });

    it('una anulada no estorba, y al editar no choca consigo misma', async () => {
      const propia = novedad({ ...ausencia, estado: 'aprobada' });
      repository.obtenerPorId.mockResolvedValue(propia);
      repository.listarPorPeriodoYPersona.mockResolvedValue([
        propia,
        novedad({ ...ausencia, idNovedad: 2, estado: 'anulada' }),
      ]);
      await service.actualizarNovedad(1, { cantidad: 3 });
      expect(repository.actualizar).toHaveBeenCalled();
    });

    it('entre dos pendientes se puede autorizar una; la otra ya no', async () => {
      const una = novedad({ ...ausencia, estado: 'pendiente_revision' });
      const otra = { ...una, idNovedad: 2 };
      repository.obtenerPorId.mockResolvedValue(una);
      repository.listarPorPeriodoYPersona.mockResolvedValue([una, otra]);
      await service.autorizarNovedad(1, 'usuario-1');
      expect(repository.cambiarEstado).toHaveBeenCalledTimes(1);

      repository.obtenerPorId.mockResolvedValue(otra);
      repository.listarPorPeriodoYPersona.mockResolvedValue([{ ...una, estado: 'aprobada' }, otra]);
      await expect(service.autorizarNovedad(2, 'usuario-1')).rejects.toThrow('Ya tiene registrado');
    });
  });
});
