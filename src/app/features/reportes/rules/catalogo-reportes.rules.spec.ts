import { describe, expect, it } from 'vitest';

import {
  MODULOS_PERMISO,
  type ModuloPermiso,
  type PermisosPorModulo,
} from '../../../core/auth/erp-permisos-modulos.rules';
import { reportesVisibles } from './catalogo-reportes.rules';

const permisos = (...ver: ModuloPermiso[]): PermisosPorModulo =>
  Object.fromEntries(
    MODULOS_PERMISO.map((m) => [m, { ver: ver.includes(m), editar: false }]),
  ) as PermisosPorModulo;

const ids = (p: PermisosPorModulo) => reportesVisibles(p).map((r) => r.id);

describe('reportesVisibles', () => {
  it('sin permisos no hay reportes', () => {
    expect(ids(permisos('reportes'))).toEqual([]);
  });

  it('cada reporte pide ver los módulos de sus datos', () => {
    expect(ids(permisos('liquidaciones'))).toEqual(['remuneraciones', 'cambios']);
    expect(ids(permisos('empleados', 'liquidaciones'))).toContain('costo-departamento');
    expect(ids(permisos('empleados'))).toEqual(['ausencias']);
    expect(ids(permisos('empleados', 'liquidaciones'))).toContain('vacaciones');
    expect(ids(permisos('licencias'))).toEqual(['ausencias']);
  });

  it('sin ver licencias no las menciona', () => {
    expect(reportesVisibles(permisos('empleados'))[0].descripcion).toBe('Vacaciones registradas');
  });
});
