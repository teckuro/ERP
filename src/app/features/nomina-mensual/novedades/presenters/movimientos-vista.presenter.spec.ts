import { describe, expect, it } from 'vitest';

import {
  asignacionFicticia,
  CONCEPTO_DESCUENTO,
  conceptoFicticio,
  empleadoFicticio,
  filaAsignacion,
  novedadFicticia,
} from '../testing/movimientos.fixtures';
import {
  cantidadEnTexto,
  duracionAsignacion,
  montoAsignacion,
  movimientosDeVista,
  presentarMovimientos,
  presentarPersonas,
  presentarTrabajadores,
  totalConSigno,
  valorPactado,
  type FuentesMovimientos,
} from './movimientos-vista.presenter';

const fuentes = (datos: Partial<FuentesMovimientos> = {}): FuentesMovimientos => ({
  periodo: '2026-12',
  empleados: [empleadoFicticio()],
  conceptos: [conceptoFicticio(), CONCEPTO_DESCUENTO],
  novedades: [],
  asignaciones: [],
  valores: { uf: 40_000, utm: 70_000 },
  ...datos,
});

describe('presentarMovimientos', () => {
  it('horas extra sin monto dice que se calcula después', () => {
    const novedades = [novedadFicticia({ cantidad: 6, unidad: 'horas', monto: null })];
    const conceptos = [conceptoFicticio({ codigo: 'HORAS_EXTRAS' })];
    const [movimiento] = presentarMovimientos(fuentes({ novedades, conceptos }));

    expect(movimiento).toMatchObject({
      detalle: '6 horas',
      monto: null,
      montoTexto: 'Al calcular',
    });
    const [otroConcepto] = presentarMovimientos(fuentes({ novedades }));
    expect(otroConcepto.montoTexto).not.toBe('Al calcular');
  });

  it('une lo del mes, lo que se repite y las ausencias con su signo', () => {
    const movimientos = presentarMovimientos(
      fuentes({
        novedades: [
          novedadFicticia({ cantidad: 6, unidad: 'horas' }),
          novedadFicticia({
            idNovedad: 101,
            idConcepto: null,
            categoria: 'ausencia_descuento_tiempo',
            tipoMovimiento: 'descuento',
            codigoMotivoAusencia: 'AUSENCIA_INJUSTIFICADA',
            cantidad: 3,
            unidad: 'dias',
            monto: null,
            fechaEvento: '2026-12-10',
          }),
        ],
        asignaciones: [filaAsignacion()],
      }),
    );

    expect(movimientos.map((m) => [m.clave, m.tipo, m.nombre, m.detalle, m.montoTexto])).toEqual([
      ['mes-100', 'mes', 'Bono de producción', '6 horas', '+$80.000'],
      ['mes-101', 'ausencia', 'Ausencia injustificada', '10-12-2026 al 12-12-2026', '—'],
      ['repite-200', 'repite', 'Préstamo interno', 'Cuota 7 de 24', '−$45.300'],
    ]);
    expect(movimientos[1]).toMatchObject({ dias: 3, efecto: 'Descuenta los días' });
  });

  it.each([
    ['borrador', 'autorizar', 'Otra persona debe autorizarlo antes de que entre a la nómina'],
    [
      'pendiente_revision',
      'autorizar',
      'Otra persona debe autorizarlo antes de que entre a la nómina',
    ],
    ['rechazada', 'autorizar', 'Falta la planilla'],
    ['aprobada', 'listo', ''],
    ['incorporada_a_pre_nomina', 'listo', ''],
    ['calculada', 'listo', ''],
    ['anulada', 'anulado', ''],
  ] as const)('%s se muestra como %s', (estado, esperado, motivo) => {
    const observacion = estado === 'rechazada' ? 'Falta la planilla' : null;
    const [movimiento] = presentarMovimientos(
      fuentes({ novedades: [novedadFicticia({ estado, observacion })] }),
    );
    expect(movimiento.estado).toBe(esperado);
    expect(movimiento.motivo).toBe(motivo);
  });

  it('deja fuera lo que no aplica este mes o ya se cerró', () => {
    const movimientos = presentarMovimientos(
      fuentes({ asignaciones: [filaAsignacion({}, false), filaAsignacion({ estado: false })] }),
    );
    expect(movimientos).toEqual([]);
  });

  it('no se cae si la persona o el concepto ya no están a la vista', () => {
    const [movimiento] = presentarMovimientos(
      fuentes({ novedades: [novedadFicticia({ idPersona: 99, idConcepto: 99 })] }),
    );
    expect(movimiento.persona).toBe('Trabajador sin ficha visible');
    expect(movimiento.nombre).toBe('Concepto no disponible');
  });
});

