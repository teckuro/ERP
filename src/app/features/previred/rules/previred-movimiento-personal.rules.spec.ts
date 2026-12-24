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
      fechaHasta: '14-11-2026',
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

  describe('Tabla N° 7 de Previred', () => {
    const ausencia = (codigoMotivoAusencia: string, cambios: Partial<NovedadMensual> = {}) =>
      licencia({ categoria: 'ausencia_descuento_tiempo', codigoMotivoAusencia, ...cambios });

    it('4 permiso sin goce y 11 otras ausencias, sin contarlos como licencia', () => {
      expect(resolverMovimientoPersonalPrevired([ausencia('PERMISO_SIN_GOCE')])).toMatchObject({
        codigoMovimientoPersonal: 4,
        fechaDesde: '10-11-2026',
        fechaHasta: '14-11-2026',
        diasLicencia: 0,
      });
      expect(
        resolverMovimientoPersonalPrevired([ausencia('AUSENCIA_INJUSTIFICADA')])
          .codigoMovimientoPersonal,
      ).toBe(11);
    });

    it('el permiso sin goce guardado como informativo también es 4', () => {
      const r = resolverMovimientoPersonalPrevired([
        licencia({ codigoMotivoAusencia: 'PERMISO_SIN_GOCE' }),
      ]);
      expect(r).toMatchObject({ codigoMovimientoPersonal: 4, diasLicencia: 0 });
    });

    it('el permiso con goce no se informa: se paga y se cotiza', () => {
      const r = resolverMovimientoPersonalPrevired([
        licencia({ codigoMotivoAusencia: 'PERMISO_LEGAL' }),
      ]);
      expect(r).toMatchObject({ codigoMovimientoPersonal: 0, diasLicencia: 0 });
    });

    it('la licencia va en la línea y el permiso queda aparte para agregarlo a mano', () => {
      const r = resolverMovimientoPersonalPrevired([
        ausencia('PERMISO_SIN_GOCE', { fechaEvento: '2026-11-02', cantidad: 2 }),
        licencia({}),
      ]);
      expect(r.codigoMovimientoPersonal).toBe(3);
      expect(r.otros).toEqual([{ codigo: 4, desde: '2026-11-02', hasta: '2026-11-03', dias: 2 }]);
    });

    it('une licencias seguidas y separa las que no lo son', () => {
      const seguidas = resolverMovimientoPersonalPrevired([
        licencia({}),
        licencia({ fechaEvento: '2026-11-15', cantidad: 3 }),
      ]);
      expect(seguidas).toMatchObject({ fechaHasta: '17-11-2026', diasLicencia: 8, otros: [] });
      const separadas = resolverMovimientoPersonalPrevired([
        licencia({}),
        licencia({ fechaEvento: '2026-11-20', cantidad: 3 }),
      ]);
      expect(separadas).toMatchObject({ fechaHasta: '14-11-2026', diasLicencia: 8 });
      expect(separadas.otros).toHaveLength(1);
    });

    it('la fecha desde no queda antes del período', () => {
      const r = resolverMovimientoPersonalPrevired([
        licencia({ periodo: '2026-11', fechaEvento: '2026-10-28' }),
      ]);
      expect(r).toMatchObject({ fechaDesde: '01-11-2026', fechaHasta: '05-11-2026' });
    });
  });
});
