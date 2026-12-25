import { describe, expect, it } from 'vitest';
import {
  ContratoVacaciones,
  DatosRevision,
  OtraSolicitud,
  revisarCierreColectivo,
  revisarSolicitud,
} from './revision-solicitud.rules';

const contrato = (cambios: Partial<ContratoVacaciones> = {}): ContratoVacaciones => ({
  inicioContrato: '2024-03-04',
  diasAnuales: 15,
  mesesOtrosEmpleadores: 0,
  mesesMismaEmpresa: 0,
  acreditadoEl: null,
  saldoInicial: null,
  terminoContrato: null,
  ...cambios,
});

/** Del 9 al 20 de marzo de 2026: 10 días hábiles. */
const datos = (cambios: Partial<DatosRevision> = {}): DatosRevision => ({
  solicitud: { id: 's1', desde: '2026-03-09', hasta: '2026-03-20' },
  contrato: contrato(),
  otras: [],
  ausencias: [],
  companeros: [],
  ...cambios,
});

const otra = (cambios: Partial<OtraSolicitud> = {}): OtraSolicitud => ({
  id: 's2',
  desde: '2026-06-01',
  hasta: '2026-06-05',
  estado: 'aprobada',
  dias: 5,
  ...cambios,
});

const corta = { id: 's1', desde: '2026-03-09', hasta: '2026-03-13' };

