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
const vigente = (periodo: string, idLiquidacionPeriodo: number, datos: object = {}) => ({
  idLiquidacionPeriodo,
  idCalculoPeriodo: 1,
  periodo,
  version: 1,
  conPersonas: true,
  conSinPagar: false,
  ...datos,
});

describe('VencimientosService', () => {
  const contratos = {
    listarContratos: vi.fn(),
    listarFiniquitos: vi.fn(),
    listarPorFirmar: vi.fn(),
    listarAnexos: vi.fn(),
    listarPorCrear: vi.fn(),
  };
  const recordatorios = { listar: vi.fn() };
  const nominas = { listarResumenes: vi.fn(), listarLiquidacionesNomina: vi.fn() };
  const repositorio = { listarPagoPorCalculo: vi.fn() };
  const liquidaciones = { listarTrabajadoresLiquidacion: vi.fn(), listarPagosAnteriores: vi.fn() };
  const previred = { listarEnviadas: vi.fn() };
  const libro = { listarEnviadas: vi.fn() };
  const vacaciones = { cargar: vi.fn() };
  const licencias = { listar: vi.fn() };
  let servicio: VencimientosService;

  beforeEach(() => {
    vi.resetAllMocks();
    contratos.listarContratos.mockResolvedValue([]);
    contratos.listarFiniquitos.mockResolvedValue([]);
    contratos.listarPorFirmar.mockResolvedValue([]);
    contratos.listarAnexos.mockResolvedValue([]);
    contratos.listarPorCrear.mockResolvedValue([]);
    recordatorios.listar.mockResolvedValue([]);
    nominas.listarResumenes.mockResolvedValue([
      nomina('2026-11'),
      nomina('2026-10', { estado: 'anulada' }),
      nomina('2026-09', { evidenciaCalculo: {} }),
    ]);
    repositorio.listarPagoPorCalculo.mockResolvedValue([vigente('2026-11', 4)]);
    liquidaciones.listarTrabajadoresLiquidacion.mockResolvedValue([]);
    previred.listarEnviadas.mockResolvedValue(new Set([4]));
    libro.listarEnviadas.mockResolvedValue(new Set());
    vacaciones.cargar.mockResolvedValue(datosFicticios());
    licencias.listar.mockResolvedValue([
      { idLicencia: 1, nombreTrabajador: 'Ana', fechaCreacion: '2026-12-10T02:00:00Z' },
    ]);
    TestBed.configureTestingModule({
      providers: [
        { provide: VencimientosRepository, useValue: contratos },
        { provide: RecordatoriosRepository, useValue: recordatorios },
        { provide: NominaPeriodoService, useValue: nominas },
        { provide: LiquidacionesOficialesRepository, useValue: repositorio },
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
    repositorio.listarPagoPorCalculo.mockResolvedValue([
      vigente('2026-11', 1),
      vigente('2026-11', 2, { idCalculoPeriodo: 2 }),
    ]);
    libro.listarEnviadas.mockResolvedValue(new Set([1]));
    const { entrada } = await servicio.cargar(HOY, TODO);
    expect(repositorio.listarPagoPorCalculo).toHaveBeenCalledWith([1, 2]);
    expect(libro.listarEnviadas).toHaveBeenCalledWith([2]);
    expect(entrada.declaraciones[0]).toMatchObject({ periodo: '2026-11', libroEnviado: false });
  });

  it('da los sueldos por pagados solo si todas las liquidaciones lo están', async () => {
    const pagados = async (datos: object) => {
      repositorio.listarPagoPorCalculo.mockResolvedValue([vigente('2026-11', 4, datos)]);
      const { sueldos } = (await servicio.cargar(HOY, TODO)).entrada;
      return sueldos.find((mes) => mes.periodo === '2026-11')?.pagados;
    };
    expect(await pagados({ conSinPagar: true })).toBe(false);
    expect(await pagados({ conPersonas: false })).toBe(false);
    expect(await pagados({})).toBe(true);
    // Un mes pagado no se vuelve a leer persona por persona.
    expect(liquidaciones.listarTrabajadoresLiquidacion).not.toHaveBeenCalled();
  });

  it('avisa que falta crear la nómina del mes en curso', async () => {
    const { sueldos } = (await servicio.cargar(HOY, TODO)).entrada;
    expect(sueldos.at(-1)).toEqual({ periodo: '2026-12', nomina: null, pagados: false });
  });

  it('lee todos los meses juntos, sin una consulta por mes', async () => {
    const meses = Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, '0')}`);
    nominas.listarResumenes.mockResolvedValue(
      meses.map((mes, i) => nomina(mes, { evidenciaCalculo: { idCalculoPeriodo: i + 1 } })),
    );
    repositorio.listarPagoPorCalculo.mockResolvedValue(
      meses.map((mes, i) => vigente(mes, 100 + i, { idCalculoPeriodo: i + 1, conSinPagar: true })),
    );
    const { entrada } = await servicio.cargar(HOY, TODO);
    expect(entrada.sueldos).toHaveLength(12);
    for (const lectura of [
      nominas.listarResumenes,
      repositorio.listarPagoPorCalculo,
      previred.listarEnviadas,
      libro.listarEnviadas,
    ]) {
      expect(lectura).toHaveBeenCalledTimes(1);
    }
    expect(liquidaciones.listarTrabajadoresLiquidacion).not.toHaveBeenCalled();
  });

  it('reclama lo atrasado de meses antiguos y omite lo que ya está hecho', async () => {
    nominas.listarResumenes.mockResolvedValue([
      nomina('2025-11'),
      nomina('2026-05'),
      nomina('2026-06'),
      nomina('2026-11'),
    ]);
    repositorio.listarPagoPorCalculo.mockResolvedValue([
      vigente('2026-05', 5),
      vigente('2026-06', 6, { conSinPagar: true }),
      vigente('2026-11', 11),
    ]);
    previred.listarEnviadas.mockResolvedValue(new Set([5, 6, 11]));
    libro.listarEnviadas.mockResolvedValue(new Set([6, 11]));
    const { entrada } = await servicio.cargar(HOY, TODO);
    expect(entrada.declaraciones.map((mes) => mes.periodo)).toEqual(['2026-05', '2026-11']);
    expect(entrada.sueldos.map((mes) => mes.periodo)).toEqual(['2026-06', '2026-11', '2026-12']);
  });

  it('no reclama un sueldo pagado con una versión anterior', async () => {
    repositorio.listarPagoPorCalculo.mockResolvedValue([
      vigente('2026-11', 4, { version: 2, conSinPagar: true }),
    ]);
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
    previred.listarEnviadas.mockResolvedValue(null);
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
      contratos.listarPorFirmar,
      contratos.listarAnexos,
      contratos.listarPorCrear,
      vacaciones.cargar,
      licencias.listar,
      recordatorios.listar,
    ]) {
      mock.mockRejectedValue(new Error('x'));
    }
    expect((await servicio.cargar(HOY, TODO)).todoFallo).toBe(true);
  });
});
