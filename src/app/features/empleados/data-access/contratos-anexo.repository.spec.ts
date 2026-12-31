import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SUPABASE_CLIENT } from '../../../core/services/supabase.service';
import { datosAnexoDePrueba } from '../testing/contrato-anexo.fixture';
import { hojaContratoDePrueba } from '../testing/contrato-documento.fixture';
import { ContratosAnexoRepository } from './contratos-anexo.repository';

describe('ContratosAnexoRepository', () => {
  const rpc = vi.fn();
  const pasos: [string, unknown[]][] = [];
  let respuesta: { data: unknown[] | null; error: unknown };
  let repository: ContratosAnexoRepository;

  const consulta: Record<string, unknown> = {};
  for (const paso of ['select', 'eq', 'is', 'order']) {
    consulta[paso] = (...args: unknown[]) => {
      pasos.push([paso, args]);
      return consulta;
    };
  }
  consulta['returns'] = () => Promise.resolve(respuesta);

  beforeEach(() => {
    pasos.length = 0;
    rpc.mockReset().mockResolvedValue({ data: null, error: null });
    TestBed.configureTestingModule({
      providers: [{ provide: SUPABASE_CLIENT, useValue: { rpc, from: () => consulta } }],
    });
    repository = TestBed.inject(ContratosAnexoRepository);
  });

  it('lista los que no están anulados, con la ruta de su copia firmada', async () => {
    const fila = {
      id_contrato_anexo: 3,
      numero: 2,
      id_contrato: 9,
      id_persona: 7,
      temas: ['sueldo'],
      emitido_el: '2026-12-29',
      fecha: '2026-12-30',
      firmado_el: null,
      registrado_el: null,
      rige: '2027-01-01',
      creado_por_nombre: null,
      firmado: null,
    };
    respuesta = {
      data: [fila, { ...fila, firmado: { ruta: '1/7/x.pdf' }, firmado_el: '2027-01-02' }],
      error: null,
    };
    const anexos = await repository.listar(7);
    expect(pasos).toContainEqual(['eq', ['id_persona', 7]]);
    expect(pasos).toContainEqual(['is', ['anulado_en', null]]);
    expect(anexos.map(({ rutaFirmado }) => rutaFirmado)).toEqual([null, '1/7/x.pdf']);
    expect(anexos[0]).toMatchObject({ id: 3, numero: 2, idContrato: 9, emitidoPor: '' });
    expect(anexos.map(({ seFirmo }) => seFirmo)).toEqual([false, true]);
  });

  it('la hoja es la que quedó guardada; si no se ve, lo dice', async () => {
    respuesta = { data: [{ contenido: hojaContratoDePrueba() }], error: null };
    expect(await repository.hoja(3)).toEqual(hojaContratoDePrueba());
    respuesta = { data: [], error: null };
    await expect(repository.hoja(3)).rejects.toThrow('No se encontró');
  });

  it('envía cada acción a su función', async () => {
    const datos = datosAnexoDePrueba();
    await repository.vista(9, null);
    expect(rpc).toHaveBeenLastCalledWith('contrato_anexo_vista', {
      p_id_contrato: 9,
      p_datos: null,
    });
    rpc.mockResolvedValueOnce({ data: 3, error: null });
    expect(await repository.emitir(9, datos)).toBe(3);
    expect(rpc).toHaveBeenLastCalledWith('contrato_anexo_emitir', {
      p_id_contrato: 9,
      p_datos: datos,
    });
    await repository.firmar(3, 5);
    expect(rpc).toHaveBeenLastCalledWith('contrato_anexo_firmar', {
      p_id: 3,
      p_id_documento: 5,
    });
    await repository.anular(3, 'Otro sueldo');
    expect(rpc).toHaveBeenLastCalledWith('contrato_anexo_anular', {
      p_id: 3,
      p_motivo: 'Otro sueldo',
    });
    await repository.registrar(3, true);
    expect(rpc).toHaveBeenLastCalledWith('contrato_anexo_registrar', {
      p_id: 3,
      p_registrado: true,
    });
  });

  it('muestra el motivo que escribe la base y traduce el de permisos', async () => {
    rpc.mockResolvedValue({ error: { code: 'P0001', message: 'El anexo está anulado.' } });
    await expect(repository.firmar(3, 5)).rejects.toThrow('El anexo está anulado.');
    rpc.mockResolvedValue({ error: { code: '42501', message: 'denied for table x' } });
    await expect(repository.anular(3, '')).rejects.toThrow('solo consulta');
    respuesta = { data: null, error: { code: '42501', message: 'denied for table x' } };
    await expect(repository.listar(7)).rejects.not.toThrow('denied');
  });
});