describe('revisarSolicitud', () => {
  it('acepta una solicitud sin observaciones', () => {
    const revision = revisarSolicitud(datos());
    expect(revision).toMatchObject({ dias: 10, anticipo: 0, bloqueos: [], avisos: [] });
    // Dos anualidades (30) más 5 días de la tercera, menos 10.
    expect(revision.saldoDespues).toBeCloseTo(20 + 5 / 24, 9);
  });

  it('descuenta las aprobadas y no las pendientes ni la misma solicitud', () => {
    const otras = [
      otra({ desde: '2026-01-12', hasta: '2026-01-16' }),
      otra({ id: 's3', desde: '2026-07-06', estado: 'pendiente' }),
      otra({ id: 's1', desde: '2026-03-09', hasta: '2026-03-20', dias: 10 }),
    ];
    const revision = revisarSolicitud(datos({ otras }));
    expect(revision.saldoDespues).toBeCloseTo(15 + 5 / 24, 9);
    expect(revision.bloqueos).toEqual([]);
  });

  it('bloquea fechas mal formadas o al revés', () => {
    const mala = revisarSolicitud(datos({ solicitud: { id: 's1', desde: '', hasta: '' } }));
    expect(mala.bloqueos).toEqual(['Ingrese fechas de inicio y término válidas.']);
    expect(mala).toMatchObject({ dias: 0, saldoDespues: null, anticipo: 0 });
    const alReves = { id: 's1', desde: '2026-03-10', hasta: '2026-03-09' };
    expect(revisarSolicitud(datos({ solicitud: alReves })).bloqueos).toEqual([
      'El término no puede ser anterior al inicio.',
    ]);
  });

  it('bloquea un tramo sin días hábiles', () => {
    const solicitud = { id: 's1', desde: '2026-03-07', hasta: '2026-03-08' };
    expect(revisarSolicitud(datos({ solicitud })).bloqueos).toEqual([
      'El tramo elegido no tiene días hábiles.',
    ]);
  });

  it('bloquea fuera de la vigencia del contrato', () => {
    const antes = revisarSolicitud(datos({ contrato: contrato({ inicioContrato: '2026-03-10' }) }));
    expect(antes.bloqueos).toContain('Las vacaciones empiezan antes del inicio del contrato.');
    const despues = revisarSolicitud(
      datos({ contrato: contrato({ terminoContrato: '2026-03-19' }) }),
    );
    expect(despues.bloqueos).toEqual(['Las vacaciones terminan después del término del contrato.']);
  });

  it('bloquea el cruce con solicitudes pendientes o aprobadas, no con rechazadas', () => {
    const cruce = { desde: '2026-03-20', hasta: '2026-03-24' };
    for (const estado of ['pendiente', 'aprobada'] as const) {
      expect(revisarSolicitud(datos({ otras: [otra({ ...cruce, estado })] })).bloqueos).toEqual([
        'Las fechas se cruzan con otra solicitud pendiente o aprobada.',
      ]);
    }
    for (const estado of ['rechazada', 'anulada'] as const) {
      expect(revisarSolicitud(datos({ otras: [otra({ ...cruce, estado })] })).bloqueos).toEqual([]);
    }
  });

  it('bloquea otra ausencia sin decir que es una licencia', () => {
    const ausencias = [{ desde: '2026-03-20', hasta: '2026-03-25' }];
    expect(revisarSolicitud(datos({ ausencias })).bloqueos).toEqual([
      'Tiene otra ausencia registrada en esas fechas.',
    ]);
  });

  it('permite empezar el día del inicio y terminar el día del término', () => {
    const limites = contrato({ inicioContrato: '2026-03-09', terminoContrato: '2026-03-20' });
    expect(revisarSolicitud(datos({ contrato: limites })).bloqueos).toEqual([]);
  });

  it('bloquea más de un año corrido antes de recorrer las fechas', () => {
    const solicitud = { id: 's1', desde: '2026-03-09', hasta: '2999-03-09' };
    expect(revisarSolicitud(datos({ solicitud }))).toEqual({
      dias: 0,
      saldoDespues: null,
      anticipo: 0,
      bloqueos: ['Las vacaciones no pueden superar un año.'],
      avisos: [],
    });
    const anio = { id: 's1', desde: '2026-03-09', hasta: '2027-03-09' };
    expect(revisarSolicitud(datos({ solicitud: anio })).dias).toBeGreaterThan(0);
  });

  it('avisa el anticipo y pide acuerdo por escrito', () => {
    const revision = revisarSolicitud(
      datos({ contrato: contrato({ inicioContrato: '2026-01-05' }) }),
    );
    // 2 meses y 4 días = 2,67 ganados; pide 10.
    expect(revision.anticipo).toBe(7.33);
    expect(revision.avisos).toEqual([
      'Aún no cumple un año: anticipa 7,33 días hábiles y requiere acuerdo por escrito.',
    ]);
    expect(revision.bloqueos).toEqual([]);
  });

  it('art. 67: antes del año avisa aunque alcance lo proporcional', () => {
    const revision = revisarSolicitud(
      datos({ contrato: contrato({ inicioContrato: '2025-04-07' }) }),
    );
    expect(revision.anticipo).toBe(0);
    expect(revision.avisos).toEqual(['Aún no cumple un año: es un anticipo y requiere acuerdo.']);
  });

  it('no avisa un anticipo que redondeado es cero', () => {
    const saldoInicial = { fecha: '2026-03-09', dias: 9.999 };
    const revision = revisarSolicitud(datos({ contrato: contrato({ saldoInicial }) }));
    expect(revision.anticipo).toBe(0);
    expect(revision.avisos).toEqual([]);
  });

  it('ORD. 5033/59 de 2015: bloquea un anticipo sobre dos períodos', () => {
    const revision = revisarSolicitud(
      datos({
        solicitud: { id: 's1', desde: '2026-03-09', hasta: '2026-05-15' },
        contrato: contrato({ inicioContrato: '2026-01-05' }),
      }),
    );
    expect(revision.bloqueos).toEqual(['El anticipo supera dos períodos (30 días hábiles).']);
  });

  it('bloquea una solicitud anterior a la fecha del saldo inicial', () => {
    const saldoInicial = { fecha: '2026-06-04', dias: 12 };
    const revision = revisarSolicitud(datos({ contrato: contrato({ saldoInicial }) }));
    expect(revision.bloqueos).toEqual([
      'Las vacaciones empiezan antes de la fecha del saldo inicial. Corrija las fechas o ese saldo.',
    ]);
  });

  it('no resta a la fecha pedida las aprobadas posteriores', () => {
    const diciembre = otra({ desde: '2026-12-07', hasta: '2026-12-30', dias: 16 });
    const revision = revisarSolicitud(
      datos({
        solicitud: corta,
        contrato: contrato({ inicioContrato: '2025-03-10' }),
        otras: [diciembre],
      }),
    );
    expect(revision.saldoDespues).toBeCloseTo(9.875, 9);
    expect(revision.anticipo).toBe(0);
  });

  it('no inventa un anticipo sobre el tope con aprobadas de años siguientes', () => {
    const otras = [
      otra({ id: 'a', desde: '2027-01-04', hasta: '2027-01-22', dias: 15 }),
      otra({ id: 'b', desde: '2028-01-03', hasta: '2028-01-21', dias: 15 }),
    ];
    const revision = revisarSolicitud(
      datos({ solicitud: corta, contrato: contrato({ inicioContrato: '2026-01-05' }), otras }),
    );
    expect(revision.bloqueos).toEqual([]);
  });

  it('bloquea si la solicitud deja una aprobada posterior sobre el tope', () => {
    const julio = otra({ desde: '2026-07-01', hasta: '2026-08-13', dias: 30 });
    const revision = revisarSolicitud(
      datos({ contrato: contrato({ inicioContrato: '2026-01-05' }), otras: [julio] }),
    );
    expect(revision.bloqueos).toEqual(['El anticipo supera dos períodos (30 días hábiles).']);
    expect(revision.anticipo).toBeGreaterThan(30);
    // En la fecha pedida el anticipo por sí solo no pasaba el tope.
    expect(revision.saldoDespues).toBeCloseTo(-22 / 3, 9);
  });

  it.each([
    [15, '2026-04-20', 30],
    [20, '2026-05-05', 40],
  ] as const)(
    'con %i días al año permite anticipar justo dos períodos',
    (diasAnuales, hasta, tope) => {
      const inicio = contrato({ inicioContrato: '2026-03-09', diasAnuales });
      const justo = { id: 's1', desde: '2026-03-09', hasta };
      const revision = revisarSolicitud(datos({ solicitud: justo, contrato: inicio }));
      expect(revision).toMatchObject({ dias: tope, anticipo: tope, bloqueos: [] });
    },
  );

  it('art. 70: avisa si no hay un tramo de 10 días en el año de servicio', () => {
    const aviso = 'Recuerde dar un tramo de al menos 10 días hábiles seguidos en el año.';
    expect(revisarSolicitud(datos({ solicitud: corta })).avisos).toEqual([aviso]);
    const largo = { desde: '2026-06-01', hasta: '2026-06-12', dias: 10 };
    expect(revisarSolicitud(datos({ solicitud: corta, otras: [otra(largo)] })).avisos).toEqual([]);
    // Un tramo largo del año de servicio anterior no cuenta.
    const anterior = { desde: '2025-06-02', hasta: '2025-06-13', dias: 10 };
    expect(revisarSolicitud(datos({ solicitud: corta, otras: [otra(anterior)] })).avisos).toEqual([
      aviso,
    ]);
  });

  it('art. 70: une la solicitud con las aprobadas contiguas', () => {
    // Del 16 al 20: sin días hábiles entre medio con la semana del 9 al 13.
    const siguiente = otra({ desde: '2026-03-16', hasta: '2026-03-20' });
    expect(revisarSolicitud(datos({ solicitud: corta, otras: [siguiente] })).avisos).toEqual([]);
  });

  it('art. 70: un tramo largo solo pendiente o de otro año de servicio no cuenta', () => {
    const aviso = 'Recuerde dar un tramo de al menos 10 días hábiles seguidos en el año.';
    const largo = { desde: '2026-06-01', hasta: '2026-06-12', dias: 10 };
    const otroAnio = { desde: '2027-06-07', hasta: '2027-06-18', dias: 10 };
    for (const otras of [[otra({ ...largo, estado: 'pendiente' })], [otra(otroAnio)]]) {
      expect(revisarSolicitud(datos({ solicitud: corta, otras })).avisos).toEqual([aviso]);
    }
  });

  it('avisa los compañeros que coinciden, sin repetirlos', () => {
    const companeros = [
      { nombre: 'Ana Prueba', desde: '2026-03-16', hasta: '2026-03-17' },
      { nombre: 'Ana Prueba', desde: '2026-03-19', hasta: '2026-03-19' },
      { nombre: 'Luis Ficticio', desde: '2026-04-01', hasta: '2026-04-02' },
    ];
    expect(revisarSolicitud(datos({ companeros })).avisos).toEqual([
      'También tienen vacaciones en esas fechas: Ana Prueba.',
    ]);
  });
});

