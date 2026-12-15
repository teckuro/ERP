import {
  TASA_EXPECTATIVA_VIDA_DEFECTO,
  mapearCodigoMutualPrevired,
  tasaExpectativaVidaDesdePorcentaje,
} from './previred-trabajador-datos.rules';
import { calcularExpectativaVidaPrevired } from './previred-campo-archivo.rules';

describe('tasaExpectativaVidaDesdePorcentaje', () => {
  it('convierte el porcentaje guardado (0,9 %) a fracción (0,009)', () => {
    expect(tasaExpectativaVidaDesdePorcentaje(0.9)).toBeCloseTo(0.009, 10);
    expect(tasaExpectativaVidaDesdePorcentaje('0.9000')).toBeCloseTo(0.009, 10);
  });

  it('usa 0,9 % si la configuración no trae valor o trae uno inválido', () => {
    expect(tasaExpectativaVidaDesdePorcentaje(null)).toBe(TASA_EXPECTATIVA_VIDA_DEFECTO);
    expect(tasaExpectativaVidaDesdePorcentaje(undefined)).toBe(TASA_EXPECTATIVA_VIDA_DEFECTO);
    expect(tasaExpectativaVidaDesdePorcentaje('')).toBe(TASA_EXPECTATIVA_VIDA_DEFECTO);
    expect(tasaExpectativaVidaDesdePorcentaje('abc')).toBe(TASA_EXPECTATIVA_VIDA_DEFECTO);
    expect(tasaExpectativaVidaDesdePorcentaje(-1)).toBe(TASA_EXPECTATIVA_VIDA_DEFECTO);
  });

  it('una tasa en cero se respeta (no se reemplaza por la de defecto)', () => {
    expect(tasaExpectativaVidaDesdePorcentaje(0)).toBe(0);
  });

  it('Ley 21.735: con 0,9 % guardado, $1.000.000 de renta imponible AFP da $9.000 en el campo 94', () => {
    const monto = calcularExpectativaVidaPrevired({
      baseImponible: 1_000_000,
      regimenPrevisional: 'AFP',
      tipoTrabajador: 0,
      montoConcepto: null,
      tasaParametro: tasaExpectativaVidaDesdePorcentaje(0.9),
    });
    expect(monto).toBe(9_000);
  });
});

describe('mapearCodigoMutualPrevired', () => {
  it('sin código de organismo devuelve 00', () => {
    expect(mapearCodigoMutualPrevired(null)).toBe('00');
    expect(mapearCodigoMutualPrevired('  ')).toBe('00');
  });
});
