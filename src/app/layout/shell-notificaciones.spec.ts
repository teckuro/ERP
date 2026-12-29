import { describe, expect, it } from 'vitest';

import {
  agruparNotificaciones,
  type GrupoNotificacion,
  type ShellNotificacion,
} from './shell-notificaciones';

const notificacion = (id: string, grupo: GrupoNotificacion, fecha: string) =>
  ({ id, grupo, fecha }) as ShellNotificacion;

describe('agruparNotificaciones', () => {
  it('pone primero lo de hoy y lo próximo, y al final lo vencido', () => {
    const grupos = agruparNotificaciones([
      notificacion('a', 'vencida', '2026-12-22'),
      notificacion('b', 'hoy', '2026-12-28'),
      notificacion('c', 'proxima', '2026-12-31'),
    ]);

    expect(grupos.map(({ id }) => id)).toEqual(['hoy', 'proxima', 'vencida']);
  });

  it('en «Vencidas» muestra las cinco más recientes; las del mismo día conservan su orden', () => {
    const recibidas = [
      notificacion('mayo', 'vencida', '2026-05-29'),
      notificacion('junio', 'vencida', '2026-06-30'),
      notificacion('octubre', 'vencida', '2026-10-30'),
      notificacion('noviembre', 'vencida', '2026-11-30'),
      notificacion('previred', 'vencida', '2026-12-14'),
      notificacion('libro', 'vencida', '2026-12-22'),
      notificacion('dj', 'vencida', '2026-12-22'),
    ];

    const [vencidas] = agruparNotificaciones(recibidas);

    expect(vencidas.visibles.map(({ id }) => id)).toEqual([
      'libro',
      'dj',
      'previred',
      'noviembre',
      'octubre',
    ]);
    expect(vencidas).toMatchObject({ total: 7, ocultas: 2 });
    expect(recibidas[0].id).toBe('mayo');
  });

  it('lo próximo sigue desde lo que vence antes', () => {
    const [proximas] = agruparNotificaciones([
      notificacion('antes', 'proxima', '2026-12-30'),
      notificacion('despues', 'proxima', '2027-01-04'),
    ]);

    expect(proximas.visibles.map(({ id }) => id)).toEqual(['antes', 'despues']);
  });
});
