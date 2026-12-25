import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { EmpleadosService } from '../../empleados/services/empleados.service';
import { LicenciasMedicasService } from '../../licencias-medicas/services/licencias-medicas.service';
import { NominaPeriodoService } from '../../nomina-mensual/services/nomina-periodo.service';
import { ParametrosGeneralesService } from '../../parametros-generales/services/parametros-generales.service';
import { VacacionesRepository } from '../../vacaciones/data-access/vacaciones.repository';
import { VacacionesService } from '../../vacaciones/services/vacaciones.service';
import { datosFicticios, personaFicticia } from '../../vacaciones/testing/vacaciones.fixtures';
import { FiniquitosRepository } from '../data-access/finiquitos.repository';
import { trabajadorFicticio } from '../testing/finiquitos.fixtures';
import { FiniquitosService } from './finiquitos.service';

const CONSULTA = { idContrato: 10, termino: '2026-12-18', fechaPago: '2027-01-05' };
const TODO = { liquidaciones: true, licencias: true };

describe('FiniquitosService', () => {
  const repository = {
    listarContratos: vi.fn(),
    listarFiniquitos: vi.fn(),
    horasSemanales: vi.fn(),
    listarLiquidaciones: vi.fn(),
  };
  const areas = { listarAreas: vi.fn() };
  const vacaciones = { cargarPersona: vi.fn() };
  const empleados = { listar: vi.fn() };
  const nominas = { listarResumenes: vi.fn(), listarLiquidacionesNomina: vi.fn() };
  const licencias = { listar: vi.fn() };
  const parametros = { obtenerUltimoHastaPeriodo: vi.fn() };
  let servicio: FiniquitosService;

  const nomina = (periodo: string) => ({
    id: periodo,
    periodo,
    estado: 'cerrada',
    tipo: 'mensual',
    naturaleza: 'liquidacion_legal',
    empresaNombre: 'Empresa Prueba',
    createdAt: `${periodo}-28`,
    evidenciaCalculo: { idCalculoPeriodo: 1 },
  });
  const liquidacion = (id: number, periodo: number, incluible: boolean, variable: number) => ({
    idLiquidacionTrabajador: id,
    idLiquidacionPeriodo: periodo,
    idPersona: 7,
    nombre: 'Ana',
    diasTrabajados: 30,
    liquido: 700_000,
    incluible,
    conceptos: [
      { tipo: 'haber', codigo: null, codigoLre: '2101', monto: 800_000 },
      { tipo: 'haber', codigo: null, codigoLre: '2103', monto: variable },
    ],
  });

  beforeEach(() => {
    vi.resetAllMocks();
    vacaciones.cargarPersona.mockResolvedValue(
      datosFicticios({
        personas: [personaFicticia({ fechaInicio: '2025-03-01' })],
        solicitudes: [],
      }),
    );
    empleados.listar.mockResolvedValue([
      { idContrato: 10, sueldoBase: 800_000, monedaContrato: 'CLP' },
    ]);
    repository.horasSemanales.mockResolvedValue(42);
    nominas.listarResumenes.mockResolvedValue([nomina('2026-11'), nomina('2026-12')]);
    nominas.listarLiquidacionesNomina.mockImplementation(async (id: string) => [
      { idLiquidacionPeriodo: id === '2026-11' ? 11 : 12, version: 1, activo: true, estado: 'x' },
    ]);
    repository.listarLiquidaciones.mockResolvedValue([
      liquidacion(1, 11, false, 100_000),
      liquidacion(2, 12, true, 0),
    ]);
    licencias.listar.mockResolvedValue([]);
    parametros.obtenerUltimoHastaPeriodo.mockResolvedValue({ periodo: '2026-12', uf: 39_842.16 });
    TestBed.configureTestingModule({
      providers: [
        { provide: FiniquitosRepository, useValue: repository },
        { provide: VacacionesRepository, useValue: areas },
        { provide: VacacionesService, useValue: vacaciones },
        { provide: EmpleadosService, useValue: empleados },
        { provide: NominaPeriodoService, useValue: nominas },
        { provide: LicenciasMedicasService, useValue: licencias },
        { provide: ParametrosGeneralesService, useValue: parametros },
      ],
    });
    servicio = TestBed.inject(FiniquitosService);
  });

  it('calcula base, vacaciones, líquido pendiente y la UF del mes anterior al pago', async () => {
    repository.listarLiquidaciones.mockResolvedValue([
      liquidacion(1, 11, false, 100_000),
      { ...liquidacion(2, 12, true, 0), diasTrabajados: 18 },
    ]);
    const contexto = await servicio.contexto(trabajadorFicticio(), CONSULTA, TODO);
    expect(vacaciones.cargarPersona).toHaveBeenCalledWith(10, '2020-03-10');
    expect(parametros.obtenerUltimoHastaPeriodo).toHaveBeenCalledWith('2026-12', {
      enriquecer: false,
    });
    // El mes del término no cuenta porque no se trabajó entero.
    expect(contexto.base).toBe(900_000);
    expect(contexto.periodosBase).toEqual(['2026-11']);
    expect(contexto.remuneracionVacaciones).toBe(900_000);
    expect(contexto.liquidacionMes).toEqual({ id: 2, liquido: 700_000, periodo: '2026-12' });
    expect(contexto.uf).toBe(39_842.16);
    expect(contexto.fallos).toEqual([]);
    expect(repository.listarLiquidaciones).toHaveBeenCalledWith(trabajadorFicticio(), [
      { idLiquidacionPeriodo: 12, periodo: '2026-12' },
      { idLiquidacionPeriodo: 11, periodo: '2026-11' },
    ]);
  });

  it('sin permiso no pide liquidaciones ni licencias y no inventa la base', async () => {
    const contexto = await servicio.contexto(trabajadorFicticio(), CONSULTA, {
      liquidaciones: false,
      licencias: false,
    });
    expect(nominas.listarResumenes).not.toHaveBeenCalled();
    expect(licencias.listar).not.toHaveBeenCalled();
    expect(contexto.base).toBeNull();
    expect(contexto.remuneracionVacaciones).toBe(800_000);
  });

  it('anota lo que no pudo leer', async () => {
    nominas.listarResumenes.mockRejectedValue(new Error('x'));
    parametros.obtenerUltimoHastaPeriodo.mockRejectedValue(new Error('x'));
    const contexto = await servicio.contexto(trabajadorFicticio(), CONSULTA, TODO);
    expect(contexto.fallos.sort()).toEqual(['la UF', 'las liquidaciones']);
  });

  it('término posterior al registrado en el contrato: busca desde el ingreso y calcula', async () => {
    const trabajador = trabajadorFicticio({ fechaTermino: '2026-11-30' });
    const contexto = await servicio.contexto(trabajador, CONSULTA, TODO);
    expect(vacaciones.cargarPersona).toHaveBeenCalledWith(10, trabajador.inicio);
    expect(contexto.saldoVacaciones).toBeGreaterThan(0);
  });

  it('con sueldo en UF lo convierte con la UF del mes; en otra moneda no lo calcula', async () => {
    empleados.listar.mockResolvedValue([{ idContrato: 10, sueldoBase: 20, monedaContrato: 'UF' }]);
    const enUf = await servicio.contexto(trabajadorFicticio(), CONSULTA, TODO);
    // 20 × 39.842,16 más los 100.000 variables del único mes completo.
    expect(enUf.remuneracionVacaciones).toBe(896_843);
    empleados.listar.mockResolvedValue([{ idContrato: 10, sueldoBase: 20, monedaContrato: 'USD' }]);
    const otra = await servicio.contexto(trabajadorFicticio(), CONSULTA, TODO);
    expect(otra.remuneracionVacaciones).toBeNull();
    expect(otra.monedaSueldo).toBe('USD');
  });

  it('si falta la UF del mes anterior al pago usa la última y dice cuál', async () => {
    parametros.obtenerUltimoHastaPeriodo.mockResolvedValue({ periodo: '2026-11', uf: 39_000 });
    const contexto = await servicio.contexto(trabajadorFicticio(), CONSULTA, TODO);
    expect(contexto).toMatchObject({ uf: 39_000, ufPeriodo: '2026-11' });
  });

  it('no ofrece una liquidación con más días que los trabajados', async () => {
    const contexto = await servicio.contexto(trabajadorFicticio(), CONSULTA, TODO);
    expect(contexto.liquidacionMes).toBeNull();
    expect(contexto.liquidacionExcedida).toBe(true);
  });

  it('nombra los conceptos sin código que suman a la base', async () => {
    const fila = liquidacion(1, 11, false, 0);
    repository.listarLiquidaciones.mockResolvedValue([
      {
        ...fila,
        conceptos: [
          ...fila.conceptos,
          { tipo: 'haber', codigo: null, codigoLre: null, nombre: 'Bono Prueba', monto: 1 },
        ],
      },
    ]);
    const contexto = await servicio.contexto(trabajadorFicticio(), CONSULTA, TODO);
    expect(contexto.conceptosSinCodigo).toEqual(['Bono Prueba']);
  });

  it('avisa la licencia vigente el día del término, no la rechazada', async () => {
    const licencia = {
      idContrato: 10,
      estado: 'registrada',
      fechaInicio: '2026-12-15',
      fechaTermino: '2026-12-20',
    };
    licencias.listar.mockResolvedValue([licencia]);
    expect((await servicio.contexto(trabajadorFicticio(), CONSULTA, TODO)).conLicencia).toBe(true);
    licencias.listar.mockResolvedValue([{ ...licencia, estado: 'rechazada' }]);
    expect((await servicio.contexto(trabajadorFicticio(), CONSULTA, TODO)).conLicencia).toBe(false);
  });

  it('sin el saldo de vacaciones no calcula', async () => {
    vacaciones.cargarPersona.mockResolvedValue(datosFicticios({ personas: [] }));
    await expect(servicio.contexto(trabajadorFicticio(), CONSULTA, TODO)).rejects.toThrow(
      'saldo de vacaciones',
    );
  });

  it('no ofrece para uno nuevo a quien ya tiene un finiquito vivo', async () => {
    const contrato = (id: number) => ({ id_contrato: id, persona: { nombres: `P${id}` } });
    repository.listarContratos.mockResolvedValue([contrato(1), contrato(2)]);
    repository.listarFiniquitos.mockResolvedValue([
      { id_contrato: 1, estado: 'pagado', contrato: null },
      { id_contrato: 2, estado: 'anulado', contrato: null },
    ]);
    areas.listarAreas.mockResolvedValue(new Map());
    const datos = await servicio.cargar('2026-12-25');
    expect(repository.listarContratos).toHaveBeenCalledWith('2026-09-26');
    expect(datos.candidatos.map((c) => c.idContrato)).toEqual([2]);
  });
});
