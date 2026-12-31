import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SUPABASE_CLIENT } from '../../../core/services/supabase.service';
import { DemoRepository } from './demo.repository';

const invoke = vi.fn();
const DATOS = { nombre: 'Ana', empresa: 'X', correo: 'a@b.cl', telefono: '', acepta: true };

describe('DemoRepository', () => {
  let repo: DemoRepository;

  beforeEach(() => {
    invoke.mockReset();
    TestBed.configureTestingModule({
      providers: [{ provide: SUPABASE_CLIENT, useValue: { functions: { invoke } } }],
    });
    repo = TestBed.inject(DemoRepository);
  });

  it('envía el formulario y entrega el enlace si viene', async () => {
    invoke.mockResolvedValueOnce({
      data: { ok: true, enlace: 'https://x/abrir-demo#t', codigo: 'ABCD2345' },
      error: null,
    });
    expect(await repo.solicitar(DATOS, '')).toEqual({
      enlace: 'https://x/abrir-demo#t',
      codigo: 'ABCD2345',
    });
    expect(invoke).toHaveBeenCalledWith('demo', {
      body: { accion: 'solicitar', ...DATOS, sitio: '', conCodigo: true },
    });

    invoke.mockResolvedValueOnce({ data: { ok: true }, error: null });
    expect(await repo.solicitar(DATOS, '')).toBeNull();
  });

  it('muestra el motivo del servidor y distingue el enlace vencido', async () => {
    const context = new Response(JSON.stringify({ error: 'El enlace venció.', codigo: 'enlace' }));
    invoke.mockResolvedValue({ data: null, error: { context } });
    await expect(repo.abrir('t')).rejects.toMatchObject({
      message: 'El enlace venció.',
      enlaceVencido: true,
    });
  });

  it('vuelve con el correo y el código, y distingue cuando hay que pedirlo', async () => {
    invoke.mockResolvedValueOnce({ data: { ok: true, pase: 'p' }, error: null });
    expect(await repo.volver('a@b.cl', 'ABCD-2345')).toBe('p');
    expect(invoke).toHaveBeenCalledWith('demo', {
      body: { accion: 'volver', correo: 'a@b.cl', codigo: 'ABCD-2345' },
    });

    const context = new Response(JSON.stringify({ error: 'Ya tiene.', codigo: 'con_codigo' }));
    invoke.mockResolvedValueOnce({ data: null, error: { context } });
    await expect(repo.solicitar(DATOS, '')).rejects.toMatchObject({
      pideCodigo: true,
      enlaceVencido: false,
    });
  });

  it('sin conexión no muestra el error técnico', async () => {
    invoke.mockResolvedValue({ data: null, error: new Error('Failed to fetch') });
    await expect(repo.abrir('t')).rejects.toMatchObject({
      message: expect.stringContaining('No pudimos conectarnos'),
      enlaceVencido: false,
    });
  });
});
