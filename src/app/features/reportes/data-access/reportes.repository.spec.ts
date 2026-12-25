import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { SUPABASE_CLIENT } from '../../../core/services/supabase.service';
import { ReportesRepository } from './reportes.repository';

function consulta(respuesta: { data: unknown[] | null; error: unknown }) {
  const q = {
    select: vi.fn(() => q),
    eq: vi.fn(() => q),
    in: vi.fn(() => q),
    order: vi.fn(() => q),
    range: vi.fn(() => Promise.resolve(respuesta)),
  };
  return q;
}

function crear(tablas: Record<string, ReturnType<typeof consulta>>) {
  const from = vi.fn((tabla: string) => tablas[tabla]);
  TestBed.configureTestingModule({
    providers: [{ provide: SUPABASE_CLIENT, useValue: { from } }],
  });
  return { repository: TestBed.inject(ReportesRepository), from };
}

describe('ReportesRepository', () => {
  it('suma los aportes de la empresa desde los conceptos', async () => {
    const trabajadores = consulta({
      data: [
        {
          id_liquidacion_trabajador: 7,
          id_persona: 1,
          nombre_trabajador: 'Ana Prueba Rojas',
          centro_costo: null,
          total_haberes: '1000',
          total_descuentos: '200',
          liquido_pagar: '800',
        },
      ],
      error: null,
    });
    const conceptos = consulta({
      data: [
        { id_liquidacion_trabajador: 7, monto: '15' },
        { id_liquidacion_trabajador: 7, monto: '9' },
      ],
      error: null,
    });
    const { repository } = crear({
      nomina_liquidacion_trabajador: trabajadores,
      nomina_liquidacion_concepto: conceptos,
    });

    const filas = await repository.listarLiquidaciones([3]);

    expect(filas[0]).toMatchObject({ haberes: 1000, liquido: 800, aportes: 24 });
    expect(trabajadores.in).toHaveBeenCalledWith('id_liquidacion_periodo', [3]);
    expect(conceptos.eq).toHaveBeenCalledWith('tipo', 'cotizacion');
    expect(conceptos.in).toHaveBeenCalledWith('id_liquidacion_trabajador', [7]);
  });

  it('sin versiones no consulta, y un error de la base se lanza', async () => {
    const { repository, from } = crear({
      nomina_liquidacion_trabajador: consulta({
        data: null,
        error: { code: '42501', message: 'permission denied' },
      }),
    });
    expect(await repository.listarLiquidaciones([])).toEqual([]);
    expect(from).not.toHaveBeenCalled();
    await expect(repository.listarLiquidaciones([1])).rejects.toThrow();
  });

  it('puede no pedir aportes y marca quién los trae', async () => {
    const fila = (id: number) => ({ id_liquidacion_trabajador: id, id_liquidacion_periodo: 3 });
    const { repository, from } = crear({
      nomina_liquidacion_trabajador: consulta({ data: [fila(7), fila(8)], error: null }),
      nomina_liquidacion_concepto: consulta({
        data: [{ id_liquidacion_trabajador: 7, monto: '0' }],
        error: null,
      }),
    });
    const filas = await repository.listarLiquidaciones([3]);
    expect(filas.map((f) => [f.idLiquidacionPeriodo, f.conAportes])).toEqual([
      [3, true],
      [3, false],
    ]);
    from.mockClear();
    await repository.listarLiquidaciones([3], false);
    expect(from.mock.calls.map(([tabla]) => tabla)).toEqual(['nomina_liquidacion_trabajador']);
  });

  it('pide los aportes por bloques en paralelo y lee la segunda página', async () => {
    const pagina = (desde: number, cantidad: number) =>
      Array.from({ length: cantidad }, (_, i) => ({ id_liquidacion_trabajador: desde + i }));
    const trabajadores = consulta({ data: [], error: null });
    trabajadores.range
      .mockResolvedValueOnce({ data: pagina(0, 1000), error: null })
      .mockResolvedValueOnce({ data: pagina(1000, 1), error: null });
    const conceptos = consulta({ data: [], error: null });
    let soltar!: () => void;
    const espera = new Promise<void>((listo) => (soltar = listo));
    conceptos.range.mockImplementation(() => espera.then(() => ({ data: [], error: null })));
    const { repository } = crear({
      nomina_liquidacion_trabajador: trabajadores,
      nomina_liquidacion_concepto: conceptos,
    });

    const pedido = repository.listarLiquidaciones([3]);
    await new Promise((listo) => setTimeout(listo));
    expect(conceptos.range).toHaveBeenCalledTimes(7);
    soltar();
    expect(await pedido).toHaveLength(1001);
  });
});
