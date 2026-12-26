import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { EmpresaActivaService } from '../../../core/services/empresa-activa.service';
import { SUPABASE_CLIENT } from '../../../core/services/supabase.service';
import { NominaPeriodoRepository } from '../data-access/nomina-periodo.repository';
import { NominaConsolidacionRepository } from '../data-access/nomina-consolidacion.repository';
import type {
  EstadoNomina,
  IncidenciaNomina,
  NominaPeriodo,
  NominaPeriodoResumen,
  SegmentoNomina,
} from '../models/nomina-periodo.models';
import { crearNomina, crearNominaResumen } from '../models/nomina-periodo.models';
import type {
  MovimientoNomina,
  MovimientoRecurrente,
} from '../models/movimiento-nomina.models';
import { NominaPeriodoService } from './nomina-periodo.service';
import { EmpleadosService } from '../../empleados/services/empleados.service';
import { HaberesDescuentosService } from '../../haberes-descuentos/services/haberes-descuentos.service';
import { ErpPermisosRemuneracionesService } from '../../../core/auth/erp-permisos-remuneraciones.service';
import { NominaFeatureGatesService } from './nomina-feature-gates.service';
import { tipoNominaPermitido } from '../rules/nomina-tipos-creacion.rules';

function nomina(overrides: Partial<NominaPeriodo> = {}): NominaPeriodo {
  return crearNomina({
    id: 'nom-1',
    periodo: '2026-06',
    empresaId: '7',
    empresaNombre: 'Demo',
    tipo: 'mensual',
    estado: 'dotacion_generada',
    segmentos: [],
    movimientos: [],
    incidencias: [],
    trabajadorIds: ['10', '11'],
    totalHaberes: 0,
    totalDescuentos: 0,
    totalLiquido: 0,
    createdAt: '2026-06-04T00:00:00.000Z',
    updatedAt: '2026-06-04T00:00:00.000Z',
    ...overrides,
  });
}

function segmento(overrides: Partial<SegmentoNomina> = {}): SegmentoNomina {
  return {
    id: 'seg-1',
    nominaPeriodoId: 'nom-1',
    nombre: 'Planta',
    tipo: 'planta',
    trabajadorIds: ['10', '11'],
    estado: 'borrador',
    totalTrabajadores: 2,
    totalIncidenciasCriticas: 0,
    totalAdvertencias: 0,
    ordinal: 1,
    createdAt: '2026-06-04T00:00:00.000Z',
    updatedAt: '2026-06-04T00:00:00.000Z',
    ...overrides,
  };
}

function recurrente(overrides: Partial<MovimientoRecurrente> = {}): MovimientoRecurrente {
  return {
    id: 'rec-1',
    empresaId: '7',
    tipo: 'BONO_FIJO',
    categoria: 'haber',
    monto: 50000,
    unidad: 'pesos',
    frecuencia: 'mensual',
    activoDesde: '2026-01-01',
    estado: 'activo',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

function fakeEmpresaActiva(idEmpresa: number | null) {
  const snap = idEmpresa != null
    ? signal({ idEmpresa, nombre: 'Demo', razonSocial: 'Demo S.A.', rut: '76', dv: 'K' })
    : signal(null);
  return {
    empresa: () => snap(),
    asegurarCargada: vi.fn().mockResolvedValue(snap()),
  } as unknown as EmpresaActivaService;
}

interface RepoMock {
  listarResumenes: ReturnType<typeof vi.fn>;
  obtenerCabecera: ReturnType<typeof vi.fn>;
  obtenerNominaCompleta: ReturnType<typeof vi.fn>;
  crear: ReturnType<typeof vi.fn>;
  actualizarEstado: ReturnType<typeof vi.fn>;
  transicionarEstado: ReturnType<typeof vi.fn>;
  invalidarCalculo: ReturnType<typeof vi.fn>;
  actualizarTotales: ReturnType<typeof vi.fn>;
  eliminarBorrador: ReturnType<typeof vi.fn>;
  eliminarNomina: ReturnType<typeof vi.fn>;
  actualizarUltimoPasoVisitado: ReturnType<typeof vi.fn>;
  actualizarMaximoPasoCompletado: ReturnType<typeof vi.fn>;
  listarSegmentos: ReturnType<typeof vi.fn>;
  obtenerSegmento: ReturnType<typeof vi.fn>;
  upsertSegmento: ReturnType<typeof vi.fn>;
  eliminarSegmento: ReturnType<typeof vi.fn>;
  listarRecurrentes: ReturnType<typeof vi.fn>;
  listarRecurrentesActivos: ReturnType<typeof vi.fn>;
  listarMovimientos: ReturnType<typeof vi.fn>;
  listarMovimientosDeTrabajador: ReturnType<typeof vi.fn>;
  listarMovimientosTrabajadoresPaginado: ReturnType<typeof vi.fn>;
  obtenerResumenMovimientos: ReturnType<typeof vi.fn>;
  obtenerMovimiento: ReturnType<typeof vi.fn>;
  insertarMovimientos: ReturnType<typeof vi.fn>;
  actualizarEstadoMovimiento: ReturnType<typeof vi.fn>;
  eliminarMovimiento: ReturnType<typeof vi.fn>;
  listarIncidencias: ReturnType<typeof vi.fn>;
  reemplazarIncidencias: ReturnType<typeof vi.fn>;
  sincronizarIncidenciasNomina: ReturnType<typeof vi.fn>;
  cerrarNominaRpc: ReturnType<typeof vi.fn>;
  listarEventosAuditoria: ReturnType<typeof vi.fn>;
  registrarEventoAuditoria: ReturnType<typeof vi.fn>;
  listarDotacionPaginada: ReturnType<typeof vi.fn>;
  previsualizarCreacion: ReturnType<typeof vi.fn>;
  confirmarCreacion: ReturnType<typeof vi.fn>;
}

function repoMock(): RepoMock {
  return {
    listarResumenes: vi.fn().mockResolvedValue([]),
    obtenerCabecera: vi.fn().mockResolvedValue(null),
    obtenerNominaCompleta: vi.fn().mockResolvedValue(null),
    crear: vi.fn(),
    actualizarEstado: vi.fn().mockResolvedValue(undefined),
    transicionarEstado: vi.fn().mockResolvedValue({}),
    invalidarCalculo: vi.fn().mockResolvedValue(undefined),
    actualizarTotales: vi.fn().mockResolvedValue(undefined),
    eliminarBorrador: vi.fn().mockResolvedValue(undefined),
    eliminarNomina: vi.fn().mockResolvedValue(undefined),
    actualizarUltimoPasoVisitado: vi.fn().mockResolvedValue(undefined),
    actualizarMaximoPasoCompletado: vi.fn().mockResolvedValue(undefined),
    listarSegmentos: vi.fn().mockResolvedValue([]),
    obtenerSegmento: vi.fn().mockResolvedValue(null),
    upsertSegmento: vi.fn(),
    eliminarSegmento: vi.fn().mockResolvedValue(undefined),
    listarRecurrentes: vi.fn().mockResolvedValue([]),
    listarRecurrentesActivos: vi.fn().mockResolvedValue([]),
    listarMovimientos: vi.fn().mockResolvedValue([]),
    listarMovimientosDeTrabajador: vi.fn().mockResolvedValue([]),
    listarMovimientosTrabajadoresPaginado: vi.fn().mockResolvedValue({ filas: [], total: 0 }),
    obtenerResumenMovimientos: vi.fn().mockResolvedValue({
      trabajadoresConMovimientos: 0,
      trabajadoresConPendientes: 0,
      totalHaberes: 0,
      totalDescuentos: 0,
      totalPendientes: 0,
      totalAplicados: 0,
    }),
    obtenerMovimiento: vi.fn().mockResolvedValue(null),
    insertarMovimientos: vi.fn().mockResolvedValue([]),
    actualizarEstadoMovimiento: vi.fn().mockResolvedValue(undefined),
    eliminarMovimiento: vi.fn().mockResolvedValue(undefined),
    listarIncidencias: vi.fn().mockResolvedValue([]),
    reemplazarIncidencias: vi.fn().mockResolvedValue(undefined),
    sincronizarIncidenciasNomina: vi.fn().mockResolvedValue(undefined),
    cerrarNominaRpc: vi.fn().mockResolvedValue(undefined),
    listarEventosAuditoria: vi.fn().mockResolvedValue([]),
    registrarEventoAuditoria: vi.fn(),
    listarDotacionPaginada: vi.fn().mockResolvedValue({ filas: [], total: 0 }),
    previsualizarCreacion: vi.fn().mockResolvedValue({
      periodo: '2026-06',
      tipo: 'mensual',
      naturaleza: 'liquidacion_legal',
      idEmpresa: 7,
      empresaNombre: 'Demo',
      codigoCiclo: '2026-06-MES',
      fechaInicio: '2026-06-01',
      fechaFin: '2026-06-30',
      plantillaCicloId: 'pl-1',
      incluidos: [],
      excluidos: [],
      conflictos: [],
      totales: { incluidos: 0, excluidos: 0, conflictos: 0 },
      puedeCrear: true,
      fingerprint: 'fp-1',
      generadoEn: '2026-06-15T00:00:00Z',
    }),
    confirmarCreacion: vi.fn().mockResolvedValue({
      idNominaPeriodo: 'nom-1',
      estado: 'borrador',
      versionEstado: 0,
      codigoCiclo: '2026-06-MES',
      fechaInicio: '2026-06-01',
      fechaFin: '2026-06-30',
      totalTrabajadores: 0,
      siguientePaso: 'dotacion',
      reutilizada: false,
    }),
  };
}

function permisosMock(opts?: { admin?: boolean; escribir?: boolean }) {
  const admin = opts?.admin ?? true;
  const escribir = opts?.escribir ?? true;
  return {
    exigirPermisoAdminNomina: vi.fn(() => {
      if (!admin) throw new Error('sin permiso admin');
    }),
    exigirPermisoEscrituraNomina: vi.fn(() => {
      if (!escribir) throw new Error('solo lectura');
    }),
    exigirPermisoRecargaParametrosBase: vi.fn(() => {
      if (!admin) throw new Error('sin permiso recarga');
    }),
    permisosNomina: () => ({
      puedeVerNomina: true,
      puedeCrearNomina: escribir,
      puedeEditarNomina: escribir,
      puedeEliminarNomina: admin,
      puedeReabrirNomina: admin,
      puedeCerrarNomina: admin,
      puedeRecargarParametrosBase: admin,
    }),
  };
}

function featureGatesMock(opts?: { anticipos?: boolean; extraordinaria?: boolean; rectificacion?: boolean }) {
  const gates = {
    anticipos: opts?.anticipos ?? false,
    extraordinaria: opts?.extraordinaria ?? false,
    rectificacion: opts?.rectificacion ?? false,
  };
  return {
    gates: () => gates,
    cargar: vi.fn().mockResolvedValue(gates),
    exigirTipoPermitido: vi.fn((tipo: import('../models/nomina-periodo.models').TipoNomina) => {
      if (!tipoNominaPermitido(tipo, gates)) {
        throw new Error('Este tipo de nómina no está habilitado para su empresa.');
      }
    }),
  };
}

function configurar(opts: {
  repo: RepoMock;
  empresaId?: number | null;
  supabase?: unknown;
  haberesDescuentos?: unknown;
  permisos?: ReturnType<typeof permisosMock>;
  featureGates?: ReturnType<typeof featureGatesMock>;
}): NominaPeriodoService {
  const supabase = opts.supabase ?? {
    from: vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        in: vi.fn().mockResolvedValue({ data: [], error: null }),
      }),
      update: vi.fn().mockReturnValue({
        eq: vi.fn().mockResolvedValue({ data: null, error: null }),
      }),
    }),
  };
  TestBed.resetTestingModule();
  const empresaId = opts.empresaId === undefined ? 7 : opts.empresaId;
  TestBed.configureTestingModule({
    providers: [
      NominaPeriodoService,
      { provide: NominaPeriodoRepository, useValue: opts.repo },
      { provide: EmpresaActivaService, useValue: fakeEmpresaActiva(empresaId) },
      { provide: SUPABASE_CLIENT, useValue: supabase },
      {
        provide: EmpleadosService,
        useValue: {
          listar: vi.fn().mockResolvedValue([]),
          exigirAptitudRegistradaVigente: vi.fn().mockResolvedValue(undefined),
        },
      },
      {
        provide: HaberesDescuentosService,
        useValue: opts.haberesDescuentos ?? {
          resolverSnapshotConceptoParaMovimientoVariableManual: vi.fn().mockResolvedValue({
            tipo: 'HABER',
            calculoAutomatico: false,
            esSistema: false,
            codigo: 'BONO',
            nombre: 'Bono',
          }),
          listarConceptos: vi.fn().mockResolvedValue([]),
        },
      },
      {
        provide: ErpPermisosRemuneracionesService,
        useValue: opts.permisos ?? permisosMock(),
      },
      {
        provide: NominaFeatureGatesService,
        useValue: opts.featureGates ?? featureGatesMock(),
      },
      {
        provide: NominaConsolidacionRepository,
        useValue: {
          listarLiquidaciones: vi.fn().mockResolvedValue([]),
          generarLiquidaciones: vi.fn().mockResolvedValue({}),
          listarPendientes: vi.fn().mockResolvedValue([]),
          aplicar: vi.fn().mockResolvedValue({ aplicadas: 0, totalAnticipos: 0, totalExtraordinarias: 0 }),
          invalidarLiquidacionesPorReapertura: vi.fn().mockResolvedValue(0),
        },
      },
    ],
  });
  return TestBed.inject(NominaPeriodoService);
}

