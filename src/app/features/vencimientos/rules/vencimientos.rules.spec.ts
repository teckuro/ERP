import { describe, expect, it } from 'vitest';

import type { EntradaVencimientos } from '../models/vencimiento.model';
import {
  erroresRecordatorio,
  topeRecordatorio,
  construirVencimientos,
  estadoVencimiento,
  moverPeriodo,
  plazoLicencia,
  ultimoDiaHabil,
} from './vencimientos.rules';

const HOY = '2026-12-10';

function construir(datos: Partial<EntradaVencimientos>) {
  return construirVencimientos({
    hoy: HOY,
    declaraciones: [],
    sueldos: [],
    contratos: [],
    vacaciones: [],
    licencias: [],
    ...datos,
  });
}

const contrato = (datos: object = {}) => ({
  idContrato: 1,
  idPersona: 7,
  nombre: 'Ana Prueba',
  fechaTermino: '2026-12-31' as string | null,
  tipo: 'PLAZO_FIJO' as const,
  ...datos,
});

const vacacion = (datos: object = {}) => ({
  idContrato: 3,
  nombre: 'Ana Prueba',
  sobreMaximo: false,
  dias: 32.5,
  ultimoAniversario: '2026-03-01',
  proximoAniversario: '2027-03-01',
  ...datos,
});

describe('estado de un plazo', () => {
  it('distingue vencido, hoy, próximo (hasta 9 días), a tiempo y listo', () => {
    const estado = (fecha: string, listo = false) => estadoVencimiento(fecha, listo, HOY);
    expect(estado('2026-12-09')).toBe('vencido');
    expect(estado('2026-12-10')).toBe('hoy');
    expect(estado('2026-12-19')).toBe('proximo');
    expect(estado('2026-12-20')).toBe('a-tiempo');
    expect(estado('2026-12-01', true)).toBe('listo');
  });
});

describe('contratos por firmar (art. 9 del Código del Trabajo)', () => {
  it('vence en el plazo que guardó la base y lleva al contrato', () => {
    const [plazo] = construir({
      porFirmar: [
        {
          id: 3,
          numero: 14,
          idContrato: 9,
          idPersona: 7,
          nombre: 'Ana Prueba',
          firmarHasta: '2026-12-09',
          firmado: false,
          fecha: '2026-11-30',
        },
      ],
    });
    expect(plazo).toMatchObject({
      titulo: 'Firmar el contrato de Ana Prueba',
      detalle: 'Contrato N° 14: falta guardar la copia firmada',
      fecha: '2026-12-09',
      estado: 'vencido',
      ruta: '/empleados/7/contrato/9',
    });
  });
});

describe('contratos por registrar en la DT (art. 9 bis)', () => {
  it('ya firmado, vence quince días después de su fecha', () => {
    const [plazo] = construir({
      porFirmar: [
        {
          id: 3,
          numero: 14,
          idContrato: 9,
          idPersona: 7,
          nombre: 'Ana Prueba',
          firmarHasta: '2026-12-09',
          firmado: true,
          fecha: '2026-12-01',
        },
      ],
    });
    expect(plazo).toMatchObject({
      titulo: 'Registrar en la DT el contrato de Ana Prueba',
      fecha: '2026-12-16',
    });
  });
});

describe('anexos', () => {
  const plazo = (firmado: boolean) =>
    construir({
      anexos: [
        {
          id: 5,
          numero: 2,
          idContrato: 9,
          idPersona: 7,
          nombre: 'Ana Prueba',
          rige: '2027-01-01',
          firmado,
          fecha: '2026-12-01',
        },
      ],
    })[0];

  it('por firmar, se avisa por la fecha desde la que rige', () => {
    expect(plazo(false)).toMatchObject({
      titulo: 'Firmar el anexo de Ana Prueba',
      fecha: '2027-01-01',
      ruta: '/empleados/7/contrato/9/anexo/5',
    });
  });

  it('ya firmado, se registra en 15 días hábiles, como informa la DT', () => {
    // Sin el feriado del 8 de diciembre.
    expect(plazo(true)).toMatchObject({
      titulo: 'Registrar en la DT el anexo de Ana Prueba',
      fecha: '2026-12-23',
    });
  });
});