describe('montoAsignacion', () => {
  const valores = { uf: 40_000, utm: 70_000 };
  it.each([
    ['pesos', { tipoValor: 'FIJO', monto: 45_300 }, 45_300],
    ['UF', { tipoValor: 'UF', monto: null, valorMoneda: 1.5 }, 60_000],
    ['UTM', { tipoValor: 'UTM', monto: null, valorMoneda: 2 }, 140_000],
    ['porcentaje', { tipoValor: 'PORCENTAJE', monto: null, porcentaje: 10 }, 100_000],
  ])('lleva a pesos lo pactado en %s', (_, datos, esperado) => {
    expect(montoAsignacion(asignacionFicticia(datos), empleadoFicticio(), valores)).toBe(esperado);
  });

  it('no inventa el monto sin el valor del período ni con sueldo en otra moneda', () => {
    const enUf = asignacionFicticia({ tipoValor: 'UF', monto: null, valorMoneda: 1.5 });
    expect(montoAsignacion(enUf, empleadoFicticio(), { uf: null, utm: null })).toBeNull();
    expect(valorPactado(enUf)).toBe('1,5 UF');

    const porcentaje = asignacionFicticia({ tipoValor: 'PORCENTAJE', monto: null, porcentaje: 10 });
    expect(
      montoAsignacion(porcentaje, empleadoFicticio({ monedaContrato: 'UF' }), valores),
    ).toBeNull();
    expect(valorPactado(porcentaje)).toBe('10 % del sueldo base');
  });
});

describe('duracionAsignacion', () => {
  it.each([
    ['2026-01-01', null, false, 'Cada mes, sin término'],
    ['2026-11-01', '2027-04-30', false, 'Mes 2 de 6'],
    ['2026-11-01', '2027-04-30', true, 'Cuota 2 de 6'],
    ['2026-11-15', '2027-04-30', true, 'Hasta el 30-04-2027'],
    ['2026-11-01', '2027-04-15', true, 'Hasta el 15-04-2027'],
  ])('%s a %s', (vigenciaInicio, vigenciaFin, descuenta, esperado) => {
    expect(duracionAsignacion({ vigenciaInicio, vigenciaFin }, '2026-12', descuenta)).toBe(
      esperado,
    );
  });
});

describe('presentarTrabajadores', () => {
  it('suma por persona, sin contar lo anulado, y pone primero lo que falta autorizar', () => {
    const datos = fuentes({
      empleados: [
        empleadoFicticio({ id: 1, nombre: 'Ana Prueba Rojas' }),
        empleadoFicticio({ id: 2, nombre: 'Luis Muñoz Leiva' }),
        empleadoFicticio({ id: 3, nombre: 'Carla Rivas Toro', aptoParaRemuneraciones: false }),
        empleadoFicticio({ id: 4, nombre: 'Beto Salas Pinto' }),
        empleadoFicticio({ id: 5, nombre: 'Zoe Inactiva', estado: 'inactivo' }),
      ],
      novedades: [
        novedadFicticia({ idPersona: 1 }),
        novedadFicticia({ idNovedad: 101, idPersona: 1, estado: 'anulada', monto: 999 }),
        novedadFicticia({ idNovedad: 102, idPersona: 2, estado: 'pendiente_revision' }),
      ],
      asignaciones: [filaAsignacion({ idPersona: 1 })],
    });
    const filas = presentarTrabajadores(
      presentarPersonas(datos.empleados),
      presentarMovimientos(datos),
    );

    expect(filas.map((fila) => [fila.nombre, fila.estadoTexto])).toEqual([
      ['Luis Muñoz Leiva', 'Falta autorizar'],
      ['Carla Rivas Toro', 'Ficha incompleta'],
      ['Ana Prueba Rojas', 'Listo'],
      ['Beto Salas Pinto', 'Sin movimientos'],
    ]);
    expect(filas[2]).toMatchObject({
      movimientos: 'Bono de producción, Préstamo interno',
      suma: 80_000,
      descuenta: 45_300,
      diasAusencia: 0,
    });
    expect(filas[2].busqueda).toContain('111111111');
  });
});

describe('listas por pestaña', () => {
  const movimientos = presentarMovimientos(
    fuentes({
      novedades: [
        novedadFicticia(),
        novedadFicticia({ idNovedad: 101, estado: 'borrador', monto: 20_000 }),
        novedadFicticia({ idNovedad: 102, estado: 'anulada' }),
      ],
      asignaciones: [filaAsignacion({ monto: 200_000 })],
    }),
  );

  it('separa por tipo, sin anulados y con lo pendiente primero', () => {
    expect(movimientosDeVista(movimientos, 'mes').map((m) => m.clave)).toEqual([
      'mes-101',
      'mes-100',
    ]);
    expect(movimientosDeVista(movimientos, 'repiten').map((m) => m.clave)).toEqual(['repite-200']);
    expect(movimientosDeVista(movimientos, 'ausencias')).toEqual([]);
  });

  it('el total resta los descuentos', () => {
    expect(totalConSigno(movimientosDeVista(movimientos, 'mes'))).toBe('$100.000');
    expect(totalConSigno(movimientosDeVista(movimientos, 'repiten'))).toBe('−$200.000');
    expect(totalConSigno([])).toBe('$0');
  });

  it('escribe la cantidad con su unidad', () => {
    expect(cantidadEnTexto(1, 'dias')).toBe('1 día');
    expect(cantidadEnTexto(6.5, 'horas')).toBe('6,5 horas');
    expect(cantidadEnTexto(50, 'porcentaje')).toBe('50 %');
    expect(cantidadEnTexto(4, null)).toBe('4');
  });
});
