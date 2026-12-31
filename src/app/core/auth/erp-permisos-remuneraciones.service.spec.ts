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

  it('Empresas solo se abre con la marca de dueño que pone el servidor (EMP-02)', () => {
    const empresas = (usuario: Record<string, unknown>) =>
      configurar(usuario).permisosModulos().empresas.ver;
    const role = 'admin_sistema';
    expect(empresas({ app_metadata: { role, dueno_erp: true } })).toBe(true);
  });

  it.each([
    { app_metadata: { role: 'admin_sistema' } },
    { app_metadata: { role: 'admin_sistema', dueno_erp: 'true' } },
    { app_metadata: { role: 'admin_sistema' }, user_metadata: { dueno_erp: true } },
    { app_metadata: { dueno_erp: true } },
  ])('sin esa marca o sin acceso, Empresas queda cerrada: %j', (usuario) => {
    expect(configurar(usuario).permisosModulos().empresas).toEqual({ ver: false, editar: false });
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
      const perfil = vi
        .fn()
        .mockResolvedValueOnce({ data: null, error: { message: 'x' } })
        .mockRejectedValueOnce(new Error('Failed to fetch'))
        .mockResolvedValue({ data: [{ rol_base: 'admin_sistema', permisos: {} }], error: null });
      const rpc = vi.fn((nombre: string) =>
        nombre === 'plan_actual' ? Promise.resolve({ data: null, error: null }) : perfil(),
      );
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

describe('plan de la empresa (PLAN-01)', () => {
  async function modulos(plan: unknown) {
    TestBed.resetTestingModule();
    const rpc = vi.fn((nombre: string) =>
      nombre === 'plan_actual' ? plan : Promise.resolve({ data: [], error: null }),
    );
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AuthService,
          useValue: { currentUser: () => ({ id: 'u', app_metadata: { role: 'admin_sistema' } }) },
        },
        { provide: SUPABASE_CLIENT, useValue: { rpc } },
      ],
    });
    const service = TestBed.inject(ErpPermisosRemuneracionesService);
    await service.asegurarPermisosPerfil();
    expect(service.errorCarga()).toBe(false);
    const { reportes, asistente, nominas } = service.permisosModulos();
    return [reportes.ver, asistente.ver, nominas.editar];
  }

  it.each([
    ['esencial', [false, false, true]],
    ['completo', [true, false, true]],
    ['avanzado', [true, true, true]],
    [null, [true, true, true]],
    ['desconocido', [true, true, true]],
  ])('%s', async (data, esperado) => {
    expect(await modulos(Promise.resolve({ data, error: null }))).toEqual(esperado);
  });

  it('si no se puede leer no bloquea el sistema: la base lo exige igual', async () => {
    expect(await modulos(Promise.resolve({ data: null, error: { message: 'x' } }))).toEqual([
      true,
      true,
      true,
    ]);
    expect(await modulos(Promise.reject(new Error('Failed to fetch')))).toEqual([true, true, true]);
  });
});

describe('resolverRolRemuneracionesDesdeUser', () => {
  it('sin usuario devuelve sin_sesion', () => {
    expect(resolverRolRemuneracionesDesdeUser(null)).toBe('sin_sesion');
  });
});
