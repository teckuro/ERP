import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { LicenciasMedicasService } from '../../licencias-medicas/services/licencias-medicas.service';
import { crearLiquidacion } from '../../liquidaciones-oficiales/testing/liquidaciones.fixtures';
import { NominaPeriodoService } from '../../nomina-mensual/services/nomina-periodo.service';
import { datosFicticios } from '../../vacaciones/testing/vacaciones.fixtures';
import { VacacionesService } from '../../vacaciones/services/vacaciones.service';
import {
  LiquidacionesPlazosRepository,
  type LiquidacionMes,
} from '../data-access/liquidaciones-plazos.repository';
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
const vigente = (periodo: string, datos: Partial<LiquidacionMes> = {}): LiquidacionMes => ({
  idLiquidacionPeriodo: 4,
  idCalculoPeriodo: 1,
  periodo,
  version: 1,
  totalTrabajadores: 1,
  ...datos,
});
const sueldo = (
  idLiquidacionPeriodo: number,
  datos: Parameters<typeof crearLiquidacion>[0] = {},
) => ({
  ...crearLiquidacion(datos),
  idLiquidacionPeriodo,
});

describe('VencimientosService', () => {
  const contratos = { listarContratos: vi.fn(), listarFiniquitos: vi.fn() };
  const recordatorios = { listar: vi.fn() };
  const nominas = { listarResumenes: vi.fn() };
  const liquidaciones = {
    listarVigentes: vi.fn(),
    conEnvioPrevired: vi.fn(),
    conEnvioLibro: vi.fn(),
    listarSinFechaPago: vi.fn(),
    listarSueldos: vi.fn(),
    listarVersiones: vi.fn(),
  };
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
    liquidaciones.listarVigentes.mockResolvedValue([vigente('2026-11')]);
    liquidaciones.conEnvioPrevired.mockResolvedValue(new Set([4]));
    liquidaciones.conEnvioLibro.mockResolvedValue(new Set());
    liquidaciones.listarSinFechaPago.mockResolvedValue([]);
    vacaciones.cargar.mockResolvedValue(datosFicticios());
    licencias.listar.mockResolvedValue([
      { idLicencia: 1, nombreTrabajador: 'Ana', fechaCreacion: '2026-12-10T02:00:00Z' },
    ]);
    TestBed.configureTestingModule({
      providers: [
        { provide: VencimientosRepository, useValue: contratos },
        { provide: RecordatoriosRepository, useValue: recordatorios },
        { provide: NominaPeriodoService, useValue: nominas },
        { provide: LiquidacionesPlazosRepository, useValue: liquidaciones },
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
    expect(liquidaciones.listarVigentes).toHaveBeenCalledExactlyOnceWith([1]);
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
    liquidaciones.listarVigentes.mockResolvedValue([
      vigente('2026-11', { idLiquidacionPeriodo: 1 }),
      vigente('2026-11', { idLiquidacionPeriodo: 2, idCalculoPeriodo: 2 }),
    ]);
    liquidaciones.conEnvioLibro.mockResolvedValue(new Set([1]));
    const { entrada } = await servicio.cargar(HOY, TODO);
    expect(liquidaciones.listarVigentes).toHaveBeenCalledWith([1, 2]);
    expect(liquidaciones.conEnvioPrevired).toHaveBeenCalledWith([1]);
    expect(liquidaciones.conEnvioLibro).toHaveBeenCalledWith([2]);
    expect(entrada.declaraciones[0]).toMatchObject({ periodo: '2026-11', libroEnviado: false });
  });

  it('da los sueldos por pagados solo si no queda ninguno por pagar', async () => {
    // Septiembre no tiene liquidaciones: sigue pendiente y va antes.
    const pagados = async () => (await servicio.cargar(HOY, TODO)).entrada.sueldos.slice(1);

    liquidaciones.listarSinFechaPago.mockResolvedValue([sueldo(4)]);
    expect((await pagados())[0].pagados).toBe(false);

    // Un pago antiguo puede constar solo en el estado, sin fecha.
    liquidaciones.listarSinFechaPago.mockResolvedValue([
      sueldo(4, { estadoRevision: 'pago_registrado' }),
    ]);
    const sueldos = await pagados();
    expect(sueldos[0].pagados).toBe(true);
    expect(sueldos[1]).toEqual({ periodo: '2026-12', nomina: null, pagados: false });
    expect(liquidaciones.listarVersiones).not.toHaveBeenCalled();
  });

  it('una liquidación sin personas no cuenta como pagada', async () => {
    liquidaciones.listarVigentes.mockResolvedValue([vigente('2026-11', { totalTrabajadores: 0 })]);
    const { sueldos } = (await servicio.cargar(HOY, TODO)).entrada;
    expect(sueldos.find((mes) => mes.periodo === '2026-11')?.pagados).toBe(false);
  });

  it('reclama lo atrasado de meses antiguos y omite lo que ya está hecho', async () => {
    nominas.listarResumenes.mockResolvedValue([
      nomina('2025-11', { evidenciaCalculo: { idCalculoPeriodo: 9 } }),
      nomina('2026-05', { evidenciaCalculo: { idCalculoPeriodo: 5 } }),
      nomina('2026-06', { evidenciaCalculo: { idCalculoPeriodo: 6 } }),
      nomina('2026-11', { evidenciaCalculo: { idCalculoPeriodo: 11 } }),
    ]);
    liquidaciones.listarVigentes.mockResolvedValue([
      vigente('2026-05', { idLiquidacionPeriodo: 5, idCalculoPeriodo: 5 }),
      vigente('2026-06', { idLiquidacionPeriodo: 6, idCalculoPeriodo: 6 }),
      vigente('2026-11', { idLiquidacionPeriodo: 11, idCalculoPeriodo: 11 }),
    ]);
    liquidaciones.conEnvioPrevired.mockResolvedValue(new Set([5, 6, 11]));
    liquidaciones.conEnvioLibro.mockResolvedValue(new Set([6, 11]));
    liquidaciones.listarSinFechaPago.mockResolvedValue([sueldo(6)]);
    const { entrada } = await servicio.cargar(HOY, TODO);
    expect(entrada.declaraciones.map((mes) => mes.periodo)).toEqual(['2026-05', '2026-11']);
    expect(entrada.sueldos.map((mes) => mes.periodo)).toEqual(['2026-06', '2026-11', '2026-12']);
    // Cuatro meses, una consulta por tabla. Noviembre de 2025 queda fuera de los 12 meses.
    expect(liquidaciones.listarVigentes).toHaveBeenCalledExactlyOnceWith([5, 6, 11]);
    expect(liquidaciones.conEnvioPrevired).toHaveBeenCalledExactlyOnceWith([5, 6, 11]);
    expect(liquidaciones.conEnvioLibro).toHaveBeenCalledExactlyOnceWith([5, 6, 11]);
    expect(liquidaciones.listarSinFechaPago).toHaveBeenCalledExactlyOnceWith([5, 6, 11]);
  });

  it('no reclama un sueldo pagado con una versión anterior, salvo que quede una diferencia', async () => {
    liquidaciones.listarVigentes.mockResolvedValue([vigente('2026-11', { version: 2 })]);
    liquidaciones.listarSinFechaPago.mockResolvedValue([sueldo(4)]);
    liquidaciones.listarVersiones.mockResolvedValue([
      { idNomina: '2026-11', idLiquidacionPeriodo: 4, version: 2 },
      { idNomina: '2026-11', idLiquidacionPeriodo: 3, version: 1 },
    ]);
    const noviembre = async () =>
      (await servicio.cargar(HOY, TODO)).entrada.sueldos.find((mes) => mes.periodo === '2026-11');

    liquidaciones.listarSueldos.mockResolvedValue([sueldo(3, { fechaPago: '2026-11-30' })]);
    expect((await noviembre())?.pagados).toBe(true);
    expect(liquidaciones.listarSueldos).toHaveBeenCalledWith([3]);

    liquidaciones.listarSueldos.mockResolvedValue([
      sueldo(3, { fechaPago: '2026-11-30', liquidoPagar: 700 }),
    ]);
    expect((await noviembre())?.pagados).toBe(false);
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
    liquidaciones.conEnvioPrevired.mockRejectedValue(new Error('x'));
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
