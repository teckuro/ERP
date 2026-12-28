import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../../../core/auth/auth.service';
import { EmpresaActivaService } from '../../../core/services/empresa-activa.service';
import { LiquidacionesOficialesRepository } from '../../liquidaciones-oficiales/data-access/liquidaciones-oficiales.repository';
import {
  crearConcepto,
  crearLiquidacion,
} from '../../liquidaciones-oficiales/testing/liquidaciones.fixtures';
import { NovedadesMensualesRepository } from '../../nomina-mensual/novedades/data-access/novedades-mensuales.repository';
import { NominaPeriodoService } from '../../nomina-mensual/services/nomina-periodo.service';
import { RentaImponibleMesAnteriorService } from '../../nomina-mensual/services/renta-imponible-mes-anterior.service';
import { ParametrosGeneralesService } from '../../parametros-generales/services/parametros-generales.service';
import { PreviredExportRepository } from '../../previred/data-access/previred-export.repository';
import { VacacionesRepository } from '../../vacaciones/data-access/vacaciones.repository';
import { DatosCierreRepository } from '../../remuneraciones-salidas/data-access/datos-cierre.repository';
import { LreExportRepository } from '../data-access/lre-export.repository';
import { LreExportService } from './lre-export.service';

describe('LreExportService: datos de la reforma', () => {
  const nomina = { obtenerCabeceraNomina: vi.fn() };
  const previred = {
    obtenerParametrosEmpresaPrevired: vi.fn(),
    obtenerTrabajadoresEnriquecidos: vi.fn(),
  };
  const rentas = { obtener: vi.fn() };
  const cierre = { leerFichas: vi.fn(), leerTramosPorPersona: vi.fn() };
  const vacaciones = { listarDiasPorMes: vi.fn() };
  let servicio: LreExportService;

  beforeEach(() => {
    vi.resetAllMocks();
    previred.obtenerParametrosEmpresaPrevired.mockResolvedValue({
      codigoCcaf: '00',
      codigoMutual: '00',
    });
    previred.obtenerTrabajadoresEnriquecidos.mockResolvedValue({
      porClave: new Map(),
      porPersona: new Map([[1, { pensionadoInvalidezParcial: true }]]),
    });
    rentas.obtener.mockResolvedValue(new Map([[1, 1_200_000]]));
    vacaciones.listarDiasPorMes.mockResolvedValue([]);
    cierre.leerFichas.mockResolvedValue(new Map());
    cierre.leerTramosPorPersona.mockResolvedValue(new Map());
    TestBed.configureTestingModule({
      providers: [
        { provide: NominaPeriodoService, useValue: nomina },
        {
          provide: LiquidacionesOficialesRepository,
          useValue: {
            obtenerLiquidacionPeriodo: () =>
              Promise.resolve({ idLiquidacionPeriodo: 1, version: 1 }),
            obtenerLiquidacionesTrabajadores: () =>
              Promise.resolve([crearLiquidacion({ idPersona: 1 })]),
            obtenerConceptosTrabajadores: () =>
              Promise.resolve(new Map([[1, [crearConcepto({ codigoLre: '2101' })]]])),
          },
        },
        {
          provide: LreExportRepository,
          useValue: {
            obtenerCodigosVigentes: () => Promise.resolve(new Map()),
            obtenerDatosIdentificacion: () =>
              Promise.resolve([{ id_persona: 1, tipo_prevision: 'AFP', afp_nombre: 'Modelo' }]),
            obtenerTerminoEIps: () => Promise.resolve(new Map()),
            obtenerComunaEmpresa: () => Promise.resolve('Santiago'),
          },
        },
        { provide: PreviredExportRepository, useValue: previred },
        {
          provide: NovedadesMensualesRepository,
          useValue: {
            listarPorPeriodo: () =>
              Promise.resolve([
                {
                  idPersona: 1,
                  categoria: 'licencia_permiso',
                  codigoMotivoAusencia: 'LICENCIA_MEDICA',
                  estado: 'aprobada',
                  cantidad: 10,
                },
              ]),
          },
        },
        { provide: RentaImponibleMesAnteriorService, useValue: rentas },
        { provide: DatosCierreRepository, useValue: cierre },
        { provide: VacacionesRepository, useValue: vacaciones },
        {
          provide: ParametrosGeneralesService,
          useValue: { obtenerUltimoHastaPeriodo: () => Promise.resolve(null) },
        },
        {
          provide: EmpresaActivaService,
          useValue: { asegurarCargada: () => Promise.resolve({ idEmpresa: 7 }) },
        },
        { provide: AuthService, useValue: {} },
      ],
    });
    servicio = TestBed.inject(LreExportService);
  });

  async function fila(periodo: string, naturaleza = 'liquidacion_legal') {
    nomina.obtenerCabeceraNomina.mockResolvedValue({
      periodo,
      naturaleza,
      empresaNombre: 'Empresa Prueba',
      evidenciaCalculo: { idCalculoPeriodo: 1 },
    });
    const borrador = await servicio.construirBorradorDesdeNomina('nomina');
    return borrador!.trabajadores![0];
  }

  const identificacion = async (periodo: string) => (await fila(periodo)).identificacion;
  // El contrato de la liquidación de prueba.
  const idContrato = crearLiquidacion({ idPersona: 1 }).idContrato!;

  it('informa la ficha con que se calculó la nómina, no la de hoy (M22)', async () => {
    const deHoy = (await identificacion('2026-10'))['1141'];
    cierre.leerFichas.mockResolvedValue(
      new Map([
        [
          1,
          {
            idPersona: 1,
            idContrato,
            resumen: { tipo_prevision: 'AFP', afp_nombre: 'Habitat', cargas: 2 },
            tramoAsignacionFamiliar: 'C',
            condiciones: new Set(),
          },
        ],
      ]),
    );
    const alCierre = await identificacion('2026-10');
    expect(cierre.leerFichas).toHaveBeenCalledWith('nomina');
    expect(alCierre['1141']).not.toBe(deHoy);
    expect(alCierre['1111']).toBe('2');
    expect(alCierre['1114']).toBe('C');
  });

  it('1117: sin vacaciones va en 0 y sin aviso', async () => {
    const trabajador = await fila('2026-10');
    expect(trabajador.identificacion['1117']).toBe('0');
    expect(trabajador.avisos.join(' ')).not.toContain('vacaciones');
  });

  it('1117: suma las solicitudes del contrato en el mes, sin los días suspendidos', async () => {
    vacaciones.listarDiasPorMes.mockResolvedValue([
      { id_solicitud: 1, id_contrato: idContrato, mes: '2026-10', dias: 3, suspendidos: 2 },
      { id_solicitud: 2, id_contrato: idContrato, mes: '2026-10', dias: 4, suspendidos: 0 },
      { id_solicitud: 3, id_contrato: idContrato + 1, mes: '2026-10', dias: 9, suspendidos: 0 },
    ]);
    expect((await identificacion('2026-10'))['1117']).toBe('7');
  });

  it('1117: en vacaciones que cruzan de mes pide solo los días del mes de la nómina', async () => {
    vacaciones.listarDiasPorMes.mockImplementation((desde: string) =>
      Promise.resolve([{ id_contrato: idContrato, dias: desde.startsWith('2027-02') ? 5 : 10 }]),
    );
    expect((await identificacion('2027-02'))['1117']).toBe('5');
    expect(vacaciones.listarDiasPorMes).toHaveBeenCalledWith('2027-02-01', '2027-02-28');
  });

  it('1117: una rectificación o un anticipo informan los mismos días', async () => {
    vacaciones.listarDiasPorMes.mockResolvedValue([{ id_contrato: idContrato, dias: 2 }]);
    for (const naturaleza of ['anticipo', 'rectificacion']) {
      expect((await fila('2026-10', naturaleza)).identificacion['1117']).toBe('2');
    }
  });

  it('1117: si la lectura falla, el Libro sale en 0 y avisa', async () => {
    vacaciones.listarDiasPorMes.mockRejectedValue(new Error('No existe la función'));
    const trabajador = await fila('2026-10');
    expect(trabajador.identificacion['1117']).toBe('0');
    expect(trabajador.avisos).toContain(
      'No se pudieron leer las vacaciones: el código 1117 va en 0. Revíselo antes de declarar.',
    );
  });

  it('usa la renta del mes anterior y las condiciones del contrato', async () => {
    expect(await identificacion('2026-10')).toMatchObject({
      '1108': '3',
      '1122': '400000',
      '1123': '1',
    });
    expect(rentas.obtener).toHaveBeenCalledWith('2026-10', [1]);
  });

  it('antes de 2025-08 no consulta condiciones ni rentas de la reforma', async () => {
    expect(await identificacion('2025-07')).not.toHaveProperty('1122');
    expect(previred.obtenerTrabajadoresEnriquecidos).not.toHaveBeenCalled();
    expect(rentas.obtener).toHaveBeenCalledWith('2025-07', []);
  });
});