describe('contratos por hacer (art. 9)', () => {
  const plazo = (datos: object) =>
    construir({
      porCrear: [
        {
          idContrato: 9,
          idPersona: 7,
          nombre: 'Ana Prueba',
          tipo: 'INDEFINIDO',
          fechaInicio: '2026-12-01',
          fechaTermino: null,
          ...datos,
        },
      ],
    })[0];

  it('quince días desde el ingreso, y lleva a crearlo', () => {
    expect(plazo({})).toMatchObject({
      titulo: 'Hacer el contrato de Ana Prueba',
      fecha: '2026-12-16',
      ruta: '/empleados/7/contrato/9',
    });
  });

  it('cinco días si es por obra o dura menos de treinta', () => {
    expect(plazo({ tipo: 'OBRA_SERVICIO' }).fecha).toBe('2026-12-06');
    expect(plazo({ tipo: 'PLAZO_FIJO', fechaTermino: '2026-12-29' }).fecha).toBe('2026-12-06');
    expect(plazo({ tipo: 'PLAZO_FIJO', fechaTermino: '2026-12-30' }).fecha).toBe('2026-12-16');
  });
});

describe('fechas', () => {
  it('mueve el período a través del año', () => {
    expect(moverPeriodo('2027-01', -3)).toBe('2026-10');
    expect(moverPeriodo('2026-12', 1)).toBe('2027-01');
  });

  it('toma el último día hábil, saltando fin de semana y feriado', () => {
    // 31-12-2027 es viernes; 31-10-2026 es sábado y el 30, hábil.
    expect(ultimoDiaHabil('2027-12')).toBe('2027-12-31');
    expect(ultimoDiaHabil('2026-10')).toBe('2026-10-30');
    expect(ultimoDiaHabil('2027-02')).toBe('2027-02-26');
  });

  it('cuenta tres días hábiles desde que se recibe la licencia (D.S. 3, art. 13)', () => {
    // Jueves 24-12: viernes 25 es feriado; corren 28, 29 y 30.
    expect(plazoLicencia('2026-12-24')).toBe('2026-12-30');
    // Miércoles 30-12: 31, (1 feriado), 4 y 5 de enero.
    expect(plazoLicencia('2026-12-30')).toBe('2027-01-05');
  });
});

describe('declaraciones', () => {
  it('lista Previred y Libro con su plazo, enlace y si ya se enviaron', () => {
    const [previred, libro] = construir({
      declaraciones: [
        {
          periodo: '2026-12',
          idNomina: 'n1',
          sinLiquidaciones: false,
          previredEnviado: true,
          libroEnviado: false,
        },
      ],
    });
    expect(previred).toMatchObject({
      fecha: '2027-01-13',
      titulo: 'Pagar Previred de diciembre',
      estado: 'listo',
      queryParams: { pestana: 'previred', periodo: '2026-12', nominaPeriodoId: 'n1' },
    });
    expect(libro).toMatchObject({
      fecha: '2027-01-22',
      titulo: 'Enviar el Libro de diciembre a la DT',
      estado: 'a-tiempo',
    });
  });

  it('sin liquidaciones enlaza solo al período', () => {
    const [previred] = construir({
      declaraciones: [
        {
          periodo: '2026-11',
          idNomina: null,
          sinLiquidaciones: false,
          previredEnviado: false,
          libroEnviado: false,
        },
      ],
    });
    expect(previred.queryParams).toEqual({ pestana: 'previred', periodo: '2026-11' });
  });
});

