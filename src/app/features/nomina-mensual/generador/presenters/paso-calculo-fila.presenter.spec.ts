import { describe, expect, it } from 'vitest';

import type { LiquidacionCalculada } from '../../models/proceso-mensual.model';
import {
  columnasCalculo,
  construirFiltrosCalculo,
  filasDePestana,
  pestanasCalculo,
  type FilaCalculoTrabajador,
  bloquesDesgloseCalculo,
  presentarFilaCalculo,
  presentarEstadoChip,
} from './paso-calculo-fila.presenter';

function liquidacionMock(parcial: Partial<LiquidacionCalculada> = {}): LiquidacionCalculada {
  return {
    periodo: '2026-05',
    idPersona: 2,
    rut: '25050001',
    nombreCompleto: 'Dependiente Activo Auditoria',
    haberesImponibles: [
      {
        codigo: 'SUELDO_BASE',
        descripcion: 'Sueldo base',
        monto: 900000,
        origen: 'contrato',
        imponible: true,
        tributable: true,
      },
      {
        codigo: 'GRATIFICACION_ART_50',
        descripcion: 'Gratificación legal art. 50',
        monto: 159157,
        origen: 'motor_gratificacion_art_50',
        imponible: true,
        tributable: true,
      },
    ],
    haberesNoImponibles: [],
    descuentosLegales: [
      {
        codigo: 'AFP',
        descripcion: 'Cotización AFP trabajador',
        monto: 121168,
        origen: 'afp_vigencia',
      },
      { codigo: 'SALUD', descripcion: 'Cotización salud Fonasa', monto: 74141, origen: 'salud' },
      {
        codigo: 'AFC',
        descripcion: 'Seguro de cesantía trabajador',
        monto: 6355,
        origen: 'afc_parametro',
      },
    ],
    descuentosVoluntarios: [],
    baseImponiblePrevisional: 1059157,
    baseTributable: 857493,
    gratificacionLegal: 159157,
    asignacionFamiliar: 0,
    cotizacionAfp: 121168,
    cotizacionSalud: 74141,
    cotizacionAfc: 6355,
    cotizacionAfcEmpleador: 0,
    cotizacionSis: 17158,
    cotizacionSanna: 31775,
    cotizacionLey16744: 9850,
    impuestoUnico: 0,
    totalHaberes: 1059157,
    totalDescuentos: 201664,
    liquidoAPago: 857493,
    issues: [],
    trazabilidad: [],
    estado: 'calculado_preliminar',
    ...parcial,
  };
}

