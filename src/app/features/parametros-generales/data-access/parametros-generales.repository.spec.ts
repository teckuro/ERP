import { TestBed } from '@angular/core/testing';

import { SUPABASE_CLIENT } from '../../../core/services/supabase.service';
import { ParametrosGeneralesRepository } from './parametros-generales.repository';

function crearRepositorio(cliente: unknown): ParametrosGeneralesRepository {
  TestBed.configureTestingModule({
    providers: [ParametrosGeneralesRepository, { provide: SUPABASE_CLIENT, useValue: cliente }],
  });
  return TestBed.inject(ParametrosGeneralesRepository);
}

describe('ParametrosGeneralesRepository · sueldos mínimos por tramo de edad', () => {
  it('no completa el tramo de menores y mayores con el de 18 a 65 cuando falta', () => {
    const repository = crearRepositorio({});

    const modelo = repository['toModel']({
      periodo: '2026-07',
      sueldo_minimo18_65: 553553,
      sueldo_minimo_menor18_mayor65: null,
    } as Parameters<ParametrosGeneralesRepository['toModel']>[0]);

    expect(modelo.sueldoMinimo18a65).toBe(553553);
    expect(modelo.sueldoMinimoMenor18Mayor65).toBeNull();
  });
});
