import { describe, expect, it } from 'vitest';

import { combinarPermisosPerfil, permisosPorDefectoDesdeRol } from './erp-permisos-modulos.rules';
import {
  esRolAdministradorRemuneraciones,
  esRolConsultaRemuneraciones,
  etiquetaRolRemuneraciones,
  resolverPermisosNominaMensual,
  resolverRolRemuneracionesDesdeClaims,
} from './erp-permisos-remuneraciones.rules';

describe('erp-permisos-remuneraciones.rules', () => {
  it('eleva admin solo desde app_metadata', () => {
    expect(
      resolverRolRemuneracionesDesdeClaims({
        autenticado: true,
        appMetadataRole: 'ADMIN_REMUNERACIONES',
      }),
    ).toBe('admin_remuneraciones');

    expect(resolverRolRemuneracionesDesdeClaims({ appMetadataRole: 'administrador' })).toBe(
      'admin_sistema',
    );
  });

  it.each([undefined, '', 'gerente'])('un rol vacío o desconocido (%s) queda sin acceso', (rol) => {
    expect(resolverRolRemuneracionesDesdeClaims({ appMetadataRole: rol })).toBe('sin_acceso');
  });

  it('los ajustes del perfil mandan sobre las acciones de nómina', () => {
    const base = permisosPorDefectoDesdeRol('admin_remuneraciones');
    const sinNominas = resolverPermisosNominaMensual(
      'admin_remuneraciones',
      combinarPermisosPerfil(base, { nominas: { ver: true, editar: false } }),
    );
    expect(sinNominas.puedeVerNomina).toBe(true);
    expect(sinNominas.puedeAprobarNomina).toBe(false);
    expect(sinNominas.puedeCerrarNomina).toBe(false);

    const sinLiquidaciones = resolverPermisosNominaMensual(
      'admin_remuneraciones',
      combinarPermisosPerfil(base, { liquidaciones: { editar: false } }),
    );
    expect(sinLiquidaciones.puedeCerrarNomina).toBe(true);
    expect(sinLiquidaciones.puedeGenerarLiquidaciones).toBe(false);

    // Cerrar sigue siendo de administración, aunque el perfil permita editar.
    const consultaAmpliada = resolverPermisosNominaMensual(
      'consulta_remuneraciones',
      combinarPermisosPerfil(permisosPorDefectoDesdeRol('consulta_remuneraciones'), {
        nominas: { ver: true, editar: true },
      }),
    );
    expect(consultaAmpliada.puedeAprobarNomina).toBe(true);
    expect(consultaAmpliada.puedeCerrarNomina).toBe(false);
  });

  it('matriz §8.1: operador crea/edita; admin acciones criticas', () => {
    const operador = resolverPermisosNominaMensual('operador_remuneraciones');
    expect(operador.puedeCrearNomina).toBe(true);
    expect(operador.puedeEditarNomina).toBe(true);
    expect(operador.puedeEliminarNomina).toBe(false);
    expect(operador.puedeCerrarNomina).toBe(false);
    expect(operador.puedeRecargarParametrosBase).toBe(false);

    const admin = resolverPermisosNominaMensual('admin_remuneraciones');
    expect(admin.puedeEliminarNomina).toBe(true);
    expect(admin.puedeCerrarNomina).toBe(true);
    expect(admin.puedeRecargarParametrosBase).toBe(true);

    const consulta = resolverPermisosNominaMensual('consulta_remuneraciones');
    expect(consulta.puedeVerNomina).toBe(true);
    expect(consulta.puedeCrearNomina).toBe(false);
    expect(consulta.puedeEditarNomina).toBe(false);
  });

  it('normaliza aliases de rol', () => {
    expect(esRolAdministradorRemuneraciones('admin-sistema')).toBe(true);
    expect(esRolConsultaRemuneraciones('solo-lectura')).toBe(true);
  });

  it('etiquetaRolRemuneraciones traduce roles a copy RRHH', () => {
    expect(etiquetaRolRemuneraciones('admin_remuneraciones')).toBe('Admin remuneraciones');
    expect(etiquetaRolRemuneraciones('consulta_remuneraciones')).toBe('Consulta');
    expect(etiquetaRolRemuneraciones('sin_sesion')).toBe('RRHH');
  });
});
