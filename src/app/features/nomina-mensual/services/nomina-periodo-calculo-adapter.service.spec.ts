import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { mapResultadoMotorToSnapshotPayload } from '../rules/proceso-mensual-snapshot.rules';
import { NominaCalculoSnapshotRepository } from '../data-access/nomina-calculo-snapshot.repository';
import { NominaConsolidacionRepository } from '../data-access/nomina-consolidacion.repository';
import { NominaPeriodoService } from './nomina-periodo.service';
import { NominaPlantillaCicloService } from './nomina-plantilla-ciclo.service';
import { ProcesoMensualService } from './proceso-mensual.service';
import { NominaPeriodoCalculoAdapterService } from './nomina-periodo-calculo-adapter.service';
import { CALCULO_SERVIDOR_SOMBRA } from './calculo-servidor-sombra.service';

describe('NominaPeriodoCalculoAdapterService', () => {
  it('calcula solo la dotación seleccionada, guarda snapshot y registra totales', async () => {
    const nominas = {
      obtenerNomina: vi.fn().mockResolvedValue({
        id: 'nom-1',
        periodo: '2026-06',
        empresaId: '42',
        trabajadorIds: ['10', '11'],
        naturaleza: 'liquidacion_legal',
        tipo: 'mensual',
      }),
      listarMovimientos: vi.fn().mockResolvedValue([]),
      registrarCalculo: vi.fn().mockResolvedValue(undefined),
    };
    const resultado = {
      periodo: '2026-06',
      estado: 'LISTO',
      generadoEn: '2026-06-05T00:00:00Z',
      resumen: {
        totalTrabajadoresCalculados: 2,
        totalBloqueados: 0,
        totalConAdvertencias: 0,
        totalHaberes: 200,
        totalDescuentos: 50,
        totalLiquidoPreliminar: 150,
      },
      liquidaciones: [],
      issues: [],
    };
    const motor = {
      generarCalculoPeriodo: vi.fn().mockResolvedValue(resultado),
      guardarSnapshotPreliminar: vi.fn().mockResolvedValue({
        ok: true,
        snapshot: { idCalculoPeriodo: 77 },
        issues: [],
      }),
    };
    TestBed.configureTestingModule({
      providers: [
        NominaPeriodoCalculoAdapterService,
        { provide: NominaPeriodoService, useValue: nominas },
        { provide: ProcesoMensualService, useValue: motor },
        { provide: NominaCalculoSnapshotRepository, useValue: {} },
        { provide: NominaPlantillaCicloService, useValue: { obtenerPorId: vi.fn() } },
        { provide: NominaConsolidacionRepository, useValue: { registrarConsolidacionCalculo: vi.fn(), listarAnticipos: vi.fn().mockResolvedValue(new Map()) } },
      ],
    });

    const servicio = TestBed.inject(NominaPeriodoCalculoAdapterService);
    await servicio.calcular('nom-1');

    expect(motor.generarCalculoPeriodo).toHaveBeenCalledWith('2026-06', [10, 11], {
      nominaPeriodoId: 'nom-1',
      movimientosNomina: [],
    });
    expect(nominas.listarMovimientos).toHaveBeenCalledWith('nom-1');
    expect(motor.guardarSnapshotPreliminar).toHaveBeenCalledWith('2026-06', {
      idEmpresa: 42,
      nominaPeriodoId: 'nom-1',
    });
    expect(nominas.registrarCalculo).toHaveBeenCalledWith('nom-1', {
      idCalculoPeriodo: 77,
      totalTrabajadores: 2,
      totalHaberes: 200,
      totalDescuentos: 50,
      totalLiquido: 150,
    });
  });

  it('M24: calcula una dotación de más de 500 personas', async () => {
    const ids = Array.from({ length: 1_200 }, (_, i) => i + 1);
    const generarCalculoPeriodo = vi.fn().mockResolvedValue({ liquidaciones: [] });
    TestBed.configureTestingModule({
      providers: [
        NominaPeriodoCalculoAdapterService,
        {
          provide: NominaPeriodoService,
          useValue: {
            obtenerNomina: vi.fn().mockResolvedValue({
              id: 'nom-1',
              periodo: '2026-06',
              trabajadorIds: ids.map(String),
              naturaleza: 'liquidacion_legal',
            }),
            listarMovimientos: vi.fn().mockResolvedValue([]),
          },
        },
        { provide: ProcesoMensualService, useValue: { generarCalculoPeriodo } },
        { provide: NominaCalculoSnapshotRepository, useValue: {} },
        { provide: NominaPlantillaCicloService, useValue: {} },
        {
          provide: NominaConsolidacionRepository,
          useValue: { listarAnticipos: vi.fn().mockResolvedValue(new Map()) },
        },
      ],
    });

    await TestBed.inject(NominaPeriodoCalculoAdapterService).calcularResultado('nom-1');

    expect(generarCalculoPeriodo).toHaveBeenCalledWith('2026-06', ids, expect.anything());
  });

  it('pide la comparación en el servidor solo después de guardar, y calcularResultado no guarda', async () => {
    const nominas = {
      obtenerNomina: vi.fn().mockResolvedValue({
        id: 'nom-1',
        periodo: '2026-06',
        empresaId: '42',
        trabajadorIds: ['10'],
        naturaleza: 'liquidacion_legal',
        tipo: 'mensual',
      }),
      listarMovimientos: vi.fn().mockResolvedValue([]),
      registrarCalculo: vi.fn().mockResolvedValue(undefined),
    };
    const resultado = {
      periodo: '2026-06',
      estado: 'calculado_preliminar',
      generadoEn: '2026-06-05T00:00:00Z',
      resumen: {
        totalTrabajadoresCalculados: 1,
        totalBloqueados: 0,
        totalConAdvertencias: 0,
        totalHaberes: 100,
        totalDescuentos: 10,
        totalLiquidoPreliminar: 90,
      },
      liquidaciones: [],
      issues: [],
    };
    const motor = {
      generarCalculoPeriodo: vi.fn().mockResolvedValue(resultado),
      guardarSnapshotPreliminar: vi.fn().mockResolvedValue({ ok: true, snapshot: { idCalculoPeriodo: 5 }, issues: [] }),
    };
    const sombra = { comparar: vi.fn(), calculaEnServidor: () => false, ultimaVerificacion: signal(null) };
    TestBed.configureTestingModule({
      providers: [
        NominaPeriodoCalculoAdapterService,
        { provide: NominaPeriodoService, useValue: nominas },
        { provide: ProcesoMensualService, useValue: motor },
        { provide: NominaCalculoSnapshotRepository, useValue: {} },
        { provide: NominaPlantillaCicloService, useValue: { obtenerPorId: vi.fn() } },
        { provide: NominaConsolidacionRepository, useValue: { registrarConsolidacionCalculo: vi.fn(), listarAnticipos: vi.fn().mockResolvedValue(new Map()) } },
        { provide: CALCULO_SERVIDOR_SOMBRA, useValue: sombra },
      ],
    });
    const servicio = TestBed.inject(NominaPeriodoCalculoAdapterService);

    const sinGuardar = await servicio.calcularResultado('nom-1');
    expect(sinGuardar.resultado).toBe(resultado);
    expect(motor.guardarSnapshotPreliminar).not.toHaveBeenCalled();
    expect(sombra.comparar).not.toHaveBeenCalled();

    await servicio.calcular('nom-1');
    expect(sombra.comparar).toHaveBeenCalledTimes(1);
    expect(sombra.comparar).toHaveBeenCalledWith('nom-1');
    expect(motor.guardarSnapshotPreliminar.mock.invocationCallOrder[0]).toBeLessThan(
      sombra.comparar.mock.invocationCallOrder[0],
    );
  });

  it('con calculoServidor=servidor no calcula en el navegador: el servidor calcula y se lee lo guardado', async () => {
    const motor = { generarCalculoPeriodo: vi.fn(), guardarSnapshotPreliminar: vi.fn() };
    const nominas = { obtenerNomina: vi.fn(), registrarCalculo: vi.fn() };
    const sombra = {
      comparar: vi.fn(),
      calculaEnServidor: () => true,
      calcular: vi.fn().mockResolvedValue({ idCalculoPeriodo: 9, idEmpresa: 1 }),
      ultimaVerificacion: signal(null),
    };
    TestBed.configureTestingModule({
      providers: [
        NominaPeriodoCalculoAdapterService,
        { provide: NominaPeriodoService, useValue: nominas },
        { provide: ProcesoMensualService, useValue: motor },
        { provide: NominaCalculoSnapshotRepository, useValue: {} },
        { provide: NominaPlantillaCicloService, useValue: { obtenerPorId: vi.fn() } },
        { provide: NominaConsolidacionRepository, useValue: { registrarConsolidacionCalculo: vi.fn(), listarAnticipos: vi.fn().mockResolvedValue(new Map()) } },
        { provide: CALCULO_SERVIDOR_SOMBRA, useValue: sombra },
      ],
    });
    const servicio = TestBed.inject(NominaPeriodoCalculoAdapterService);
    const guardado = { periodo: '2026-07' } as never;
    const leer = vi.spyOn(servicio, 'obtenerResultadoPersistido').mockResolvedValue(guardado);

    const salida = await servicio.calcular('nom-1');

    expect(sombra.calcular).toHaveBeenCalledWith('nom-1');
    expect(leer).toHaveBeenCalledWith('nom-1');
    expect(salida).toEqual({ resultado: guardado, idCalculoPeriodo: 9, idEmpresa: 1 });
    expect(nominas.obtenerNomina).not.toHaveBeenCalled();
    expect(motor.generarCalculoPeriodo).not.toHaveBeenCalled();
    expect(motor.guardarSnapshotPreliminar).not.toHaveBeenCalled();
    expect(nominas.registrarCalculo).not.toHaveBeenCalled();
    expect(sombra.comparar).not.toHaveBeenCalled();
  });

  it('rehidrata el resultado desde snapshot vigente sin recalcular', async () => {
    const snapshot = mapResultadoMotorToSnapshotPayload({
      resultado: {
        periodo: '2026-06',
        estado: 'calculado_preliminar',
        generadoEn: '2026-06-05T00:00:00Z',
        resumen: {
          totalTrabajadoresCalculados: 1,
          totalBloqueados: 0,
          totalConAdvertencias: 0,
          totalHaberes: 900000,
          totalDescuentos: 180000,
          totalLiquidoPreliminar: 720000,
        },
        liquidaciones: [{
          periodo: '2026-06',
          idPersona: 1,
          rut: '11.111.111-1',
          nombreCompleto: 'Ana Perez',
          haberesImponibles: [
            { codigo: 'SUELDO_BASE', descripcion: 'Sueldo base', monto: 900000, origen: 'contrato', imponible: true, tributable: true },
          ],
          haberesNoImponibles: [],
          descuentosLegales: [
            { codigo: 'AFP', descripcion: 'AFP', monto: 100000, origen: 'afp_vigencia' },
          ],
          descuentosVoluntarios: [],
          baseImponiblePrevisional: 900000,
          baseTributable: 800000,
          gratificacionLegal: 0,
          asignacionFamiliar: 0,
          cotizacionAfp: 100000,
          cotizacionSalud: 70000,
          cotizacionAfc: 0,
          cotizacionAfcEmpleador: 0,
          cotizacionSis: 12000,
          cotizacionSanna: 300,
          cotizacionLey16744: 9000,
          impuestoUnico: 10000,
          totalHaberes: 900000,
          totalDescuentos: 100000,
          liquidoAPago: 800000,
          issues: [],
          trazabilidad: [],
          estado: 'calculado_preliminar',
        }],
        issues: [],
      },
      fechaGeneracion: '2026-06-05T00:00:00Z',
    });
    const completo = {
      cabecera: {
        ...snapshot,
        trabajadores: snapshot.trabajadores,
        issues: snapshot.issues,
        trazabilidad: snapshot.trazabilidad,
      },
      trabajadores: snapshot.trabajadores,
      conceptos: snapshot.trabajadores.flatMap((t) => t.conceptos),
      observaciones: snapshot.issues,
      trazabilidad: snapshot.trabajadores.flatMap((t) => t.trazabilidad),
      aprobacionOperativa: null,
      cierreOperativo: null,
      resumen: {
        totalConceptos: snapshot.trabajadores[0].conceptos.length,
        totalObservaciones: 0,
        totalTrazas: 0,
        totalTrabajadoresSinDetalle: 0,
        esActivoVigente: true,
        fueReemplazado: false,
      },
    };
    const nominas = {
      obtenerResumenCalculo: vi.fn().mockResolvedValue({ idCalculoPeriodo: 77 }),
    };
    const motor = {
      obtenerSnapshotCompletoPorId: vi.fn().mockResolvedValue(completo),
      obtenerSnapshotCompletoActivoDeNomina: vi.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        NominaPeriodoCalculoAdapterService,
        { provide: NominaPeriodoService, useValue: nominas },
        { provide: ProcesoMensualService, useValue: motor },
        { provide: NominaCalculoSnapshotRepository, useValue: {} },
        { provide: NominaPlantillaCicloService, useValue: { obtenerPorId: vi.fn() } },
        { provide: NominaConsolidacionRepository, useValue: {} },
      ],
    });

    const servicio = TestBed.inject(NominaPeriodoCalculoAdapterService);
    const resultado = await servicio.obtenerResultadoPersistido('nom-1');

    expect(motor.obtenerSnapshotCompletoPorId).toHaveBeenCalledWith(77);
    expect(resultado?.liquidaciones[0].liquidoAPago).toBe(800000);
  });

  it('sin id de cálculo vigente no rehidrata resultado completo', async () => {
    const nominas = {
      obtenerResumenCalculo: vi.fn().mockResolvedValue(null),
    };
    const motor = {
      obtenerSnapshotCompletoPorId: vi.fn(),
      obtenerSnapshotCompletoActivoDeNomina: vi.fn(),
    };

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        NominaPeriodoCalculoAdapterService,
        { provide: NominaPeriodoService, useValue: nominas },
        { provide: ProcesoMensualService, useValue: motor },
        { provide: NominaCalculoSnapshotRepository, useValue: {} },
        { provide: NominaPlantillaCicloService, useValue: { obtenerPorId: vi.fn() } },
        { provide: NominaConsolidacionRepository, useValue: {} },
      ],
    });

    const servicio = TestBed.inject(NominaPeriodoCalculoAdapterService);
    const resultado = await servicio.obtenerResultadoPersistido('nom-1');

    expect(motor.obtenerSnapshotCompletoPorId).not.toHaveBeenCalled();
    expect(motor.obtenerSnapshotCompletoActivoDeNomina).not.toHaveBeenCalled();
    expect(resultado).toBeNull();
  });

  describe('anticipos del mes (ANT-01)', () => {
    const anticipos = new Map([[10, { monto: 400000, sinPago: 0, porCerrar: 0 }]]);

    function crear(nomina: Record<string, unknown>, listarAnticipos = vi.fn().mockResolvedValue(anticipos)) {
      const base = { id: 'nom-1', periodo: '2026-06', empresaId: '42', trabajadorIds: ['10'] };
      const origen = { ...base, id: 'origen', estado: 'cerrada', naturaleza: 'liquidacion_legal' };
      const motor = {
        generarCalculoPeriodo: vi.fn().mockResolvedValue({}),
        generarCalculoAnticipoPeriodo: vi.fn().mockResolvedValue({}),
        generarCalculoRectificacionPeriodo: vi.fn().mockResolvedValue({}),
        obtenerSnapshotCompletoPorId: vi.fn().mockResolvedValue({}),
      };
      TestBed.configureTestingModule({
        providers: [
          NominaPeriodoCalculoAdapterService,
          {
            provide: NominaPeriodoService,
            useValue: {
              obtenerNomina: vi.fn((id: string) =>
                Promise.resolve(id === 'origen' ? origen : { ...base, ...nomina }),
              ),
              listarMovimientos: vi.fn().mockResolvedValue([]),
              obtenerResumenCalculo: vi.fn().mockResolvedValue({ idCalculoPeriodo: 7 }),
            },
          },
          { provide: ProcesoMensualService, useValue: motor },
          { provide: NominaCalculoSnapshotRepository, useValue: {} },
          {
            provide: NominaPlantillaCicloService,
            useValue: { obtenerPorId: vi.fn().mockResolvedValue({ reglaAnticipo: { modo: 'porcentaje', valor: 50 } }) },
          },
          { provide: NominaConsolidacionRepository, useValue: { listarAnticipos } },
        ],
      });
      return { servicio: TestBed.inject(NominaPeriodoCalculoAdapterService), motor, listarAnticipos };
    }

    it('la mensual los entrega al motor', async () => {
      const { servicio, motor, listarAnticipos } = crear({ naturaleza: 'liquidacion_legal' });
      await servicio.calcularResultado('nom-1');
      expect(listarAnticipos).toHaveBeenCalledWith('nom-1');
      expect(motor.generarCalculoPeriodo.mock.calls[0][2]).toMatchObject({ anticiposNomina: anticipos });
    });

    it('la rectificación también, para no devolver el descuento como diferencia', async () => {
      const { servicio, motor } = crear({ naturaleza: 'rectificacion', nominaOrigenId: 'origen' });
      await servicio.calcularResultado('nom-1');
      expect(motor.generarCalculoRectificacionPeriodo.mock.calls[0][0].opciones).toMatchObject({
        anticiposNomina: anticipos,
      });
    });

    it.each(['anticipo', 'pago_extraordinario'])('la nómina de tipo %s no los descuenta', async (naturaleza) => {
      const { servicio, listarAnticipos } = crear({ naturaleza, plantillaCicloId: 'p-1' });
      await servicio.calcularResultado('nom-1');
      expect(listarAnticipos).not.toHaveBeenCalled();
    });

    it('si no se pueden leer, el cálculo se detiene', async () => {
      const { servicio, motor } = crear(
        { naturaleza: 'liquidacion_legal' },
        vi.fn().mockRejectedValue(new Error('sin conexión')),
      );
      await expect(servicio.calcularResultado('nom-1')).rejects.toThrow('sin conexión');
      expect(motor.generarCalculoPeriodo).not.toHaveBeenCalled();
    });
  });

  describe('lecturas por partes', () => {
    function crear(repo: Record<string, unknown>) {
      TestBed.configureTestingModule({
        providers: [
          NominaPeriodoCalculoAdapterService,
          { provide: NominaPeriodoService, useValue: {} },
          { provide: ProcesoMensualService, useValue: {} },
          { provide: NominaCalculoSnapshotRepository, useValue: repo },
          { provide: NominaPlantillaCicloService, useValue: {} },
          { provide: NominaConsolidacionRepository, useValue: {} },
        ],
      });
      return TestBed.inject(NominaPeriodoCalculoAdapterService);
    }

    it('lee todas las páginas del cálculo', async () => {
      const servicio = crear({});
      const pagina = vi
        .spyOn(servicio, 'listarFilasCalculoPaginado')
        .mockResolvedValueOnce({ filas: [{ idPersona: 1 }], total: 2 } as never)
        .mockResolvedValueOnce({ filas: [{ idPersona: 2 }], total: 2 } as never);

      const filas = await servicio.listarFilasCalculo('nom-1');

      expect(filas.map((f) => f.idPersona)).toEqual([1, 2]);
      expect(pagina).toHaveBeenCalledTimes(2);
    });

    it('si una página llega vacía, termina', async () => {
      const servicio = crear({});
      const pagina = vi
        .spyOn(servicio, 'listarFilasCalculoPaginado')
        .mockResolvedValue({ filas: [], total: 5 });
      expect(await servicio.listarFilasCalculo('nom-1')).toEqual([]);
      expect(pagina).toHaveBeenCalledTimes(1);
    });

    it('pide la previsión de a 200 personas y junta el resultado', async () => {
      const listarPrevisionPersonas = vi.fn((ids: number[]) =>
        Promise.resolve(new Map(ids.map((id) => [id, { afp: 'Modelo', salud: 'Fonasa' }]))),
      );
      const servicio = crear({ listarPrevisionPersonas });

      const prevision = await servicio.listarPrevisionTrabajadores(
        Array.from({ length: 401 }, (_, i) => i + 1),
      );

      expect(listarPrevisionPersonas.mock.calls.map(([ids]) => ids.length)).toEqual([200, 200, 1]);
      expect(prevision.size).toBe(401);
    });
  });
});