describe('presentarFilaCalculo', () => {
  it('mapea identidad y totales desde la liquidación', () => {
    const liq = liquidacionMock();
    const fila = presentarFilaCalculo(liq, {
      afp: 'Cuprum',
      salud: 'Fonasa',
      tipoContrato: 'Indefinido',
    });

    expect(fila.trabajadorId).toBe('2');
    expect(fila.idPersona).toBe(2);
    expect(fila.rut).toBe('25050001');
    expect(fila.nombre).toBe('Dependiente Activo Auditoria');
    expect(fila.afp).toBe('Cuprum');
    expect(fila.salud).toBe('Fonasa');
    expect(fila.tipoContrato).toBe('Indefinido');
    expect(fila.sueldoBase).toBe(900000);
    expect(fila.totalHaberes).toBe(1059157);
    expect(fila.totalDescuentos).toBe(201664);
    expect(fila.liquidoAPago).toBe(857493);
  });

  it('calcula la tasa implícita de AFP/Salud/AFC sobre la base imponible previsional', () => {
    const fila = presentarFilaCalculo(liquidacionMock());
    const afp = fila.descuentosLegales.find((d) => d.codigo === 'AFP');
    const salud = fila.descuentosLegales.find((d) => d.codigo === 'SALUD');
    const afc = fila.descuentosLegales.find((d) => d.codigo === 'AFC');

    expect(afp?.tasa).toBeCloseTo(121168 / 1059157, 4);
    expect(afp?.base).toBe(1059157);
    expect(salud?.tasa).toBeCloseTo(74141 / 1059157, 4);
    expect(salud?.base).toBe(1059157);
    expect(afc?.tasa).toBeCloseTo(6355 / 1059157, 4);
    expect(afc?.base).toBe(1059157);
  });

  it('marca cada haber con su etiqueta de imponibilidad', () => {
    const fila = presentarFilaCalculo(
      liquidacionMock({
        haberesImponibles: [
          {
            codigo: 'SUELDO_BASE',
            descripcion: 'Sueldo base',
            monto: 900000,
            origen: 'contrato',
            imponible: true,
            tributable: true,
          },
        ],
        haberesNoImponibles: [
          {
            codigo: 'COLACION',
            descripcion: 'Colacion',
            monto: 20000,
            origen: 'haber_recurrente',
            imponible: false,
            tributable: false,
          },
        ],
      }),
    );
    const sueldo = fila.haberes.find((h) => h.codigo === 'SUELDO_BASE');
    const colacion = fila.haberes.find((h) => h.codigo === 'COLACION');

    expect(sueldo?.etiqueta).toBe('Imponible');
    expect(colacion?.etiqueta).toBe('No imponible');
  });

  it('propaga bases legales y cargos del empleador', () => {
    const fila = presentarFilaCalculo(liquidacionMock());
    expect(fila.bases.baseImponiblePrevisional).toBe(1059157);
    expect(fila.bases.baseTributable).toBe(857493);
    expect(fila.cargosEmpleador.sis).toBe(17158);
    expect(fila.cargosEmpleador.sanna).toBe(31775);
    expect(fila.cargosEmpleador.ley16744).toBe(9850);
  });

  it('clasifica el estado con etiqueta humana', () => {
    const ok = presentarFilaCalculo(liquidacionMock({ estado: 'calculado_preliminar' }));
    const aviso = presentarFilaCalculo(liquidacionMock({ estado: 'con_advertencias' }));
    const bloqueo = presentarFilaCalculo(liquidacionMock({ estado: 'con_bloqueos' }));

    expect(ok.estado).toEqual({ variant: 'ok', label: 'Calculado' });
    expect(aviso.estado).toEqual({ variant: 'aviso', label: 'Con observaciones' });
    expect(bloqueo.estado).toEqual({ variant: 'bloqueo', label: 'Por corregir' });
    expect(ok.tieneAdvertencias).toBe(false);
    expect(aviso.tieneAdvertencias).toBe(true);
    expect(bloqueo.tieneBloqueos).toBe(true);
  });

  it('cuenta issues del motor', () => {
    const fila = presentarFilaCalculo(
      liquidacionMock({
        issues: [
          { codigo: 'X', severidad: 'ADVERTENCIA', mensaje: 'm', origen: 'o' },
          { codigo: 'Y', severidad: 'INFO', mensaje: 'm', origen: 'o' },
        ],
      }),
    );
    expect(fila.cuentaIssues).toBe(2);
  });

  it('cuando el contrato es CASA_PARTICULAR no calcula tasa para AFC porque su monto es 0', () => {
    const fila = presentarFilaCalculo(
      liquidacionMock({
        descuentosLegales: [
          { codigo: 'AFP', descripcion: 'AFP', monto: 121168, origen: 'afp_vigencia' },
          { codigo: 'SALUD', descripcion: 'Fonasa', monto: 74141, origen: 'salud' },
        ],
        cotizacionAfc: 0,
        cotizacionAfcEmpleador: 0,
        totalDescuentos: 195309,
        liquidoAPago: 863848,
      }),
      { tipoContrato: 'Casa particular' },
    );
    const afc = fila.descuentosLegales.find((d) => d.codigo === 'AFC');
    expect(afc).toBeUndefined();
    expect(fila.tipoContrato).toBe('Casa particular');
    expect(fila.liquidoAPago).toBe(863848);
  });
});

describe('presentarEstadoChip', () => {
  it('retorna la etiqueta humana correcta', () => {
    expect(presentarEstadoChip('calculado_preliminar').label).toBe('Calculado');
    expect(presentarEstadoChip('con_advertencias').label).toBe('Con observaciones');
    expect(presentarEstadoChip('con_bloqueos').label).toBe('Por corregir');
  });
});

describe('columnasCalculo', () => {
  const ids = (mes: string | null) => columnasCalculo(mes).map((c) => c.id);

  it('«Cambio» aparece solo si hay un mes con qué comparar', () => {
    expect(ids(null)).not.toContain('cambio');
    expect(ids('2026-05')).toContain('cambio');
    // La grilla recuerda qué columnas se ven: si pudiera ocultarse, nunca aparecería.
    expect(columnasCalculo('2026-05').find((c) => c.id === 'cambio')?.hideable).toBe(false);
  });

  it('suma los montos de las filas que se están viendo', () => {
    const filas = [
      presentarFilaCalculo(liquidacionMock({ liquidoAPago: 800 })),
      presentarFilaCalculo(liquidacionMock({ idPersona: 3, liquidoAPago: 1600 })),
    ];
    expect(
      columnasCalculo(null)
        .find((c) => c.id === 'liquido')
        ?.total?.(filas),
    ).toBe('$2.400');
  });
});

