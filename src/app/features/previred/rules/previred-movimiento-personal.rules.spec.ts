import type { NovedadMensual } from '../../nomina-mensual/novedades/models/novedad-mensual.model';
import { resolverMovimientoPersonalPrevired } from './previred-movimiento-personal.rules';

const licencia = (cambios: Partial<NovedadMensual>): NovedadMensual =>
  ({
    categoria: 'licencia_permiso',
    estado: 'aprobada',
    cantidad: 5,
    fechaEvento: '2026-11-10',
    observacion: null,
    codigoMotivoAusencia: 'LICENCIA_MEDICA',
    ...cambios,
  }) as NovedadMensual;

describe('resolverMovimientoPersonalPrevired', () => {
  it('sin licencias informa código 0', () => {
    expect(resolverMovimientoPersonalPrevired([]).codigoMovimientoPersonal).toBe(0);
  });

  it('usa 6 con el motivo de accidente del trabajo o enfermedad profesional, sin mirar el texto', () => {
    const r = resolverMovimientoPersonalPrevired([
      licencia({ codigoMotivoAusencia: 'LICENCIA_ACCIDENTE' }),
    ]);
    expect(r).toMatchObject({
      codigoMovimientoPersonal: 6,
      fechaDesde: '10-11-2026',
      diasLicencia: 5,
    });
  });

  it('un accidente común es código 3 aunque la observación diga «accidente»', () => {
    const r = resolverMovimientoPersonalPrevired([
      licencia({ observacion: 'Accidente doméstico' }),
    ]);
    expect(r.codigoMovimientoPersonal).toBe(3);
  });

  it('en novedades antiguas sin motivo sigue usando la observación', () => {
    const sinMotivo = { codigoMotivoAusencia: null };
    expect(
      resolverMovimientoPersonalPrevired([
        licencia({ ...sinMotivo, observacion: 'Accidente laboral' }),
      ]).codigoMovimientoPersonal,
    ).toBe(6);
    expect(resolverMovimientoPersonalPrevired([licencia(sinMotivo)]).codigoMovimientoPersonal).toBe(
      3,
    );
  });

  it('no cuenta novedades en borrador', () => {
    expect(
      resolverMovimientoPersonalPrevired([licencia({ estado: 'borrador' })])
        .codigoMovimientoPersonal,
    ).toBe(0);
  });
});