describe('sueldos', () => {
  it('nombra el año solo si no es el actual', () => {
    const titulo = (periodo: string) =>
      construir({ sueldos: [{ periodo, nomina: null, pagados: false }] })[0].titulo;
    expect(titulo('2026-05')).toBe('Pagar los sueldos de mayo');
    expect(titulo('2025-12')).toBe('Pagar los sueldos de diciembre de 2025');
  });

  it('sin nómina usa el último día hábil y ofrece crearla', () => {
    const [fila] = construir({ sueldos: [{ periodo: '2026-12', nomina: null, pagados: false }] });
    expect(fila).toMatchObject({
      fecha: '2026-12-31',
      detalle: 'Último día hábil del mes',
      ruta: '/remuneraciones/nominas',
      queryParams: { nueva: '1' },
    });
  });

  it('usa la fecha de pago y lleva a Liquidaciones o a la nómina según su estado', () => {
    const fila = (estado: 'calculada' | 'liquidada', pagados = false) =>
      construir({
        sueldos: [
          {
            periodo: '2026-12',
            nomina: { id: 'n1', estado, fechaPago: '2026-12-28' },
            pagados,
          },
        ],
      })[0];
    expect(fila('calculada')).toMatchObject({
      fecha: '2026-12-28',
      detalle: 'Fecha de pago de la nómina',
      ruta: '/remuneraciones/nominas/n1',
    });
    expect(fila('liquidada', true)).toMatchObject({
      ruta: '/remuneraciones/liquidaciones',
      estado: 'listo',
    });
  });
});

describe('contratos', () => {
  it('lista desde 60 días atrás hasta 90 adelante', () => {
    const termina = (fechaTermino: string) =>
      construir({ contratos: [contrato({ fechaTermino })] });
    expect(termina('2026-10-11')).toHaveLength(1);
    expect(termina('2026-10-10')).toHaveLength(0);
    expect(termina('2027-03-10')).toHaveLength(1);
    expect(termina('2027-03-11')).toHaveLength(0);
  });

  it('avisa que un plazo fijo pasado puede volverse indefinido', () => {
    const [fila] = construir({ contratos: [contrato({ fechaTermino: '2026-12-01' })] });
    expect(fila.titulo).toBe('Terminó el contrato de Ana Prueba');
    expect(fila.detalle).toContain('pasa a indefinido');
    expect(fila.ruta).toBe('/finiquitos');
    expect(fila.queryParams).toEqual({ contrato: '1' });
  });

  it('describe obra o faena y los demás sin hablar de plazo fijo', () => {
    const detalle = (tipo: string | null) =>
      construir({ contratos: [contrato({ tipo })] })[0].detalle;
    expect(detalle('OBRA_SERVICIO')).toContain('Obra o faena');
    expect(detalle(null)).toBe('Revise el contrato antes de esa fecha');
  });

  it('un contrato posterior o indefinido reemplaza al anterior', () => {
    for (const fechaTermino of [null, '2027-12-31']) {
      const contratos = [
        contrato({ fechaTermino: '2026-12-01' }),
        contrato({ idContrato: 2, fechaTermino }),
      ];
      expect(construir({ contratos })).toEqual([]);
    }
  });
});

describe('vacaciones', () => {
  it('sobre el máximo vence en el último aniversario', () => {
    const [fila] = construir({ vacaciones: [vacacion({ sobreMaximo: true, dias: 44.75 })] });
    expect(fila).toMatchObject({
      fecha: '2026-03-01',
      estado: 'vencido',
      detalle: 'Tiene 44,75 días: más de dos períodos',
      queryParams: { contrato: '3' },
    });
  });

  it('con dos períodos usa el próximo aniversario si está a 90 días o menos', () => {
    const [fila] = construir({ vacaciones: [vacacion()] });
    expect(fila.detalle).toBe('Dos períodos acumulados: 32,5 días');
    expect(construir({ vacaciones: [vacacion({ proximoAniversario: '2027-03-11' })] })).toEqual([]);
  });
});

describe('licencias', () => {
  it('no muestra tipo ni diagnóstico y admite sin nombre', () => {
    const [fila] = construir({
      licencias: [{ idLicencia: 5, nombre: null, recibidaEl: '2026-12-09' }],
    });
    expect(fila).toMatchObject({
      titulo: 'Tramitar una licencia médica',
      detalle: 'Tres días hábiles desde que se recibe',
      fecha: '2026-12-14',
    });
  });
});

