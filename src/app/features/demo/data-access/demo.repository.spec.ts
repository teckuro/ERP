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
      data: { ok: true, enlace: 'https://x/abrir-demo#t' },
      error: null,
    });
    expect(await repo.solicitar(DATOS, '')).toBe('https://x/abrir-demo#t');
    expect(invoke).toHaveBeenCalledWith('demo', {
      body: { accion: 'solicitar', ...DATOS, sitio: '' },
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

  it('sin conexión no muestra el error técnico', async () => {
    invoke.mockResolvedValue({ data: null, error: new Error('Failed to fetch') });
    await expect(repo.abrir('t')).rejects.toMatchObject({
      message: expect.stringContaining('No pudimos conectarnos'),
      enlaceVencido: false,
    });
  });
});
