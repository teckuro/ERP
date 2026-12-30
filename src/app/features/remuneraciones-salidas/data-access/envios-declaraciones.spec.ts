import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { EmpresaActivaService } from '../../../core/services/empresa-activa.service';
import { SUPABASE_CLIENT } from '../../../core/services/supabase.service';
import { EmpresasRepository } from '../../empresas/data-access/empresas.repository';
import { LreExportRepository } from '../../lre/data-access/lre-export.repository';
import { PreviredExportRepository } from '../../previred/data-access/previred-export.repository';

function preparar(respuesta: { data: unknown; error: unknown }) {
  const consulta: Record<string, unknown> = {};
  for (const paso of ['select', 'in', 'not', 'order']) consulta[paso] = vi.fn(() => consulta);
  consulta['range'] = () => Promise.resolve(respuesta);
  const from = vi.fn(() => consulta);
  TestBed.configureTestingModule({
    providers: [
      { provide: SUPABASE_CLIENT, useValue: { from } },
      { provide: EmpresaActivaService, useValue: {} },
      { provide: EmpresasRepository, useValue: {} },
    ],
  });
  return { consulta, from };
}

describe.each([
  ['Previred', PreviredExportRepository, 'nomina_previred_exportacion'],
  ['Libro', LreExportRepository, 'nomina_lre_exportacion'],
] as const)('envíos anotados: %s', (_, Repositorio, tabla) => {
  const enviadas = (ids: number[]) =>
    TestBed.inject<LreExportRepository>(Repositorio as never).listarEnviadas(ids);

  it('una consulta para todos los meses; solo cuentan los envíos completos', async () => {
    const { consulta, from } = preparar({
      data: [
        { id_liquidacion_periodo: 1, metadata: { envio: { folio: '7', fecha: '2026-11-10' } } },
        { id_liquidacion_periodo: 2, metadata: { envio: null } },
        { id_liquidacion_periodo: 3, metadata: { envio: { folio: '8' } } },
      ],
      error: null,
    });
    expect(await enviadas([1, 2, 3])).toEqual(new Set([1]));
    expect(from.mock.calls).toEqual([[tabla]]);
    expect(consulta['in']).toHaveBeenCalledWith('id_liquidacion_periodo', [1, 2, 3]);
  });

  it('sin la tabla responde null: no se sabe si se envió', async () => {
    preparar({ data: null, error: { code: '42P01', message: 'relation does not exist' } });
    expect(await enviadas([1])).toBeNull();
  });

  it('traduce el error', async () => {
    preparar({ data: null, error: { code: '42501', message: 'permission denied' } });
    await expect(enviadas([1])).rejects.not.toThrow('permission denied');
  });
});
