import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { SUPABASE_CLIENT } from '../../../../core/services/supabase.service';
import { NovedadesMensualesRepository } from './novedades-mensuales.repository';

function crearRepositorio(respuesta: { data: unknown; error: unknown }) {
  const consulta = {
    delete: vi.fn(),
    eq: vi.fn(),
    select: vi.fn(),
    then: (resolver: (valor: typeof respuesta) => unknown) =>
      Promise.resolve(respuesta).then(resolver),
  };
  consulta.delete.mockReturnValue(consulta);
  consulta.eq.mockReturnValue(consulta);
  consulta.select.mockReturnValue(consulta);
  const from = vi.fn().mockReturnValue(consulta);

  TestBed.configureTestingModule({
    providers: [NovedadesMensualesRepository, { provide: SUPABASE_CLIENT, useValue: { from } }],
  });
  return { repository: TestBed.inject(NovedadesMensualesRepository), from, consulta };
}

describe('NovedadesMensualesRepository.eliminarSoloBorrador', () => {
  it('borra por id y solo en estado borrador', async () => {
    const { repository, from, consulta } = crearRepositorio({
      data: [{ id_novedad_remuneracion_periodo: 7 }],
      error: null,
    });

    await expect(repository.eliminarSoloBorrador(7)).resolves.toBeUndefined();

    expect(from).toHaveBeenCalledWith('novedad_remuneracion_periodo');
    expect(consulta.delete).toHaveBeenCalledTimes(1);
    expect(consulta.eq).toHaveBeenCalledWith('id_novedad_remuneracion_periodo', 7);
    expect(consulta.eq).toHaveBeenCalledWith('estado', 'borrador');
  });

  it('avisa si la base no borró ninguna fila', async () => {
    const { repository } = crearRepositorio({ data: [], error: null });

    await expect(repository.eliminarSoloBorrador(7)).rejects.toThrow(/no se eliminó/i);
  });

  it('traduce el rechazo por permisos sin mostrar el detalle técnico', async () => {
    const { repository } = crearRepositorio({
      data: null,
      error: {
        code: '42501',
        message: 'permission denied for table novedad_remuneracion_periodo',
      },
    });

    const error: unknown = await repository.eliminarSoloBorrador(7).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).not.toMatch(/permission denied|42501|novedad_remuneracion/);
  });
});
