import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SUPABASE_CLIENT } from '../../../core/services/supabase.service';
import { VencimientosRepository } from './vencimientos.repository';

describe('VencimientosRepository', () => {
  const pasos: [string, unknown[]][] = [];
  let respuesta: { data: unknown[] | null; error: unknown };

  const consulta: Record<string, unknown> = {};
  for (const paso of ['select', 'eq', 'is', 'or', 'gte', 'order', 'range']) {
    consulta[paso] = (...args: unknown[]) => {
      pasos.push([paso, args]);
      return consulta;
    };
  }
  consulta['returns'] = () => Promise.resolve(respuesta);

  beforeEach(() => {
    pasos.length = 0;
    TestBed.configureTestingModule({
      providers: [{ provide: SUPABASE_CLIENT, useValue: { from: vi.fn(() => consulta) } }],
    });
  });

  it('pide solo contratos de trabajo de personas activas desde la fecha', async () => {
    respuesta = {
      data: [
        {
          id_contrato: 1,
          id_persona: 7,
          fecha_termino: '2026-12-31',
          codigo_tipo_contrato: 'PLAZO_FIJO',
          persona: { nombres: 'Ana', apellido_paterno: 'Prueba', apellido_materno: null },
        },
      ],
      error: null,
    };
    const filas = await TestBed.inject(VencimientosRepository).listarContratos('2026-10-11');
    expect(filas[0]).toMatchObject({ nombre: 'Ana Prueba', tipo: 'PLAZO_FIJO', idPersona: 7 });
    expect(pasos).toContainEqual(['eq', ['relacion_laboral', 'CONTRATO']]);
    expect(pasos).toContainEqual(['eq', ['persona.estado', 'ACTIVO']]);
    expect(pasos).toContainEqual(['or', ['fecha_termino.is.null,fecha_termino.gte.2026-10-11']]);
    expect(pasos).toContainEqual(['or', ['estado.is.null,estado.neq.TERMINADO']]);
  });

  it('por firmar o registrar: ni anulados ni completos, solo de personas activas', async () => {
    respuesta = {
      data: [
        {
          id_contrato_documento: 3,
          numero: 14,
          id_contrato: 9,
          id_persona: 7,
          firmar_hasta: '2027-01-12',
          fecha: '2026-12-29',
          id_documento_firmado: null,
          persona: { nombres: 'Ana', apellido_paterno: 'Prueba', apellido_materno: null },
        },
      ],
      error: null,
    };
    const [fila] = await TestBed.inject(VencimientosRepository).listarPorFirmar();
    expect(fila).toMatchObject({ id: 3, nombre: 'Ana Prueba', firmarHasta: '2027-01-12' });
    expect(fila.firmado).toBe(false);
    expect(pasos).toContainEqual(['is', ['anulado_en', null]]);
    expect(pasos).toContainEqual(['or', ['id_documento_firmado.is.null,registrado_el.is.null']]);
    expect(pasos).toContainEqual(['eq', ['persona.estado', 'ACTIVO']]);
  });

  it('anexos por firmar o registrar, solo de personas activas', async () => {
    respuesta = {
      data: [
        {
          id_contrato_anexo: 5,
          numero: 2,
          id_contrato: 9,
          id_persona: 7,
          rige: '2027-01-01',
          fecha: '2026-12-29',
          id_documento_firmado: 8,
          persona: { nombres: 'Ana', apellido_paterno: 'Prueba', apellido_materno: null },
        },
      ],
      error: null,
    };
    const [fila] = await TestBed.inject(VencimientosRepository).listarAnexos();
    expect(fila).toMatchObject({ id: 5, nombre: 'Ana Prueba', rige: '2027-01-01', firmado: true });
    expect(pasos).toContainEqual(['is', ['anulado_en', null]]);
    expect(pasos).toContainEqual(['eq', ['persona.estado', 'ACTIVO']]);
  });

  it('por crear: sin contrato emitido ni guardado como documento', async () => {
    const fila = (id: number, emitidos: object[], documentos: object[]) => ({
      id_contrato: id,
      id_persona: 7,
      fecha_inicio: '2026-12-01',
      fecha_termino: null,
      codigo_tipo_contrato: 'INDEFINIDO',
      emitidos,
      persona: { nombres: 'Ana', apellido_paterno: 'Prueba', apellido_materno: null, documentos },
    });
    respuesta = {
      data: [
        fila(1, [], [{ tipo: 'anexo' }]),
        fila(2, [{ anulado_en: null }], []),
        fila(3, [{ anulado_en: '2026-12-02T10:00:00Z' }], []),
        fila(4, [], [{ tipo: 'contrato' }]),
      ],
      error: null,
    };
    const filas = await TestBed.inject(VencimientosRepository).listarPorCrear('2026-10-31');
    expect(filas.map(({ idContrato }) => idContrato)).toEqual([1, 3]);
    expect(pasos).toContainEqual(['gte', ['fecha_inicio', '2026-10-31']]);
  });

  it('traduce el error', async () => {
    respuesta = { data: null, error: { code: '42501', message: 'permission denied' } };
    await expect(
      TestBed.inject(VencimientosRepository).listarContratos('2026-10-11'),
    ).rejects.not.toThrow('permission denied');
  });

  it('lee la segunda página', async () => {
    const fila = {
      id_contrato: 1,
      id_persona: 7,
      persona: { nombres: 'Ana', apellido_paterno: 'Prueba', apellido_materno: null },
    };
    const paginas = [Array(1000).fill(fila), [fila]];
    consulta['returns'] = () => Promise.resolve({ data: paginas.shift(), error: null });
    const filas = await TestBed.inject(VencimientosRepository).listarContratos('2026-10-11');
    expect(filas).toHaveLength(1001);
    expect(pasos).toContainEqual(['range', [1000, 1999]]);
    consulta['returns'] = () => Promise.resolve(respuesta);
  });
});
