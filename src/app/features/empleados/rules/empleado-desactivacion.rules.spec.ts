import {
  bloqueosDesactivacion,
  detalleBloqueo,
  mensajeBloqueoDesactivacion,
  mensajeBloqueoMasivo,
  periodosQueBloqueanDesactivacion,
} from './empleado-desactivacion.rules';

describe('periodosQueBloqueanDesactivacion', () => {
  it('sin nóminas no bloquea', () => {
    expect(periodosQueBloqueanDesactivacion([])).toEqual([]);
  });

  it('una nómina cerrada no bloquea', () => {
    expect(periodosQueBloqueanDesactivacion([{ periodo: '2026-04', estado: 'cerrada' }])).toEqual(
      [],
    );
  });

  it('las nóminas en curso bloquean', () => {
    expect(
      periodosQueBloqueanDesactivacion([
        { periodo: '2026-06', estado: 'calculada' },
        { periodo: '2026-07', estado: 'dotacion_generada' },
        { periodo: '2026-08', estado: 'borrador' },
      ]),
    ).toEqual(['2026-06', '2026-07', '2026-08']);
  });

  it('una nómina liquidada bloquea: ya se pagó, pero faltan LRE y Previred del mes', () => {
    expect(periodosQueBloqueanDesactivacion([{ periodo: '2026-05', estado: 'liquidada' }])).toEqual(
      ['2026-05'],
    );
  });

  it('una nómina anulada no bloquea: no produce pago ni declaraciones', () => {
    expect(periodosQueBloqueanDesactivacion([{ periodo: '2026-02', estado: 'anulada' }])).toEqual(
      [],
    );
  });

  it('una nómina reabierta vuelve a bloquear', () => {
    expect(periodosQueBloqueanDesactivacion([{ periodo: '2026-03', estado: 'reabierta' }])).toEqual(
      ['2026-03'],
    );
  });

  it('no repite el período (un segmento por fila) y lo ordena', () => {
    expect(
      periodosQueBloqueanDesactivacion([
        { periodo: '2026-07', estado: 'calculada' },
        { periodo: '2026-06', estado: 'calculada' },
        { periodo: '2026-07', estado: 'calculada' },
      ]),
    ).toEqual(['2026-06', '2026-07']);
  });
});

describe('bloqueosDesactivacion', () => {
  const ana = { id: 1, nombre: 'Ana Rojas' };
  const luis = { id: 2, nombre: 'Luis Soto' };

  it('deja solo a quienes tienen nóminas que bloquean, con sus períodos', () => {
    const nominas = new Map([
      [1, [{ periodo: '2026-05', estado: 'cerrada' }]],
      [2, [{ periodo: '2026-06', estado: 'calculada' }]],
    ]);
    expect(bloqueosDesactivacion([ana, luis], nominas)).toEqual([
      { id: 2, nombre: 'Luis Soto', periodos: ['2026-06'] },
    ]);
  });

  it('quien no aparece en ninguna nómina no se bloquea', () => {
    expect(bloqueosDesactivacion([ana], new Map())).toEqual([]);
  });
});

describe('mensajes de la acción masiva', () => {
  it('singular y plural', () => {
    expect(mensajeBloqueoMasivo(1)).toBe(
      'No se desactivó 1 empleado porque está en nóminas sin cerrar. Retírelo de la dotación o cierre esas nóminas.',
    );
    expect(mensajeBloqueoMasivo(3)).toBe(
      'No se desactivaron 3 empleados porque están en nóminas sin cerrar. Retírelos de la dotación o cierre esas nóminas.',
    );
  });

  it('el detalle nombra a la persona y sus períodos', () => {
    expect(detalleBloqueo({ id: 2, nombre: 'Luis Soto', periodos: ['2026-05', '2026-06'] })).toBe(
      'Luis Soto: Mayo 2026 y Junio 2026',
    );
  });
});

describe('mensajeBloqueoDesactivacion', () => {
  it('una nómina, en singular', () => {
    expect(mensajeBloqueoDesactivacion('Tomás Leiva', ['2026-06'])).toBe(
      'Tomás Leiva está incluido en la nómina de Junio 2026. Retírelo de la dotación o cierre esa nómina.',
    );
  });

  it('varias nóminas, unidas con «y»', () => {
    expect(mensajeBloqueoDesactivacion('Tomás Leiva', ['2026-05', '2026-06', '2026-07'])).toBe(
      'Tomás Leiva está incluido en las nóminas de Mayo 2026, Junio 2026 y Julio 2026. Retírelo de la dotación o cierre esas nóminas.',
    );
  });
});
