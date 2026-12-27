import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DocumentoLiquidacionService } from '../../../core/services/documento-liquidacion.service';
import { EmpresaActivaService } from '../../../core/services/empresa-activa.service';
import { EmpleadosService } from '../../empleados/services/empleados.service';
import { EmpresasService } from '../../empresas/services/empresas.service';
import { ParametrosGeneralesService } from '../../parametros-generales/services/parametros-generales.service';
import { crearConcepto, crearFilas } from '../testing/liquidaciones.fixtures';
import { ImpresionLiquidacionesService } from './impresion-liquidaciones.service';
import { LiquidacionesOficialesService } from './liquidaciones-oficiales.service';

const NOMINA = {
  id: 'n1',
  periodo: '2026-11',
  empresaNombre: 'Empresa Prueba',
  fechaPago: '2026-11-30',
};

describe('ImpresionLiquidacionesService', () => {
  const registrar = vi.fn();
  const obtenerPorId = vi.fn();
  const leerFichasCongeladasNomina = vi.fn();
  const obtenerIdMutual = vi.fn();
  const listarCatalogos = vi.fn();
  let service: ImpresionLiquidacionesService;

  beforeEach(() => {
    registrar.mockReset().mockResolvedValue({ versionLiquidacion: 1, usuarioLabel: 'RRHH' });
    obtenerPorId.mockReset().mockResolvedValue(null);
    leerFichasCongeladasNomina.mockReset().mockResolvedValue([]);
    obtenerIdMutual.mockReset().mockResolvedValue(null);
    listarCatalogos.mockReset().mockResolvedValue(null);
    TestBed.configureTestingModule({
      providers: [
        {
          provide: LiquidacionesOficialesService,
          useValue: {
            obtenerConceptosTrabajadores: vi
              .fn()
              .mockResolvedValue(new Map([1, 2, 3].map((id) => [id, [crearConcepto()]]))),
            registrarEmisionLiquidacionTrabajador: registrar,
          },
        },
        {
          provide: DocumentoLiquidacionService,
          useValue: { obtenerEmpresaDocumento: vi.fn().mockResolvedValue({ razonSocial: 'X' }) },
        },
        {
          provide: ParametrosGeneralesService,
          useValue: {
            obtenerUltimoHastaPeriodo: vi.fn().mockRejectedValue(new Error('red')),
            obtenerUltimaClienteConfigHastaPeriodo: vi.fn().mockResolvedValue(null),
            listarCatalogos,
          },
        },
        {
          provide: EmpleadosService,
          useValue: { obtenerPorId, leerFichasCongeladasNomina },
        },
        { provide: EmpresasService, useValue: { obtenerIdMutual } },
        {
          provide: EmpresaActivaService,
          useValue: { asegurarCargada: vi.fn().mockResolvedValue({ idEmpresa: 7 }) },
        },
      ],
    });
    service = TestBed.inject(ImpresionLiquidacionesService);
  });

  const filas = crearFilas(
    { idLiquidacionTrabajador: 1, idPersona: 1, nombreTrabajador: 'Ana' },
    {
      idLiquidacionTrabajador: 2,
      idPersona: 2,
      nombreTrabajador: 'Beto',
      estadoRevision: 'autorizada',
    },
    { idLiquidacionTrabajador: 4, idPersona: 4, nombreTrabajador: 'Carla' },
  );

  it('registra cada emisión y conserva el orden pedido; solo lo no autorizado sale como borrador', async () => {
    // La primera responde al final: el orden de las hojas no puede depender del servidor.
    registrar.mockImplementationOnce(
      () => new Promise((listo) => setTimeout(() => listo({ versionLiquidacion: 1 }), 5)),
    );
    const pedidas = filas.filter((fila) => fila.id !== 4);
    const { hojas, fallos } = await service.preparar(pedidas, NOMINA);

    expect(fallos).toEqual([]);
    expect(hojas.map(({ id, borrador }) => [id, borrador])).toEqual([
      [1, true],
      [2, false],
    ]);
    expect(registrar.mock.calls).toEqual([
      [1, 'impresion_navegador'],
      [2, 'impresion_navegador'],
    ]);
  });

  it('no imprime lo que no se pudo registrar ni lo que no tiene detalle', async () => {
    registrar.mockImplementation((id: number) =>
      id === 1 ? Promise.reject({ code: '42501', message: 'x' }) : Promise.resolve({}),
    );
    const { hojas, fallos } = await service.preparar(filas, NOMINA);

    expect(hojas.map((hoja) => hoja.id)).toEqual([2]);
    expect(fallos.map((fallo) => fallo.nombre).sort()).toEqual(['Ana', 'Carla']);
    expect(fallos.every((fallo) => fallo.motivo && !fallo.motivo.includes('42501'))).toBe(true);
    expect(registrar).not.toHaveBeenCalledWith(4, expect.anything());
  });

  it('imprime la mutual de la empresa, y si no se puede leer imprime igual', async () => {
    listarCatalogos.mockResolvedValue({
      organismosLey16744: [{ idOrganismoAdministradorLey16744: 3, nombre: 'Mutual Prueba' }],
      ccafEntidades: [],
    });
    obtenerIdMutual.mockResolvedValueOnce(3).mockRejectedValueOnce(new Error('red'));
    const una = filas.filter((fila) => fila.id === 2);

    const conMutual = await service.preparar(una, NOMINA);
    expect(obtenerIdMutual).toHaveBeenCalledWith(7, '2026-11');
    expect(JSON.stringify(conMutual.hojas)).toContain('Mutual Prueba');

    const sinLectura = await service.preparar(una, NOMINA);
    expect(sinLectura.hojas).toHaveLength(1);
    expect(JSON.stringify(sinLectura.hojas)).not.toContain('Mutual Prueba');
  });

  it('usa la ficha guardada con la nómina y solo si falta consulta la actual', async () => {
    leerFichasCongeladasNomina.mockResolvedValue([{ id: 1, formValue: {}, valoresGuardados: {} }]);
    await service.preparar(
      filas.filter((fila) => fila.id !== 4),
      NOMINA,
    );
    expect(obtenerPorId.mock.calls).toEqual([[2]]);
  });
});
