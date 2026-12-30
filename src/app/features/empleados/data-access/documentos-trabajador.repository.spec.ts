import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SUPABASE_CLIENT } from '../../../core/services/supabase.service';
import { DocumentosTrabajadorRepository } from './documentos-trabajador.repository';

describe('DocumentosTrabajadorRepository', () => {
  const rpc = vi.fn();
  const upload = vi.fn();
  const remove = vi.fn();
  const createSignedUrl = vi.fn();
  const bucket = vi.fn();
  const order = vi.fn();
  const limit = vi.fn();
  const eq = vi.fn((): object => ({ eq, order }));
  let repository: DocumentosTrabajadorRepository;

  beforeEach(() => {
    vi.clearAllMocks();
    bucket.mockReturnValue({ upload, remove, createSignedUrl });
    TestBed.configureTestingModule({
      providers: [
        {
          provide: SUPABASE_CLIENT,
          useValue: { rpc, storage: { from: bucket }, from: () => ({ select: () => ({ eq }) }) },
        },
      ],
    });
    repository = TestBed.inject(DocumentosTrabajadorRepository);
  });

  it('convierte las filas al modelo', async () => {
    order.mockResolvedValue({
      data: [
        {
          id_documento: 5,
          tipo: 'anexo',
          detalle: null,
          vence_el: null,
          ruta: '1/7/x.pdf',
          formato: 'application/pdf',
          bytes: 10,
          creado_en: '2027-01-04T15:00:00Z',
          creado_por_nombre: null,
        },
      ],
      error: null,
    });
    const [documento] = await repository.listar(7);
    expect(eq).toHaveBeenCalledWith('id_persona', 7);
    expect(documento).toMatchObject({ id: 5, tipo: 'anexo', detalle: '', creadoPor: '' });
  });

  it('el histórico lee solo los documentos y distingue lo eliminado', async () => {
    order.mockReturnValue({ order, limit });
    const fila = { usuario: ' Rosa Soto ', fecha: '2027-01-04T15:00:00Z' };
    limit.mockResolvedValue({
      data: [
        { ...fila, id_historial: 2, datos_antes: { tipo: 'anexo' }, datos_despues: null },
        { ...fila, id_historial: 1, datos_antes: null, datos_despues: { tipo: 'anexo' } },
      ],
      error: null,
    });
    const cambios = await repository.historico(7);
    expect(eq).toHaveBeenCalledWith('id_persona', 7);
    expect(eq).toHaveBeenCalledWith('tabla_origen', 'documento_trabajador');
    expect(cambios).toEqual([
      { id: 2, eliminado: true, datos: { tipo: 'anexo' }, fecha: fila.fecha, usuario: 'Rosa Soto' },
      {
        id: 1,
        eliminado: false,
        datos: { tipo: 'anexo' },
        fecha: fila.fecha,
        usuario: 'Rosa Soto',
      },
    ]);
  });

  it('si el histórico no carga, traduce el error', async () => {
    order.mockReturnValue({ order, limit });
    limit.mockResolvedValue({ data: null, error: { code: '42501', message: 'denied' } });
    await expect(repository.historico(7)).rejects.toThrow();
  });

  it('sube al bucket privado con el formato revisado y sin reemplazar', async () => {
    upload.mockResolvedValue({ error: null });
    const archivo = new Blob(['x']);
    await repository.subir('1/7/x.pdf', archivo, 'application/pdf');
    expect(bucket).toHaveBeenCalledWith('documentos-trabajador');
    expect(upload).toHaveBeenCalledWith('1/7/x.pdf', archivo, {
      contentType: 'application/pdf',
      upsert: false,
    });
  });

  it('registra el detalle vacío como nulo', async () => {
    rpc.mockResolvedValue({ data: 5, error: null });
    const nuevo = { tipo: 'otro', detalle: '  ', venceEl: null } as const;
    expect(await repository.registrar('1/7/x.pdf', nuevo)).toBe(5);
    expect(rpc).toHaveBeenCalledWith('documento_trabajador_registrar', {
      p_ruta: '1/7/x.pdf',
      p_tipo: 'otro',
      p_detalle: null,
      p_vence_el: null,
    });
  });

  it('muestra el motivo que escribe la base y traduce el de permisos', async () => {
    rpc.mockResolvedValue({ error: { code: 'P0001', message: 'Documento no encontrado.' } });
    await expect(repository.eliminarRegistro(1)).rejects.toThrow('Documento no encontrado.');
    rpc.mockResolvedValue({ error: { code: '42501', message: 'denied for table x' } });
    await expect(repository.eliminarRegistro(1)).rejects.toThrow('solo consulta');
  });

  it('el enlace dura un minuto', async () => {
    createSignedUrl.mockResolvedValue({ data: { signedUrl: 'https://x.test/a' }, error: null });
    expect(await repository.enlace('1/7/x.pdf')).toBe('https://x.test/a');
    expect(createSignedUrl).toHaveBeenCalledWith('1/7/x.pdf', 60);
  });
});
