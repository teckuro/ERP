import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { LicenciasMedicasService } from '../../licencias-medicas/services/licencias-medicas.service';
import { LiquidacionesOficialesRepository } from '../../liquidaciones-oficiales/data-access/liquidaciones-oficiales.repository';
import { LiquidacionesOficialesService } from '../../liquidaciones-oficiales/services/liquidaciones-oficiales.service';
import { crearLiquidacion } from '../../liquidaciones-oficiales/testing/liquidaciones.fixtures';
import { LreExportService } from '../../lre/services/lre-export.service';
import { NominaPeriodoService } from '../../nomina-mensual/services/nomina-periodo.service';
import { PreviredExportService } from '../../previred/services/previred-export.service';
import { datosFicticios } from '../../vacaciones/testing/vacaciones.fixtures';
import { VacacionesService } from '../../vacaciones/services/vacaciones.service';
import { RecordatoriosRepository } from '../data-access/recordatorios.repository';
import { VencimientosRepository } from '../data-access/vencimientos.repository';
import { VencimientosService } from './vencimientos.service';

const TODO = { nomina: true, empleados: true, licencias: true };
const HOY = '2026-12-10';

const nomina = (periodo: string, datos: object = {}) => ({
  id: periodo,
  periodo,
  empresaNombre: 'Empresa Prueba',
  estado: 'liquidada',
  tipo: 'mensual',
  naturaleza: 'liquidacion_legal',
  evidenciaCalculo: { idCalculoPeriodo: 1 },
  ...datos,
});
const exportaciones = (envio: object | null) => ({ envio, tablaDesplegada: true });

