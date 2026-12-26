import { describe, expect, it } from 'vitest';

import { archivoFicticio, pagoFicticio } from '../testing/pagos.fixtures';
import { filasArchivo, nombreArchivo } from './archivo-banco.presenter';
import {
  avisoPagos,
  esperaResultado,
  filasPago,
  glosaSugerida,
  numeroCuentaValido,
  pagosDeOtrosMeses,
  porBanco,
  sePuedeEnviar,
  textoCuenta,
  validarArchivo,
} from './pagos-vista.presenter';

const HOY = '2026-12-25';

describe('presenter de pagos', () => {
  it('ordena primero lo que falta destrabar', () => {
    const filas = filasPago([
      pagoFicticio({ id: 'a' }),
      pagoFicticio({ id: 'b', estado: 'por_autorizar', cuentaFinal: null }),
    ]);
    expect(filas.map((f) => f.id)).toEqual(['b', 'a']);
    expect(filas[0].cuentaTexto).toBe('—');
    expect(textoCuenta(null, '4410')).toBe('Cuenta …4410');
    expect(textoCuenta('Cuenta Corriente', '4410')).toBe('Cuenta corriente …4410');
    expect(textoCuenta('Cuenta RUT', '4410')).toBe('Cuenta RUT …4410');
  });

  it('solo envía lo listo o rechazado, y finiquitos con permiso de Empleados', () => {
    expect(sePuedeEnviar(pagoFicticio({ estado: 'rechazado' }), false)).toBe(true);
    expect(sePuedeEnviar(pagoFicticio({ estado: 'sin_cuenta' }), true)).toBe(false);
    expect(sePuedeEnviar(pagoFicticio({ estado: 'en_correccion' }), true)).toBe(false);
    expect(sePuedeEnviar(pagoFicticio({ origen: 'finiquito' }), false)).toBe(false);
  });

  it('sugiere el texto de la cartola', () => {
    expect(glosaSugerida([pagoFicticio()])).toBe('Sueldos diciembre');
    expect(glosaSugerida([pagoFicticio({ origen: 'finiquito' })])).toBe('Finiquitos');
    expect(glosaSugerida([pagoFicticio(), pagoFicticio({ concepto: 'Anticipo' })])).toBe('Pagos');
  });

  it('suma por banco de destino', () => {
    expect(porBanco([pagoFicticio(), pagoFicticio({ monto: 150_000 })])).toEqual([
      { banco: 'Banco de Prueba', cantidad: 2, total: 1_000_000 },
    ]);
  });

  it('valida cuenta, fecha entre hoy y 60 días, y glosa de hasta 40', () => {
    const datos = { idCuenta: 5, fecha: HOY, glosa: 'Sueldos' };
    expect(validarArchivo(datos, HOY)).toEqual({});
    expect(validarArchivo({ ...datos, fecha: '2027-02-23' }, HOY)).toEqual({});
    expect(validarArchivo({ ...datos, fecha: '2027-02-24' }, HOY).fecha).toContain('23-02-2027');
    expect(validarArchivo({ ...datos, fecha: '2026-12-24' }, HOY).fecha).toBeDefined();
    expect(validarArchivo({ idCuenta: null, fecha: HOY, glosa: ' ' }, HOY)).toHaveProperty(
      'cuenta',
    );
    expect(validarArchivo({ ...datos, glosa: 'x'.repeat(41) }, HOY).glosa).toContain('40');
  });

  it('valida el número de cuenta', () => {
    expect(numeroCuentaValido('000-123')).toBe(true);
    expect(numeroCuentaValido('12.3')).toBe(false);
    expect(numeroCuentaValido('')).toBe(false);
  });

  it('el resultado se registra desde la fecha de pago', () => {
    expect(esperaResultado(HOY, HOY)).toBe('');
    expect(esperaResultado('2026-12-28', HOY)).toContain('28-12-2026');
  });

  it('el aviso prioriza el archivo sin resultado', () => {
    expect(avisoPagos([pagoFicticio()], [archivoFicticio()], true).aviso.titulo).toContain(
      'Sueldos noviembre',
    );
    expect(avisoPagos([pagoFicticio()], [], true).aviso.titulo).toContain('850.000');
    expect(avisoPagos([pagoFicticio({ estado: 'sin_cuenta' })], [], true).aviso).toMatchObject({
      titulo: 'Hay pagos por destrabar',
      detalle: '1 pago no se puede enviar',
    });
    expect(avisoPagos([], [], true).aviso.titulo).toBe('No hay pagos pendientes este mes');
    expect(avisoPagos([], [], true, 2).aviso.detalle).toBe('2 pagos pendientes de otros meses');
  });

  it('agrupa lo que falta pagar de otros meses, del más antiguo al más nuevo', () => {
    const pagos = ['2026-12', '2026-11', '2025-12', '2026-11'].map((periodo) =>
      pagoFicticio({ periodo, monto: 1000 }),
    );
    expect(pagosDeOtrosMeses(pagos, '2026-12').map((m) => [m.periodo, m.cantidad])).toEqual([
      ['2025-12', 1],
      ['2026-11', 2],
    ]);
    expect(pagosDeOtrosMeses(pagos, '2026-12')[1].texto).toMatch(
      /Noviembre 2026: 2 pagos, \$\s?2\.000/,
    );
    expect(pagosDeOtrosMeses([pagos[0]], '2026-12')).toEqual([]);
  });

  it('arma las filas del archivo del banco', () => {
    const [titulos, fila] = filasArchivo(
      'general',
      [
        {
          rut: '11111111',
          dv: '1',
          nombre: 'Ana Prueba',
          bancoCodigo: '001',
          banco: 'Banco de Prueba',
          tipoCuenta: 'Cuenta corriente',
          numeroCuenta: '000123',
          monto: 850_000,
          glosa: 'Sueldos',
          correo: '',
        },
      ],
      { bancoCodigo: '001', numeroCuenta: '1' },
    );
    expect(titulos).toHaveLength(9);
    expect(fila.slice(0, 7)).toEqual([
      '11111111-1',
      'Ana Prueba',
      '001',
      'Banco de Prueba',
      'Cuenta corriente',
      '000123',
      850_000,
    ]);
    expect(nombreArchivo('2026-12-30', 3)).toBe('pagos-2026-12-30-3.xlsx');
  });
});
