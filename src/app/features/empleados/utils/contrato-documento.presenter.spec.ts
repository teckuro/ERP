import { describe, expect, it } from 'vitest';

import { sinCortar } from '../../../shared/dominio/texto-contrato';
import type { FaltaContrato } from '../models/contrato-documento.model';
import { contratoEmitidoDePrueba } from '../testing/contrato-documento.fixture';
import {
  admiteContrato,
  atrasoContrato,
  detalleHistorialContrato,
  estadoContrato,
  filasContrato,
  repartirFaltas,
  tituloFaltas,
} from './contrato-documento.presenter';

describe('estado de un contrato (art. 9 del Código del Trabajo)', () => {
  it('por firmar dice el plazo; el último día todavía vale', () => {
    const contrato = contratoEmitidoDePrueba();
    expect(estadoContrato(contrato, '2027-01-12')).toEqual({
      texto: sinCortar('Por firmar, a más tardar el 12-01-2027'),
      tono: 'pendiente',
    });
    expect(estadoContrato(contrato, '2027-01-13')).toMatchObject({ tono: 'critico' });
  });

  it('con su copia falta registrarlo: quince días desde su fecha (art. 9 bis)', () => {
    const contrato = contratoEmitidoDePrueba({ rutaFirmado: '1/7/x.pdf', fecha: '2026-12-29' });
    expect(estadoContrato(contrato, '2027-01-13')).toEqual({
      texto: sinCortar('Firmado, por registrar, a más tardar el 13-01-2027'),
      tono: 'pendiente',
    });
    expect(estadoContrato(contrato, '2027-01-14')).toMatchObject({ tono: 'critico' });
  });

  it('firmado y registrado queda listo; sin su copia vuelve a faltar', () => {
    const registrado = { registradoEl: '2027-01-02', rutaFirmado: '1/7/x.pdf' };
    expect(estadoContrato(contratoEmitidoDePrueba(registrado), '2028-01-01')).toEqual({
      texto: 'Firmado y registrado',
      tono: 'listo',
    });
    const sinCopia = contratoEmitidoDePrueba({ ...registrado, rutaFirmado: null });
    expect(estadoContrato(sinCopia, '2028-01-01')).toMatchObject({ tono: 'critico' });
  });
});

describe('atraso para la cabecera de la ficha', () => {
  it('avisa la firma o el registro vencidos, solo del contrato vigente', () => {
    const porFirmar = contratoEmitidoDePrueba();
    const porRegistrar = contratoEmitidoDePrueba({ rutaFirmado: '1/7/x.pdf' });
    expect(atrasoContrato([porFirmar], 9, '2027-01-12')).toBe('');
    expect(atrasoContrato([porFirmar], 9, '2027-01-13')).toBe('Contrato sin firmar');
    expect(atrasoContrato([porRegistrar], 9, '2027-01-14')).toBe('Contrato sin registrar');
    expect(atrasoContrato([porFirmar], 10, '2027-01-13')).toBe('');
    expect(atrasoContrato([], null, '2027-01-13')).toBe('');
  });
});

describe('textos', () => {
  it('la fila de la ficha dice tipo, fecha y quién lo emitió, si se sabe', () => {
    const [fila] = filasContrato([contratoEmitidoDePrueba({ tipo: 'PLAZO_FIJO' })], '2026-12-29');
    expect(fila).toMatchObject({
      titulo: 'Contrato de trabajo N° 14',
      detalle: sinCortar('Plazo fijo, emitido el 29-12-2026 por Rosa Soto'),
      enlace: ['/empleados', 7, 'contrato', 9],
      firmado: false,
    });
    const [anonima] = filasContrato([contratoEmitidoDePrueba({ emitidoPor: '' })], '2026-12-29');
    expect(anonima.detalle).toBe(sinCortar('Indefinido, emitido el 29-12-2026'));
  });

  it('el historial dice el número, y no falla sin él', () => {
    expect(detalleHistorialContrato({ numero: 14 })).toBe('Contrato N° 14');
    expect(detalleHistorialContrato(null)).toBe('Contrato de trabajo');
  });

  it('cuenta lo que falta', () => {
    expect(tituloFaltas(1)).toBe('Falta un dato para emitir');
    expect(tituloFaltas(3)).toBe('Faltan 3 datos para emitir');
  });
});

describe('qué se puede crear y corregir aquí', () => {
  it('honorarios y casa particular no llevan este contrato', () => {
    expect(admiteContrato({ relacionLaboral: 'CONTRATO', tipoContrato: 'PLAZO_FIJO' })).toBe(true);
    expect(admiteContrato({ relacionLaboral: 'HONORARIOS' })).toBe(false);
    expect(admiteContrato({ relacionLaboral: 'CONTRATO', tipoContrato: 'CASA_PARTICULAR' })).toBe(
      false,
    );
    expect(admiteContrato({})).toBe(false);
  });

  it('separa lo de esta pantalla; un campo desconocido no se pierde', () => {
    const faltan: FaltaContrato[] = [
      { campo: 'funciones', en: 'datos', texto: 'Describa las funciones' },
      { campo: 'horario', en: 'ficha', texto: 'La jornada suma 45 horas' },
      { campo: 'nuevo', en: 'datos', texto: 'Algo nuevo' },
    ];
    const { aqui, fuera } = repartirFaltas(faltan);
    expect(aqui).toEqual([{ campo: 'funciones', texto: 'Describa las funciones' }]);
    expect(fuera).toEqual([faltan[1], faltan[2]]);
  });
});
