import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { loadRuntimeConfig } from '../../../config/runtime-config';
import { SUPABASE_CLIENT } from '../../../core/services/supabase.service';
import { CalculoServidorSombraService } from './calculo-servidor-sombra.service';

/** Carga app-config.json simulado con el modo de cálculo en el servidor pedido. */
async function configurar(calculoServidor: 'comparar' | 'servidor' | 'off'): Promise<void> {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({
      ok: true,
      text: async () =>
        JSON.stringify({
          supabaseUrl: 'https://test.supabase.co',
          supabaseAnonKey: 'sb_publishable_test_key_for_specs',
          calculoServidor,
        }),
    }),
  );
  await loadRuntimeConfig();
}

const respuestaOk = {
  data: {
    comparacion: {
      coincide: true,
      trabajadoresComparados: 3,
      trabajadoresConDiferencia: 0,
      diferencias: [],
      totales: {},
    },
    verificacion: { id: 1, verificadoAt: '2026-12-06T17:00:00Z', idCalculoPeriodo: 77 },
  },
  error: null,
};

function crear(invoke: ReturnType<typeof vi.fn>) {
  TestBed.configureTestingModule({
    providers: [
      CalculoServidorSombraService,
      { provide: SUPABASE_CLIENT, useValue: { functions: { invoke } } },
    ],
  });
  return TestBed.inject(CalculoServidorSombraService);
}

describe('CalculoServidorSombraService', () => {
  beforeEach(async () => {
    await configurar('comparar');
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('marca «verificando» mientras espera y publica la verificación registrada', async () => {
    let responder!: (valor: typeof respuestaOk) => void;
    const invoke = vi.fn(() => new Promise((resolve) => (responder = resolve)));
    const servicio = crear(invoke);

    const pendiente = servicio.verificar('nom-1');
    expect(servicio.estado()).toEqual({ nominaPeriodoId: 'nom-1', fase: 'verificando' });

    responder(respuestaOk);
    await expect(pendiente).resolves.toBe(true);
    expect(servicio.estado()).toBeNull();
    expect(servicio.ultimaVerificacion()).toMatchObject({ nominaPeriodoId: 'nom-1', idCalculoPeriodo: 77, coincide: true });
    expect(invoke).toHaveBeenCalledWith('calcular-nomina', { body: { nominaPeriodoId: 'nom-1', modo: 'comparar' } });
  });

  it('si la función falla, queda en «error» para ofrecer verificar de nuevo', async () => {
    const servicio = crear(vi.fn().mockResolvedValue({ data: null, error: new Error('500') }));

    await expect(servicio.verificar('nom-1')).resolves.toBe(false);
    expect(servicio.estado()).toEqual({ nominaPeriodoId: 'nom-1', fase: 'error' });
    expect(servicio.ultimaVerificacion()).toBeNull();
  });

  it('modo servidor: calcula en la función y publica la verificación', async () => {
    await configurar('servidor');
    const invoke = vi.fn().mockResolvedValue({
      data: {
        calculo: { idCalculoPeriodo: 91, idEmpresa: 1, totalTrabajadores: 4 },
        verificacion: { id: 2, verificadoAt: '2026-12-07T20:00:00Z', idCalculoPeriodo: 91 },
      },
      error: null,
    });
    const servicio = crear(invoke);

    expect(servicio.calculaEnServidor()).toBe(true);
    expect(servicio.disponible()).toBe(true);
    await expect(servicio.calcular('nom-1')).resolves.toEqual({ idCalculoPeriodo: 91, idEmpresa: 1 });
    expect(invoke).toHaveBeenCalledWith('calcular-nomina', { body: { nominaPeriodoId: 'nom-1', modo: 'calcular' } });
    expect(servicio.ultimaVerificacion()).toMatchObject({ idCalculoPeriodo: 91, coincide: true, trabajadoresComparados: 4 });
  });

  it('modo servidor: si la función rechaza, lanza el motivo que devolvió', async () => {
    await configurar('servidor');
    const respuesta = new Response(JSON.stringify({ error: 'Resuelva las incidencias críticas.' }), { status: 422 });
    const servicio = crear(vi.fn().mockResolvedValue({ data: null, error: { context: respuesta } }));

    await expect(servicio.calcular('nom-1')).rejects.toThrow('Resuelva las incidencias críticas.');
  });

  it('con la configuración apagada no llama al servidor', async () => {
    await configurar('off');
    const invoke = vi.fn();
    const servicio = crear(invoke);

    expect(servicio.disponible()).toBe(false);
    expect(servicio.calculaEnServidor()).toBe(false);
    await expect(servicio.verificar('nom-1')).resolves.toBe(false);
    expect(invoke).not.toHaveBeenCalled();
    expect(servicio.estado()).toBeNull();
  });
});
