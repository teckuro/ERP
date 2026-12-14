import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { SUPABASE_CLIENT } from '../services/supabase.service';
import { AuthService } from './auth.service';
import {
  ErpPermisosRemuneracionesService,
  resolverRolRemuneracionesDesdeUser,
} from './erp-permisos-remuneraciones.service';
import { MENSAJE_SIN_PERMISO_ADMIN_NOMINA } from './erp-rol-remuneraciones.models';

describe('ErpPermisosRemuneracionesService', () => {
  function configurar(user: Record<string, unknown> | null, rpc = vi.fn()) {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        ErpPermisosRemuneracionesService,
        {
          provide: AuthService,
          useValue: { currentUser: () => user },
        },
        { provide: SUPABASE_CLIENT, useValue: { rpc } },
      ],
    });
    return TestBed.inject(ErpPermisosRemuneracionesService);
  }

  it('expone permisos admin desde app_metadata', () => {
    const service = configurar({ app_metadata: { role: 'admin' } });
    expect(service.esAdministradorRemuneraciones()).toBe(true);
    expect(service.puedeEscribirNomina()).toBe(true);
    expect(() => service.exigirPermisoAdminNomina()).not.toThrow();
  });

  it('bloquea acciones admin para operador', () => {
    const service = configurar({ app_metadata: { role: 'operador_remuneraciones' } });
    expect(service.esAdministradorRemuneraciones()).toBe(false);
    expect(() => service.exigirPermisoAdminNomina()).toThrow(MENSAJE_SIN_PERMISO_ADMIN_NOMINA);
  });

  it('bloquea escritura para consulta', () => {
    const service = configurar({ app_metadata: { role: 'consulta' } });
    expect(service.esSoloConsulta()).toBe(true);
    expect(service.puedeEscribirNomina()).toBe(false);
    expect(() => service.exigirPermisoEscrituraNomina()).toThrow();
  });

  it('ignora el rol de user_metadata (SEC-07)', () => {
    const service = configurar({ user_metadata: { role: 'operador_remuneraciones' } });
    expect(service.rol()).toBe('sin_acceso');
  });

  describe('con perfil asignado (SEC-11)', () => {
    const usuario = { id: 'u1', app_metadata: { role: 'admin_sistema', id_perfil: 7 } };

    it('no concede nada hasta que la base confirma el perfil', () => {
      const service = configurar(usuario);
      expect(service.rol()).toBe('sin_acceso');
      expect(service.esSoloConsulta()).toBe(false);
    });

    it('manda el nivel del perfil, no el rol del token', async () => {
      const data = [{ rol_base: 'consulta_remuneraciones', permisos: {} }];
      const service = configurar(usuario, vi.fn().mockResolvedValue({ data, error: null }));
      await service.asegurarPermisosPerfil();
      expect(service.rol()).toBe('consulta_remuneraciones');
      expect(service.esSoloConsulta()).toBe(true);
    });

    it('un perfil que ya no está vigente deja sin acceso', async () => {
      const service = configurar(usuario, vi.fn().mockResolvedValue({ data: [], error: null }));
      await service.asegurarPermisosPerfil();
      expect(service.rol()).toBe('sin_acceso');
      expect(service.errorCarga()).toBe(false);
    });

    it('si falla la consulta, avisa, no concede nada y reintenta', async () => {
      const rpc = vi
        .fn()
        .mockResolvedValueOnce({ data: null, error: { message: 'x' } })
        .mockRejectedValueOnce(new Error('Failed to fetch'))
        .mockResolvedValue({ data: [{ rol_base: 'admin_sistema', permisos: {} }], error: null });
      const service = configurar(usuario, rpc);
      await service.asegurarPermisosPerfil();
      expect(service.errorCarga()).toBe(true);
      expect(service.rol()).toBe('sin_acceso');
      await service.asegurarPermisosPerfil();
      expect(service.errorCarga()).toBe(true);
      await service.asegurarPermisosPerfil();
      expect(service.errorCarga()).toBe(false);
      expect(service.rol()).toBe('admin_sistema');
    });
  });
});

describe('resolverRolRemuneracionesDesdeUser', () => {
  it('sin usuario devuelve sin_sesion', () => {
    expect(resolverRolRemuneracionesDesdeUser(null)).toBe('sin_sesion');
  });
});
