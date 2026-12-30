import { describe, expect, it } from 'vitest';
import {
  PREVIRED_105_LONGITUD_LINEA,
  construirRegistro105Minimo,
  descomponerRutPrevired,
  formatearCampoAlfanumericoPrevired105,
  formatearCampoNumericoPrevired105,
  formatearCampoTasaPrevired105,
  generarArchivoPrevired105,
  generarLineaPrevired105,
  periodoErpAPrevired105,
  validarDefinicionCamposPrevired105,
  validarLongitudLineaPrevired105,
} from './previred-archivo-105-posicion.rules';

describe('previred-archivo-105-posicion.rules', () => {
  it('valida tabla de 105 campos y longitud 861', () => {
    expect(validarDefinicionCamposPrevired105()).toBe(true);
  });

  it('formatea numéricos y alfanuméricos según PDF', () => {
    expect(formatearCampoNumericoPrevired105(500_000, 8)).toBe('00500000');
    expect(formatearCampoAlfanumericoPrevired105('Ana', 30)).toBe('Ana                           ');
    expect(formatearCampoTasaPrevired105(4.11, 5)).toBe('04,11');
  });

  it.each([
    ['tildes y ñ', 'Muñoz Pérez', 'Munoz Perez'],
    ['mayúsculas y diéresis', 'ÑANCUPIL GÜELL', 'NANCUPIL GUELL'],
    ['tilde como carácter aparte', 'Pe\u0301rez', 'Perez'],
    ['apóstrofo y guion tipográficos', 'O’Higgins–Díaz', "O'Higgins-Diaz"],
    ['símbolo sin equivalente', 'Sucursal N°5', 'Sucursal N 5'],
  ])('escribe el texto en ASCII: %s', (_caso, valor, esperado) => {
    expect(formatearCampoAlfanumericoPrevired105(valor, 30)).toBe(esperado.padEnd(30, ' '));
  });

  it('cada línea mide 861 bytes en UTF-8 aunque los textos traigan tildes o ñ', () => {
    const linea = generarLineaPrevired105({
      3: 'Muñoz',
      4: 'Yáñez',
      5: 'José Ángel',
      27: 750_000,
      105: 'Administración',
    }).contenido;
    expect(new TextEncoder().encode(linea).length).toBe(PREVIRED_105_LONGITUD_LINEA);
    expect(linea.slice(12, 42).trim()).toBe('Munoz');
    expect(linea.slice(841, 861).trim()).toBe('Administracion');
  });

  it('informa el campo 95 como numérico de 20, con ceros a la izquierda', () => {
    const linea = generarLineaPrevired105({ 95: 9_000 }).contenido;
    expect(linea.length).toBe(PREVIRED_105_LONGITUD_LINEA);
    expect(linea.slice(764, 784)).toBe('00000000000000009000');
    expect(generarLineaPrevired105({}).contenido.slice(764, 784)).toBe('0'.repeat(20));
  });

  it('convierte período ERP a mmaaaa', () => {
    expect(periodoErpAPrevired105('2026-08')).toBe('082026');
  });

  it('descompone RUT chileno', () => {
    expect(descomponerRutPrevired('11.111.111-1')).toEqual({ rut: '11111111', dv: '1' });
  });

  it('genera línea de 861 caracteres con campos reforma', () => {
    const registro = construirRegistro105Minimo({
      rut: '11111111',
      dv: '1',
      apellidoPaterno: 'Pérez',
      apellidoMaterno: 'López',
      nombres: 'Ana',
      sexo: 'F',
      periodo: '2026-08',
      diasTrabajados: 30,
      tipoJornada: 1,
      codigoAfp: '33',
      rentaImponibleAfp: 1_500_000,
      cotizacionObligatoriaAfp: 165_000,
      cotizacionSis: 27_000,
      montosPorCampo: { 94: 13_500 },
    });

    const linea = generarLineaPrevired105(registro);
    expect(linea.longitud).toBe(PREVIRED_105_LONGITUD_LINEA);
    expect(validarLongitudLineaPrevired105(linea.contenido)).toBe(true);
    expect(linea.contenido.slice(174, 182)).toBe('01500000');
    expect(linea.contenido.slice(182, 190)).toBe('00165000');
    expect(linea.contenido.slice(748, 756)).toBe('00000001');
    expect(linea.contenido.slice(756, 764)).toBe('00013500');
  });

  it('genera archivo multilínea CRLF', () => {
    const archivo = generarArchivoPrevired105({
      periodo: '2026-08',
      registros: [
        construirRegistro105Minimo({
          rut: '11111111',
          dv: '1',
          apellidoPaterno: 'Pérez',
          nombres: 'Ana',
          sexo: 'F',
          periodo: '2026-08',
          diasTrabajados: 30,
        }),
      ],
    });
    expect(archivo.lineas).toHaveLength(1);
    expect(archivo.contenido.endsWith('\r\n')).toBe(true);
  });
});