describe('enlaces', () => {
  const declaracion = (sinLiquidaciones: boolean) =>
    construir({
      declaraciones: [
        {
          periodo: '2026-11',
          idNomina: 'nom-1',
          sinLiquidaciones,
          previredEnviado: false,
          libroEnviado: false,
        },
      ],
    });

  it('sin liquidaciones, el plazo lleva a la nómina del mes', () => {
    for (const item of declaracion(true)) {
      expect(item.ruta).toBe('/remuneraciones/nominas/nom-1');
      expect(item.queryParams).toEqual({});
    }
    expect(declaracion(false)[0].ruta).toBe('/remuneraciones/declaraciones');
  });

  it('la licencia se abre por su id', () => {
    const [item] = construir({
      licencias: [{ idLicencia: 4, nombre: null, recibidaEl: '2026-12-09' }],
    });
    expect(item.queryParams).toEqual({ licencia: '4' });
  });

  it('la nómina nueva se pide con su período', () => {
    const [item] = construir({ sueldos: [{ periodo: '2026-12', nomina: null, pagados: false }] });
    expect(item.queryParams).toEqual({ nueva: '1', periodo: '2026-12' });
  });
});

describe('finiquitos por pagar', () => {
  it('lista cada uno con el plazo legal y enlace a su finiquito', () => {
    const [fila] = construir({
      finiquitos: [{ idContrato: 4, nombre: 'Ana Prueba', plazoPago: '2026-12-09', pagado: false }],
    });
    expect(fila).toMatchObject({
      fecha: '2026-12-09',
      titulo: 'Pagar el finiquito de Ana Prueba',
      detalle: 'Diez días hábiles desde el término',
      tipo: 'Finiquito',
      estado: 'vencido',
      ruta: '/finiquitos',
      queryParams: { contrato: '4' },
    });
  });

  it('reemplaza el aviso de término del contrato y desaparece al pagarse', () => {
    const finiquito = { idContrato: 1, nombre: 'Ana Prueba', plazoPago: '2026-12-29' };
    const titulos = (pagado: boolean) =>
      construir({ contratos: [contrato()], finiquitos: [{ ...finiquito, pagado }] }).map(
        ({ titulo }) => titulo,
      );
    expect(titulos(false)).toEqual(['Pagar el finiquito de Ana Prueba']);
    expect(titulos(true)).toEqual([]);
  });
});

describe('recordatorios', () => {
  const hoy = '2026-12-10';
  const entrada = {
    hoy,
    declaraciones: [],
    sueldos: [],
    contratos: [],
    vacaciones: [],
    licencias: [],
  };

  it('los ordena con los demás y distingue los listos', () => {
    const filas = construirVencimientos({
      ...entrada,
      recordatorios: [
        { id: 2, titulo: 'Segundo', fecha: '2026-12-31', detalle: 'Con detalle', listo: true },
        { id: 1, titulo: 'Primero', fecha: hoy, detalle: null, listo: false },
      ],
    });
    expect(filas.map((f) => [f.titulo, f.detalle, f.estado, f.idRecordatorio])).toEqual([
      ['Primero', 'Recordatorio propio', 'hoy', 1],
      ['Segundo', 'Con detalle', 'listo', 2],
    ]);
  });

  it('pide qué hacer y una fecha entre hoy y dos años', () => {
    const errores = (titulo: string, fecha: string) =>
      erroresRecordatorio({ titulo, fecha, detalle: '' }, hoy);
    expect(topeRecordatorio(hoy)).toBe('2028-12-10');
    expect(errores('x', hoy)).toEqual({});
    expect(errores(' ', '')).toEqual({
      titulo: 'Escriba qué hay que hacer.',
      fecha: 'Indique una fecha desde hoy.',
    });
    expect(errores('x', '2026-12-09').fecha).toBe('Indique una fecha desde hoy.');
    expect(errores('x', '2028-12-11').fecha).toContain('dos años');
  });
});