describe('revisarCierreColectivo (art. 76)', () => {
  it('exige al menos 15 días hábiles', () => {
    expect(revisarCierreColectivo('2026-03-02', '2026-03-20')).toEqual({ dias: 15, bloqueos: [] });
    expect(revisarCierreColectivo('2026-03-02', '2026-03-19')).toEqual({
      dias: 14,
      bloqueos: ['El cierre colectivo debe tener al menos 15 días hábiles.'],
    });
  });

  it('rechaza fechas inválidas', () => {
    expect(revisarCierreColectivo('2026-03-20', '2026-03-02').bloqueos).toHaveLength(1);
  });
});

describe('feriados propios en la revisión', () => {
  it('descuentan días de la solicitud y del cierre colectivo', () => {
    const revision = revisarSolicitud({
      solicitud: { id: 'n', desde: '2026-03-02', hasta: '2026-03-06' },
      contrato: {
        inicioContrato: '2020-01-01',
        diasAnuales: 15,
        mesesOtrosEmpleadores: 0,
        mesesMismaEmpresa: 0,
        acreditadoEl: null,
        saldoInicial: null,
        terminoContrato: null,
      },
      otras: [],
      ausencias: [],
      companeros: [],
      feriados: ['2026-03-04'],
    });
    expect(revision.dias).toBe(4);
    expect(revisarCierreColectivo('2026-03-02', '2026-03-20', ['2026-03-04']).dias).toBe(14);
  });
});