describe('pestañas del cálculo', () => {
  const fila = (id: number, cambios: Partial<FilaCalculoTrabajador>) => ({
    ...presentarFilaCalculo(liquidacionMock({ idPersona: id })),
    ...cambios,
  });
  const filas = [
    fila(1, { cambioRelativo: 0.1 }),
    fila(2, { cambioRelativo: -0.11 }),
    fila(3, { tieneAdvertencias: true, cambioRelativo: null }),
  ];

  it('cuenta observaciones y cambios de más de 10 %, hacia arriba o hacia abajo', () => {
    expect(pestanasCalculo(filas, true).map((p) => [p.label, p.count])).toEqual([
      ['Todos', 3],
      ['Con observaciones', 1],
      ['Cambiaron más de 10 %', 1],
    ]);
    expect(filasDePestana(filas, 'cambios').map((f) => f.idPersona)).toEqual([2]);
  });

  it('sin mes anterior no ofrece la pestaña de cambios', () => {
    expect(pestanasCalculo(filas, false).map((p) => p.id)).toEqual(['todos', 'observaciones']);
  });
});

describe('construirFiltrosCalculo', () => {
  it('expone filtros por trabajador y por estado', () => {
    const filas = [
      presentarFilaCalculo(liquidacionMock(), { afp: 'Cuprum' }),
      presentarFilaCalculo(
        liquidacionMock({ idPersona: 5, nombreCompleto: 'Juan Modelo', rut: '12.345.678-9' }),
        { afp: 'Modelo' },
      ),
      presentarFilaCalculo(
        liquidacionMock({ idPersona: 6, estado: 'con_advertencias' }),
        { afp: 'Cuprum' },
      ),
    ];
    const filtros = construirFiltrosCalculo();
    expect(filtros.map((f) => f.id)).toEqual(['busqueda', 'estado']);

    const busqueda = filtros[0];
    expect(busqueda.predicate?.(filas[1], 'juan modelo')).toBe(true);
    expect(busqueda.predicate?.(filas[1], '999')).toBe(false);
    expect(busqueda.predicate?.(filas[1], '12.345')).toBe(true);

    const estado = filtros[1];
    expect(estado.options?.map((o) => (typeof o === 'string' ? o : o.value))).toEqual([
      'ok',
      'aviso',
      'bloqueo',
    ]);
    expect(estado.predicate?.(filas[0], '')).toBe(true);
    expect(estado.predicate?.(filas[0], 'ok')).toBe(true);
    expect(estado.predicate?.(filas[2], 'aviso')).toBe(true);
    expect(estado.predicate?.(filas[2], 'ok')).toBe(false);
  });
});

describe('bloquesDesgloseCalculo', () => {
  const fila = presentarFilaCalculo(liquidacionMock(), { afp: null, salud: null });

  it('arma los bloques en orden: haberes, descuentos, líquido, bases y aportes', () => {
    const titulos = bloquesDesgloseCalculo({ ...fila, descuentosVoluntarios: [] }).map((b) => b.titulo);

    expect(titulos).toEqual([
      'Haberes',
      'Descuentos',
      '',
      'Bases del cálculo',
      'Aportes del empleador, no afectan el líquido',
    ]);
  });

  it('cierra los haberes con su total', () => {
    const [haberes] = bloquesDesgloseCalculo(fila);

    expect(haberes.lineas.at(-1)).toMatchObject({ concepto: 'Total haberes', esTotal: true });
  });
});

describe('aportes de la reforma previsional en el desglose', () => {
  const aportes = (parcial: Partial<LiquidacionCalculada>) =>
    bloquesDesgloseCalculo(presentarFilaCalculo(liquidacionMock(parcial)))
      .at(-1)!
      .lineas.map((l) => l.concepto);

  it('solo lista los mayores que cero', () => {
    const conceptos = aportes({ cotizacionRentabilidadProtegida: 90, cotizacionExpectativaVida: 72, cotizacionCuentaIndividualEmpleador: 0 });
    expect(conceptos).toContain('Rentabilidad protegida');
    expect(conceptos).toContain('Expectativa de vida');
    expect(conceptos).not.toContain('Cuenta individual empleador');
  });
});
