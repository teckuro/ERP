import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { SUPABASE_CLIENT } from '../../../core/services/supabase.service';
import { NominaCalculoSnapshotRepository } from './nomina-calculo-snapshot.repository';

const baseRow = {
  id_calculo_periodo: 1,
  id_nomina_periodo: 'nomina-uuid-1',
  periodo: '2026-05',
  id_empresa: null,
  estado: 'preliminar',
  fecha_generacion: '2026-05-05T10:00:00.000Z',
  usuario_generador: null,
  total_trabajadores: 1,
  total_haberes: 800000,
  total_descuentos: 150000,
  total_liquido: 650000,
  total_bloqueados: 0,
  total_advertencias: 0,
  version_motor: 'MOTOR-03B',
  hash_snapshot: 'fnv1a32:12345678',
  hash_parametros: 'fnv1a32:aaaaaaaa',
  hash_entradas: 'fnv1a32:bbbbbbbb',
  origen: 'preliminar',
  activo: true,
  reemplazado_por: null,
  observacion_anulacion: null,
  created_at: '2026-05-05T10:00:00.000Z',
  updated_at: '2026-05-05T10:00:00.000Z',
  aprobacion_operativa_estado: null,
  aprobacion_operativa_fecha: null,
  aprobacion_operativa_usuario_id: null,
  aprobacion_operativa_usuario_label: null,
  aprobacion_operativa_advertencias: [],
  aprobacion_operativa_metadata: {},
  cierre_operativo_estado: null,
  cierre_operativo_fecha: null,
  cierre_operativo_usuario_id: null,
  cierre_operativo_usuario_label: null,
  cierre_operativo_observacion: null,
  cierre_operativo_metadata: {},
};

const trabajadorRow = {
  id_calculo_trabajador: 10,
  id_calculo_periodo: 1,
  id_persona: 1,
  rut: '11.111.111-1',
  nombre_completo_snapshot: 'Ana Perez',
  estado: 'calculado_preliminar',
  sueldo_base: 800000,
  base_imponible_previsional: 800000,
  base_tributable: 800000,
  total_haberes_imponibles: 800000,
  total_haberes_no_imponibles: 0,
  total_descuentos_legales: 150000,
  total_descuentos_voluntarios: 0,
  impuesto_unico: 0,
  liquido_preliminar: 650000,
  cotizacion_afp: 0,
  cotizacion_salud: 0,
  cotizacion_afc: 0,
  cotizacion_sis: 0,
  cotizacion_sanna: 0,
  cotizacion_ley_16744_empleador: 0,
  created_at: '2026-05-05T10:00:00.000Z',
  updated_at: '2026-05-05T10:00:00.000Z',
};

const conceptoRow = {
  id_calculo_concepto: 20,
  id_calculo_trabajador: 10,
  id_concepto: null,
  tipo: 'haber',
  nombre_concepto_snapshot: 'Sueldo base',
  codigo_lre_snapshot: 'HAB001',
  monto: 800000,
  imponible: true,
  tributable: true,
  afecta_liquido: true,
  origen: 'contrato',
  trazabilidad_json: { fuente: 'contrato' },
  created_at: '2026-05-05T10:00:00.000Z',
};

const issueRow = {
  id_issue: 30,
  id_calculo_periodo: 1,
  id_calculo_trabajador: 10,
  codigo: 'INFO_RESULTADO',
  severidad: 'INFO',
  origen: 'calculo',
  mensaje: 'Información guardada.',
  campo: null,
  entidad_id: null,
  created_at: '2026-05-05T10:00:00.000Z',
};

const trazaRow = {
  id_trazabilidad: 40,
  id_calculo_periodo: 1,
  id_calculo_trabajador: 10,
  codigo: 'LIQUIDO_PRELIMINAR',
  origen: 'calculo',
  tabla_fuente: 'resultado',
  campo_fuente: 'liquido',
  vigencia_inicio: null,
  vigencia_fin: null,
  valor_entrada: 800000,
  formula: 'haberes - descuentos',
  valor_resultado: 650000,
  observacion: 'Liquido calculado.',
  created_at: '2026-05-05T10:00:00.000Z',
};