describe('NominaPeriodoService', () => {
  let repo: RepoMock;

  beforeEach(() => {
    repo = repoMock();
  });

  describe('parámetros confirmados', () => {
    it('una nómina en borrador pasa a dotación', async () => {
      repo.obtenerNominaCompleta.mockResolvedValue(nomina({ estado: 'borrador' }));
      await configurar({ repo }).registrarParametrosConfirmados('nom-1');
      expect(repo.transicionarEstado).toHaveBeenCalledWith(
        'nom-1',
        expect.objectContaining({ estadoEsperado: 'borrador', estadoDestino: 'dotacion_generada' }),
      );
    });

    it.each(['dotacion_generada', 'en_revision', 'aprobada', 'reabierta'] as const)(
      'una nómina %s no retrocede',
      async (estado) => {
        repo.obtenerNominaCompleta.mockResolvedValue(nomina({ estado }));
        await configurar({ repo }).registrarParametrosConfirmados('nom-1');
        expect(repo.transicionarEstado).not.toHaveBeenCalled();
      },
    );

    it('el perfil de solo consulta no puede registrarlos', async () => {
      const service = configurar({ repo, permisos: permisosMock({ escribir: false }) });
      await expect(service.registrarParametrosConfirmados('nom-1')).rejects.toThrow('solo lectura');
      expect(repo.transicionarEstado).not.toHaveBeenCalled();
    });

    it('reemplazarlos pide el permiso de recarga; confirmarlos la primera vez, no', async () => {
      repo.obtenerNominaCompleta.mockResolvedValue(nomina({ estado: 'dotacion_generada' }));
      const service = configurar({ repo, permisos: permisosMock({ admin: false }) });
      await expect(
        service.invalidarCalculoPorActualizacionParametros('nom-1', true),
      ).rejects.toThrow('sin permiso recarga');
      await expect(
        service.invalidarCalculoPorActualizacionParametros('nom-1', false),
      ).resolves.toBeUndefined();
    });
  });

  it('listarResumenes retorna lista del repo cuando hay empresa activa', async () => {
    const resumen: NominaPeriodoResumen = crearNominaResumen({
      id: 'nom-1',
      periodo: '2026-06',
      empresaId: '7',
      empresaNombre: 'Demo',
      tipo: 'mensual',
      estado: 'dotacion_generada',
      totalTrabajadores: 0,
      totalSegmentos: 0,
      totalHaberes: 0,
      totalDescuentos: 0,
      totalLiquido: 0,
      totalIncidenciasCriticas: 0,
      totalAdvertencias: 0,
      createdAt: '2026-06-04T00:00:00Z',
      updatedAt: '2026-06-04T00:00:00Z',
    });
    repo.listarResumenes.mockResolvedValue([resumen]);
    const service = configurar({ repo });
    const lista = await service.listarResumenes();
    expect(lista).toEqual([resumen]);
    expect(service.resumenes()).toEqual([resumen]);
  });

  it('listarResumenes retorna vacio cuando no hay empresa activa', async () => {
    const service = configurar({ repo, empresaId: null });
    const lista = await service.listarResumenes();
    expect(lista).toEqual([]);
    expect(repo.listarResumenes).not.toHaveBeenCalled();
  });

  it('previsualizarCreacion delega en el repositorio', async () => {
    const service = configurar({ repo });
    const preview = await service.previsualizarCreacion({ periodo: '2026-06', tipo: 'mensual' });
    expect(repo.previsualizarCreacion).toHaveBeenCalledWith({
      periodo: '2026-06',
      tipo: 'mensual',
    });
    expect(preview.fingerprint).toBe('fp-1');
  });

  it('confirmarCreacion delega en el repositorio y devuelve el resultado', async () => {
    const service = configurar({ repo });
    const resultado = await service.confirmarCreacion({
      periodo: '2026-06',
      tipo: 'mensual',
      fingerprint: 'fp-1',
    });
    expect(repo.confirmarCreacion).toHaveBeenCalledWith({
      periodo: '2026-06',
      tipo: 'mensual',
      fingerprint: 'fp-1',
    });
    expect(resultado.idNominaPeriodo).toBe('nom-1');
    expect(resultado.siguientePaso).toBe('dotacion');
  });

  it('cerrarNomina actualiza estado y registra evento si hay motivo', async () => {
    repo.obtenerNominaCompleta.mockResolvedValue(nomina({
      estado: 'aprobada',
      evidenciaCalculo: {
        idCalculoPeriodo: 44,
        versionCalculo: 1,
        calculoVigente: true,
      },
    }));
    const service = configurar({ repo });
    await service.cerrarNomina('nom-1', { motivo: 'cierre regular' });
    expect(repo.cerrarNominaRpc).toHaveBeenCalledWith('nom-1', 'cierre regular');
  });

  describe('completarCierre', () => {
    const evidenciaCalculo = { idCalculoPeriodo: 44, versionCalculo: 1, calculoVigente: true };
    const opciones = { destino: 'cerrada', idCalculoConfirmado: 44 } as const;

    /** Servicio con las cuatro etapas espiadas: cada una anota su nombre al ejecutarse. */
    function preparar(estado: EstadoNomina, permisos = permisosMock()) {
      repo.obtenerNominaCompleta.mockResolvedValue(nomina({ estado, evidenciaCalculo }));
      const service = configurar({ repo, permisos });
      const hechas: string[] = [];
      const anotar = (etapa: string) => async () => void hechas.push(etapa);
      vi.spyOn(service, 'validarNomina').mockImplementation(anotar('validar'));
      vi.spyOn(service, 'aprobarNomina').mockImplementation(anotar('aprobar'));
      const generar = vi.spyOn(service, 'generarLiquidacionesNomina');
      generar.mockImplementation(anotar('liquidaciones') as never);
      const cerrar = vi.spyOn(service, 'cerrarNomina').mockImplementation(anotar('cerrar'));
      return { service, hechas, generar, cerrar };
    }

    it('desde calculada hace las cuatro etapas en orden y avisa cada una', async () => {
      const { service, hechas, cerrar } = preparar('calculada');
      const alIniciarEtapa = vi.fn();
      await service.completarCierre('nom-1', { ...opciones, motivo: 'fin', alIniciarEtapa });
      expect(hechas).toEqual(['validar', 'aprobar', 'liquidaciones', 'cerrar']);
      expect(alIniciarEtapa.mock.calls.flat()).toEqual(hechas);
      expect(cerrar).toHaveBeenCalledWith('nom-1', { motivo: 'fin' });
    });

    it('retoma desde lo que ya quedó hecho', async () => {
      const { service, hechas } = preparar('aprobada');
      await service.completarCierre('nom-1', opciones);
      expect(hechas).toEqual(['liquidaciones', 'cerrar']);
    });

    it('si una etapa falla, no sigue con las otras', async () => {
      const { service, hechas, generar } = preparar('calculada');
      generar.mockRejectedValue(new Error('red'));
      await expect(service.completarCierre('nom-1', opciones)).rejects.toThrow('red');
      expect(hechas).toEqual(['validar', 'aprobar']);
    });

    it('no toca nada si se recalculó después de confirmar', async () => {
      const { service, hechas } = preparar('calculada');
      await expect(
        service.completarCierre('nom-1', { ...opciones, idCalculoConfirmado: 43 }),
      ).rejects.toThrow('se recalculó');
      expect(hechas).toEqual([]);
    });

    it('no toca nada si la nómina no está calculada', async () => {
      const { service, hechas } = preparar('en_revision');
      await expect(service.completarCierre('nom-1', opciones)).rejects.toThrow('calculada');
      expect(hechas).toEqual([]);
    });

    it('sin permiso de administración no aprueba para después no poder cerrar', async () => {
      const { service, hechas } = preparar('calculada', permisosMock({ admin: false }));
      await expect(service.completarCierre('nom-1', opciones)).rejects.toThrow('sin permiso admin');
      expect(hechas).toEqual([]);
      await service.completarCierre('nom-1', { ...opciones, destino: 'liquidada' });
      expect(hechas).toEqual(['validar', 'aprobar', 'liquidaciones']);
    });
  });

  it('eliminarNomina delega en repo.eliminarNomina', async () => {
    const service = configurar({ repo });
    await service.eliminarNomina('nom-1');
    expect(repo.eliminarNomina).toHaveBeenCalledWith('nom-1');
  });

  it('reabrirNomina siempre registra evento (motivo obligatorio)', async () => {
    repo.obtenerNominaCompleta.mockResolvedValue(nomina({
      estado: 'cerrada',
      evidenciaCalculo: {
        idCalculoPeriodo: 44,
        versionCalculo: 1,
        calculoVigente: true,
      },
    }));
    const service = configurar({ repo });
    await service.reabrirNomina('nom-1', { motivo: 'rev externa' });
    expect(repo.transicionarEstado).toHaveBeenCalledWith(
      'nom-1',
      expect.objectContaining({ estadoEsperado: 'cerrada', estadoDestino: 'reabierta' }),
    );
    expect(repo.invalidarCalculo).toHaveBeenCalledWith('nom-1');
    expect(repo.transicionarEstado).toHaveBeenCalledWith(
      'nom-1',
      expect.objectContaining({ motivo: 'rev externa' }),
    );
  });

  it('eliminarNomina rechaza sin permiso admin', async () => {
    const permisos = permisosMock({ admin: false });
    const service = configurar({ repo, permisos });
    await expect(service.eliminarNomina('nom-1')).rejects.toThrow('sin permiso admin');
    expect(repo.eliminarNomina).not.toHaveBeenCalled();
  });

  it('cerrarNomina rechaza sin permiso admin', async () => {
    repo.obtenerNominaCompleta.mockResolvedValue(nomina({ estado: 'aprobada' }));
    const permisos = permisosMock({ admin: false });
    const service = configurar({ repo, permisos });
    await expect(service.cerrarNomina('nom-1')).rejects.toThrow('sin permiso admin');
    expect(repo.transicionarEstado).not.toHaveBeenCalled();
  });

  it('registrarCalculo permite recalcular sobre estado "calculada" (re-bajando a "en_revision" primero)', async () => {
    repo.obtenerNominaCompleta
      .mockResolvedValueOnce(nomina({ estado: 'calculada' }))
      .mockResolvedValueOnce(nomina({ estado: 'en_revision' }));
    const service = configurar({ repo });

    await service.registrarCalculo('nom-1', {
      idCalculoPeriodo: 88,
      totalTrabajadores: 2,
      totalHaberes: 200,
      totalDescuentos: 50,
      totalLiquido: 150,
    });

    expect(repo.transicionarEstado).toHaveBeenNthCalledWith(
      1,
      'nom-1',
      expect.objectContaining({ estadoEsperado: 'calculada', estadoDestino: 'en_revision' }),
    );
    expect(repo.transicionarEstado).toHaveBeenNthCalledWith(
      2,
      'nom-1',
      expect.objectContaining({ estadoEsperado: 'en_revision', estadoDestino: 'calculada' }),
    );
  });

  it('registrarCalculo no repite el cambio si la base ya dejó vigente ese cálculo (CALC-ATOM-01)', async () => {
    repo.obtenerNominaCompleta.mockResolvedValueOnce(
      nomina({
        estado: 'calculada',
        evidenciaCalculo: { idCalculoPeriodo: 88, versionCalculo: 2, calculoVigente: true },
      }),
    );
    const service = configurar({ repo });

    await service.registrarCalculo('nom-1', {
      idCalculoPeriodo: 88,
      totalTrabajadores: 2,
      totalHaberes: 200,
      totalDescuentos: 50,
      totalLiquido: 150,
    });

    expect(repo.transicionarEstado).not.toHaveBeenCalled();
  });

  it('registrarCalculo cambia la nómina si sigue apuntando al cálculo anterior', async () => {
    const evidenciaCalculo = { idCalculoPeriodo: 87, versionCalculo: 1, calculoVigente: true };
    repo.obtenerNominaCompleta
      .mockResolvedValueOnce(nomina({ estado: 'calculada', evidenciaCalculo }))
      .mockResolvedValueOnce(nomina({ estado: 'en_revision' }));
    const service = configurar({ repo });

    await service.registrarCalculo('nom-1', {
      idCalculoPeriodo: 88,
      totalTrabajadores: 2,
      totalHaberes: 200,
      totalDescuentos: 50,
      totalLiquido: 150,
    });

    expect(repo.transicionarEstado).toHaveBeenLastCalledWith(
      'nom-1',
      expect.objectContaining({ estadoDestino: 'calculada', idCalculoPeriodo: 88 }),
    );
  });

  it('registrarCalculo permite calcular directo desde "reabierta" sin pasos intermedios', async () => {
    repo.obtenerNominaCompleta.mockResolvedValueOnce(nomina({ estado: 'reabierta' }));
    const service = configurar({ repo });

    await service.registrarCalculo('nom-1', {
      idCalculoPeriodo: 99,
      totalTrabajadores: 1,
      totalHaberes: 100,
      totalDescuentos: 20,
      totalLiquido: 80,
    });

    expect(repo.transicionarEstado).toHaveBeenCalledTimes(1);
    expect(repo.transicionarEstado).toHaveBeenCalledWith(
      'nom-1',
      expect.objectContaining({ estadoEsperado: 'reabierta', estadoDestino: 'calculada' }),
    );
  });

  it('registrarCalculo rechaza estados no editables (ej. "aprobada") con error claro', async () => {
    repo.obtenerNominaCompleta.mockResolvedValueOnce(nomina({ estado: 'aprobada' }));
    const service = configurar({ repo });

    await expect(
      service.registrarCalculo('nom-1', {
        totalTrabajadores: 1,
        totalHaberes: 0,
        totalDescuentos: 0,
        totalLiquido: 0,
      }),
    ).rejects.toThrow(/en revisión antes de calcular/);
  });

  it('omitirMovimiento marca el movimiento como omitido', async () => {
    repo.obtenerMovimiento.mockResolvedValue({
      id: 'mov-1',
      nominaPeriodoId: 'nom-1',
      trabajadorId: '10',
      tipo: 'BONO',
      categoria: 'haber',
      origen: 'manual',
      estado: 'aplicado',
      createdAt: '',
      updatedAt: '',
    });
    repo.obtenerNominaCompleta.mockResolvedValue(nomina({ estado: 'en_revision' }));
    const service = configurar({ repo });
    await service.omitirMovimiento('mov-1');
    expect(repo.actualizarEstadoMovimiento).toHaveBeenCalledWith('mov-1', 'omitido');
    expect(repo.registrarEventoAuditoria).toHaveBeenCalledWith(
      expect.objectContaining({
        nominaPeriodoId: 'nom-1',
        accion: 'movimientos_actualizados',
        motivo: 'Movimiento omitido.',
      }),
    );
  });

  it('aplicarRecurrentesANomina respeta idempotencia (no duplica)', async () => {
    const movExistente: MovimientoNomina = {
      id: 'mov-exist',
      nominaPeriodoId: 'nom-1',
      trabajadorId: '10',
      tipo: 'BONO_FIJO',
      categoria: 'haber',
      monto: 50000,
      unidad: 'pesos',
      origen: 'recurrente',
      recurrenteId: 'rec-1',
      estado: 'aplicado',
      createdAt: '2026-06-04T00:00:00Z',
      updatedAt: '2026-06-04T00:00:00Z',
    };
    repo.obtenerNominaCompleta.mockResolvedValue(
      nomina({ trabajadorIds: ['10', '11'], movimientos: [movExistente] }),
    );
    repo.listarRecurrentesActivos.mockResolvedValue([recurrente()]);
    repo.listarMovimientos.mockResolvedValue([movExistente]);
    repo.insertarMovimientos.mockResolvedValue([]);

    const service = configurar({ repo });
    await service.aplicarRecurrentesANomina('nom-1');

    const llamada = repo.insertarMovimientos.mock.calls[0]?.[0] ?? [];
    expect(llamada).toHaveLength(1);
    expect(llamada[0].trabajadorId).toBe('11');
  });

  it('aplicarRecurrentesANomina respeta movimientos omitidos (no reaplica)', async () => {
    const movOmitido: MovimientoNomina = {
      id: 'mov-omit',
      nominaPeriodoId: 'nom-1',
      trabajadorId: '10',
      tipo: 'BONO_FIJO',
      categoria: 'haber',
      monto: 50000,
      origen: 'recurrente',
      recurrenteId: 'rec-1',
      estado: 'omitido',
      createdAt: '2026-06-04T00:00:00Z',
      updatedAt: '2026-06-04T00:00:00Z',
    };
    repo.obtenerNominaCompleta.mockResolvedValue(
      nomina({ trabajadorIds: ['10'], movimientos: [movOmitido] }),
    );
    repo.listarRecurrentesActivos.mockResolvedValue([recurrente()]);
    repo.listarMovimientos.mockResolvedValue([movOmitido]);

    const service = configurar({ repo });
    await service.aplicarRecurrentesANomina('nom-1');
    expect(repo.insertarMovimientos).not.toHaveBeenCalled();
  });

  describe('listarItemsMovimientosDeTrabajador (detalle expandible BKL-02)', () => {
    it('2 configurados pendientes + 1 manual aplicado: estados y orden correctos', async () => {
      const movManual: MovimientoNomina = {
        id: 'mov-manual',
        nominaPeriodoId: 'nom-1',
        trabajadorId: '10',
        tipo: 'BONO_AD_HOC',
        categoria: 'haber',
        monto: 7000,
        origen: 'manual',
        estado: 'aplicado',
        createdAt: '2026-06-04T00:00:00Z',
        updatedAt: '2026-06-04T00:00:00Z',
      };
      repo.listarSegmentos.mockResolvedValue([segmento({ trabajadorIds: ['10'] })]);
      repo.listarRecurrentesActivos.mockResolvedValue([
        recurrente({ id: 'rec-1', tipo: 'BONO_A', monto: 1000 }),
        recurrente({ id: 'rec-2', tipo: 'BONO_B', monto: 2000 }),
      ]);
      repo.listarMovimientosDeTrabajador.mockResolvedValue([movManual]);

      const service = configurar({ repo });
      const items = await service.listarItemsMovimientosDeTrabajador('nom-1', '10');

      expect(repo.listarMovimientosDeTrabajador).toHaveBeenCalledWith('nom-1', '10');
      expect(items).toHaveLength(3);
      // Pendientes primero, luego el manual aplicado
      expect(items[0].estado).toBe('pendiente');
      expect(items[1].estado).toBe('pendiente');
      expect(items[2].estado).toBe('aplicado');
      expect(items[2].origen).toBe('manual');
    });

    it('configurado con movimiento omitido queda como item omitido', async () => {
      const movOmitido: MovimientoNomina = {
        id: 'mov-2',
        nominaPeriodoId: 'nom-1',
        trabajadorId: '10',
        tipo: 'BONO_B',
        categoria: 'haber',
        monto: 5000,
        origen: 'recurrente',
        recurrenteId: 'rec-2',
        estado: 'omitido',
        createdAt: '2026-06-04T00:00:00Z',
        updatedAt: '2026-06-04T00:00:00Z',
      };
      repo.listarSegmentos.mockResolvedValue([segmento({ trabajadorIds: ['10'] })]);
      repo.listarRecurrentesActivos.mockResolvedValue([
        recurrente({ id: 'rec-2', tipo: 'BONO_B', monto: 5000 }),
      ]);
      repo.listarMovimientosDeTrabajador.mockResolvedValue([movOmitido]);

      const service = configurar({ repo });
      const items = await service.listarItemsMovimientosDeTrabajador('nom-1', '10');

      expect(items).toHaveLength(1);
      expect(items[0].estado).toBe('omitido');
      expect(items[0].movimientoNominaId).toBe('mov-2');
    });

    it('recurrente dirigido a otro trabajador o a otro segmento no genera item', async () => {
      repo.listarSegmentos.mockResolvedValue([
        segmento({ id: 'seg-1', trabajadorIds: ['10'] }),
        segmento({ id: 'seg-2', trabajadorIds: ['11'] }),
      ]);
      repo.listarRecurrentesActivos.mockResolvedValue([
        recurrente({ id: 'rec-persona', trabajadorId: '11' }),
        recurrente({ id: 'rec-segmento', segmentoId: 'seg-2' }),
        recurrente({ id: 'rec-global', tipo: 'BONO_GLOBAL' }),
      ]);
      repo.listarMovimientosDeTrabajador.mockResolvedValue([]);

      const service = configurar({ repo });
      const items = await service.listarItemsMovimientosDeTrabajador('nom-1', '10');

      expect(items).toHaveLength(1);
      expect(items[0].recurrenteId).toBe('rec-global');
    });

    it('trabajador fuera de la dotación: solo devuelve sus manuales', async () => {
      repo.listarSegmentos.mockResolvedValue([segmento({ trabajadorIds: ['11'] })]);
      repo.listarRecurrentesActivos.mockResolvedValue([recurrente()]);
      repo.listarMovimientosDeTrabajador.mockResolvedValue([]);

      const service = configurar({ repo });
      const items = await service.listarItemsMovimientosDeTrabajador('nom-1', '10');
      expect(items).toEqual([]);
    });

    it('orden: pendientes → aplicados → omitidos; configurados antes que manuales', async () => {
      const movAplicado: MovimientoNomina = {
        id: 'mov-cfg-aplicado',
        nominaPeriodoId: 'nom-1',
        trabajadorId: '10',
        tipo: 'BONO_A',
        categoria: 'haber',
        monto: 1000,
        origen: 'recurrente',
        recurrenteId: 'rec-1',
        estado: 'aplicado',
        createdAt: '2026-06-04T00:00:00Z',
        updatedAt: '2026-06-04T00:00:00Z',
      };
      const movManualAplicado: MovimientoNomina = {
        ...movAplicado,
        id: 'mov-manual-aplicado',
        tipo: 'BONO_MANUAL',
        recurrenteId: undefined,
        origen: 'manual',
      };
      const movManualOmitido: MovimientoNomina = {
        ...movManualAplicado,
        id: 'mov-manual-omitido',
        estado: 'omitido',
      };
      repo.listarSegmentos.mockResolvedValue([segmento({ trabajadorIds: ['10'] })]);
      repo.listarRecurrentesActivos.mockResolvedValue([
        recurrente({ id: 'rec-1', tipo: 'BONO_A' }),
        recurrente({ id: 'rec-2', tipo: 'BONO_PENDIENTE' }),
      ]);
      repo.listarMovimientosDeTrabajador.mockResolvedValue([
        movAplicado,
        movManualAplicado,
        movManualOmitido,
      ]);

      const service = configurar({ repo });
      const items = await service.listarItemsMovimientosDeTrabajador('nom-1', '10');

      expect(items.map((i) => i.estado)).toEqual(['pendiente', 'aplicado', 'aplicado', 'omitido']);
      expect(items[1].origen).toBe('configurado');
      expect(items[2].origen).toBe('manual');
    });
  });

  describe('agregarMovimientoManual — concepto de catálogo obligatorio (F08)', () => {
    function haberesDescuentosMock(snapshot: Record<string, unknown> | Error) {
      return {
        resolverSnapshotConceptoParaMovimientoVariableManual:
          snapshot instanceof Error
            ? vi.fn().mockRejectedValue(snapshot)
            : vi.fn().mockResolvedValue(snapshot),
        listarConceptos: vi.fn().mockResolvedValue([]),
      };
    }

    it('haber sin conceptoId se rechaza antes de insertar', async () => {
      repo.obtenerNominaCompleta.mockResolvedValue(nomina());
      const service = configurar({ repo });

      await expect(
        service.agregarMovimientoManual({
          nominaPeriodoId: 'nom-1',
          trabajadorId: '10',
          tipo: 'BONO_LIBRE',
          categoria: 'haber',
          monto: 1000,
          estado: 'aplicado',
        }),
      ).rejects.toThrow(/concepto del catálogo/i);
      expect(repo.insertarMovimientos).not.toHaveBeenCalled();
    });

    it('haber con concepto válido inserta con el código canónico como tipo', async () => {
      repo.obtenerNominaCompleta.mockResolvedValue(nomina());
      const hd = haberesDescuentosMock({
        tipo: 'HABER',
        calculoAutomatico: false,
        esSistema: false,
        codigo: 'BONO',
        nombre: 'Bono',
      });
      const service = configurar({ repo, haberesDescuentos: hd });

      await service.agregarMovimientoManual({
        nominaPeriodoId: 'nom-1',
        trabajadorId: '10',
        tipo: 'lo-que-sea',
        categoria: 'haber',
        conceptoId: 9,
        monto: 1000,
        estado: 'aplicado',
      });

      expect(hd.resolverSnapshotConceptoParaMovimientoVariableManual).toHaveBeenCalledWith(
        9,
        expect.any(Date),
      );
      expect(repo.insertarMovimientos).toHaveBeenCalledWith(
        [expect.objectContaining({ tipo: 'BONO', conceptoId: 9, origen: 'manual' })],
        7,
      );
    });

    it('categoría descuento con concepto HABER se rechaza por incompatibilidad', async () => {
      repo.obtenerNominaCompleta.mockResolvedValue(nomina());
      const hd = haberesDescuentosMock({
        tipo: 'HABER',
        calculoAutomatico: false,
        esSistema: false,
        codigo: 'BONO',
        nombre: 'Bono',
      });
      const service = configurar({ repo, haberesDescuentos: hd });

      await expect(
        service.agregarMovimientoManual({
          nominaPeriodoId: 'nom-1',
          trabajadorId: '10',
          tipo: '',
          categoria: 'descuento',
          conceptoId: 9,
          monto: 1000,
          estado: 'aplicado',
        }),
      ).rejects.toThrow(/haber/i);
      expect(repo.insertarMovimientos).not.toHaveBeenCalled();
    });

    it('concepto no asignable propaga el motivo de la regla central', async () => {
      repo.obtenerNominaCompleta.mockResolvedValue(nomina());
      const hd = haberesDescuentosMock(new Error('El interruptor «vigente» del catálogo está apagado.'));
      const service = configurar({ repo, haberesDescuentos: hd });

      await expect(
        service.agregarMovimientoManual({
          nominaPeriodoId: 'nom-1',
          trabajadorId: '10',
          tipo: '',
          categoria: 'haber',
          conceptoId: 9,
          monto: 1000,
          estado: 'aplicado',
        }),
      ).rejects.toThrow(/vigente/i);
    });

    it('ausencia con tipo libre se rechaza; tipo operativo se normaliza', async () => {
      repo.obtenerNominaCompleta.mockResolvedValue(nomina());
      const service = configurar({ repo });

      await expect(
        service.agregarMovimientoManual({
          nominaPeriodoId: 'nom-1',
          trabajadorId: '10',
          tipo: 'falta-injustificada',
          categoria: 'ausencia',
          estado: 'aplicado',
        }),
      ).rejects.toThrow(/tipo operativo/i);

      await service.agregarMovimientoManual({
        nominaPeriodoId: 'nom-1',
        trabajadorId: '10',
        tipo: 'ausencia',
        categoria: 'ausencia',
        estado: 'aplicado',
      });
      expect(repo.insertarMovimientos).toHaveBeenCalledWith(
        [expect.objectContaining({ tipo: 'AUSENCIA', conceptoId: undefined })],
        7,
      );
    });
  });

  describe('filtrarMovimientosPorTrabajador / obtenerResumenMovimientos (BKL-02)', () => {
    it('delegan en el repository con filtro y paginación', async () => {
      const service = configurar({ repo });
      await service.filtrarMovimientosPorTrabajador(
        'nom-1',
        { estado: 'con-pendientes' },
        { page: 2, pageSize: 25, total: 0 },
      );
      expect(repo.listarMovimientosTrabajadoresPaginado).toHaveBeenCalledWith(
        'nom-1',
        { estado: 'con-pendientes' },
        { page: 2, pageSize: 25, total: 0 },
      );

      await service.obtenerResumenMovimientos('nom-1');
      expect(repo.obtenerResumenMovimientos).toHaveBeenCalledWith('nom-1');
    });
  });

  describe('aplicarRecurrentesDeTrabajador (acción masiva por fila)', () => {
    it('inserta solo los recurrentes pendientes del trabajador objetivo', async () => {
      repo.obtenerNominaCompleta.mockResolvedValue(
        nomina({ trabajadorIds: ['10', '11'] }),
      );
      repo.listarRecurrentesActivos.mockResolvedValue([
        recurrente({ id: 'rec-1', tipo: 'BONO_A' }),
        recurrente({ id: 'rec-2', tipo: 'BONO_B' }),
      ]);
      repo.listarMovimientos.mockResolvedValue([]);
      repo.insertarMovimientos.mockResolvedValue([]);

      const service = configurar({ repo });
      await service.aplicarRecurrentesDeTrabajador('nom-1', '10');

      const llamada = repo.insertarMovimientos.mock.calls[0]?.[0] ?? [];
      expect(llamada).toHaveLength(2);
      expect(llamada.every((m: { trabajadorId: string }) => m.trabajadorId === '10')).toBe(true);
    });

    it('respeta idempotencia para items ya cargados u omitidos del trabajador', async () => {
      const movCargado: MovimientoNomina = {
        id: 'mov-1',
        nominaPeriodoId: 'nom-1',
        trabajadorId: '10',
        tipo: 'BONO_A',
        categoria: 'haber',
        origen: 'recurrente',
        recurrenteId: 'rec-1',
        estado: 'aplicado',
        createdAt: 'x',
        updatedAt: 'x',
      };
      repo.obtenerNominaCompleta.mockResolvedValue(
        nomina({ trabajadorIds: ['10'], movimientos: [movCargado] }),
      );
      repo.listarRecurrentesActivos.mockResolvedValue([
        recurrente({ id: 'rec-1', tipo: 'BONO_A' }),
        recurrente({ id: 'rec-2', tipo: 'BONO_B' }),
      ]);
      repo.listarMovimientos.mockResolvedValue([movCargado]);
      repo.insertarMovimientos.mockResolvedValue([]);

      const service = configurar({ repo });
      await service.aplicarRecurrentesDeTrabajador('nom-1', '10');

      const llamada = repo.insertarMovimientos.mock.calls[0]?.[0] ?? [];
      expect(llamada).toHaveLength(1);
      expect(llamada[0].recurrenteId).toBe('rec-2');
    });
  });

  describe('eliminarMovimientoManual', () => {
    it('elimina movimiento manual e invalida cálculo', async () => {
      const movManual: MovimientoNomina = {
        id: 'mov-manual',
        nominaPeriodoId: 'nom-1',
        trabajadorId: '10',
        tipo: 'BONO',
        categoria: 'haber',
        origen: 'manual',
        estado: 'aplicado',
        createdAt: 'x',
        updatedAt: 'x',
      };
      repo.obtenerMovimiento.mockResolvedValue(movManual);
      repo.obtenerNominaCompleta.mockResolvedValue(nomina());

      const service = configurar({ repo });
      await service.eliminarMovimientoManual('mov-manual');

      expect(repo.eliminarMovimiento).toHaveBeenCalledWith('mov-manual');
    });

    it('rechaza eliminar movimientos recurrentes', async () => {
      const movRec: MovimientoNomina = {
        id: 'mov-rec',
        nominaPeriodoId: 'nom-1',
        trabajadorId: '10',
        tipo: 'BONO',
        categoria: 'haber',
        origen: 'recurrente',
        recurrenteId: 'rec-1',
        estado: 'aplicado',
        createdAt: 'x',
        updatedAt: 'x',
      };
      repo.obtenerMovimiento.mockResolvedValue(movRec);

      const service = configurar({ repo });
      await expect(service.eliminarMovimientoManual('mov-rec')).rejects.toThrow(
        /manuales/i,
      );
    });
  });

  it('obtenerResumenValidacionNomina bloquea cierre con incidencia bloqueante', async () => {
    const incidencia: IncidenciaNomina = {
      id: 'inc-1',
      nominaPeriodoId: 'nom-1',
      severidad: 'critica',
      tipo: 't',
      mensaje: 'fatal',
      trabajadorId: '10',
      bloqueante: true,
    };
    repo.obtenerNominaCompleta.mockResolvedValue(
      nomina({ trabajadorIds: ['10', '11'], incidencias: [incidencia] }),
    );
    const service = configurar({ repo });
    const resumen = await service.obtenerResumenValidacionNomina('nom-1');
    expect(resumen.puedeCalcular).toBe(false);
    expect(resumen.puedeCerrar).toBe(false);
    expect(resumen.conIncidenciasCriticas).toBe(1);
  });

  it('obtenerResumenValidacionNomina permite calcular pero no cerrar sin cálculo vigente', async () => {
    const incidencia: IncidenciaNomina = {
      id: 'inc-adv',
      nominaPeriodoId: 'nom-1',
      severidad: 'advertencia',
      tipo: 't',
      mensaje: 'leve',
      trabajadorId: '10',
      bloqueante: false,
    };
    repo.obtenerNominaCompleta.mockResolvedValue(
      nomina({ trabajadorIds: ['10'], incidencias: [incidencia] }),
    );
    const service = configurar({ repo });
    const resumen = await service.obtenerResumenValidacionNomina('nom-1');
    expect(resumen.puedeCalcular).toBe(true);
    expect(resumen.puedeCerrar).toBe(false);
  });

  it('validarDuplicidadTrabajadorSegmento detecta trabajadores en >1 segmento', async () => {
    repo.listarSegmentos.mockResolvedValue([
      segmento({ id: 'seg-1', trabajadorIds: ['10'] }),
      segmento({ id: 'seg-2', trabajadorIds: ['10', '11'] }),
    ]);
    const service = configurar({ repo });
    const incidencias = await service.validarDuplicidadTrabajadorSegmento('nom-1');
    expect(incidencias).toHaveLength(1);
    expect(incidencias[0].trabajadorId).toBe('10');
    expect(incidencias[0].bloqueante).toBe(true);
  });

  it('consolidarSegmentosParaCalculo retorna bloqueado cuando hay criticas', async () => {
    repo.obtenerNominaCompleta.mockResolvedValue(
      nomina({
        segmentos: [segmento()],
        incidencias: [{
          id: 'inc-1',
          nominaPeriodoId: 'nom-1',
          severidad: 'critica',
          tipo: 't',
          mensaje: 'm',
          bloqueante: true,
        }],
      }),
    );
    const service = configurar({ repo });
    const resultado = await service.consolidarSegmentosParaCalculo('nom-1');
    expect(resultado.estado).toBe('bloqueado');
  });

  describe('registrarPasoVisitado', () => {
    it('persiste el paso vía repo en la primera llamada', async () => {
      const service = configurar({ repo });
      await service.registrarPasoVisitado('nom-1', 'calculation');
      expect(repo.actualizarUltimoPasoVisitado).toHaveBeenCalledTimes(1);
      expect(repo.actualizarUltimoPasoVisitado).toHaveBeenCalledWith('nom-1', 'calculation');
    });

    it('hace dedupe: dos llamadas consecutivas con el mismo paso solo invocan el RPC una vez', async () => {
      const service = configurar({ repo });
      await service.registrarPasoVisitado('nom-1', 'movements');
      await service.registrarPasoVisitado('nom-1', 'movements');
      expect(repo.actualizarUltimoPasoVisitado).toHaveBeenCalledTimes(1);
    });

    it('vuelve a invocar el RPC si cambia el paso', async () => {
      const service = configurar({ repo });
      await service.registrarPasoVisitado('nom-1', 'movements');
      await service.registrarPasoVisitado('nom-1', 'calculation');
      expect(repo.actualizarUltimoPasoVisitado).toHaveBeenCalledTimes(2);
    });

    it('mantiene el dedupe por nómina (cada id tiene su propio último paso)', async () => {
      const service = configurar({ repo });
      await service.registrarPasoVisitado('nom-1', 'movements');
      await service.registrarPasoVisitado('nom-2', 'movements');
      expect(repo.actualizarUltimoPasoVisitado).toHaveBeenCalledTimes(2);
    });

    it('traga errores del repo y no rompe la promesa', async () => {
      repo.actualizarUltimoPasoVisitado.mockRejectedValueOnce(new Error('RPC missing'));
      const service = configurar({ repo });
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      await expect(
        service.registrarPasoVisitado('nom-1', 'closure'),
      ).resolves.toBeUndefined();
      expect(warnSpy).toHaveBeenCalled();
      warnSpy.mockRestore();
    });

    it('al fallar permite reintentar con el mismo paso (no queda el dedupe pegado)', async () => {
      repo.actualizarUltimoPasoVisitado.mockRejectedValueOnce(new Error('boom'));
      const service = configurar({ repo });
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      await service.registrarPasoVisitado('nom-1', 'closure');
      await service.registrarPasoVisitado('nom-1', 'closure');
      expect(repo.actualizarUltimoPasoVisitado).toHaveBeenCalledTimes(2);
      warnSpy.mockRestore();
    });

    it('ignora invocaciones con nominaId o paso vacíos', async () => {
      const service = configurar({ repo });
      await service.registrarPasoVisitado('', 'movements');
      await service.registrarPasoVisitado('nom-1', '' as never);
      expect(repo.actualizarUltimoPasoVisitado).not.toHaveBeenCalled();
    });
  });

  describe('registrarPasoCompletado (monótono creciente)', () => {
    it('persiste el paso vía repo en la primera llamada', async () => {
      const service = configurar({ repo });
      await service.registrarPasoCompletado('nom-1', 'calculation');
      expect(repo.actualizarMaximoPasoCompletado).toHaveBeenCalledTimes(1);
      expect(repo.actualizarMaximoPasoCompletado).toHaveBeenCalledWith('nom-1', 'calculation');
    });

    it('dedupe monótono: si el paso es igual o menor al último registrado, no invoca el RPC', async () => {
      const service = configurar({ repo });
      await service.registrarPasoCompletado('nom-1', 'movements');
      await service.registrarPasoCompletado('nom-1', 'movements');
      await service.registrarPasoCompletado('nom-1', 'dotacion');
      expect(repo.actualizarMaximoPasoCompletado).toHaveBeenCalledTimes(1);
    });

    it('vuelve a invocar el RPC cuando el paso avanza', async () => {
      const service = configurar({ repo });
      await service.registrarPasoCompletado('nom-1', 'movements');
      await service.registrarPasoCompletado('nom-1', 'calculation');
      await service.registrarPasoCompletado('nom-1', 'closure');
      expect(repo.actualizarMaximoPasoCompletado).toHaveBeenCalledTimes(3);
    });

    it('mantiene el dedupe por nómina (cada id tiene su propio máximo)', async () => {
      const service = configurar({ repo });
      await service.registrarPasoCompletado('nom-1', 'calculation');
      await service.registrarPasoCompletado('nom-2', 'dotacion');
      expect(repo.actualizarMaximoPasoCompletado).toHaveBeenCalledTimes(2);
    });

    it('traga errores del repo y no rompe la promesa', async () => {
      repo.actualizarMaximoPasoCompletado.mockRejectedValueOnce(new Error('RPC missing'));
      const service = configurar({ repo });
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      await expect(
        service.registrarPasoCompletado('nom-1', 'closure'),
      ).resolves.toBeUndefined();
      expect(warnSpy).toHaveBeenCalled();
      warnSpy.mockRestore();
    });

    it('al fallar permite reintentar con el mismo paso (no queda el dedupe pegado)', async () => {
      repo.actualizarMaximoPasoCompletado.mockRejectedValueOnce(new Error('boom'));
      const service = configurar({ repo });
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      await service.registrarPasoCompletado('nom-1', 'closure');
      await service.registrarPasoCompletado('nom-1', 'closure');
      expect(repo.actualizarMaximoPasoCompletado).toHaveBeenCalledTimes(2);
      warnSpy.mockRestore();
    });

    it('ignora invocaciones con nominaId o paso vacíos', async () => {
      const service = configurar({ repo });
      await service.registrarPasoCompletado('', 'movements');
      await service.registrarPasoCompletado('nom-1', '' as never);
      expect(repo.actualizarMaximoPasoCompletado).not.toHaveBeenCalled();
    });
  });

  describe('agregarTrabajadoresANomina', () => {
    it('agrega ids al segmento principal y deduplica los existentes', async () => {
      repo.obtenerNominaCompleta.mockResolvedValue(
        nomina({
          estado: 'dotacion_generada',
          segmentos: [
            segmento({ id: 'seg-1', trabajadorIds: ['10', '11'], ordinal: 1 }),
            segmento({ id: 'seg-2', trabajadorIds: ['12'], ordinal: 2 }),
          ],
        }),
      );
      repo.upsertSegmento.mockImplementation((s: SegmentoNomina) =>
        Promise.resolve(s),
      );
      const service = configurar({ repo });

      const resultado = await service.agregarTrabajadoresANomina('nom-1', [
        '10',
        '20',
        '21',
      ]);

      expect(resultado.agregados.sort()).toEqual(['20', '21']);
      expect(resultado.yaEstaban).toEqual(['10']);
      expect(repo.upsertSegmento).toHaveBeenCalledTimes(1);
      const segmentoUpsertado = repo.upsertSegmento.mock.calls[0][0] as SegmentoNomina;
      expect(segmentoUpsertado.id).toBe('seg-1');
      expect(segmentoUpsertado.trabajadorIds.sort()).toEqual([
        '10',
        '11',
        '20',
        '21',
      ]);
      expect(repo.actualizarTotales).toHaveBeenCalledWith('nom-1', {
        totalTrabajadores: 5,
      });
    });

    it('crea un segmento "Dotación principal" si no hay segmentos', async () => {
      repo.obtenerNominaCompleta.mockResolvedValue(
        nomina({ estado: 'borrador', segmentos: [], trabajadorIds: [] }),
      );
      repo.upsertSegmento.mockImplementation((s: SegmentoNomina) =>
        Promise.resolve(s),
      );
      const service = configurar({ repo });

      await service.agregarTrabajadoresANomina('nom-1', ['30', '31']);

      expect(repo.upsertSegmento).toHaveBeenCalledTimes(1);
      const segmentoCreado = repo.upsertSegmento.mock.calls[0][0] as Partial<SegmentoNomina>;
      // Para registros nuevos NO se envía `id`: lo genera la BD con
      // `default gen_random_uuid()`. Cualquier `id: ''` rompía el NOT NULL.
      expect(segmentoCreado.id).toBeUndefined();
      expect(segmentoCreado.nombre).toBe('Dotación principal');
      expect(segmentoCreado.trabajadorIds?.sort()).toEqual(['30', '31']);
      expect(repo.transicionarEstado).toHaveBeenCalledWith('nom-1', {
        estadoEsperado: 'borrador',
        estadoDestino: 'dotacion_generada',
        versionEstadoEsperada: 0,
      });
    });

    it('no toca el repo si todos los ids ya estaban en la nómina', async () => {
      repo.obtenerNominaCompleta.mockResolvedValue(
        nomina({
          estado: 'dotacion_generada',
          segmentos: [
            segmento({ id: 'seg-1', trabajadorIds: ['10', '11'], ordinal: 1 }),
          ],
        }),
      );
      const service = configurar({ repo });

      const resultado = await service.agregarTrabajadoresANomina('nom-1', ['10', '11']);

      expect(resultado).toEqual({ agregados: [], yaEstaban: ['10', '11'] });
      expect(repo.upsertSegmento).not.toHaveBeenCalled();
      expect(repo.actualizarTotales).not.toHaveBeenCalled();
    });

    it('devuelve estructura vacía si la lista está vacía', async () => {
      const service = configurar({ repo });
      const resultado = await service.agregarTrabajadoresANomina('nom-1', []);
      expect(resultado).toEqual({ agregados: [], yaEstaban: [] });
      expect(repo.obtenerNominaCompleta).not.toHaveBeenCalled();
    });

    it('lanza si no hay empresa activa', async () => {
      const service = configurar({ repo, empresaId: null });
      await expect(
        service.agregarTrabajadoresANomina('nom-1', ['10']),
      ).rejects.toThrow(/empresa activa/i);
    });

    it('invalida el cálculo si la nómina ya tenía un cálculo vigente', async () => {
      repo.obtenerNominaCompleta.mockResolvedValue(
        nomina({
          estado: 'calculada',
          segmentos: [segmento({ id: 'seg-1', trabajadorIds: ['10'], ordinal: 1 })],
          evidenciaCalculo: {
            idCalculoPeriodo: 1,
            versionCalculo: 1,
            calculoVigente: true,
          },
        }),
      );
      repo.upsertSegmento.mockImplementation((s: SegmentoNomina) =>
        Promise.resolve(s),
      );
      const service = configurar({ repo });

      await service.agregarTrabajadoresANomina('nom-1', ['20']);

      expect(repo.invalidarCalculo).toHaveBeenCalledWith('nom-1');
      // No re-transiciona a dotacion_generada si ya estaba en calculada (solo
      // cambia a en_revision como efecto de invalidarCalculoPorCambio).
      const transicionesADotacion = (repo.transicionarEstado.mock.calls as unknown[][]).filter(
        (call) => {
          const arg = call[1] as { estadoDestino?: string } | undefined;
          return arg?.estadoDestino === 'dotacion_generada';
        },
      );
      expect(transicionesADotacion).toHaveLength(0);
    });
  });

  describe('listarMovimientosConfigurados — vista derivada para el paso Movimientos', () => {
    it('retorna [] cuando no hay empresa activa', async () => {
      const service = configurar({ repo, empresaId: null });
      const filas = await service.listarMovimientosConfigurados('nom-1');
      expect(filas).toEqual([]);
      expect(repo.listarRecurrentesActivos).not.toHaveBeenCalled();
    });

    it('retorna [] cuando la nómina no existe', async () => {
      repo.obtenerNominaCompleta.mockResolvedValue(null);
      const service = configurar({ repo });
      const filas = await service.listarMovimientosConfigurados('nom-inexistente');
      expect(filas).toEqual([]);
    });

    it('cruza recurrentes × dotación y clasifica el estado por trabajador', async () => {
      // 2 trabajadores en la nómina, 1 recurrente activo "global" (sin scope).
      repo.obtenerNominaCompleta.mockResolvedValue(nomina({ trabajadorIds: ['10', '11'] }));
      repo.listarRecurrentesActivos.mockResolvedValue([
        recurrente({ id: 'rec-1', tipo: 'BONO_FIJO' }),
      ]);
      // tr 10 ya tiene el movimiento aplicado; tr 11 no.
      const movExistente: MovimientoNomina = {
        id: 'mov-aplicado',
        nominaPeriodoId: 'nom-1',
        trabajadorId: '10',
        tipo: 'BONO_FIJO',
        categoria: 'haber',
        origen: 'recurrente',
        recurrenteId: 'rec-1',
        estado: 'aplicado',
        createdAt: '2026-06-01T00:00:00Z',
        updatedAt: '2026-06-01T00:00:00Z',
      };
      repo.listarMovimientos.mockResolvedValue([movExistente]);
      repo.listarDotacionPaginada.mockResolvedValue({
        filas: [
          {
            trabajadorId: '10',
            nombre: 'Carlos Soto',
            rut: '17.222.333-4',
            estado: 'listo',
            totalIncidenciasCriticas: 0,
            totalAdvertencias: 0,
            totalMovimientos: 1,
            tieneDatosBancarios: true,
            tieneDatosPrevisionales: true,
            cargo: 'Operario',
          },
          {
            trabajadorId: '11',
            nombre: 'María Rojas',
            rut: '18.444.555-6',
            estado: 'listo',
            totalIncidenciasCriticas: 0,
            totalAdvertencias: 0,
            totalMovimientos: 0,
            tieneDatosBancarios: true,
            tieneDatosPrevisionales: true,
          },
        ],
        total: 2,
      });

      const service = configurar({ repo });
      const filas = await service.listarMovimientosConfigurados('nom-1');

      expect(filas).toHaveLength(2);
      const porTrabajador = new Map(filas.map((f) => [f.trabajadorId, f]));
      expect(porTrabajador.get('10')?.estadoEnNomina).toBe('ya-cargado');
      expect(porTrabajador.get('10')?.movimientoNominaId).toBe('mov-aplicado');
      expect(porTrabajador.get('10')?.trabajadorNombre).toBe('Carlos Soto');
      expect(porTrabajador.get('10')?.cargo).toBe('Operario');
      expect(porTrabajador.get('11')?.estadoEnNomina).toBe('pendiente');
      expect(porTrabajador.get('11')?.movimientoNominaId).toBeUndefined();

      // filaId estable y único.
      const ids = filas.map((f) => f.filaId);
      expect(new Set(ids).size).toBe(2);
      expect(ids[0]).toMatch(/^(10|11)::rec-1::BONO_FIJO$/);
    });

    it('clasifica como "omitido-este-mes" cuando el movimiento existe con estado omitido', async () => {
      repo.obtenerNominaCompleta.mockResolvedValue(nomina({ trabajadorIds: ['10'] }));
      repo.listarRecurrentesActivos.mockResolvedValue([
        recurrente({ id: 'rec-1', tipo: 'DESC_PRESTAMO', categoria: 'descuento' }),
      ]);
      repo.listarMovimientos.mockResolvedValue([
        {
          id: 'mov-omit',
          nominaPeriodoId: 'nom-1',
          trabajadorId: '10',
          tipo: 'DESC_PRESTAMO',
          categoria: 'descuento',
          origen: 'recurrente',
          recurrenteId: 'rec-1',
          estado: 'omitido',
          createdAt: '2026-06-01T00:00:00Z',
          updatedAt: '2026-06-01T00:00:00Z',
        } satisfies MovimientoNomina,
      ]);
      repo.listarDotacionPaginada.mockResolvedValue({
        filas: [
          {
            trabajadorId: '10',
            nombre: 'Carlos Soto',
            rut: '17.222.333-4',
            estado: 'listo',
            totalIncidenciasCriticas: 0,
            totalAdvertencias: 0,
            totalMovimientos: 0,
            tieneDatosBancarios: true,
            tieneDatosPrevisionales: true,
          },
        ],
        total: 1,
      });

      const service = configurar({ repo });
      const filas = await service.listarMovimientosConfigurados('nom-1');
      expect(filas).toHaveLength(1);
      expect(filas[0].estadoEnNomina).toBe('omitido-este-mes');
      expect(filas[0].movimientoNominaId).toBe('mov-omit');
    });

    it('fallback de identidad cuando el trabajador no está en la dotación paginada', async () => {
      repo.obtenerNominaCompleta.mockResolvedValue(nomina({ trabajadorIds: ['99'] }));
      repo.listarRecurrentesActivos.mockResolvedValue([recurrente({ id: 'rec-1' })]);
      repo.listarMovimientos.mockResolvedValue([]);
      repo.listarDotacionPaginada.mockResolvedValue({ filas: [], total: 0 });
      const service = configurar({ repo });
      const filas = await service.listarMovimientosConfigurados('nom-1');
      expect(filas).toHaveLength(1);
      expect(filas[0].trabajadorNombre).toBe('Trabajador sin identificar');
      expect(filas[0].rut).toBe('');
    });
  });
});
