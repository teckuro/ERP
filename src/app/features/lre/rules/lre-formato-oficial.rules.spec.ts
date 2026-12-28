import {
  LRE_FORMATO_OFICIAL_DT,
  generarFormatoOficialLre,
  nombreArchivoOficialLre,
  normalizarRutLre,
} from './lre-formato-oficial.rules';
import { columnasLre, LRE_COLUMNAS_OFICIALES } from './lre-columnas-oficiales';
import { construirBorradorLre } from './lre-export.rules';
import type { LreBorradorExport } from '../models/lre-export.model';

describe('lre-formato-oficial.rules', () => {
  const borrador: LreBorradorExport = {
    periodo: '2026-06',
    empresaNombre: 'Demo',
    idNominaPeriodo: 'nom-1',
    idLiquidacionPeriodo: 10,
    versionLiquidacion: 2,
    totalTrabajadores: 1,
    conceptosSinCodigoLre: 0,
    listoParaEnvio: true,
    lineas: [
      {
        rut: '11.111.111-1',
        nombreTrabajador: 'Ana Pérez',
        codigoLre: '2101',
        nombreConcepto: 'Sueldo',
        monto: 800000,
        tipo: 'haber',
      },
      {
        rut: '11.111.111-1',
        nombreTrabajador: 'Ana Pérez',
        codigoLre: '3141',
        nombreConcepto: 'AFP',
        monto: 80000,
        tipo: 'descuento',
      },
      {
        rut: '11.111.111-1',
        nombreTrabajador: 'Ana Pérez',
        codigoLre: '3161',
        nombreConcepto: 'Impuesto',
        monto: 20000,
        tipo: 'descuento',
      },
    ],
  };

  it('genera headers oficiales y una fila por trabajador con ;', () => {
    const csv = generarFormatoOficialLre(borrador);
    const lineas = csv.split('\r\n');
    expect(LRE_FORMATO_OFICIAL_DT).toBe('LRE-OFICIAL-DT-v1');
    const columnas = columnasLre(borrador.periodo);
    expect(lineas[0]).toBe(columnas.join(';'));
    expect(lineas).toHaveLength(2);
    expect(lineas[0].split(';')).toHaveLength(columnas.length);

    const cols = lineas[1].split(';');
    const idx = (codigo: string) => columnas.indexOf(codigo);
    expect(cols[idx('1101')]).toBe('11111111-1');
    expect(cols[idx('2101')]).toBe('800000');
    expect(cols[idx('3141')]).toBe('80000');
    expect(cols[idx('3161')]).toBe('20000');
    expect(cols[idx('5210')]).toBe('800000');
    expect(cols[idx('5201')]).toBe('800000');
    expect(cols[idx('5341')]).toBe('80000');
    expect(cols[idx('5361')]).toBe('20000');
    expect(cols[idx('5301')]).toBe('100000');
    expect(cols[idx('5501')]).toBe('700000');
  });

  it('desde 2025-08 agrega 1122 a 1124 después del 1118; antes queda igual', () => {
    const cabecera = (periodo: string) =>
      generarFormatoOficialLre({ ...borrador, periodo }).split('\r\n')[0];

    expect(cabecera('2025-07')).toBe(LRE_COLUMNAS_OFICIALES.join(';'));
    expect(cabecera('2025-08')).toContain(';1118;1122;1123;1124;1154;');
    expect(columnasLre('2025-08')).toHaveLength(LRE_COLUMNAS_OFICIALES.length + 6);
  });

  it('ejemplo 1 del manual (octubre de 2026, $1.000.000): 35.000 en el 5410', () => {
    const concepto = (codigoLre: string, monto: number, tipo = 'cotizacion') =>
      ({ codigoLre, nombre: codigoLre, monto, tipo }) as never;
    const archivo = generarFormatoOficialLre(
      construirBorradorLre({
        periodo: '2026-10',
        empresaNombre: 'Demo',
        idLiquidacionPeriodo: 1,
        versionLiquidacion: 1,
        trabajadores: [
          {
            trabajador: {
              idLiquidacionTrabajador: 1,
              rut: '11.111.111-1',
              nombreTrabajador: 'Ana Prueba',
            } as never,
            conceptos: [
              concepto('2101', 1_000_000, 'haber'),
              concepto('4155', 17_800),
              concepto('4158', 9_000),
              concepto('4159', 7_200),
              concepto('4160', 1_000),
            ],
          },
        ],
      }),
    );
    const [cabecera, fila] = archivo.split('\r\n').map((linea) => linea.split(';'));
    const valor = (codigo: string) => fila[cabecera.indexOf(codigo)];

    expect(['4155', '4158', '4159', '4160', '5410'].map(valor)).toEqual([
      '17800',
      '9000',
      '7200',
      '1000',
      '35000',
    ]);
  });

  it('resta las diferencias a la baja en su columna y en los totales (M20)', () => {
    const [linea] = borrador.lineas;
    const archivo = generarFormatoOficialLre({
      ...borrador,
      lineas: [...borrador.lineas, { ...linea, monto: -50_000 }],
    });
    const [cabecera, fila] = archivo.split('\r\n').map((l) => l.split(';'));
    const valor = (codigo: string) => fila[cabecera.indexOf(codigo)];
    expect(['2101', '5201', '5501'].map(valor)).toEqual(['750000', '750000', '650000']);
  });

  it('una columna que queda en negativo impide declarar y dice cuál es (M20)', () => {
    const trabajador = (monto: number) =>
      construirBorradorLre({
        periodo: '2026-06',
        empresaNombre: 'Demo',
        idLiquidacionPeriodo: 1,
        versionLiquidacion: 1,
        trabajadores: [
          {
            trabajador: {
              idLiquidacionTrabajador: 1,
              rut: '11.111.111-1',
              nombreTrabajador: 'Ana Prueba',
            } as never,
            conceptos: [
              { codigoLre: '2101', nombre: 'Sueldo', monto: 100_000, tipo: 'haber' },
              { codigoLre: '2110', nombre: 'Bono', monto, tipo: 'haber' },
            ] as never,
          },
        ],
      });
    const malo = trabajador(-10_000);
    expect(malo.trabajadores![0].pendientes.map((p) => p.codigo)).toEqual(['2110']);
    expect(malo.trabajadores![0].pendientes[0].motivo).toContain('Bono');
    // `listoParaEnvioDt` no deja declarar mientras haya personas con pendientes.
    expect(malo.trabajadoresConPendientes).toBe(1);
    expect(trabajador(10_000).trabajadores![0].pendientes).toEqual([]);
  });

  it('nombra el archivo rutempleador_aaaamm', () => {
    expect(nombreArchivoOficialLre('2026-06', '76.123.456-7')).toBe('76123456-7_202606.csv');
    expect(normalizarRutLre('11.111.111-1')).toBe('11111111-1');
  });
});
