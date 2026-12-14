import {
  ETIQUETAS_MODULO_PERMISO,
  MODULOS_PERMISO,
} from '../core/auth/erp-permisos-modulos.rules';
import { describe, expect, it } from 'vitest';

import { SHELL_NAV_SECTIONS } from './shell-navigation.config';

describe('shell-navigation.config', () => {
  it('ordena el menú por el ciclo mensual (F1)', () => {
    expect(SHELL_NAV_SECTIONS.map((s) => s.label)).toEqual([
      'Inicio',
      'Proceso del mes',
      'Personas',
      'Configuración',
    ]);
    const proceso = SHELL_NAV_SECTIONS.find((s) => s.label === 'Proceso del mes');
    expect(proceso?.items.map((i) => i.path)).toEqual([
      '/parametros',
      '/remuneraciones/novedades-mensuales',
      '/remuneraciones/nominas',
      '/remuneraciones/liquidaciones',
      '/remuneraciones/declaraciones',
    ]);
  });

  it('oculta Reportes y deja Recurrentes como pestaña de Movimientos', () => {
    const paths = SHELL_NAV_SECTIONS.flatMap((s) => s.items.map((i) => i.path));
    expect(paths).not.toContain('/reportes');
    expect(paths).not.toContain('/remuneraciones/haberes-descuentos');
    expect(paths).not.toContain('/remuneraciones/plantillas-ciclos');
  });

  it('Administrador va en Configuración y exige su módulo', () => {
    const grupo = SHELL_NAV_SECTIONS.find((s) => s.label === 'Configuración');
    expect(grupo?.items.find((i) => i.path === '/administracion')?.modulo).toBe('administracion');
  });

  it('los permisos del perfil siguen el orden y los nombres del menú', () => {
    const items = SHELL_NAV_SECTIONS.flatMap((s) => s.items).filter((i) => i.modulo);
    const modulosMenu = [...new Set(items.map((i) => i.modulo))];
    // Reportes y el Preguntor tienen permiso, pero no están en el menú.
    const fueraDelMenu = ['reportes', 'asistente'];
    expect(MODULOS_PERMISO.filter((m) => !fueraDelMenu.includes(m))).toEqual(modulosMenu);
    for (const item of items) {
      const etiqueta = ETIQUETAS_MODULO_PERMISO[item.modulo!].toLowerCase();
      expect(etiqueta).toContain(item.label.toLowerCase());
    }
  });

  it('no duplica Trabajadores como item global', () => {
    const labels = SHELL_NAV_SECTIONS.flatMap((s) => s.items.map((i) => i.label));
    expect(labels.filter((l) => l === 'Trabajadores')).toHaveLength(0);
    expect(labels).toContain('Empleados');
  });

  it('no muestra chip de periodo en Nóminas', () => {
    const nominas = SHELL_NAV_SECTIONS
      .flatMap((seccion) => seccion.items)
      .find((item) => item.path === '/remuneraciones/nominas');

    expect(nominas?.badgeKey).toBeUndefined();
  });
});
