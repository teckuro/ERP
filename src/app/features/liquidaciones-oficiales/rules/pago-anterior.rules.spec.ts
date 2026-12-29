import { describe, expect, it } from 'vitest';

import { crearLiquidacion } from '../testing/liquidaciones.fixtures';
import { cruzarPagosAnteriores, saldoSueldo } from './pago-anterior.rules';

const nueva = crearLiquidacion({ idLiquidacionTrabajador: 20 });
const pagada = (cambios = {}) =>
  crearLiquidacion({ estadoRevision: 'pago_registrado', fechaPago: '2026-12-04', ...cambios });

describe('cruzarPagosAnteriores', () => {
  it('encuentra el pago de la misma persona y contrato', () => {
    const cruce = cruzarPagosAnteriores([nueva], [{ version: 1, trabajadores: [pagada()] }]);
    expect(cruce.get(20)).toEqual({ version: 1, fecha: '2026-12-04', monto: 800 });
  });

  it('usa la última versión pagada', () => {
    const cruce = cruzarPagosAnteriores(
      [nueva],
      [
        { version: 2, trabajadores: [pagada({ liquidoPagar: 900 })] },
        { version: 1, trabajadores: [pagada()] },
      ],
    );
    expect(cruce.get(20)).toMatchObject({ version: 2, monto: 900 });
  });

  it('no cruza lo impago, otro contrato, ni una liquidación que ya tiene su pago', () => {
    const cruzar = (actual: typeof nueva, previa: typeof nueva) =>
      cruzarPagosAnteriores([actual], [{ version: 1, trabajadores: [previa] }]).size;
    expect(cruzar(nueva, crearLiquidacion())).toBe(0);
    expect(cruzar(nueva, pagada({ idContrato: 2 }))).toBe(0);
    expect(cruzar(pagada(), pagada())).toBe(0);
    expect(cruzar({ ...nueva, idPersona: null }, pagada({ idPersona: null }))).toBe(0);
  });
});

describe('saldoSueldo', () => {
  const pago = (monto: number) => ({ version: 1, fecha: '2026-12-04', monto });

  it('descuenta lo pagado con la versión anterior', () => {
    expect(saldoSueldo(pagada(), null)).toEqual({ porPagar: 0, saldada: true });
    expect(saldoSueldo(nueva, null)).toEqual({ porPagar: 800, saldada: false });
    expect(saldoSueldo(nueva, pago(700))).toEqual({ porPagar: 100, saldada: false });
    expect(saldoSueldo(nueva, pago(800))).toEqual({ porPagar: 0, saldada: true });
    expect(saldoSueldo(nueva, pago(900))).toEqual({ porPagar: 0, saldada: true });
  });

  it('un líquido en cero sin pago no se da por saldado', () => {
    expect(saldoSueldo({ ...nueva, liquidoPagar: 0 }, null).saldada).toBe(false);
  });
});