function query(result: unknown) {
  const chain = {
    select: vi.fn(() => chain),
    eq: vi.fn(() => chain),
    neq: vi.fn(() => chain),
    in: vi.fn(() => chain),
    is: vi.fn(() => chain),
    insert: vi.fn(() => chain),
    update: vi.fn(() => chain),
    limit: vi.fn(() => chain),
    order: vi.fn(() => chain),
    range: vi.fn(() => chain),
    maybeSingle: vi.fn(() => Promise.resolve({ data: result, error: null })),
    single: vi.fn(() => Promise.resolve({ data: result, error: null })),
    then: vi.fn((resolve: (value: { data: unknown; error: null }) => unknown) =>
      Promise.resolve({ data: result, error: null }).then(resolve),
    ),
  };
  return chain;
}

function snapshotParaGuardar(overrides: Record<string, unknown> = {}) {
  return {
    idCalculoPeriodo: null,
    nominaPeriodoId: 'nomina-uuid-1',
    periodo: '2026-05',
    idEmpresa: null,
    estado: 'preliminar',
    fechaGeneracion: '2026-05-05T10:00:00.000Z',
    usuarioGenerador: null,
    totalTrabajadores: 1,
    totalHaberes: 800000,
    totalDescuentos: 150000,
    totalLiquido: 650000,
    totalBloqueados: 0,
    totalAdvertencias: 1,
    versionMotor: 'MOTOR-03B',
    hashSnapshot: 'fnv1a32:nuevo',
    origen: 'preliminar',
    activo: true,
    reemplazadoPor: null,
    aprobacionOperativa: {
      estado: 'aprobado_operativamente',
      fecha: '2026-05-05T11:00:00.000Z',
      usuarioId: null,
      usuarioLabel: 'rrhh@empresa.cl',
      advertencias: ['No debe copiarse'],
      metadata: { idCalculoPeriodo: 1 },
    },
    trabajadores: [{
      idPersona: 1,
      rut: '11.111.111-1',
      nombreCompletoSnapshot: 'Ana Perez',
      estado: 'calculado_preliminar',
      sueldoBase: 800000,
      baseImponiblePrevisional: 800000,
      baseTributable: 800000,
      totalHaberesImponibles: 800000,
      totalHaberesNoImponibles: 0,
      totalDescuentosLegales: 150000,
      totalDescuentosVoluntarios: 0,
      impuestoUnico: 0,
      liquidoPreliminar: 650000,
      cotizacionAfp: 0,
      cotizacionSalud: 0,
      cotizacionAfc: 0,
      cotizacionSis: 0,
      cotizacionSanna: 0,
      cotizacionLey16744Empleador: 0,
      conceptos: [{
        idConcepto: null,
        tipo: 'haber',
        nombreConceptoSnapshot: 'Sueldo base',
        codigoLreSnapshot: 'HAB001',
        monto: 800000,
        imponible: true,
        tributable: true,
        afectaLiquido: true,
        origen: 'contrato',
        trazabilidadJson: { fuente: 'contrato' },
      }],
      issues: [{
        codigo: 'INFO_RESULTADO',
        severidad: 'INFO',
        origen: 'calculo',
        mensaje: 'Información guardada.',
        campo: null,
        entidadId: null,
      }],
      trazabilidad: [{
        codigo: 'LIQUIDO_PRELIMINAR',
        origen: 'calculo',
        tablaFuente: 'resultado',
        campoFuente: 'liquido',
        vigenciaInicio: null,
        vigenciaFin: null,
        valorEntrada: 800000,
        formula: 'haberes - descuentos',
        valorResultado: 650000,
        observacion: 'Liquido calculado.',
      }],
    }],
    issues: [],
    trazabilidad: [],
    ...overrides,
  } as any;
}

