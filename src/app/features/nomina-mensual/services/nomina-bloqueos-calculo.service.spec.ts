import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { EmpleadosService } from '../../empleados/services/empleados.service';
import { NominaBloqueosCalculoService } from './nomina-bloqueos-calculo.service';
import { NominaPeriodoCalculoAdapterService } from './nomina-periodo-calculo-adapter.service';
import { ProcesoMensualService } from './proceso-mensual.service';

const enFicha = (seccion: string, mensaje: string) => ({ mensaje, seccion });

describe('NominaBloqueosCalculoService', () => {
  const calcularResultado = vi.fn();
  const ejecutarPrevalidaciones = vi.fn();
  const pendientesDeFichas = vi.fn();

  beforeEach(() => {
    calcularResultado.mockReset();
    ejecutarPrevalidaciones
      .mockReset()
      .mockResolvedValue({ trabajadoresPendientesRevision: [], bloqueos: [] });
    pendientesDeFichas.mockReset().mockResolvedValue(new Map());
    TestBed.configureTestingModule({
      providers: [
        { provide: NominaPeriodoCalculoAdapterService, useValue: { calcularResultado } },
        { provide: ProcesoMensualService, useValue: { ejecutarPrevalidaciones } },
        { provide: EmpleadosService, useValue: { pendientesDeFichas } },
      ],
    });
  });

  it('repite el cálculo sin congelar fichas y revisa solo la dotación de la nómina', async () => {
    calcularResultado.mockResolvedValue({
      nomina: { periodo: '2026-06', trabajadorIds: ['4', '5'] },
      resultado: {
        liquidaciones: [
          {
            idPersona: 4,
            nombreCompleto: 'Ana Prueba',
            rut: '4-0',
            issues: [{ codigo: 'FALTA_SALUD', severidad: 'BLOQUEO', mensaje: '', origen: 'salud' }],
          },
        ],
      },
    });

    const bloqueos = await TestBed.inject(NominaBloqueosCalculoService).listarBloqueos('nom-1');

    expect(calcularResultado).toHaveBeenCalledWith('nom-1', { insumosFicha: 'leer-congelados' });
    expect(ejecutarPrevalidaciones).toHaveBeenCalledWith('2026-06', [4, 5]);
    expect(bloqueos.trabajadores.map((b) => b.nombre)).toEqual(['Ana Prueba']);
  });

  describe('con una ficha incompleta', () => {
    beforeEach(() => {
      calcularResultado.mockResolvedValue({
        nomina: { periodo: '2026-06', trabajadorIds: ['1', '2'] },
        resultado: { liquidaciones: [] },
      });
      const pendiente = { rut: '1-9', motivo: 'Ficha no apta', bloqueanteParaNomina: true };
      ejecutarPrevalidaciones.mockResolvedValue({
        trabajadoresPendientesRevision: [
          { ...pendiente, idPersona: 1, nombre: 'Rosa', aptoFicha: false },
          { ...pendiente, idPersona: 2, nombre: 'Saúl', aptoFicha: true },
        ],
        bloqueos: [
          { area: 'PARAMETROS', texto: 'Falta la fila oficial.' },
          { area: 'EMPLEADOS', texto: 'Hay fichas no aptas.' },
        ],
      });
    });

    it('pide el detalle solo de esas fichas y separa los parámetros del período', async () => {
      pendientesDeFichas.mockResolvedValue(
        new Map([
          [
            1,
            [{ id: 'afp', bloque: 'prevision', mensaje: 'Seleccione la AFP', obligatorio: true }],
          ],
        ]),
      );
      const { trabajadores, parametros } = await TestBed.inject(
        NominaBloqueosCalculoService,
      ).listarBloqueos('nom-1');

      expect(pendientesDeFichas).toHaveBeenCalledWith([1], '2026-06');
      expect(trabajadores[0].problemas).toEqual([enFicha('prevision', 'Seleccione la AFP')]);
      expect(parametros).toEqual(['Falta la fila oficial.']);
    });

    it('si el detalle falla, igual nombra a la persona con el motivo general', async () => {
      pendientesDeFichas.mockRejectedValue(new Error('sin red'));
      const { trabajadores } = await TestBed.inject(NominaBloqueosCalculoService).listarBloqueos(
        'nom-1',
      );
      expect(trabajadores[0].problemas[0].mensaje).toBe('Ficha no apta');
    });
  });

  it('propaga el error para que la pantalla muestre el motivo original', async () => {
    calcularResultado.mockRejectedValue(new Error('sin red'));
    await expect(
      TestBed.inject(NominaBloqueosCalculoService).listarBloqueos('nom-1'),
    ).rejects.toThrow('sin red');
  });
});
