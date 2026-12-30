import { describe, expect, it } from 'vitest';

import { crearNominaResumen } from '../../nomina-mensual/models/nomina-periodo.models';
import type { AvanceMes, EtapaMes } from '../../proceso-mes/models/avance-mes.model';
import type { PlazoMensual } from '../../vencimientos/rules/plazos-regla.rules';
import { construirPrincipal } from './resumen-principal.rules';

const plazo = (datos: Partial<PlazoMensual> = {}): PlazoMensual => ({
  id: 'sueldos-2026-12',
  fecha: '2026-12-31',
  dias: 2,
  titulo: 'Pagar los sueldos de diciembre',
  corto: 'Pagar los sueldos de diciembre',
  obligacion: 'sueldos',
  periodo: '2026-12',
  destino: { ruta: '/remuneraciones/liquidaciones', queryParams: { periodo: '2026-12' } },
  ...datos,
});
const avance = (datos: Partial<EtapaMes>): AvanceMes => {
  const siguiente: EtapaMes = {
    id: 'liquidaciones',
    nombre: 'Liquidaciones',
    estado: 'pendiente',
    nota: '',
    titulo: 'Autorizar las liquidaciones',
    detalle: '3 de 3 por autorizar antes de pagar.',
    accion: 'Ir a Liquidaciones',
    pantalla: '/x',
    ruta: '/x',
    ...datos,
  };
  return { etapas: [siguiente], listas: 0, siguiente };
};
const nomina = (estado: 'liquidada' | 'borrador', totalLiquido = 900) =>
  crearNominaResumen({ id: 'n1', periodo: '2026-12', estado, tipo: 'mensual', totalLiquido });

describe('construirPrincipal', () => {
  it('une el plazo del mes con lo que lo frena y el líquido', () => {
    expect(construirPrincipal(plazo(), avance({}), '2026-12', [nomina('liquidada')])).toEqual({
      titulo: 'Quedan 2 días para pagar los sueldos de diciembre',
      monto: 900,
      detalle: 'Líquido total del mes. Falta autorizar las liquidaciones.',
      accion: { label: 'Ir a Liquidaciones', ruta: '/x', queryParams: undefined },
      etapa: 'liquidaciones',
    });
  });

  it('sin liquidaciones no muestra un monto', () => {
    const principal = construirPrincipal(
      plazo(),
      avance({ id: 'nomina', titulo: 'Continuar la nómina de diciembre 2026' }),
      '2026-12',
      [nomina('borrador')],
    );
    expect(principal).toMatchObject({
      monto: null,
      detalle: 'Falta continuar la nómina de diciembre 2026.',
    });
  });

  it('si solo falta pagar, dice a cuántos', () => {
    const pagos = avance({ id: 'pagos', detalle: '1 de 3 sin pago registrado.' });
    expect(construirPrincipal(plazo(), pagos, '2026-12', [])?.detalle).toBe(
      '1 de 3 sin pago registrado.',
    );
  });

  it('trabajando otro mes lleva al plazo y no mezcla la etapa', () => {
    const principal = construirPrincipal(plazo(), avance({}), '2026-10', []);
    expect(principal).toMatchObject({
      detalle: '',
      etapa: null,
      accion: { label: 'Ir a Liquidaciones', queryParams: { periodo: '2026-12' } },
    });
  });

  it('una declaración abre su propia pestaña', () => {
    const libro = plazo({
      titulo: 'Enviar el Libro de diciembre a la DT',
      obligacion: 'libro',
      dias: 1,
      destino: { ruta: '/remuneraciones/declaraciones', queryParams: { pestana: 'lre' } },
    });
    expect(
      construirPrincipal(libro, avance({ id: 'declaraciones' }), '2026-12', [nomina('liquidada')]),
    ).toMatchObject({
      titulo: 'Queda 1 día para enviar el Libro de diciembre a la DT',
      monto: null,
      accion: { label: 'Ir al Libro' },
      etapa: null,
    });
  });

  it('cerrar la nómina no frena el pago', () => {
    const cierre = avance({ id: 'nomina', alFinal: true });
    expect(construirPrincipal(plazo(), cierre, '2026-12', [])?.etapa).toBeNull();
  });

  it('sin plazos usa la siguiente etapa, y sin nada queda vacío', () => {
    expect(construirPrincipal(null, avance({}), '2026-12', [])).toMatchObject({
      titulo: 'Autorizar las liquidaciones',
      etapa: 'liquidaciones',
    });
    expect(construirPrincipal(null, null, '2026-12', [])).toBeNull();
  });

  it('un pago que aún no tiene dónde abrirse va sin botón', () => {
    const enero = plazo({ periodo: '2027-01', destino: null });
    expect(construirPrincipal(enero, null, '2026-12', [])?.accion).toBeNull();
  });
});
