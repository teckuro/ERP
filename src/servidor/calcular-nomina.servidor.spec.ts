import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';

import type { Database } from '../app/core/models/database.types';
import { RPC_SOLO_SERVIDOR, claimsDelJwt, clienteConRpcDeServidor } from './calcular-nomina.servidor';

function base64url(texto: string): string {
  return btoa(texto).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function clienteFalso(nombre: string) {
  return {
    nombre,
    rpc: vi.fn().mockResolvedValue({ data: nombre, error: null }),
    from: vi.fn(function (this: { nombre: string }) {
      return this.nombre;
    }),
    auth: { origen: nombre },
  };
}

describe('claimsDelJwt', () => {
  it('lee el payload base64url, también sin relleno', () => {
    const payload = { sub: 'u-1', role: 'authenticated', app_metadata: { id_empresa: 3, nota: 'ñ?>' } };
    const token = `e30.${base64url(JSON.stringify(payload))}.firma`;
    expect(claimsDelJwt(token)).toEqual(payload);
  });

  it('devuelve null si el token no es un JWT', () => {
    expect(claimsDelJwt('no-es-jwt')).toBeNull();
    expect(claimsDelJwt('a.%%%.c')).toBeNull();
  });
});

describe('clienteConRpcDeServidor', () => {
  const claims = { sub: 'u-1', role: 'authenticated' };

  function crear() {
    const usuario = clienteFalso('usuario');
    const servicio = clienteFalso('servicio');
    const cliente = clienteConRpcDeServidor(
      usuario as unknown as SupabaseClient<Database>,
      servicio as unknown as SupabaseClient<Database>,
      claims,
    );
    return { usuario, servicio, cliente };
  }

  it('desvía guardar y transicionar a la RPC _servidor con service_role y la identidad del usuario', async () => {
    const { usuario, servicio, cliente } = crear();
    expect([...RPC_SOLO_SERVIDOR]).toEqual(['guardar_nomina_calculo_snapshot', 'transicionar_nomina_periodo']);

    await cliente.rpc('guardar_nomina_calculo_snapshot', { p_periodo: '2026-07', p_id_empresa: 1 } as never);
    await cliente.rpc('transicionar_nomina_periodo', { p_nomina_id: 'n-1' } as never);

    expect(servicio.rpc).toHaveBeenNthCalledWith(
      1,
      'guardar_nomina_calculo_snapshot_servidor',
      { p_claims: claims, p_periodo: '2026-07', p_id_empresa: 1 },
      undefined,
    );
    expect(servicio.rpc).toHaveBeenNthCalledWith(
      2,
      'transicionar_nomina_periodo_servidor',
      { p_claims: claims, p_nomina_id: 'n-1' },
      undefined,
    );
    expect(usuario.rpc).not.toHaveBeenCalled();
  });

  it('el resto de las RPC, las tablas y auth siguen siendo del usuario', async () => {
    const { usuario, servicio, cliente } = crear();

    await cliente.rpc('resumen_calculo_nomina', { p_nomina_id: 'n-1' } as never);
    expect(usuario.rpc).toHaveBeenCalledWith('resumen_calculo_nomina', { p_nomina_id: 'n-1' }, undefined);
    expect(servicio.rpc).not.toHaveBeenCalled();

    expect((cliente.from as unknown as () => string)()).toBe('usuario');
    expect((cliente.auth as unknown as { origen: string }).origen).toBe('usuario');
  });
});
