import { describe, expect, it } from 'vitest';

import type { EventoAuditoriaNomina } from '../../models/nomina-periodo.models';
import { mapearHistorialAdministrativo } from '../../containers/administrador-nominas-container/utils/admin-nominas-auditoria.presenter';
import type { EventoTrazabilidadNomina } from '../models/nomina-trazabilidad.models';
import { registroPorPaso } from './nomina-registro-pasos.presenter';

const evento = (id: string, accion: EventoAuditoriaNomina['accion']): EventoAuditoriaNomina =>
  ({
    id,
    nominaPeriodoId: 'n1',
    accion,
    usuarioId: 'u1',
    usuarioNombre: 'Rosa Prueba',
    createdAt: '2026-12-10T15:00:00Z',
  }) as unknown as EventoAuditoriaNomina;
const local = (o: Partial<EventoTrazabilidadNomina> = {}): EventoTrazabilidadNomina => ({
  idEvento: 'l1',
  periodo: '2026-12',
  paso: 'parameters',
  tipoEvento: 'PARAMETROS_CONGELADOS',
  usuarioId: null,
  usuarioNombre: '—',
  fechaEvento: '2026-12-09T15:00:00Z',
  descripcion: 'Parámetros guardados.',
  integridad: { estadoIntegridad: 'registrado' },
  origen: 'servidor',
  ...o,
});

describe('registroPorPaso', () => {
  it('reparte la auditoría en los cinco pasos', () => {
    const auditoria = [evento('a', 'dotacion_confirmada'), evento('b', 'aprobada')];
    const grupos = registroPorPaso(auditoria, mapearHistorialAdministrativo(auditoria), []);
    expect(grupos.map((g) => [g.paso, g.registros.length])).toEqual([
      ['parameters', 0],
      ['dotacion', 1],
      ['movements', 0],
      ['calculation', 0],
      ['closure', 1],
    ]);
  });

  it('un paso con auditoría no repite lo que anotó el generador', () => {
    const auditoria = [evento('a', 'dotacion_confirmada')];
    const grupos = registroPorPaso(auditoria, mapearHistorialAdministrativo(auditoria), [
      local({ paso: 'dotacion', descripcion: 'Dotación confirmada.' }),
      local(),
    ]);
    expect(grupos[1].registros.map((r) => r.id)).toEqual(['a']);
    expect(grupos[0].registros).toHaveLength(1);
  });

  it('dice cuando no se sabe quién fue y cuando el registro quedó sin efecto', () => {
    const [parametros] = registroPorPaso(
      [],
      [],
      [local({ integridad: { estadoIntegridad: 'invalidado' } })],
    );
    expect(parametros.registros[0]).toMatchObject({
      texto: 'Parámetros guardados',
      motivo: 'Quedó sin efecto por un cambio posterior',
    });
    expect(parametros.registros[0].detalle).toContain('Usuario no informado');
  });
});
