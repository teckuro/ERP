import type { MovimientoVista } from '../models/movimiento-vista.model';
import {
  CONCEPTO_DESCUENTO,
  conceptoFicticio,
  empleadoFicticio,
  filaAsignacion,
  novedadFicticia,
} from '../testing/movimientos.fixtures';
import {
  accionesMovimiento,
  datosMovimiento,
  textosConfirmacion,
} from './movimiento-detalle.presenter';
import { avisoMovimientos, textoGuardado } from './movimientos-avisos.presenter';
import { presentarMovimientos } from './movimientos-vista.presenter';

const PERIODO = '2026-12';

function movimientos(
  datos: Partial<Pick<Parameters<typeof presentarMovimientos>[0], 'novedades' | 'asignaciones'>>,
): MovimientoVista[] {
  return presentarMovimientos({
    periodo: PERIODO,
    empleados: [empleadoFicticio()],
    conceptos: [conceptoFicticio(), CONCEPTO_DESCUENTO],
    novedades: [],
    asignaciones: [],
    valores: { uf: 40_000, utm: 70_000 },
    ...datos,
  });
}
const delMes = (datos: Parameters<typeof novedadFicticia>[0] = {}) =>
  movimientos({ novedades: [novedadFicticia(datos)] })[0];
const ids = (movimiento: MovimientoVista) =>
  accionesMovimiento(movimiento, PERIODO).map((accion) => accion.id);
const valor = (movimiento: MovimientoVista, nombre: string) =>
  datosMovimiento(movimiento, PERIODO).find((dato) => dato.nombre === nombre)?.valor;

describe('accionesMovimiento', () => {
  it('lo pendiente se autoriza primero; lo listo se observa o anula', () => {
    expect(ids(delMes({ estado: 'pendiente_revision' }))).toEqual([
      'autorizar',
      'editar',
      'observar',
      'anular',
    ]);
    expect(ids(delMes({ estado: 'aprobada' }))).toEqual(['editar', 'observar', 'anular']);
  });

  it('un borrador se elimina en vez de anularse', () => {
    expect(ids(delMes({ estado: 'borrador' }))).toContain('eliminar');
    expect(ids(delMes({ estado: 'borrador' }))).not.toContain('anular');
  });

  it('lo que se repite se termina si viene de antes y se anula si parte este mes', () => {
    const [antiguo] = movimientos({ asignaciones: [filaAsignacion()] });
    const [nuevo] = movimientos({
      asignaciones: [filaAsignacion({ vigenciaInicio: '2026-12-01', vigenciaFin: null })],
    });
    expect(ids(antiguo)).toEqual(['editar', 'terminar']);
    expect(ids(nuevo)).toEqual(['editar', 'anular']);
  });

  it('lo ya calculado no se edita', () => {
    expect(ids(delMes({ estado: 'calculada' }))).not.toContain('editar');
  });
});

describe('datosMovimiento', () => {
  it('nombra la fecha como fecha y la cantidad como detalle', () => {
    expect(valor(delMes({ fechaEvento: '2026-12-10' }), 'Fecha')).toBe('10-12-2026');
    const conHoras = delMes({ cantidad: 6, unidad: 'horas', fechaEvento: '2026-12-10' });
    expect(valor(conHoras, 'Detalle')).toContain('6 horas');
    expect(valor(conHoras, 'Fecha')).toBe('10-12-2026');
  });

  it('no repite abajo la observación que ya está destacada', () => {
    const observado = delMes({ estado: 'rechazada', observacion: 'Monto repetido' });
    expect(observado.motivo).toBe('Monto repetido');
    expect(valor(observado, 'Observación')).toBeUndefined();
    expect(valor(delMes({ observacion: 'Meta cumplida' }), 'Observación')).toBe('Meta cumplida');
  });

  it('muestra en qué se pactó lo que no está en pesos', () => {
    const [enUf] = movimientos({
      asignaciones: [filaAsignacion({ tipoValor: 'UF', valorMoneda: 1.5, monto: 0 })],
    });
    expect(valor(enUf, 'Se pactó en')).toContain('1,5');
    expect(valor(enUf, 'Monto')).toContain('60.000');
  });
});

describe('textosConfirmacion', () => {
  it('observar pide el motivo; terminar dice hasta cuándo se aplica', () => {
    expect(textosConfirmacion('observar', delMes(), PERIODO).campo).not.toBe('');
    expect(textosConfirmacion('terminar', delMes(), PERIODO).mensaje).toContain('diciembre');
  });
});

describe('avisoMovimientos', () => {
  it('sin pendientes no avisa', () => {
    expect(avisoMovimientos([delMes()], PERIODO)).toBeNull();
  });

  it('cuenta los pendientes y lleva al primero', () => {
    const lista = movimientos({
      novedades: [
        novedadFicticia({ idNovedad: 1, estado: 'pendiente_revision' }),
        novedadFicticia({ idNovedad: 2, estado: 'rechazada' }),
        novedadFicticia({ idNovedad: 3 }),
      ],
    });
    const aviso = avisoMovimientos(lista, PERIODO);
    expect(aviso).toMatchObject({ cantidad: 2, titulo: 'Falta autorizar 2 movimientos' });
    expect(aviso?.contexto).toBe('Diciembre 2026');
    expect(aviso?.movimiento.estado).toBe('autorizar');
  });

  it('dice a cuántas personas se registró y si falta autorizarlo', () => {
    expect(textoGuardado(false, 1)).toBe('Movimiento registrado');
    expect(textoGuardado(true, 3)).toBe('Movimiento registrado para 3 personas, falta autorizarlo');
  });
});
