import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { SUPABASE_CLIENT } from '../../../core/services/supabase.service';
import { PreviredExportRepository } from './previred-export.repository';

type Respuesta = { data: unknown; error: unknown };

/** Cliente falso: cada tabla responde lo indicado y registra los filtros `eq` recibidos. */
function crearCliente(respuestas: Record<string, Respuesta>) {
  const filtros: Array<{ tabla: string; columna: string; valor: unknown }> = [];
  const from = vi.fn((tabla: string) => {
    const consulta = {
      select: () => consulta,
      eq: (columna: string, valor: unknown) => {
        filtros.push({ tabla, columna, valor });
        return consulta;
      },
      maybeSingle: () => Promise.resolve(respuestas[tabla] ?? { data: null, error: null }),
    };
    return consulta;
  });
  return { cliente: { from }, from, filtros };
}

function crearRepositorio(cliente: unknown): PreviredExportRepository {
  TestBed.configureTestingModule({
    providers: [PreviredExportRepository, { provide: SUPABASE_CLIENT, useValue: cliente }],
  });
  return TestBed.inject(PreviredExportRepository);
}

const empresaAchs = {
  id_empresa: 7,
  aplica_ley_16744: true,
  id_organismo_administrador_ley_16744: 1,
  tasa_adicional_diferenciada: 0,
  vigencia_inicio: null,
  vigencia_fin: null,
};

describe('PreviredExportRepository.obtenerParametrosEmpresaPrevired', () => {
  it('toma la mutual de la empresa y convierte la tasa de expectativa de vida a fracción', async () => {
    const { cliente, filtros } = crearCliente({
      parametros_generales_cliente: {
        data: { seguro_social_expectativa_vida: 0.9, id_ccaf_entidad: 2 },
        error: null,
      },
      ccaf_entidad: { data: { codigo: 'LOS_ANDES' }, error: null },
      empresa: { data: empresaAchs, error: null },
      organismo_administrador_ley_16744: { data: { codigo: 'ACHS' }, error: null },
    });
    const repository = crearRepositorio(cliente);

    const resultado = await repository.obtenerParametrosEmpresaPrevired(' 2026-05 ', 7);

    expect(resultado.tasaExpectativaVida).toBeCloseTo(0.009, 10);
    expect(resultado.codigoMutual).toBe('01');
    expect(resultado.codigoCcaf).toBe('01');
    expect(filtros).toContainEqual({ tabla: 'empresa', columna: 'id_empresa', valor: 7 });
    expect(filtros).toContainEqual({
      tabla: 'organismo_administrador_ley_16744',
      columna: 'id_organismo_administrador_ley_16744',
      valor: 1,
    });
    expect(filtros).toContainEqual({
      tabla: 'parametros_generales_cliente',
      columna: 'periodo',
      valor: '2026-05',
    });
  });

  it('sin mutual vigente en la empresa informa 00, aunque la configuración del período tenga otra', async () => {
    const { cliente, from } = crearCliente({
      parametros_generales_cliente: {
        data: { seguro_social_expectativa_vida: null, id_ccaf_entidad: null },
        error: null,
      },
      empresa: { data: { ...empresaAchs, aplica_ley_16744: false }, error: null },
    });
    const repository = crearRepositorio(cliente);

    const resultado = await repository.obtenerParametrosEmpresaPrevired('2026-05', 7);

    expect(resultado).toEqual({ codigoCcaf: '00', codigoMutual: '00', tasaExpectativaVida: 0.009 });
    expect(from).not.toHaveBeenCalledWith('organismo_administrador_ley_16744');
  });

  it('la vigencia de la empresa se respeta: fuera de vigencia no informa mutual', async () => {
    const { cliente } = crearCliente({
      empresa: { data: { ...empresaAchs, vigencia_inicio: '2026-06-01' }, error: null },
      organismo_administrador_ley_16744: { data: { codigo: 'ISL' }, error: null },
    });
    const repository = crearRepositorio(cliente);

    const resultado = await repository.obtenerParametrosEmpresaPrevired('2026-05', 7);

    expect(resultado.codigoMutual).toBe('00');
  });

  it('empresa en el ISL: Previred la informa como 00 (sin mutual)', async () => {
    const { cliente } = crearCliente({
      empresa: { data: { ...empresaAchs, id_organismo_administrador_ley_16744: 4 }, error: null },
      organismo_administrador_ley_16744: { data: { codigo: 'ISL' }, error: null },
    });
    const repository = crearRepositorio(cliente);

    const resultado = await repository.obtenerParametrosEmpresaPrevired('2026-05', 7);

    expect(resultado.codigoMutual).toBe('00');
  });

  it('sin empresa activa no consulta la tabla empresa', async () => {
    const { cliente, from } = crearCliente({});
    const repository = crearRepositorio(cliente);

    const resultado = await repository.obtenerParametrosEmpresaPrevired('2026-05', null);

    expect(resultado.codigoMutual).toBe('00');
    expect(from).not.toHaveBeenCalledWith('empresa');
  });

  it('si falla la lectura de la empresa lanza un error para el usuario (no exporta con mutual equivocada)', async () => {
    const { cliente } = crearCliente({
      empresa: {
        data: null,
        error: { code: '42501', message: 'permission denied for table empresa' },
      },
    });
    const repository = crearRepositorio(cliente);

    await expect(repository.obtenerParametrosEmpresaPrevired('2026-05', 7)).rejects.toThrow();
  });
});
