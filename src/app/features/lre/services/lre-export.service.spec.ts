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
import { LreExportRepository } from '../data-access/lre-export.repository';
import { LreExportService } from './lre-export.service';

describe('LreExportService: datos de la reforma', () => {
  const nomina = { obtenerCabeceraNomina: vi.fn() };
  const previred = {
    obtenerParametrosEmpresaPrevired: vi.fn(),
    obtenerTrabajadoresEnriquecidos: vi.fn(),
  };
  const rentas = { obtener: vi.fn() };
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

  async function identificacion(periodo: string) {
    nomina.obtenerCabeceraNomina.mockResolvedValue({
      periodo,
      naturaleza: 'liquidacion_legal',
      empresaNombre: 'Empresa Prueba',
      evidenciaCalculo: { idCalculoPeriodo: 1 },
    });
    const borrador = await servicio.construirBorradorDesdeNomina('nomina');
    return borrador!.trabajadores![0].identificacion;
  }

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