describe('NominaCalculoSnapshotRepository', () => {
  it('guarda borrador con trabajadores, issues y metadata', async () => {
    const insertQuery = query({
      ...baseRow,
      id_calculo_periodo: 9,
      estado: 'borrador',
      total_haberes: 0,
      total_descuentos: 0,
      total_liquido: 0,
      hash_snapshot: null,
      version_motor: 'BASE-NOMINA-01',
    });
    const trabajadoresInsertQuery = query([{ ...trabajadorRow, id_calculo_periodo: 9 }]);
    const issuesInsertQuery = query(null);
    const metadataUpdateQuery = query(null);
    const from = vi.fn()
      .mockReturnValueOnce(query(null))
      .mockReturnValueOnce(insertQuery)
      .mockReturnValueOnce(trabajadoresInsertQuery)
      .mockReturnValueOnce(issuesInsertQuery)
      .mockReturnValueOnce(metadataUpdateQuery);

    TestBed.configureTestingModule({
      providers: [
        NominaCalculoSnapshotRepository,
        {
          provide: SUPABASE_CLIENT,
          useValue: {
            from,
            rpc: vi.fn(),
            auth: { getUser: vi.fn() },
          },
        },
      ],
    });

    const repo = TestBed.inject(NominaCalculoSnapshotRepository);
    const guardado = await repo.guardarBaseNominaBorrador(
      snapshotParaGuardar({
        estado: 'borrador',
        totalHaberes: 0,
        totalDescuentos: 0,
        totalLiquido: 0,
        hashSnapshot: null,
        versionMotor: 'BASE-NOMINA-01',
        trabajadores: [
          {
            idPersona: 1,
            rut: '11.111.111-1',
            nombreCompletoSnapshot: 'Ana Perez',
            estado: 'calculado_preliminar',
            sueldoBase: 0,
            baseImponiblePrevisional: 0,
            baseTributable: 0,
            totalHaberesImponibles: 0,
            totalHaberesNoImponibles: 0,
            totalDescuentosLegales: 0,
            totalDescuentosVoluntarios: 0,
            impuestoUnico: 0,
            liquidoPreliminar: 0,
            cotizacionAfp: 0,
            cotizacionSalud: 0,
            cotizacionAfc: 0,
            cotizacionSis: 0,
            cotizacionSanna: 0,
            cotizacionLey16744Empleador: 0,
            conceptos: [],
            issues: [],
            trazabilidad: [],
          },
        ],
        issues: [
          {
            codigo: 'ADV_TEST',
            severidad: 'ADVERTENCIA',
            origen: 'pre_nomina',
            mensaje: 'Advertencia de prueba',
            campo: null,
            entidadId: null,
          },
        ],
        trazabilidad: [],
      }),
      {
        entradasMensuales: [],
        resumenPrevalidacion: null,
        prevalidacionEstado: 'LISTO_PARA_CALCULO',
      },
    );

    expect(insertQuery.insert).toHaveBeenCalledWith(expect.objectContaining({
      periodo: '2026-05',
      estado: 'borrador',
      activo: true,
    }));
    expect(trabajadoresInsertQuery.insert).toHaveBeenCalled();
    expect(issuesInsertQuery.insert).toHaveBeenCalled();
    expect(metadataUpdateQuery.update).toHaveBeenCalled();
    expect(guardado.snapshot.trabajadores).toHaveLength(1);
    expect(guardado.reemplazoSnapshotAnterior).toBe(false);
  });

  it('no reemplaza snapshot preliminar activo al guardar base borrador', async () => {
    const from = vi.fn(() => query(baseRow));

    TestBed.configureTestingModule({
      providers: [
        NominaCalculoSnapshotRepository,
        {
          provide: SUPABASE_CLIENT,
          useValue: {
            from,
            rpc: vi.fn(),
            auth: { getUser: vi.fn() },
          },
        },
      ],
    });

    const repo = TestBed.inject(NominaCalculoSnapshotRepository);
    await expect(repo.guardarBaseNominaBorrador(snapshotParaGuardar({ estado: 'borrador' }))).rejects.toThrow(
      'Ya existe una nómina generada para el período.',
    );
    expect(from).toHaveBeenCalledTimes(1);
  });

  it('guarda resultado preliminar mediante RPC atomica con payload completo', async () => {
    const nuevoRow = {
      ...baseRow,
      id_calculo_periodo: 2,
      estado: 'recalculado',
      origen: 'recalculo',
      hash_snapshot: 'fnv1a32:nuevo',
      aprobacion_operativa_estado: null,
      aprobacion_operativa_fecha: null,
      aprobacion_operativa_usuario_label: null,
      aprobacion_operativa_advertencias: [],
      aprobacion_operativa_metadata: {},
    };
    const from = vi.fn()
      .mockReturnValueOnce(query(baseRow))
      .mockReturnValueOnce(query(nuevoRow))
      .mockReturnValueOnce(query([{ ...trabajadorRow, id_calculo_periodo: 2 }]))
      .mockReturnValueOnce(query([conceptoRow]))
      .mockReturnValueOnce(query([issueRow]))
      .mockReturnValueOnce(query([trazaRow]));
    const rpc = vi.fn().mockResolvedValue({ data: 2, error: null });

    TestBed.configureTestingModule({
      providers: [
        NominaCalculoSnapshotRepository,
        {
          provide: SUPABASE_CLIENT,
          useValue: {
            from,
            rpc,
            auth: { getUser: vi.fn() },
          },
        },
      ],
    });

    const repo = TestBed.inject(NominaCalculoSnapshotRepository);
    const guardado = await repo.guardarSnapshotPreliminar(snapshotParaGuardar());
    const rpcPayload = rpc.mock.calls[0][1];

    expect(rpc).toHaveBeenCalledWith('guardar_nomina_calculo_snapshot', expect.any(Object));
    expect(rpcPayload.p_periodo).toBe('2026-05');
    expect(rpcPayload.p_cabecera.version_motor).toBe('MOTOR-03B');
    expect(rpcPayload.p_cabecera.aprobacion_operativa_estado).toBeUndefined();
    expect(rpcPayload.p_trabajadores[0]).toMatchObject({ trabajador_index: 0, id_persona: 1 });
    expect(rpcPayload.p_conceptos[0]).toMatchObject({ trabajador_index: 0, nombre_concepto_snapshot: 'Sueldo base' });
    expect(rpcPayload.p_observaciones[0]).toMatchObject({ trabajador_index: 0, mensaje: 'Información guardada.' });
    expect(rpcPayload.p_trazabilidad[0]).toMatchObject({ trabajador_index: 0, codigo: 'LIQUIDO_PRELIMINAR' });
    // F09: la RPC recibe la nómina para scopear el reemplazo del activo.
    expect(rpcPayload.p_id_nomina_periodo).toBe('nomina-uuid-1');
    expect(guardado.snapshot.idCalculoPeriodo).toBe(2);
    expect(guardado.snapshot.nominaPeriodoId).toBe('nomina-uuid-1');
    expect(guardado.snapshot.aprobacionOperativa).toBeNull();
    expect(guardado.reemplazoSnapshotAnterior).toBe(true);
  });

  it('guarda resultado preliminar aunque falten listas opcionales en runtime', async () => {
    const nuevoRow = {
      ...baseRow,
      id_calculo_periodo: 2,
      estado: 'recalculado',
      origen: 'recalculo',
      hash_snapshot: 'fnv1a32:nuevo',
    };
    const from = vi.fn()
      .mockReturnValueOnce(query(baseRow))
      .mockReturnValueOnce(query(nuevoRow))
      .mockReturnValueOnce(query([{ ...trabajadorRow, id_calculo_periodo: 2 }]))
      .mockReturnValueOnce(query([]))
      .mockReturnValueOnce(query([]))
      .mockReturnValueOnce(query([]));
    const rpc = vi.fn().mockResolvedValue({ data: 2, error: null });

    TestBed.configureTestingModule({
      providers: [
        NominaCalculoSnapshotRepository,
        {
          provide: SUPABASE_CLIENT,
          useValue: {
            from,
            rpc,
            auth: { getUser: vi.fn() },
          },
        },
      ],
    });

    const repo = TestBed.inject(NominaCalculoSnapshotRepository);
    const snapshot = snapshotParaGuardar({
      trabajadores: [{
        ...snapshotParaGuardar().trabajadores[0],
        conceptos: undefined,
        issues: undefined,
        trazabilidad: undefined,
      }],
      issues: undefined,
      trazabilidad: undefined,
    });

    const guardado = await repo.guardarSnapshotPreliminar(snapshot);
    const rpcPayload = rpc.mock.calls[0][1];

    expect(rpcPayload.p_trabajadores).toHaveLength(1);
    expect(rpcPayload.p_conceptos).toEqual([]);
    expect(rpcPayload.p_observaciones).toEqual([]);
    expect(rpcPayload.p_trazabilidad).toEqual([]);
    expect(guardado.snapshot.idCalculoPeriodo).toBe(2);
  });

  it('propaga error controlado si falla la RPC atomica', async () => {
    const from = vi.fn(() => query(baseRow));
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { message: 'violacion fk' } });

    TestBed.configureTestingModule({
      providers: [
        NominaCalculoSnapshotRepository,
        {
          provide: SUPABASE_CLIENT,
          useValue: {
            from,
            rpc,
            auth: { getUser: vi.fn() },
          },
        },
      ],
    });

    const repo = TestBed.inject(NominaCalculoSnapshotRepository);
    await expect(repo.guardarSnapshotPreliminar(snapshotParaGuardar())).rejects.toThrow(
      'No se pudo guardar el resultado preliminar completo. No se realizaron cambios parciales.',
    );
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it('mapea aprobacion operativa persistida desde nomina_calculo_periodo', async () => {
    const approvedRow = {
      ...baseRow,
      aprobacion_operativa_estado: 'aprobado_operativamente',
      aprobacion_operativa_fecha: '2026-05-05T11:00:00.000Z',
      aprobacion_operativa_usuario_label: 'rrhh@empresa.cl',
      aprobacion_operativa_advertencias: ['Advertencia visible'],
      aprobacion_operativa_metadata: { idCalculoPeriodo: 1 },
    };
    TestBed.configureTestingModule({
      providers: [
        NominaCalculoSnapshotRepository,
        {
          provide: SUPABASE_CLIENT,
          useValue: {
            from: vi.fn(() => query(approvedRow)),
            auth: { getUser: vi.fn() },
          },
        },
      ],
    });

    const repo = TestBed.inject(NominaCalculoSnapshotRepository);
    const snapshot = await repo.obtenerSnapshotActivo('2026-05');

    expect(snapshot?.aprobacionOperativa?.estado).toBe('aprobado_operativamente');
    expect(snapshot?.aprobacionOperativa?.usuarioLabel).toBe('rrhh@empresa.cl');
    expect(snapshot?.aprobacionOperativa?.advertencias).toEqual(['Advertencia visible']);
  });

  it('reconstruye responsable de aprobacion desde metadata persistida al recargar', async () => {
    const approvedRow = {
      ...baseRow,
      aprobacion_operativa_estado: 'aprobado_operativamente',
      aprobacion_operativa_fecha: '2026-05-05T11:00:00.000Z',
      aprobacion_operativa_usuario_id: null,
      aprobacion_operativa_usuario_label: null,
      aprobacion_operativa_metadata: {
        usuarioResponsableId: '00000000-0000-0000-0000-000000000002',
        usuarioResponsableNombre: 'rrhh.persistido@empresa.cl',
      },
    };
    TestBed.configureTestingModule({
      providers: [
        NominaCalculoSnapshotRepository,
        {
          provide: SUPABASE_CLIENT,
          useValue: {
            from: vi.fn(() => query(approvedRow)),
            auth: { getUser: vi.fn() },
          },
        },
      ],
    });

    const repo = TestBed.inject(NominaCalculoSnapshotRepository);
    const snapshot = await repo.obtenerSnapshotActivo('2026-05');

    expect(snapshot?.aprobacionOperativa?.usuarioId).toBe('00000000-0000-0000-0000-000000000002');
    expect(snapshot?.aprobacionOperativa?.usuarioLabel).toBe('rrhh.persistido@empresa.cl');
  });

  it('llama RPC cerrar_nomina_operativa con parametros correctos y mapea cierre', async () => {
    const cerradoRow = {
      ...baseRow,
      cierre_operativo_estado: 'cerrado_operativamente',
      cierre_operativo_fecha: '2026-05-05T12:00:00.000Z',
      cierre_operativo_usuario_id: '00000000-0000-0000-0000-000000000001',
      cierre_operativo_usuario_label: 'rrhh@empresa.cl',
      cierre_operativo_observacion: 'Cierre E2E',
      cierre_operativo_metadata: { periodo: '2026-05' },
    };
    const rpc = vi.fn().mockResolvedValue({ data: cerradoRow, error: null });

    TestBed.configureTestingModule({
      providers: [
        NominaCalculoSnapshotRepository,
        {
          provide: SUPABASE_CLIENT,
          useValue: {
            from: vi.fn(),
            rpc,
            auth: { getUser: vi.fn() },
          },
        },
      ],
    });

    const repo = TestBed.inject(NominaCalculoSnapshotRepository);
    const snapshot = await repo.cerrarNominaOperativa({
      idCalculoPeriodo: 1,
      periodo: '2026-05',
      observacion: 'Cierre E2E',
      metadata: { totalTrabajadores: 1 },
    });

    expect(rpc).toHaveBeenCalledWith('cerrar_nomina_operativa', {
      p_id_calculo_periodo: 1,
      p_periodo: '2026-05',
      p_observacion: 'Cierre E2E',
      p_metadata: { totalTrabajadores: 1 },
    });
    expect(snapshot.cierreOperativo?.estado).toBe('cerrado_operativamente');
    expect(snapshot.cierreOperativo?.usuarioLabel).toBe('rrhh@empresa.cl');
  });

  it('reconstruye responsable de cierre desde metadata persistida al recargar', async () => {
    const cerradoRow = {
      ...baseRow,
      cierre_operativo_estado: 'cerrado_operativamente',
      cierre_operativo_fecha: '2026-05-05T12:00:00.000Z',
      cierre_operativo_usuario_id: null,
      cierre_operativo_usuario_label: null,
      cierre_operativo_metadata: {
        usuarioResponsable: {
          id: '00000000-0000-0000-0000-000000000003',
          nombre: 'jefe.rrhh@empresa.cl',
        },
      },
    };
    TestBed.configureTestingModule({
      providers: [
        NominaCalculoSnapshotRepository,
        {
          provide: SUPABASE_CLIENT,
          useValue: {
            from: vi.fn(() => query(cerradoRow)),
            auth: { getUser: vi.fn() },
          },
        },
      ],
    });

    const repo = TestBed.inject(NominaCalculoSnapshotRepository);
    const snapshot = await repo.obtenerSnapshotActivo('2026-05');

    expect(snapshot?.cierreOperativo?.usuarioId).toBe('00000000-0000-0000-0000-000000000003');
    expect(snapshot?.cierreOperativo?.usuarioLabel).toBe('jefe.rrhh@empresa.cl');
  });

  it('sanitiza error operativo si falla RPC de cierre', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { message: 'detalle sql sensible' } });
    TestBed.configureTestingModule({
      providers: [
        NominaCalculoSnapshotRepository,
        {
          provide: SUPABASE_CLIENT,
          useValue: {
            from: vi.fn(),
            rpc,
            auth: { getUser: vi.fn() },
          },
        },
      ],
    });

    const repo = TestBed.inject(NominaCalculoSnapshotRepository);
    await expect(repo.cerrarNominaOperativa({ idCalculoPeriodo: 1, periodo: '2026-05' })).rejects.toThrow(
      'No se pudo cerrar operativamente la nómina. No se realizaron cambios parciales.',
    );
  });

  it('aprueba via fn_aprobar_prenomina_periodo enviando los tres hashes esperados', async () => {
    const updatedRow = {
      ...baseRow,
      aprobacion_operativa_estado: 'aprobado_operativamente',
      aprobacion_operativa_fecha: '2026-05-05T11:00:00.000Z',
      aprobacion_operativa_usuario_id: '00000000-0000-0000-0000-000000000001',
      aprobacion_operativa_usuario_label: 'rrhh@empresa.cl',
      aprobacion_operativa_advertencias: ['Advertencia visible'],
      aprobacion_operativa_metadata: { idCalculoPeriodo: 1 },
    };
    const selectQuery = query(baseRow);
    const from = vi.fn().mockReturnValueOnce(selectQuery);
    const rpc = vi.fn().mockImplementation((fn: string) => {
      if (fn === 'fn_validar_prenomina_periodo') {
        return Promise.resolve({ data: { ok: true, bloqueos: [], advertencias: [] }, error: null });
      }
      return Promise.resolve({ data: updatedRow, error: null });
    });

    TestBed.configureTestingModule({
      providers: [
        NominaCalculoSnapshotRepository,
        {
          provide: SUPABASE_CLIENT,
          useValue: {
            from,
            rpc,
            auth: { getUser: vi.fn() },
          },
        },
      ],
    });

    const repo = TestBed.inject(NominaCalculoSnapshotRepository);
    const snapshot = await repo.aprobarResultadoPreliminarOperativamente({
      idCalculoPeriodo: 1,
      periodo: '2026-05',
      advertencias: ['Advertencia visible'],
    });

    expect(rpc).toHaveBeenCalledWith('fn_validar_prenomina_periodo', expect.objectContaining({
      p_id_calculo_periodo: 1,
      p_periodo: '2026-05',
    }));
    expect(rpc).toHaveBeenCalledWith('fn_aprobar_prenomina_periodo', expect.objectContaining({
      p_id_calculo_periodo: 1,
      p_periodo: '2026-05',
      p_hash_snapshot: 'fnv1a32:12345678',
      p_hash_parametros: 'fnv1a32:aaaaaaaa',
      p_hash_entradas: 'fnv1a32:bbbbbbbb',
    }));
    expect(snapshot.aprobacionOperativa?.estado).toBe('aprobado_operativamente');
  });

  it('no aprueba si la validacion previa reporta bloqueos', async () => {
    const selectQuery = query(baseRow);
    const from = vi.fn().mockReturnValueOnce(selectQuery);
    const rpc = vi.fn().mockImplementation((fn: string) => {
      if (fn === 'fn_validar_prenomina_periodo') {
        return Promise.resolve({
          data: { ok: false, bloqueos: [{ codigo: 'HASH_MISMATCH', mensaje: 'El hash no coincide.' }], advertencias: [] },
          error: null,
        });
      }
      return Promise.resolve({ data: null, error: null });
    });

    TestBed.configureTestingModule({
      providers: [
        NominaCalculoSnapshotRepository,
        {
          provide: SUPABASE_CLIENT,
          useValue: {
            from,
            rpc,
            auth: { getUser: vi.fn() },
          },
        },
      ],
    });

    const repo = TestBed.inject(NominaCalculoSnapshotRepository);
    await expect(repo.aprobarResultadoPreliminarOperativamente({
      idCalculoPeriodo: 1,
      periodo: '2026-05',
      advertencias: [],
    })).rejects.toThrow('El hash no coincide.');

    expect(rpc).not.toHaveBeenCalledWith('fn_aprobar_prenomina_periodo', expect.anything());
  });

  it('consulta snapshot completo activo por periodo sin recalcular', async () => {
    const from = vi.fn()
      .mockReturnValueOnce(query(baseRow))
      .mockReturnValueOnce(query(baseRow))
      .mockReturnValueOnce(query([trabajadorRow]))
      .mockReturnValueOnce(query([conceptoRow]))
      .mockReturnValueOnce(query([issueRow]))
      .mockReturnValueOnce(query([trazaRow]));
    TestBed.configureTestingModule({
      providers: [
        NominaCalculoSnapshotRepository,
        {
          provide: SUPABASE_CLIENT,
          useValue: {
            from,
            auth: { getUser: vi.fn() },
          },
        },
      ],
    });

    const repo = TestBed.inject(NominaCalculoSnapshotRepository);
    const completo = await repo.obtenerSnapshotCompletoActivo('2026-05');

    expect(from).toHaveBeenCalledWith('nomina_calculo_periodo');
    expect(from).toHaveBeenCalledWith('nomina_calculo_trabajador');
    expect(from).toHaveBeenCalledWith('nomina_calculo_concepto');
    expect(from).toHaveBeenCalledWith('nomina_calculo_issue');
    expect(from).toHaveBeenCalledWith('nomina_calculo_trazabilidad');
    expect(completo?.cabecera.periodo).toBe('2026-05');
    expect(completo?.trabajadores[0].nombreCompletoSnapshot).toBe('Ana Perez');
    expect(completo?.trabajadores[0].conceptos[0].nombreConceptoSnapshot).toBe('Sueldo base');
    expect(completo?.observaciones[0].mensaje).toBe('Información guardada.');
    expect(completo?.trazabilidad[0].codigo).toBe('LIQUIDO_PRELIMINAR');
    expect(completo?.resumen.totalConceptos).toBe(1);
  });

  it('pagina los conceptos del snapshot más allá de 1.000 filas, en orden estable', async () => {
    const conceptos = Array.from({ length: 1_003 }, (_, i) => ({
      ...conceptoRow,
      id_calculo_concepto: i + 1,
    }));
    const cadena = query(null);
    let desde = 0;
    let hasta = 0;
    cadena.range = vi.fn((a: number, b: number) => {
      [desde, hasta] = [a, b];
      return cadena;
    }) as unknown as typeof cadena.range;
    cadena.then = vi.fn((resolve: (value: { data: unknown; error: null }) => unknown) =>
      Promise.resolve({ data: conceptos.slice(desde, hasta + 1), error: null }).then(resolve),
    );
    const from = vi.fn((tabla: string) => {
      if (tabla === 'nomina_calculo_concepto') return cadena;
      if (tabla === 'nomina_calculo_periodo') return query(baseRow);
      return query(tabla === 'nomina_calculo_trabajador' ? [trabajadorRow] : []);
    });
    TestBed.configureTestingModule({
      providers: [
        NominaCalculoSnapshotRepository,
        { provide: SUPABASE_CLIENT, useValue: { from, auth: { getUser: vi.fn() } } },
      ],
    });

    const repo = TestBed.inject(NominaCalculoSnapshotRepository);
    const completo = await repo.obtenerSnapshotCompletoPorId(1);

    expect(completo?.trabajadores[0].conceptos).toHaveLength(1_003);
    expect(cadena.order).toHaveBeenCalledWith('id_calculo_concepto', { ascending: true });
  });

  it('consulta snapshot completo por id_calculo_periodo', async () => {
    const from = vi.fn()
      .mockReturnValueOnce(query(baseRow))
      .mockReturnValueOnce(query([trabajadorRow]))
      .mockReturnValueOnce(query([]))
      .mockReturnValueOnce(query([]))
      .mockReturnValueOnce(query([]));
    TestBed.configureTestingModule({
      providers: [
        NominaCalculoSnapshotRepository,
        {
          provide: SUPABASE_CLIENT,
          useValue: {
            from,
            auth: { getUser: vi.fn() },
          },
        },
      ],
    });

    const repo = TestBed.inject(NominaCalculoSnapshotRepository);
    const completo = await repo.obtenerSnapshotCompletoPorId(1);

    expect(completo?.cabecera.idCalculoPeriodo).toBe(1);
    expect(completo?.trabajadores.length).toBe(1);
  });

  it('retorna null si no existe snapshot completo por id', async () => {
    TestBed.configureTestingModule({
      providers: [
        NominaCalculoSnapshotRepository,
        {
          provide: SUPABASE_CLIENT,
          useValue: {
            from: vi.fn(() => query(null)),
            auth: { getUser: vi.fn() },
          },
        },
      ],
    });

    const repo = TestBed.inject(NominaCalculoSnapshotRepository);
    await expect(repo.obtenerSnapshotCompletoPorId(99)).resolves.toBeNull();
  });

  it('maneja error de Supabase al consultar snapshot completo', async () => {
    const failing = query(null);
    (failing as any).maybeSingle = vi.fn(() => Promise.resolve({ data: null, error: { message: 'red' } }));
    TestBed.configureTestingModule({
      providers: [
        NominaCalculoSnapshotRepository,
        {
          provide: SUPABASE_CLIENT,
          useValue: {
            from: vi.fn(() => failing),
            auth: { getUser: vi.fn() },
          },
        },
      ],
    });

    const repo = TestBed.inject(NominaCalculoSnapshotRepository);
    await expect(repo.obtenerSnapshotCompletoPorId(1)).rejects.toThrow('No se pudo consultar el resultado guardado');
  });

  it('obtenerSnapshotParametrosBase filtra por nominaPeriodoId', async () => {
    const baseNominaA = {
      ...baseRow,
      id_calculo_periodo: 10,
      id_nomina_periodo: 'nom-a',
      version_motor: 'PARAMETROS-BASE-01',
      estado: 'borrador',
      activo: true,
    };
    const baseNominaB = {
      ...baseRow,
      id_calculo_periodo: 11,
      id_nomina_periodo: 'nom-b',
      version_motor: 'PARAMETROS-BASE-01',
      estado: 'borrador',
      activo: true,
    };
    const from = vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn((_col: string, id: string) => ({
          order: vi.fn(() =>
            query(id === 'nom-a' ? [baseNominaA] : id === 'nom-b' ? [baseNominaB] : []),
          ),
        })),
      })),
    }));
    TestBed.configureTestingModule({
      providers: [
        NominaCalculoSnapshotRepository,
        {
          provide: SUPABASE_CLIENT,
          useValue: { from, auth: { getUser: vi.fn() } },
        },
      ],
    });

    const repo = TestBed.inject(NominaCalculoSnapshotRepository);
    const snapshotA = await repo.obtenerSnapshotParametrosBase('2026-05', null, 'nom-a');
    const snapshotB = await repo.obtenerSnapshotParametrosBase('2026-05', null, 'nom-b');

    expect(snapshotA?.idCalculoPeriodo).toBe(10);
    expect(snapshotB?.idCalculoPeriodo).toBe(11);
  });

  it('listarSnapshotsNomina consulta por id_nomina_periodo', async () => {
    const rows = [{ ...baseRow, id_nomina_periodo: 'nom-x' }];
    const order = vi.fn(() => query(rows));
    const eq = vi.fn(() => ({ order }));
    const select = vi.fn(() => ({ eq }));
    const from = vi.fn(() => ({ select }));
    TestBed.configureTestingModule({
      providers: [
        NominaCalculoSnapshotRepository,
        {
          provide: SUPABASE_CLIENT,
          useValue: { from, auth: { getUser: vi.fn() } },
        },
      ],
    });

    const repo = TestBed.inject(NominaCalculoSnapshotRepository);
    const snapshots = await repo.listarSnapshotsNomina('nom-x');

    expect(from).toHaveBeenCalledWith('nomina_calculo_periodo');
    expect(snapshots).toHaveLength(1);
    expect(snapshots[0]?.nominaPeriodoId).toBe('nom-x');
  });
});
