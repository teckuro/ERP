import { describe, expect, it } from 'vitest';

import {
  combinarPermisosPerfil,
  normalizarPermisosFinos,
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
