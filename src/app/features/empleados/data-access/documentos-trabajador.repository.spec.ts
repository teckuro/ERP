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
  const eq = vi.fn(() => ({ order }));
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
    rpc.mockResolvedValue({ error: null });
    await repository.registrar('1/7/x.pdf', { tipo: 'otro', detalle: '  ', venceEl: null });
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
