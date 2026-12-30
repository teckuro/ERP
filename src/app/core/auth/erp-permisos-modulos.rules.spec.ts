import { describe, expect, it } from 'vitest';

import {
  combinarPermisosPerfil,
  normalizarPermisosFinos,
  permisosDueno,
  permisosPorDefectoDesdeRol,
} from './erp-permisos-modulos.rules';

describe('permiso del asistente (ASIS-01)', () => {
  it.each(['admin_sistema', 'operador_remuneraciones', 'consulta_remuneraciones'] as const)(
    '%s puede usarlo por defecto',
    (rol) => {
      expect(permisosPorDefectoDesdeRol(rol).asistente).toEqual({ ver: true, editar: false });
    },
  );

  it('sin sesión no se puede usar', () => {
    expect(permisosPorDefectoDesdeRol('sin_sesion').asistente.ver).toBe(false);
  });

  it('el perfil puede quitarlo sin afectar a los demás módulos', () => {
    const base = permisosPorDefectoDesdeRol('admin_remuneraciones');
    const finos = normalizarPermisosFinos({ asistente: { ver: false, editar: false } });
    const efectivos = combinarPermisosPerfil(base, finos);
    expect(efectivos.asistente.ver).toBe(false);
    expect({ ...efectivos, asistente: base.asistente }).toEqual(base);
  });
});

describe('Empresas es solo del dueño del ERP (EMP-02)', () => {
  it.each([
    'admin_sistema',
    'admin_remuneraciones',
    'operador_remuneraciones',
    'consulta_remuneraciones',
  ] as const)('%s no la ve, ni con un ajuste del perfil', (rol) => {
    const base = permisosPorDefectoDesdeRol(rol);
    const efectivos = combinarPermisosPerfil(base, { empresas: { ver: true, editar: true } });
    expect(efectivos.empresas).toEqual({ ver: false, editar: false });
  });

  it('el dueño la ve y la edita, y lo demás no cambia', () => {
    const base = permisosPorDefectoDesdeRol('admin_sistema');
    expect(permisosDueno(base, true)).toEqual({ ...base, empresas: { ver: true, editar: true } });
    expect(permisosDueno(base, false)).toEqual(base);
  });
});

describe('combinarPermisosPerfil', () => {
  const operador = permisosPorDefectoDesdeRol('operador_remuneraciones');

  it('quitar «ver» quita también el «editar» del rol base', () => {
    const efectivos = combinarPermisosPerfil(operador, { empleados: { ver: false } });
    expect(efectivos.empleados).toEqual({ ver: false, editar: false });
  });

  it('un ajuste de administración no tiene efecto', () => {
    const finos = { administracion: { ver: true, editar: true } };
    expect(combinarPermisosPerfil(operador, finos).administracion.editar).toBe(false);
  });

  it('sin acceso no se ve ningún módulo', () => {
    const modulos = Object.values(permisosPorDefectoDesdeRol('sin_acceso'));
    expect(modulos.some((m) => m.ver || m.editar)).toBe(false);
  });
});
