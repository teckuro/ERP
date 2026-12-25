import { describe, expect, it } from 'vitest';

import type { PagoDeArchivo } from '../models/pago.model';
import { filasArchivo, formatoDe } from './archivo-banco.presenter';

const pago: PagoDeArchivo = {
  rut: '11111111',
  dv: 'K',
  nombre: 'Ana Prueba',
  bancoCodigo: '012',
  banco: 'BancoEstado',
  tipoCuenta: 'Cuenta vista',
  numeroCuenta: '00-123-4',
  monto: 1000,
  glosa: 'Remuneraciones de diciembre de 2026',
  correo: 'ana@ejemplo.test',
};
const origen = { bancoCodigo: '037', numeroCuenta: '000-55-6' };

describe('archivo para el banco', () => {
  it('el formato depende del banco desde donde se paga', () => {
    expect(formatoDe(origen)).toBe('santander');
    expect(formatoDe({ ...origen, bancoCodigo: '001' })).toBe('general');
  });

  it('Santander: 14 columnas, cuentas y RUT solo con sus dígitos y ceros iniciales', () => {
    const [titulos, fila] = filasArchivo('santander', [pago], origen);
    expect(titulos).toHaveLength(14);
    expect(fila).toEqual([
      '000556',
      'CLP',
      '001234',
      'CLP',
      '12',
      '11111111K',
      'Ana Prueba',
      1000,
      'Remuneraciones de diciembre de',
      'ana@ejemplo.test',
      'Remuneraciones de diciembre de',
      '',
      'Remuneraciones de diciembre de',
      'Remuneraciones de diciembre de',
    ]);
  });

  it('Santander: sin correo no va la glosa del correo', () => {
    const fila = filasArchivo('santander', [{ ...pago, correo: '' }], origen)[1];
    expect(fila.slice(9, 11)).toEqual(['', '']);
  });

  it('general: conserva el número de cuenta como está', () => {
    const [titulos, fila] = filasArchivo('general', [pago], origen);
    expect(fila).toHaveLength(titulos.length);
    expect(fila[5]).toBe('00-123-4');
  });
});
