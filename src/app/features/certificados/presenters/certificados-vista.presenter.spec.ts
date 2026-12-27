import { describe, expect, it } from 'vitest';

import {
  certificadoFicticio,
  contenidoFicticio,
  trabajadorCertificable,
} from '../testing/certificados.fixtures';
import {
  contratoDePersona,
  documentoCertificado,
  filasCertificado,
  opcionesTrabajador,
} from './certificados-vista.presenter';

const conContrato = (datos: object) =>
  documentoCertificado(
    certificadoFicticio({
      contenido: contenidoFicticio({
        contrato: { ...contenidoFicticio().contrato, ...datos },
      }),
    }),
  ).parrafo;

describe('documentoCertificado', () => {
  it('arma el texto de un contrato indefinido', () => {
    const documento = documentoCertificado(certificadoFicticio());
    expect(documento.numero).toBe('0001');
    expect(documento.parrafo).toBe(
      'Empresa de Prueba SpA certifica que Ana Prueba Rojas, RUT 11.111.111-1, trabaja en la ' +
        'empresa desde el 01-03-2022, con contrato indefinido, como Vendedora, en el ' +
        'departamento de Bodega.',
    );
    expect(documento.cierre).toBe('Se emite para: Arriendo.');
    expect(documento.lugar).toBe('Curicó, 22-12-2026');
    expect(documento.total).toBeNull();
  });

  it('en plazo fijo dice hasta cuándo', () => {
    expect(conContrato({ tipo: 'PLAZO_FIJO', finContrato: '2027-03-31' })).toContain(
      'con contrato a plazo fijo hasta el 31-03-2027',
    );
  });

  it('en contrato terminado habla en pasado y omite lo que no hay', () => {
    const texto = conContrato({ termino: '2026-05-31', cargo: null, departamento: null });
    expect(texto).toContain('trabajó en la empresa desde el 01-03-2022 hasta el 31-05-2026.');
    expect(texto).not.toContain('indefinido');
    expect(texto).not.toContain('null');
  });

  it('suma la renta por mes con el promedio líquido', () => {
    const documento = documentoCertificado(
      certificadoFicticio({
        tipo: 'renta',
        destino: null,
        contenido: contenidoFicticio({
          empresa: { ...contenidoFicticio().empresa, ciudad: null },
          renta: [
            { periodo: '2026-11', haberes: 1000, descuentos: 200, liquido: 800 },
            { periodo: '2026-10', haberes: 1000, descuentos: 199, liquido: 801 },
          ],
        }),
      }),
    );
    expect(documento.lineas.map((l) => [l.titulo, l.valor])).toEqual([
      ['Noviembre 2026', '$800'],
      ['Octubre 2026', '$801'],
    ]);
    expect(documento.total?.valor).toBe('$801');
    expect(documento.cierre).toBe('Se emite para los fines que estime convenientes.');
    expect(documento.lugar).toBe('22-12-2026');
  });

  it('muestra el saldo de vacaciones y no altera una sigla', () => {
    const documento = documentoCertificado(
      certificadoFicticio({
        tipo: 'vacaciones',
        destino: 'AFP.',
        contenido: contenidoFicticio({ vacaciones: { dias: 7.5, al: '2026-12-22' } }),
      }),
    );
    expect(documento.lineas).toEqual([
      { titulo: 'Saldo al 22-12-2026', detalle: '', valor: '7,5 días hábiles' },
    ]);
    expect(documento.cierre).toBe('Se emite para: AFP.');
  });
});

describe('listado y selector', () => {
  const vigente = trabajadorCertificable({ idContrato: 2, inicio: '2024-01-01' });
  const anterior = trabajadorCertificable({
    idContrato: 1,
    inicio: '2020-01-01',
    fechaTermino: '2023-12-31',
    terminado: true,
  });

  it('numera con cuatro cifras', () => {
    expect(filasCertificado([certificadoFicticio({ numero: 42 })])[0]).toMatchObject({
      numeroTexto: '0042',
      tipoTexto: 'Antigüedad laboral',
    });
    expect(filasCertificado([])).toEqual([]);
  });

  it('distingue los contratos de una misma persona', () => {
    expect(opcionesTrabajador([vigente, anterior]).map((o) => o.label)).toEqual([
      'Ana Prueba Rojas (desde el 01-01-2024)',
      'Ana Prueba Rojas (terminó el 31-12-2023)',
    ]);
  });

  it('elige el contrato vigente de la persona del enlace', () => {
    expect(contratoDePersona([anterior, vigente], 7)).toBe(2);
    expect(contratoDePersona([anterior], 7)).toBe(1);
    expect(contratoDePersona([anterior], 99)).toBeNull();
  });
});
