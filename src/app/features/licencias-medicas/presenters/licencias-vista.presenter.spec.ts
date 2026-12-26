import { describe, expect, it } from 'vitest';

import type { LicenciaMedica } from '../models/licencia-medica.model';
import type { NominaDelMes } from '../models/licencia-vista.model';
import { licenciaFicticia } from '../testing/licencias.fixtures';
import {
  avisoLicencias,
  barrasDelMes,
  efectoEnNomina,
  fraseReposo,
  mesesLiquidados,
  nominasPorMes,
  presentarLicencias,
  vigencia,
} from './licencias-vista.presenter';

const filas = (...licencias: Partial<LicenciaMedica>[]) =>
  presentarLicencias(
    licencias.map((datos, i) => licenciaFicticia({ idLicencia: i + 1, ...datos })),
    new Map([[1, { departamentoEmpresa: 'Ventas' }]]),
  );
const VINCULADA = { estado: 'vinculada_nomina' } as const;

describe('presentación de licencias', () => {
  it('dice de quién es, su área y en qué está', () => {
    const [una, sinPersona, aMedias] = filas(
      VINCULADA,
      { idPersona: null, nombreTrabajador: '', tipo: null, origen: 'correo' },
      { estado: 'registrada' },
    );
    expect(una).toMatchObject({ area: 'Ventas', estadoTexto: 'En la nómina', llegoPor: 'Manual' });
    expect(una.busqueda).toContain('ana prueba');
    expect(sinPersona).toMatchObject({
      nombre: 'Sin reconocer',
      area: 'Falta indicar de quién es',
      tipoTexto: '—',
      llegoPor: 'Correo',
    });
    expect(aMedias.estado).toBe('revisar');
  });

  it('repite el año solo cuando cambia', () => {
    expect(vigencia('2026-12-04', '2026-12-15')).toBe('04-12 al 15-12-2026');
    expect(vigencia('2026-12-28', '2027-01-03')).toBe('28-12-2026 al 03-01-2027');
    expect(vigencia(null, '2027-01-03')).toBe('—');
  });

  it('la tira recorta cada licencia al mes y deja fuera las rechazadas', () => {
    const barras = barrasDelMes(
      filas(
        { ...VINCULADA, fechaInicio: '2028-02-25', fechaTermino: '2028-03-04' },
        { ...VINCULADA, fechaInicio: '2028-01-30', fechaTermino: '2028-02-02' },
        { fechaInicio: '2028-02-10', fechaTermino: '2028-02-10', dias: 1 },
        { fechaInicio: '2028-02-11', fechaTermino: '2028-02-12', estado: 'rechazada' },
        { fechaInicio: '2028-03-01', fechaTermino: '2028-03-02' },
      ),
      '2028-02',
    );
    expect(barras.map(({ desde, hasta }) => [desde, hasta])).toEqual([
      [1, 2],
      [10, 10],
      [25, 29],
    ]);
    expect(barras[1]).toMatchObject({ texto: '1 día', porRevisar: true });
    expect(fraseReposo(barras, '2028-02')).toBe('7 días de reposo ya descuentan en febrero 2028');
    expect(fraseReposo([barras[1]], '2028-02')).toBe('Ninguna licencia descuenta en febrero 2028');
  });

  it('toma en cuenta solo la nómina principal de cada mes', () => {
    const nominas = nominasPorMes([
      { periodo: '2026-12', estado: 'calculada', naturaleza: 'liquidacion_legal' },
      { periodo: '2026-12', estado: 'cerrada', naturaleza: 'anticipo' },
      { periodo: '2026-11', estado: 'liquidada', naturaleza: 'liquidacion_legal' },
      { periodo: '2026-10', estado: 'borrador', naturaleza: 'liquidacion_legal' },
    ]);
    expect([...nominas]).toEqual([
      ['2026-12', 'calculada'],
      ['2026-11', 'liquidada'],
    ]);
  });

  it('explica qué descuenta en cada mes y qué hacer si la nómina ya avanzó', () => {
    const nominas = new Map<string, NominaDelMes>([
      ['2026-11', 'liquidada'],
      ['2026-12', 'calculada'],
    ]);
    const efecto = efectoEnNomina('2026-11-29', '2026-12-03', 'Ana Prueba', nominas);
    expect(efecto?.texto).toBe(
      'Se descuentan 2 días del sueldo de noviembre 2026 y 3 días del sueldo de diciembre 2026 de Ana Prueba.',
    );
    expect(efecto?.alerta).toContain('noviembre 2026 ya se emitieron');
    expect(efecto?.alerta).toContain('diciembre 2026 ya se calculó');
    expect(efectoEnNomina('2026-10-01', '2026-10-01', 'Ana', nominas)).toEqual({
      texto: 'Se descuenta 1 día del sueldo de octubre 2026 de Ana.',
      alerta: '',
    });
    expect(efectoEnNomina('2026-10-01', '', 'Ana', nominas)).toBeNull();
    expect(efectoEnNomina('2026-10-01', '2026-10-01', null, nominas)).toBeNull();
    expect(
      mesesLiquidados({ fechaInicio: '2026-11-29', fechaTermino: '2026-12-03' }, nominas),
    ).toEqual(['noviembre 2026']);
  });

  it('el aviso cuenta lo que falta revisar', () => {
    expect(avisoLicencias(filas(VINCULADA), '2026-12').titulo).toBe('No hay licencias por revisar');
    expect(avisoLicencias(filas({ origen: 'correo' }, VINCULADA), '2026-12')).toMatchObject({
      contexto: 'Diciembre 2026, llegaron por correo',
      titulo: '1 licencia por revisar',
      cantidad: 1,
    });
    expect(avisoLicencias(filas({}, {}), '2026-12').titulo).toBe('2 licencias por revisar');
  });
});