describe('VencimientosService', () => {
  const contratos = { listarContratos: vi.fn(), listarFiniquitos: vi.fn() };
  const recordatorios = { listar: vi.fn() };
  const nominas = { listarResumenes: vi.fn(), listarLiquidacionesNomina: vi.fn() };
  const liquidacionPeriodo = { obtenerLiquidacionPeriodo: vi.fn() };
  const liquidaciones = { listarTrabajadoresLiquidacion: vi.fn(), listarPagosAnteriores: vi.fn() };
  const previred = { obtenerExportaciones: vi.fn() };
  const libro = { obtenerExportaciones: vi.fn() };
  const vacaciones = { cargar: vi.fn() };
  const licencias = { listar: vi.fn() };
  let servicio: VencimientosService;

  beforeEach(() => {
    vi.resetAllMocks();
    contratos.listarContratos.mockResolvedValue([]);
    contratos.listarFiniquitos.mockResolvedValue([]);
    recordatorios.listar.mockResolvedValue([]);
    nominas.listarResumenes.mockResolvedValue([
      nomina('2026-11'),
      nomina('2026-10', { estado: 'anulada' }),
      nomina('2026-09', { evidenciaCalculo: {} }),
    ]);
    liquidacionPeriodo.obtenerLiquidacionPeriodo.mockResolvedValue({ idLiquidacionPeriodo: 4 });
    liquidaciones.listarTrabajadoresLiquidacion.mockResolvedValue([]);
    previred.obtenerExportaciones.mockResolvedValue(exportaciones({ folio: '1' }));
    libro.obtenerExportaciones.mockResolvedValue(exportaciones(null));
    vacaciones.cargar.mockResolvedValue(datosFicticios());
    licencias.listar.mockResolvedValue([
      { idLicencia: 1, nombreTrabajador: 'Ana', fechaCreacion: '2026-12-10T02:00:00Z' },
    ]);
    TestBed.configureTestingModule({
      providers: [
        { provide: VencimientosRepository, useValue: contratos },
        { provide: RecordatoriosRepository, useValue: recordatorios },
        { provide: NominaPeriodoService, useValue: nominas },
        { provide: LiquidacionesOficialesRepository, useValue: liquidacionPeriodo },
        { provide: LiquidacionesOficialesService, useValue: liquidaciones },
        { provide: PreviredExportService, useValue: previred },
        { provide: LreExportService, useValue: libro },
        { provide: VacacionesService, useValue: vacaciones },
        { provide: LicenciasMedicasService, useValue: licencias },
      ],
    });
    servicio = TestBed.inject(VencimientosService);
  });

  it('marca listo solo lo que tiene envío registrado', async () => {
    const { entrada, fallos } = await servicio.cargar(HOY, TODO);
    expect(fallos).toEqual([]);
    expect(entrada.declaraciones).toEqual([
      {
        periodo: '2026-09',
        idNomina: '2026-09',
        sinLiquidaciones: true,
        previredEnviado: false,
        libroEnviado: false,
      },
      {
        periodo: '2026-11',
        idNomina: '2026-11',
        sinLiquidaciones: false,
        previredEnviado: true,
        libroEnviado: false,
      },
    ]);
    expect(liquidacionPeriodo.obtenerLiquidacionPeriodo).toHaveBeenCalledTimes(1);
  });

  it('tras rectificar mira el envío del Libro de la rectificación (M20)', async () => {
    nominas.listarResumenes.mockResolvedValue([
      nomina('2026-11'),
      nomina('2026-11', {
        id: 'rect',
        naturaleza: 'rectificacion',
        nominaOrigenId: '2026-11',
        evidenciaCalculo: { idCalculoPeriodo: 2 },
      }),
    ]);
    liquidacionPeriodo.obtenerLiquidacionPeriodo.mockImplementation((_: string, calculo: number) =>
      Promise.resolve({ idLiquidacionPeriodo: calculo, version: 1 }),
    );
    libro.obtenerExportaciones.mockImplementation((id: number) =>
      Promise.resolve(exportaciones(id === 1 ? { folio: '1' } : null)),
    );
    const { entrada } = await servicio.cargar(HOY, TODO);
    expect(libro.obtenerExportaciones).toHaveBeenCalledWith(2);
    expect(entrada.declaraciones[0]).toMatchObject({ periodo: '2026-11', libroEnviado: false });
  });

  it('da los sueldos por pagados solo si todas las liquidaciones lo están', async () => {
    const trabajador = (fechaPago: string | null) => ({
      idLiquidacionTrabajador: 1,
      nombreTrabajador: 'Ana',
      metadata: {},
      observaciones: [],
      estadoRevision: null,
      fechaPago,
    });
    // Septiembre no tiene liquidaciones: sigue pendiente y va antes.
    const pagados = async () => (await servicio.cargar(HOY, TODO)).entrada.sueldos.slice(1);

    liquidaciones.listarTrabajadoresLiquidacion.mockResolvedValue([
      trabajador('2026-11-30'),
      trabajador(null),
    ]);
    expect((await pagados())[0].pagados).toBe(false);

    liquidaciones.listarTrabajadoresLiquidacion.mockResolvedValue([trabajador('2026-11-30')]);
    const sueldos = await pagados();
    expect(sueldos[0].pagados).toBe(true);
    expect(sueldos[1]).toEqual({ periodo: '2026-12', nomina: null, pagados: false });
  });

  it('reclama lo atrasado de meses antiguos y omite lo que ya está hecho', async () => {
    nominas.listarResumenes.mockResolvedValue([
      nomina('2025-11'),
      nomina('2026-05'),
      nomina('2026-06'),
      nomina('2026-11'),
    ]);
    liquidacionPeriodo.obtenerLiquidacionPeriodo.mockImplementation((periodo: string) =>
      Promise.resolve({ idLiquidacionPeriodo: Number(periodo.slice(5)), version: 1 }),
    );
    libro.obtenerExportaciones.mockImplementation((id: number) =>
      Promise.resolve(exportaciones(id === 5 ? null : { folio: '1' })),
    );
    liquidaciones.listarTrabajadoresLiquidacion.mockImplementation((id: number) =>
      Promise.resolve([crearLiquidacion({ fechaPago: id === 6 ? null : '2026-05-31' })]),
    );
    const { entrada } = await servicio.cargar(HOY, TODO);
    expect(entrada.declaraciones.map((mes) => mes.periodo)).toEqual(['2026-05', '2026-11']);
    expect(entrada.sueldos.map((mes) => mes.periodo)).toEqual(['2026-06', '2026-11', '2026-12']);
  });

  it('no reclama un sueldo pagado con una versión anterior', async () => {
    liquidacionPeriodo.obtenerLiquidacionPeriodo.mockResolvedValue({
      idLiquidacionPeriodo: 4,
      version: 2,
    });
    liquidaciones.listarTrabajadoresLiquidacion.mockResolvedValue([crearLiquidacion()]);
    nominas.listarLiquidacionesNomina.mockResolvedValue([]);
    liquidaciones.listarPagosAnteriores.mockResolvedValue(
      new Map([[10, { version: 1, fecha: '2026-11-30', monto: 800 }]]),
    );
    const { sueldos } = (await servicio.cargar(HOY, TODO)).entrada;
    expect(sueldos.find((mes) => mes.periodo === '2026-11')?.pagados).toBe(true);
  });

  it('usa la fecha de Santiago en que llegó la licencia', async () => {
    const { entrada } = await servicio.cargar(HOY, TODO);
    expect(entrada.licencias[0].recibidaEl).toBe('2026-12-09');
  });

  it('no pide lo que el perfil no puede ver', async () => {
    await servicio.cargar(HOY, { nomina: false, empleados: false, licencias: true });
    expect(nominas.listarResumenes).not.toHaveBeenCalled();
    expect(contratos.listarContratos).not.toHaveBeenCalled();
    expect(vacaciones.cargar).not.toHaveBeenCalled();
    expect(licencias.listar).toHaveBeenCalled();
  });

  it('mantiene las demás fuentes si una falla', async () => {
    contratos.listarContratos.mockRejectedValue(new Error('x'));
    const carga = await servicio.cargar(HOY, TODO);
    expect(carga.fallos).toEqual(['contratos']);
    expect(carga.todoFallo).toBe(false);
    expect(carga.entrada.licencias).toHaveLength(1);
  });

  it('sin historial de envíos no da las declaraciones por pendientes', async () => {
    previred.obtenerExportaciones.mockResolvedValue({ envio: null, tablaDesplegada: false });
    const carga = await servicio.cargar(HOY, TODO);
    expect(carga.fallos).toEqual(['declaraciones']);
    expect(carga.entrada.declaraciones).toEqual([]);
  });

  it('pide los finiquitos por pagar solo a quien ve empleados', async () => {
    const pendiente = { idContrato: 1, nombre: 'Ana', plazoPago: '2026-12-15', pagado: false };
    contratos.listarFiniquitos.mockResolvedValue([pendiente]);
    expect((await servicio.cargar(HOY, TODO)).entrada.finiquitos).toEqual([pendiente]);
    contratos.listarFiniquitos.mockClear();
    await servicio.cargar(HOY, { nomina: true, empleados: false, licencias: true });
    expect(contratos.listarFiniquitos).not.toHaveBeenCalled();
  });

  it('trae los recordatorios aunque fallen las demás, y al revés', async () => {
    const propio = { id: 1, titulo: 'Revisar', fecha: HOY, detalle: null, listo: false };
    recordatorios.listar.mockResolvedValue([propio]);
    licencias.listar.mockRejectedValue(new Error('x'));
    const acceso = { nomina: false, empleados: false, licencias: true };
    let carga = await servicio.cargar(HOY, acceso);
    expect(carga.entrada.recordatorios).toEqual([propio]);
    expect(carga.todoFallo).toBe(false);

    licencias.listar.mockResolvedValue([]);
    recordatorios.listar.mockRejectedValue(new Error('x'));
    carga = await servicio.cargar(HOY, acceso);
    expect(carga.fallos).toEqual(['recordatorios']);
    expect(carga.todoFallo).toBe(false);
  });

  it('informa cuando fallan todas', async () => {
    for (const mock of [
      nominas.listarResumenes,
      contratos.listarContratos,
      contratos.listarFiniquitos,
      vacaciones.cargar,
      licencias.listar,
      recordatorios.listar,
    ]) {
      mock.mockRejectedValue(new Error('x'));
    }
    expect((await servicio.cargar(HOY, TODO)).todoFallo).toBe(true);
  });
});
