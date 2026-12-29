import {
  CalendarClock,
  FileSignature,
  FileText,
  HeartPulse,
  Landmark,
  TreePalm,
} from 'lucide-angular';
import { describe, expect, it } from 'vitest';

import type { EstadoVencimiento, Vencimiento } from '../models/vencimiento.model';
import { presentarNotificaciones } from './notificaciones.presenter';

const HOY = '2026-12-28';
const item = (estado: EstadoVencimiento, extra: Partial<Vencimiento> = {}): Vencimiento => ({
  id: estado,
  fecha: HOY,
  titulo: 'Enviar el Libro de noviembre a la DT',
  detalle: '15.º día hábil del mes siguiente',
  tipo: 'Declaración',
  listo: estado === 'listo',
  ruta: '/remuneraciones/declaraciones',
  queryParams: { pestana: 'lre' },
  estado,
  ...extra,
});

describe('presentarNotificaciones', () => {
  it('lleva vencidas, de hoy y próximas; no lo que está a tiempo ni lo listo', () => {
    const grupos = presentarNotificaciones(
      [
        item('vencido', { fecha: '2026-12-22' }),
        item('hoy'),
        item('proximo', { fecha: '2026-12-31' }),
        item('a-tiempo'),
        item('listo'),
      ],
      HOY,
    ).map(({ grupo, plazo }) => [grupo, plazo]);
    expect(grupos).toEqual([
      ['vencida', 'Hace 6 días'],
      ['hoy', 'Hoy'],
      ['proxima', 'En 3 días'],
    ]);
  });

  it('lleva a donde se resuelve', () => {
    expect(presentarNotificaciones([item('hoy')], HOY)[0]).toMatchObject({
      tipo: 'Declaración',
      ruta: '/remuneraciones/declaraciones',
      queryParams: { pestana: 'lre' },
    });
  });

  it('un recordatorio propio se abre en Vencimientos', () => {
    const [n] = presentarNotificaciones(
      [item('hoy', { tipo: 'Recordatorio', idRecordatorio: 5, ruta: '', queryParams: {} })],
      HOY,
    );
    expect(n).toMatchObject({ ruta: '/vencimientos', queryParams: { recordatorio: '5' } });
  });

  it.each([
    ['Declaración', FileText],
    ['Nómina', Landmark],
    ['Contrato', FileSignature],
    ['Vacaciones', TreePalm],
    ['Licencia', HeartPulse],
    ['Finiquito', FileSignature],
    ['Recordatorio', CalendarClock],
  ] as const)('%s lleva el mismo ícono que en el menú', (tipo, icono) => {
    expect(presentarNotificaciones([item('hoy', { tipo })], HOY)[0].icono).toBe(icono);
  });

  it('sin vencimientos no hay notificaciones', () => {
    expect(presentarNotificaciones([], HOY)).toEqual([]);
  });
});
