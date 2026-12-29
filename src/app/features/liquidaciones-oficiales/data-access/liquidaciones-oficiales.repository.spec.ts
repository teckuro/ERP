import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { SUPABASE_CLIENT } from '../../../core/services/supabase.service';
import { LiquidacionesOficialesRepository } from './liquidaciones-oficiales.repository';

describe('LiquidacionesOficialesRepository', () => {
  describe('listarPagoPorCalculo', () => {
    const crear = (respuesta: { data: unknown; error: unknown }) => {
      const pasos: [string, unknown[]][] = [];
      const consulta: Record<string, unknown> = {};
      for (const paso of ['select', 'in', 'eq', 'is', 'or', 'limit', 'order']) {
        consulta[paso] = (...args: unknown[]) => {
          pasos.push([paso, args]);
          return consulta;
        };
      }
      consulta['range'] = () => Promise.resolve(respuesta);
      const from = vi.fn(() => consulta);
      TestBed.configureTestingModule({
        providers: [{ provide: SUPABASE_CLIENT, useValue: { from } }],
      });
      return { repository: TestBed.inject(LiquidacionesOficialesRepository), pasos, from };
    };

    it('lee varios meses en una consulta, con una persona de muestra por pregunta', async () => {
      const fila = { id_calculo_periodo: 1, periodo: '2026-11', version: 1 };
      const persona = [{ id_liquidacion_trabajador: 9 }];
      const { repository, pasos, from } = crear({
        data: [
          { ...fila, id_liquidacion_periodo: 4, personas: persona, sin_pagar: persona },
          { ...fila, id_liquidacion_periodo: 5, personas: persona, sin_pagar: [] },
          { ...fila, id_liquidacion_periodo: 6, personas: [], sin_pagar: [] },
        ],
        error: null,
      });
      const filas = await repository.listarPagoPorCalculo([1, 2, 3]);
      expect(filas.map((f) => [f.conPersonas, f.conSinPagar])).toEqual([
        [true, true],
        [true, false],
        [false, false],
      ]);
      expect(from).toHaveBeenCalledTimes(1);
      expect(pasos).toContainEqual(['in', ['id_calculo_periodo', [1, 2, 3]]]);
      expect(pasos).toContainEqual(['eq', ['activo', true]]);
      expect(pasos).toContainEqual(['is', ['sin_pagar.fecha_pago', null]]);
      expect(pasos).toContainEqual(['limit', [1, { referencedTable: 'sin_pagar' }]]);
    });

    it('sin cálculos no consulta', async () => {
      const { repository, from } = crear({ data: [], error: null });
      expect(await repository.listarPagoPorCalculo([])).toEqual([]);
      expect(from).not.toHaveBeenCalled();
    });

    it('traduce el error', async () => {
      const { repository } = crear({
        data: null,
        error: { code: '42501', message: 'permission denied' },
      });
      await expect(repository.listarPagoPorCalculo([1])).rejects.not.toThrow('permission denied');
    });
  });

  it('llama RPC generar_liquidaciones_oficiales y mapea snake_case a camelCase', async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: {
        id_liquidacion_periodo: 7,
        id_calculo_periodo: 15,
        periodo: '2026-04',
        estado: 'generada',
        fecha_generacion: '2026-05-10T10:00:00.000Z',
        usuario_generacion_label: 'rrhh@empresa.cl',
        total_trabajadores: 1,
        total_haberes: 100,
        total_descuentos: 20,
        total_liquido: 80,
        metadata: { origen: 'test' },
      },
      error: null,
    });

    TestBed.configureTestingModule({
      providers: [
        LiquidacionesOficialesRepository,
        { provide: SUPABASE_CLIENT, useValue: { rpc } },
      ],
    });

    const repository = TestBed.inject(LiquidacionesOficialesRepository);
    const result = await repository.generarLiquidacionesOficiales({
      idCalculoPeriodo: 15,
      periodo: '2026-04',
    });

    expect(rpc).toHaveBeenCalledWith('generar_liquidaciones_oficiales', {
      p_id_calculo_periodo: 15,
      p_periodo: '2026-04',
      p_metadata: {},
    });
    expect(result.idLiquidacionPeriodo).toBe(7);
    expect(result.totalLiquido).toBe(80);
  });

  it('maneja error RPC con mensaje operativo', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { message: 'duplicate key' } });
    TestBed.configureTestingModule({
      providers: [
        LiquidacionesOficialesRepository,
        { provide: SUPABASE_CLIENT, useValue: { rpc } },
      ],
    });

    const repository = TestBed.inject(LiquidacionesOficialesRepository);
    await expect(repository.generarLiquidacionesOficiales({
      idCalculoPeriodo: 15,
      periodo: '2026-04',
    })).rejects.toThrow('No se pudo generar las liquidaciones oficiales');
  });

  it('persiste estado revisión vía RPC cuando está disponible', async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: {
        id_liquidacion_trabajador: 12,
        id_liquidacion_periodo: 1,
        id_calculo_periodo: 15,
        nombre_trabajador: 'Ana Pérez',
        estado_revision: 'autorizada',
        metadata: { estadoRevision: 'autorizada' },
        base_imponible: 0,
        base_tributable: 0,
        total_haberes: 0,
        total_descuentos: 0,
        total_aportes_empleador_referencia: 0,
        liquido_pagar: 0,
        observaciones: [],
      },
      error: null,
    });

    TestBed.configureTestingModule({
      providers: [
        LiquidacionesOficialesRepository,
        { provide: SUPABASE_CLIENT, useValue: { rpc } },
      ],
    });

    const repository = TestBed.inject(LiquidacionesOficialesRepository);
    const result = await repository.actualizarEstadoRevisionTrabajador(12, 'autorizada', 'autorizar');

    expect(rpc).toHaveBeenCalledWith('actualizar_estado_revision_liquidacion_trabajador', {
      p_id_liquidacion_trabajador: 12,
      p_estado_revision: 'autorizada',
      p_accion: 'autorizar',
    });
    expect(result.estadoRevision).toBe('autorizada');
    expect(result.idLiquidacionTrabajador).toBe(12);
  });

  it('retorna metadata de auditoría desde RPC sin segundo update', async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: {
        id_liquidacion_trabajador: 12,
        id_liquidacion_periodo: 1,
        id_calculo_periodo: 15,
        nombre_trabajador: 'Ana Pérez',
        estado_revision: 'autorizada',
        metadata: {
          estadoRevision: 'autorizada',
          autorizadoPor: 'María González Rojas',
          autorizacion: {
            usuarioNombre: 'María González Rojas',
            registradoEn: '2026-07-09T12:00:00.000Z',
          },
        },
        base_imponible: 0,
        base_tributable: 0,
        total_haberes: 0,
        total_descuentos: 0,
        total_aportes_empleador_referencia: 0,
        liquido_pagar: 0,
        observaciones: [],
      },
      error: null,
    });
    const from = vi.fn();

    TestBed.configureTestingModule({
      providers: [
        LiquidacionesOficialesRepository,
        { provide: SUPABASE_CLIENT, useValue: { rpc, from } },
      ],
    });

    const repository = TestBed.inject(LiquidacionesOficialesRepository);
    const result = await repository.actualizarEstadoRevisionTrabajador(12, 'autorizada', 'autorizar');

    expect(from).not.toHaveBeenCalled();
    expect(result.metadata['autorizadoPor']).toBe('María González Rojas');
  });

  it('hace fallback a UPDATE directo si la RPC no está desplegada', async () => {
    const single = vi.fn().mockResolvedValue({
      data: {
        id_liquidacion_trabajador: 12,
        id_liquidacion_periodo: 1,
        id_calculo_periodo: 15,
        nombre_trabajador: 'Ana Pérez',
        metadata: {},
        base_imponible: 0,
        base_tributable: 0,
        total_haberes: 0,
        total_descuentos: 0,
        total_aportes_empleador_referencia: 0,
        liquido_pagar: 0,
        observaciones: [],
      },
      error: null,
    });
    const updateChain = {
      eq: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          single,
        }),
      }),
    };
    const from = vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({ single }),
      }),
      update: vi.fn().mockReturnValue(updateChain),
    });
    const rpc = vi.fn().mockResolvedValue({
      data: null,
      error: { code: 'PGRST202', message: 'Could not find the function' },
    });

    TestBed.configureTestingModule({
      providers: [
        LiquidacionesOficialesRepository,
        { provide: SUPABASE_CLIENT, useValue: { rpc, from } },
      ],
    });

    const repository = TestBed.inject(LiquidacionesOficialesRepository);
    const result = await repository.actualizarEstadoRevisionTrabajador(12, 'pago_registrado');

    expect(from).toHaveBeenCalledWith('nomina_liquidacion_trabajador');
    expect(result.nombreTrabajador).toBe('Ana Pérez');
  });

  it('registra emisión formal vía RPC emitir_liquidacion_trabajador', async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: {
        id_liquidacion_emision: 99,
        id_liquidacion_trabajador: 12,
        id_liquidacion_periodo: 3,
        version_liquidacion: 2,
        usuario_id: 'user-1',
        usuario_label: 'rrhh@empresa.cl',
        canal: 'vista_oficial',
        emitido_en: '2026-07-05T12:00:00.000Z',
        metadata: { origen: 'test' },
      },
      error: null,
    });

    TestBed.configureTestingModule({
      providers: [
        LiquidacionesOficialesRepository,
        { provide: SUPABASE_CLIENT, useValue: { rpc } },
      ],
    });

    const repository = TestBed.inject(LiquidacionesOficialesRepository);
    const result = await repository.emitirLiquidacionTrabajador(12, 'vista_oficial', { origen: 'test' });

    expect(rpc).toHaveBeenCalledWith('emitir_liquidacion_trabajador', {
      p_id_liquidacion_trabajador: 12,
      p_canal: 'vista_oficial',
      p_metadata: { origen: 'test' },
    });
    expect(result.idLiquidacionEmision).toBe(99);
    expect(result.versionLiquidacion).toBe(2);
    expect(result.canal).toBe('vista_oficial');
  });
  describe('LIQ-PAGO-01', () => {
    const fila = {
      id_liquidacion_trabajador: 12,
      id_liquidacion_periodo: 1,
      id_calculo_periodo: 15,
      nombre_trabajador: 'Ana Pérez',
      estado_revision: 'pago_registrado',
      forma_pago: 'transferencia',
      fecha_pago: '2026-12-04',
      metadata: {},
      base_imponible: 0,
      base_tributable: 0,
      total_haberes: 0,
      total_descuentos: 0,
      total_aportes_empleador_referencia: 0,
      liquido_pagar: 0,
      observaciones: [],
    };

    it('envía forma y fecha al registrar el pago y mapea las columnas', async () => {
      const rpc = vi.fn().mockResolvedValue({ data: fila, error: null });
      TestBed.configureTestingModule({
        providers: [LiquidacionesOficialesRepository, { provide: SUPABASE_CLIENT, useValue: { rpc } }],
      });
      const repository = TestBed.inject(LiquidacionesOficialesRepository);

      const result = await repository.actualizarEstadoRevisionTrabajador(
        12, 'pago_registrado', 'registrar_pago', undefined,
        { formaPago: 'transferencia', fechaPago: '2026-12-04' },
      );

      expect(rpc).toHaveBeenCalledWith('actualizar_estado_revision_liquidacion_trabajador', {
        p_id_liquidacion_trabajador: 12,
        p_estado_revision: 'pago_registrado',
        p_accion: 'registrar_pago',
        p_forma_pago: 'transferencia',
        p_fecha_pago: '2026-12-04',
      });
      expect(result.formaPago).toBe('transferencia');
      expect(result.fechaPago).toBe('2026-12-04');
    });

    it('no usa el respaldo local para el pago si falta la RPC', async () => {
      const rpc = vi.fn().mockResolvedValue({
        data: null,
        error: { code: 'PGRST202', message: 'Could not find the function' },
      });
      const from = vi.fn();
      TestBed.configureTestingModule({
        providers: [LiquidacionesOficialesRepository, { provide: SUPABASE_CLIENT, useValue: { rpc, from } }],
      });
      const repository = TestBed.inject(LiquidacionesOficialesRepository);

      await expect(
        repository.actualizarEstadoRevisionTrabajador(
          12, 'pago_registrado', 'registrar_pago', undefined,
          { formaPago: 'cheque', fechaPago: '2026-12-01' },
        ),
      ).rejects.toThrow();
      expect(from).not.toHaveBeenCalled();
    });

    it('llama la RPC por lote y devuelve aceptadas y rechazadas', async () => {
      const rpc = vi.fn().mockResolvedValue({
        data: { aceptadas: [12], rechazadas: [{ id: 13, motivo: 'Su perfil no permite modificar liquidaciones.' }] },
        error: null,
      });
      TestBed.configureTestingModule({
        providers: [LiquidacionesOficialesRepository, { provide: SUPABASE_CLIENT, useValue: { rpc } }],
      });
      const repository = TestBed.inject(LiquidacionesOficialesRepository);

      const result = await repository.actualizarEstadoRevisionLote([12, 13], 'autorizada', 'autorizar');

      expect(rpc).toHaveBeenCalledWith('actualizar_estado_revision_liquidaciones_lote', {
        p_ids: [12, 13],
        p_estado_revision: 'autorizada',
        p_accion: 'autorizar',
      });
      expect(result).toEqual({
        aceptadas: [12],
        rechazadas: [{ id: 13, motivo: 'Su perfil no permite modificar liquidaciones.' }],
      });
    });
  });
  describe('varias liquidaciones', () => {
    function conRespuestas(tablas: Record<string, (filtro: unknown) => unknown>) {
      const consultas: string[] = [];
      const from = vi.fn((tabla: string) => {
        consultas.push(tabla);
        let filtro: unknown;
        const cadena = {
          select: () => cadena,
          in: (_: string, valor: unknown) => ((filtro = valor), cadena),
          eq: (_: string, valor: unknown) => ((filtro = valor), cadena),
          order: () => cadena,
          range: (desde: number, hasta: number) => {
            const respuesta = tablas[tabla](filtro) as { data: unknown[] | null; error: unknown };
            return Promise.resolve({
              ...respuesta,
              data: respuesta.data?.slice(desde, hasta + 1) ?? null,
            });
          },
          then: (resolver: (valor: unknown) => unknown) =>
            Promise.resolve(tablas[tabla](filtro)).then(resolver),
          maybeSingle: () => Promise.resolve(tablas[tabla](filtro)),
        };
        return cadena;
      });
      TestBed.configureTestingModule({
        providers: [LiquidacionesOficialesRepository, { provide: SUPABASE_CLIENT, useValue: { from } }],
      });
      return { repository: TestBed.inject(LiquidacionesOficialesRepository), consultas };
    }

    it('pide los conceptos por tandas de 25 y los agrupa por liquidación', async () => {
      const { repository, consultas } = conRespuestas({
        nomina_liquidacion_concepto: (ids) => ({
          data: (ids as number[]).map((id) => ({
            id_liquidacion_concepto: id,
            id_liquidacion_trabajador: id,
            nombre: 'Sueldo base',
            tipo: 'haber',
            monto: 1,
          })),
          error: null,
        }),
      });
      const ids = Array.from({ length: 30 }, (_, i) => i + 1);

      const conceptos = await repository.obtenerConceptosTrabajadores(ids);

      expect(consultas).toHaveLength(2);
      expect([...conceptos.keys()]).toEqual(ids);
    });

    it('lee todas las filas aunque una tanda pase de 1.000', async () => {
      const { repository } = conRespuestas({
        nomina_liquidacion_concepto: () => ({
          data: Array.from({ length: 1_005 }, (_, i) => ({
            id_liquidacion_concepto: i + 1,
            id_liquidacion_trabajador: 1,
            nombre: 'Sueldo base',
            tipo: 'haber',
            monto: 1,
          })),
          error: null,
        }),
      });

      const conceptos = await repository.obtenerConceptosTrabajadores([1]);

      expect(conceptos.get(1)).toHaveLength(1_005);
    });

    it('si una tanda falla no devuelve un detalle a medias', async () => {
      const { repository } = conRespuestas({
        nomina_liquidacion_concepto: () => ({ data: null, error: { code: '42501', message: 'x' } }),
      });
      await expect(repository.obtenerConceptosTrabajadores([1])).rejects.toThrow();
    });

    it('ubica la nómina y la versión de una liquidación', async () => {
      const { repository } = conRespuestas({
        nomina_liquidacion_trabajador: (id) => ({
          data: id === 7 ? { id_liquidacion_periodo: 3 } : null,
          error: null,
        }),
        nomina_liquidacion_periodo: () => ({
          data: { id_liquidacion_periodo: 3, id_nomina_periodo: 'n1' },
          error: null,
        }),
      });
      expect(await repository.ubicarLiquidacion(7)).toEqual({
        idNomina: 'n1',
        idLiquidacionPeriodo: 3,
      });
      expect(await repository.ubicarLiquidacion(8)).toBeNull();
    });
  });


  it('lee la segunda página de trabajadores con un orden estable', async () => {
    const paginas = [
      Array.from({ length: 1000 }, (_, i) => ({ id_liquidacion_trabajador: i })),
      [{ id_liquidacion_trabajador: 1000 }],
    ];
    const consulta = {
      select: vi.fn(() => consulta),
      eq: vi.fn(() => consulta),
      order: vi.fn(() => consulta),
      range: vi.fn(() => Promise.resolve({ data: paginas.shift(), error: null })),
    };
    TestBed.configureTestingModule({
      providers: [
        LiquidacionesOficialesRepository,
        { provide: SUPABASE_CLIENT, useValue: { from: () => consulta } },
      ],
    });

    const filas = await TestBed.inject(
      LiquidacionesOficialesRepository,
    ).obtenerLiquidacionesTrabajadores(7);

    expect(filas).toHaveLength(1001);
    expect(consulta.range).toHaveBeenLastCalledWith(1000, 1999);
    expect(consulta.order).toHaveBeenCalledWith('id_liquidacion_trabajador', { ascending: true });
  });
});
