import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { loadRuntimeConfig } from '../../config/runtime-config';
import {
  AsistentePreguntorError,
  AsistentePreguntorService,
} from './asistente-preguntor.service';
import { SUPABASE_CLIENT } from './supabase.service';

describe('AsistentePreguntorService', () => {
  let service: AsistentePreguntorService;
  let invoke: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        // loadRuntimeConfig lee el cuerpo con text() y lo parsea con JSON.parse.
        text: async () =>
          JSON.stringify({
            supabaseUrl: 'https://test.supabase.co',
            supabaseAnonKey: 'sb_publishable_clave-de-prueba',
            asistentePreguntorFunction: 'super-service',
          }),
      }),
    );
    await loadRuntimeConfig();

    invoke = vi.fn().mockResolvedValue({
      data: { respuesta: 'Respuesta de prueba' },
      error: null,
    });

    TestBed.configureTestingModule({
      providers: [
        AsistentePreguntorService,
        {
          provide: SUPABASE_CLIENT,
          useValue: {
            auth: {
              getSession: async () => ({
                data: { session: { access_token: 'token-test' } },
              }),
            },
            functions: { invoke },
          },
        },
      ],
    });

    service = TestBed.inject(AsistentePreguntorService);
  });

  it('invoca la edge function con el body correcto', async () => {
    const texto = await service.consultar('¿Qué revisar?');
    expect(texto).toBe('Respuesta de prueba');
    expect(invoke).toHaveBeenCalledWith('super-service', {
      body: { pregunta: '¿Qué revisar?' },
    });
  });

  it('rechaza pregunta vacía', async () => {
    await expect(service.consultar('   ')).rejects.toBeInstanceOf(
      AsistentePreguntorError,
    );
    expect(invoke).not.toHaveBeenCalled();
  });

  const falla = (status: number, body: unknown) =>
    invoke.mockResolvedValue({
      data: null,
      error: { message: 'x', context: new Response(JSON.stringify(body), { status }) },
    });

  it('muestra el motivo de un rechazo escrito para la persona', async () => {
    falla(429, { error: 'Demasiadas consultas al asistente.' });
    await expect(service.consultar('Una')).rejects.toThrow('Demasiadas consultas al asistente.');
  });

  it.each([404, 500, 502, 503])('no muestra detalles técnicos con HTTP %i', async (status) => {
    falla(status, { error: 'Falta NVIDIA_API_KEY en super-service' });
    await expect(service.consultar('Una')).rejects.toThrow(/^El asistente no está disponible\./);
  });

  it('sin red usa el mismo mensaje', async () => {
    invoke.mockResolvedValue({
      data: null,
      error: { message: 'Failed to send a request to the Edge Function', context: new Error('red') },
    });
    await expect(service.consultar('Una')).rejects.toThrow(/^El asistente no está disponible\./);
  });
});
