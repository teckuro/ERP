import type { NovedadMensual } from '../../nomina-mensual/novedades/models/novedad-mensual.model';
import type { ParametroGeneral } from '../../parametros-generales/models/parametro-general.model';
import {
  calcularRimaPrevired,
  faltaFechaMovimiento,
  parametrosLicenciaPrevired,
  resolverMovimientoPersonalPrevired,
  type ContratoMovimientoPrevired,
} from './previred-movimiento-personal.rules';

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

  // Formato v101, Tabla N° 7: códigos 7, 8, 2 y 12, y las fechas de los campos 16 y 17.
  describe('paso a indefinido y pago posterior al finiquito', () => {
    const informar = (cambios: Partial<ContratoMovimientoPrevired>) => {
      const r = resolverMovimientoPersonalPrevired([], {
        periodo: '2026-11',
        tipoContrato: 'INDEFINIDO',
        fechaIngreso: '2026-06-01',
        fechaRetiro: null,
        ...cambios,
      });
      return [
        [r.codigoMovimientoPersonal, r.fechaDesde, r.fechaHasta],
        ...r.otros.map((m) => [m.codigo, m.desde, m.hasta]),
      ];
    };

    it('informa 8 solo en el mes del cambio', () => {
      expect(informar({ indefinidoDesde: '2026-11-15' })).toEqual([[8, '15-11-2026', '']]);
      expect(informar({ indefinidoDesde: '2026-10-15' })).toEqual([[0, '', '']]);
      expect(informar({ indefinidoDesde: '2026-12-01' })).toEqual([[0, '', '']]);
    });

    it('en el mes del ingreso fue a plazo fijo, aunque hoy sea indefinido', () => {
      const ingreso = { fechaIngreso: '2026-11-03' };
      expect(informar({ ...ingreso, indefinidoDesde: '2027-02-01' })).toEqual([
        [7, '03-11-2026', ''],
      ]);
      expect(informar({ ...ingreso, indefinidoDesde: '2026-11-20' })).toEqual([
        [7, '03-11-2026', ''],
        [8, '2026-11-20', ''],
      ]);
    });

    it('con la fecha de ingreso siempre fue indefinido: contratación 1, sin cambio', () => {
      const fecha = '2026-11-03';
      expect(informar({ fechaIngreso: fecha, indefinidoDesde: fecha })).toEqual([
        [1, '03-11-2026', ''],
      ]);
    });

    it('lo pagado en un mes posterior al retiro es 12, sin fechas', () => {
      expect(informar({ fechaRetiro: '2026-10-31' })).toEqual([[12, '', '']]);
      expect(faltaFechaMovimiento({ codigo: 12, desde: '', hasta: '' })).toBe(false);
    });

    it('en el mes del retiro la nómina informa 2 y su rectificación 12', () => {
      const fechaRetiro = '2026-11-20';
      expect(informar({ fechaRetiro })).toEqual([[2, '', '20-11-2026']]);
      expect(informar({ fechaRetiro, esRectificacion: true })).toEqual([[12, '', '']]);
      expect(informar({ esRectificacion: true })).toEqual([[0, '', '']]);
    });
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

    it('la licencia va en la línea y el permiso queda aparte para su propia línea', () => {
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

describe('ingresos y retiros del mes (M12)', () => {
  const contrato = (cambios: Partial<ContratoMovimientoPrevired> = {}) => ({
    periodo: '2026-11',
    tipoContrato: 'INDEFINIDO',
    fechaIngreso: '2024-03-01',
    fechaRetiro: null,
    ...cambios,
  });
  const resolver = (
    cambios: Partial<ContratoMovimientoPrevired>,
    novedades: NovedadMensual[] = [],
  ) => resolverMovimientoPersonalPrevired(novedades, contrato(cambios));

  it.each([
    ['INDEFINIDO', 1],
    ['CASA_PARTICULAR', 1],
    ['PLAZO_FIJO', 7],
    ['OBRA_SERVICIO', 7],
  ])('ingreso con contrato %s es código %i, solo con fecha desde', (tipoContrato, codigo) => {
    expect(resolver({ tipoContrato, fechaIngreso: '2026-11-10' })).toMatchObject({
      codigoMovimientoPersonal: codigo,
      fechaDesde: '10-11-2026',
      fechaHasta: '',
      otros: [],
    });
  });

  it('retiro es código 2, solo con fecha hasta', () => {
    expect(resolver({ fechaRetiro: '2026-11-20' })).toMatchObject({
      codigoMovimientoPersonal: 2,
      fechaDesde: '',
      fechaHasta: '20-11-2026',
      diasLicencia: 0,
    });
  });

  it('un ingreso o un retiro de otro mes no se informa', () => {
    const r = resolver({ fechaIngreso: '2026-10-31', fechaRetiro: '2026-12-01' });
    expect(r.codigoMovimientoPersonal).toBe(0);
  });

  it('la licencia queda en la línea principal y el ingreso y el retiro, después', () => {
    const r = resolver({ fechaIngreso: '2026-11-02', fechaRetiro: '2026-11-25' }, [licencia({})]);
    expect(r.codigoMovimientoPersonal).toBe(3);
    expect(r.otros.map((m) => m.codigo)).toEqual([1, 2]);
  });

  it('cada código exige su propia fecha', () => {
    expect(faltaFechaMovimiento({ codigo: 2, desde: '', hasta: '2026-11-20' })).toBe(false);
    expect(faltaFechaMovimiento({ codigo: 2, desde: '2026-11-20', hasta: '' })).toBe(true);
    expect(faltaFechaMovimiento({ codigo: 3, desde: '', hasta: '' })).toBe(true);
  });
});

describe('parametrosLicenciaPrevired', () => {
  const oficial = (datos: Partial<ParametroGeneral>) =>
    ({ sis: 1.78, topeAfp: 3_500_000, ...datos }) as ParametroGeneral;

  it('usa el tope y la tasa SIS oficiales, en porcentaje o en fracción', () => {
    expect(parametrosLicenciaPrevired(oficial({}), 'liquidacion_legal').topeImponible).toBe(
      3_500_000,
    );
    for (const sis of [1.78, 0.0178]) {
      const { tasaSis } = parametrosLicenciaPrevired(oficial({ sis }), 'liquidacion_legal');
      expect(tasaSis).toBeCloseTo(0.0178, 6);
    }
    expect(parametrosLicenciaPrevired(null, 'liquidacion_legal')).toEqual({
      topeImponible: null,
      topeCesantia: null,
      tasaSis: null,
      tasaSaludCcaf: null,
    });
  });

  it('entrega el tope de cesantía y la parte de la caja', () => {
    const datos = oficial({ topeCesantia: 5_500_000, saludCcaf: 4.2 });
    const { topeCesantia, tasaSaludCcaf } = parametrosLicenciaPrevired(datos, 'liquidacion_legal');
    expect(topeCesantia).toBe(5_500_000);
    expect(tasaSaludCcaf).toBeCloseTo(0.042, 6);
  });

  it.each(['rectificacion', 'anticipo'] as const)(
    'en una nómina de %s no contrasta el SIS, porque no trae el mes completo',
    (naturaleza) => {
      expect(parametrosLicenciaPrevired(oficial({}), naturaleza)).toMatchObject({
        topeImponible: 3_500_000,
        tasaSis: null,
      });
    },
  );
});

describe('calcularRimaPrevired', () => {
  const rima = (cambios: Partial<Parameters<typeof calcularRimaPrevired>[0]> = {}) =>
    calcularRimaPrevired({
      movimientoPersonal: 3,
      diasLicencia: 12,
      rentaImponibleMesAnterior: 1_000_000,
      baseImponible: 600_000,
      topeImponible: 3_000_000,
      ...cambios,
    });

  it('es la renta del mes anterior dividida por 30 por los días de licencia', () => {
    expect(rima()).toBe(400_000);
    expect(rima({ movimientoPersonal: 11 })).toBe(0);
    expect(rima({ rentaImponibleMesAnterior: null })).toBe(0);
  });

  it('usa los mismos límites que la nómina: 30 días y, con la renta del mes, el tope AFP', () => {
    expect(rima({ diasLicencia: 31, baseImponible: 0 })).toBe(1_000_000);
    expect(rima({ topeImponible: 900_000 })).toBe(300_000);
    expect(rima({ topeImponible: null })).toBe(400_000);
    // La renta de un mes parcial llevada a 30 días puede pasar el tope.
    expect(rima({ rentaImponibleMesAnterior: 6_000_000, baseImponible: 0 })).toBe(1_200_000);
  });
});
