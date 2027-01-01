import {
  codigoAfpLre,
  codigoComunaLre,
  codigoIpsLre,
  codigoJornadaLre,
  codigoRegionDesdeComuna,
  codigoSaludLre,
  construirIdentificacionLre,
  fechaLre,
  type LreDatosTrabajador,
} from './lre-identificacion.rules';
import { generarFormatoOficialLre } from './lre-formato-oficial.rules';
import { columnasLre } from './lre-columnas-oficiales';
import { construirBorradorLre, listoParaEnvioDt } from './lre-export.rules';

const trabajadorCompleto: LreDatosTrabajador = {
  rut: '11.111.111-1',
  fechaIngreso: '2024-03-01',
  fechaRetiro: null,
  tipoPrevision: 'AFP',
  regimenPrevisionalNombre: 'AFP',
  afpNombre: 'AFP Provida',
  saludTipo: 'FONASA',
  saludNombre: 'Fonasa',
  seguroCesantia: true,
  cargas: 0,
  tipoJornadaNombre: 'COMPLETA',
  tipoTrabajadorNombre: 'Activo (no pensionado)',
  diasTrabajados: 30,
  diasLicencia: 0,
};

const empresa = { comuna: 'Ñuñoa', codigoCcafPrevired: '02', codigoMutualPrevired: '01' };

describe('lre-identificacion.rules', () => {
  it('traduce comunas, regiones, AFP, salud y jornada a los códigos de la DT', () => {
    expect(codigoComunaLre('ÑUÑOA')).toBe(13120);
    expect(codigoComunaLre('Vina del Mar')).toBe(5109);
    expect(codigoComunaLre('Quilpué')).toBe(5801);
    expect(codigoComunaLre('Comuna inventada')).toBeNull();
    expect(codigoRegionDesdeComuna(13120)).toBe(13);
    expect(codigoRegionDesdeComuna(1101)).toBe(1);
    expect(codigoAfpLre({ tipoPrevision: 'AFP', regimenPrevisionalNombre: null, afpNombre: 'Habitat' })).toBe('14');
    expect(codigoAfpLre({ tipoPrevision: 'AFP', regimenPrevisionalNombre: null, afpNombre: 'AFP Uno' })).toBe('19');
    expect(codigoAfpLre({ tipoPrevision: 'NINGUNA', regimenPrevisionalNombre: 'Sin institución', afpNombre: null })).toBe('100');
    expect(codigoSaludLre('FONASA', null)).toBe('102');
    expect(codigoSaludLre('ISAPRE', 'Isapre Banmédica')).toBe('3');
    expect(codigoSaludLre('ISAPRE', 'Isapre desconocida')).toBeNull();
    expect(codigoJornadaLre('COMPLETA')).toBe('101');
    expect(codigoJornadaLre('PARCIAL')).toBe('201');
    expect(fechaLre('2024-03-01T00:00:00')).toBe('01/03/2024');
  });

  it('arma las columnas 11xx sin pendientes cuando la ficha está completa', () => {
    const r = construirIdentificacionLre({ periodo: '2026-05', trabajador: trabajadorCompleto, empresa });
    expect(r.pendientes).toEqual([]);
    expect(r.valores.get('1101')).toBe('11111111-1');
    expect(r.valores.get('1102')).toBe('01/03/2024');
    expect(r.valores.get('1105')).toBe('13');
    expect(r.valores.get('1106')).toBe('13120');
    expect(r.valores.get('1107')).toBe('101');
    expect(r.valores.get('1141')).toBe('6');
    expect(r.valores.get('1143')).toBe('102');
    expect(r.valores.get('1151')).toBe('1');
    expect(r.valores.get('1110')).toBe('2');
    expect(r.valores.get('1152')).toBe('1');
    expect(r.valores.get('1114')).toBe('D');
    expect(r.valores.get('1115')).toBe('30');
  });

  it('1146: técnico extranjero exento, sin AFP ni salud y sin impedir el envío', () => {
    const r = construirIdentificacionLre({
      periodo: '2026-09',
      trabajador: { ...trabajadorCompleto, tecnicoExtranjeroExento: true },
      empresa,
    });
    const comun = construirIdentificacionLre({ periodo: '2026-09', trabajador: trabajadorCompleto, empresa });

    expect(['1146', '1141', '1143', '1123', '1151'].map((c) => r.valores.get(c))).toEqual([
      '1', '100', '', '0', '1',
    ]);
    expect(r.pendientes).toEqual([]);
    expect(r.avisos.some((a) => a.includes('1143'))).toBe(true);
    expect(r.avisos.some((a) => a.includes('3146'))).toBe(true);
    const conCotizacion = construirIdentificacionLre({
      periodo: '2026-09',
      trabajador: { ...trabajadorCompleto, tecnicoExtranjeroExento: true },
      empresa,
      codigosConMonto: new Set(['3146']),
    });
    expect(conCotizacion.avisos.some((a) => a.includes('3146'))).toBe(false);
    expect(comun.avisos.some((a) => a.includes('3146'))).toBe(false);
    expect(comun.valores.get('1146')).toBe('0');
  });

  it('1107: quien está excluido del límite de jornada va con 701, no como jornada completa', () => {
    const r = construirIdentificacionLre({
      periodo: '2026-05',
      trabajador: { ...trabajadorCompleto, excluidoLimiteJornada: true },
      empresa,
    });
    expect(r.valores.get('1107')).toBe('701');
  });

  it('sin caja o mutual confirmadas no informa «sin caja» ni ISL: quedan pendientes', () => {
    const r = construirIdentificacionLre({
      periodo: '2026-05',
      trabajador: trabajadorCompleto,
      empresa: { ...empresa, codigoCcafPrevired: null, codigoMutualPrevired: null },
    });
    expect(r.pendientes.map((p) => p.codigo)).toEqual(['1110', '1152']);
    expect(r.valores.get('1110')).toBe('');
    expect(r.valores.get('1152')).toBe('');

    const sinCaja = construirIdentificacionLre({
      periodo: '2026-05',
      trabajador: trabajadorCompleto,
      empresa: { ...empresa, codigoCcafPrevired: '00' },
    });
    expect(sinCaja.pendientes).toEqual([]);
    expect(sinCaja.valores.get('1110')).toBe('0');
  });

  it.each([
    [1, 'A', 'A'],
    [2, null, 'S'],
    [0, 'A', 'D'],
  ])('1114: con %i cargas y tramo %s informa %s', (cargas, tramoAsignacionFamiliar, letra) => {
    const trabajador = { ...trabajadorCompleto, cargas, tramoAsignacionFamiliar };
    const { valores } = construirIdentificacionLre({ periodo: '2026-05', trabajador, empresa });
    expect(valores.get('1114')).toBe(letra);
  });

  it('1111 a 1113: separa las cargas simples, maternales e inválidas', () => {
    const trabajador = {
      ...trabajadorCompleto,
      cargas: 4,
      cargasMaternales: 1,
      cargasInvalidas: 1,
      tramoAsignacionFamiliar: 'A',
    };
    const { valores } = construirIdentificacionLre({ periodo: '2026-05', trabajador, empresa });
    expect(['1111', '1112', '1113'].map((c) => valores.get(c))).toEqual(['2', '1', '1']);
  });

  it('sin días en la liquidación los calcula: ingreso y retiro, ausencias y licencias', () => {
    const r = construirIdentificacionLre({
      periodo: '2026-05',
      trabajador: { ...trabajadorCompleto, diasTrabajados: null, diasLicencia: 4, diasAusencia: 2 },
      empresa,
    });
    // Con licencia manda el largo real del mes (31): 31 - 4 - 2.
    expect(r.valores.get('1115')).toBe('25');
    expect(r.valores.get('1116')).toBe('4');
    expect(r.pendientes.some((p) => p.codigo === '1115')).toBe(false);

    const ingresoAMitad = construirIdentificacionLre({
      periodo: '2026-05',
      trabajador: { ...trabajadorCompleto, diasTrabajados: null, fechaIngreso: '2026-05-21' },
      empresa,
    });
    expect(ingresoAMitad.valores.get('1115')).toBe('11');
  });

  it.each([
    ['31 días con 10 de licencia', '2026-05', 10, {}, '21', '10'],
    ['febrero de 28 con 10 de licencia', '2026-02', 10, {}, '18', '10'],
    ['licencia todo un mes de 31', '2026-05', 31, {}, '0', '31'],
    ['licencia más larga que el mes', '2026-02', 30, {}, '0', '28'],
    ['licencia y 2 ausencias', '2026-05', 10, { diasAusencia: 2 }, '19', '10'],
    ['ingreso el 21 con 3 de licencia', '2026-05', 3, { fechaIngreso: '2026-05-21' }, '8', '3'],
    ['retiro el 15 con 5 de licencia', '2026-05', 5, { fechaRetiro: '2026-05-15', causalTerminoLre: 4 }, '10', '5'],
  ])('1115 y 1116 con licencia: %s', (_, periodo, diasLicencia, cambios, esperado1115, esperado1116) => {
    const r = construirIdentificacionLre({
      periodo,
      // Con licencia no vale el valor guardado, que está en base 30.
      trabajador: { ...trabajadorCompleto, diasTrabajados: 20, diasLicencia, ...cambios },
      empresa,
    });
    expect(r.valores.get('1115')).toBe(esperado1115);
    expect(r.valores.get('1116')).toBe(esperado1116);
  });

  it('sin licencia usa los días trabajados guardados en la liquidación', () => {
    const r = construirIdentificacionLre({
      periodo: '2026-05',
      trabajador: { ...trabajadorCompleto, diasTrabajados: 18, diasAusencia: 2 },
      empresa,
    });
    expect(r.valores.get('1115')).toBe('18');
  });

  it('1104: informa la causal de término del contrato cuando termina en el período', () => {
    const conCausal = construirIdentificacionLre({
      periodo: '2026-05',
      trabajador: { ...trabajadorCompleto, fechaRetiro: '2026-05-31', causalTerminoLre: 4 },
      empresa,
    });
    expect(conCausal.valores.get('1103')).toBe('31/05/2026');
    expect(conCausal.valores.get('1104')).toBe('4');
    expect(conCausal.pendientes).toEqual([]);

    const causalInvalida = construirIdentificacionLre({
      periodo: '2026-05',
      trabajador: { ...trabajadorCompleto, fechaRetiro: '2026-05-31', causalTerminoLre: 9 },
      empresa,
    });
    expect(causalInvalida.valores.get('1104')).toBe('');
    expect(causalInvalida.pendientes.map((p) => p.codigo)).toEqual(['1104']);

    const terminaOtroMes = construirIdentificacionLre({
      periodo: '2026-05',
      trabajador: { ...trabajadorCompleto, fechaRetiro: '2026-08-31', causalTerminoLre: 6 },
      empresa,
    });
    expect(terminaOtroMes.valores.get('1103')).toBe('');
    expect(terminaOtroMes.valores.get('1104')).toBe('');
  });

  it('1142: traduce la ex caja y el régimen IPS a la Tabla N°10 de la DT', () => {
    expect(codigoIpsLre('Bancaria', 'Régimen 1')).toBe(1);
    expect(codigoIpsLre('Canaempu: Periodistas', 'Régimen 11')).toBe(24);
    expect(codigoIpsLre('EMPART', '6')).toBe(89);
    expect(codigoIpsLre('Hipica Nacional', 'Régimen 4')).toBe(94);
    expect(codigoIpsLre('Triomar', 'Régimen 4')).toBe(110);
    expect(codigoIpsLre('Bancaria', 'Régimen 99')).toBeNull();
    expect(codigoIpsLre(null, 'Régimen 1')).toBeNull();

    const ips = { ...trabajadorCompleto, tipoPrevision: 'IPS', regimenPrevisionalNombre: 'IPS', afpNombre: null };
    const conCaja = construirIdentificacionLre({
      periodo: '2026-05',
      trabajador: { ...ips, exCajaNombre: 'Empart', regimenExCajaNombre: 'Régimen 4' },
      empresa,
    });
    expect(conCaja.valores.get('1141')).toBe('100');
    expect(conCaja.valores.get('1142')).toBe('88');
    expect(conCaja.pendientes).toEqual([]);

    const sinCaja = construirIdentificacionLre({ periodo: '2026-05', trabajador: ips, empresa });
    expect(sinCaja.valores.get('1142')).toBe('');
    expect(sinCaja.pendientes.map((p) => p.codigo)).toEqual(['1142']);

    expect(construirIdentificacionLre({ periodo: '2026-05', trabajador: trabajadorCompleto, empresa }).valores.get('1142')).toBe('0');
  });

  const reforma = (
    cambios: Partial<LreDatosTrabajador> = {},
    periodo = '2026-10',
    topeImponible: number | null = null,
  ) =>
    construirIdentificacionLre({
      periodo,
      // El nombre real del tipo de trabajador en la base.
      trabajador: { ...trabajadorCompleto, tipoTrabajadorNombre: 'DEPENDIENTE', ...cambios },
      empresa: { ...empresa, topeImponible },
    });
  const campos = (r: ReturnType<typeof reforma>, ...codigos: string[]) =>
    codigos.map((codigo) => r.valores.get(codigo));

  it('1122: ejemplo A.1.1 del manual (1.200.000 y 10 días) llega al archivo', () => {
    const identificacion = reforma({ diasLicencia: 10, rentaImponibleMesAnterior: 1_200_000 });
    expect(identificacion.avisos).toEqual([]);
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
              { codigoLre: '2101', nombre: 'Sueldo', monto: 800_000, tipo: 'haber' } as never,
            ],
            identificacion,
          },
        ],
      }),
    );
    const [cabecera, fila] = archivo.split('\r\n').map((linea) => linea.split(';'));
    expect(fila[cabecera.indexOf('1122')]).toBe('400000');
    expect(fila[cabecera.indexOf('5410')]).toBe('');
  });

  it('1122: respeta el tope y queda vacío sin licencia, sin AFP o sin renta anterior', () => {
    const licencia = { diasLicencia: 10, rentaImponibleMesAnterior: 1_200_000 };
    expect(campos(reforma({ ...licencia, baseImponible: 800_000 }, '2026-10', 1_000_000), '1122'))
      .toEqual(['200000']);
    expect(campos(reforma(), '1122')).toEqual(['']);

    const sinAfp = reforma({
      ...licencia,
      fechaIngreso: '2026-01-05',
      tipoPrevision: 'IPS',
      regimenPrevisionalNombre: 'IPS',
      afpNombre: null,
    });
    expect(campos(sinAfp, '1122', '1123', '1124')).toEqual(['', '0', '']);
    expect(sinAfp.avisos).toEqual([]);

    // Pensionados y mayores de 65 no cotizan al Fondo: no hay base que informar ni aviso.
    for (const exento of [{ pensionado: true }, { fechaNacimiento: '1961-09-15' }]) {
      const r = reforma({ ...licencia, ...exento, rentaImponibleMesAnterior: null });
      expect(campos(r, '1122', '1123')).toEqual(['', '1']);
      expect(r.avisos).toEqual([]);
    }

    const sinRenta = reforma({ diasLicencia: 10 });
    expect(campos(sinRenta, '1122')).toEqual(['']);
    expect(sinRenta.avisos).toEqual([expect.stringContaining('1122')]);
    expect(sinRenta.pendientes).toEqual([]);
  });

  it('1122: una rectificación o un anticipo no informan la base ni avisan', () => {
    const { valores, avisos } = construirIdentificacionLre({
      periodo: '2026-10',
      trabajador: { ...trabajadorCompleto, diasLicencia: 10, fechaIngreso: '2025-07-31' },
      empresa,
      soloDiferencias: true,
    });
    expect(valores.get('1122')).toBe('');
    expect(avisos).toEqual([]);
  });

  it('1123 y 1124: en AFP informa 01/08/2025 y avisa si ingresó desde esa fecha', () => {
    const antiguo = reforma({ fechaIngreso: '2025-07-31' });
    expect(campos(antiguo, '1123', '1124')).toEqual(['1', '01/08/2025']);
    expect(antiguo.avisos).toEqual([]);

    const nuevo = reforma({ fechaIngreso: '2025-08-01' });
    expect(campos(nuevo, '1124')).toEqual(['01/08/2025']);
    expect(nuevo.avisos).toEqual([expect.stringContaining('primer trabajo con AFP')]);
    expect(nuevo.pendientes).toEqual([]);
  });

  it.each([
    ['sin condiciones', {}, ['0', '0']],
    ['pensionado por vejez', { pensionado: true }, ['0', '1']],
    ['invalidez parcial', { pensionadoInvalidezParcial: true }, ['3', '0']],
    ['invalidez total', { pensionado: true, pensionadoInvalidezTotal: true }, ['2', '0']],
    ['activo por el nombre', { tipoTrabajadorNombre: 'Activo (no pensionado)' }, ['0', '0']],
    ['por el nombre del tipo', { tipoTrabajadorNombre: 'Pensionado' }, ['0', '1']],
  ])('1108 y 1109: %s', (_, cambios, esperado) => {
    expect(campos(reforma(cambios), '1108', '1109')).toEqual(esperado);
  });

  it('antes de 2025-08 no informa 1122 a 1124 ni usa las condiciones', () => {
    const r = reforma(
      { pensionado: true, diasLicencia: 3, fechaIngreso: '2025-07-01' },
      '2025-07',
    );
    expect(campos(r, '1109', '1122', '1123', '1124')).toEqual(['0', undefined, undefined, undefined]);
    expect(r.avisos).toEqual([]);
  });

  it('informa pendientes en vez de inventar datos', () => {
    const r = construirIdentificacionLre({
      periodo: '2026-05',
      trabajador: {
        ...trabajadorCompleto,
        fechaIngreso: null,
        fechaRetiro: '2026-05-20',
        tipoJornadaNombre: null,
        saludTipo: 'ISAPRE',
        saludNombre: 'Isapre nueva',
      },
      empresa: { ...empresa, comuna: null },
    });
    expect(r.pendientes.map((p) => p.codigo).sort()).toEqual(['1102', '1104', '1106', '1107', '1143']);
    expect(r.valores.get('1103')).toBe('20/05/2026');
  });

  it('el archivo DT lleva la identificación y solo queda listo sin pendientes', () => {
    const trabajador = {
      idLiquidacionTrabajador: 1,
      rut: '11.111.111-1',
      nombreTrabajador: 'Ana Pérez',
      baseImponible: 800000,
      totalHaberes: 800000,
      totalDescuentos: 80000,
      liquidoPagar: 720000,
      diasTrabajados: 30,
    } as never;
    const conceptos = [
      { codigoLre: '2101', nombre: 'Sueldo base', monto: 800000, tipo: 'haber' },
      { codigoLre: '3141', nombre: 'AFP', monto: 80000.4, tipo: 'descuento' },
    ] as never;
    const identificacion = construirIdentificacionLre({ periodo: '2026-05', trabajador: trabajadorCompleto, empresa });

    const borrador = construirBorradorLre({
      periodo: '2026-05',
      empresaNombre: 'Demo',
      idLiquidacionPeriodo: 1,
      versionLiquidacion: 1,
      trabajadores: [{ trabajador, conceptos, identificacion }],
    });
    expect(listoParaEnvioDt(borrador)).toBe(true);
    expect(borrador.trabajadores?.[0].cotizacionAfp).toBe(80000);
    expect(borrador.lineas[1].monto).toBe(80000);

    const cols = generarFormatoOficialLre(borrador).split('\r\n')[1].split(';');
    const idx = (codigo: string) => columnasLre('2026-05').indexOf(codigo);
    expect(cols[idx('1102')]).toBe('01/03/2024');
    expect(cols[idx('1106')]).toBe('13120');
    expect(cols[idx('1141')]).toBe('6');
    expect(cols[idx('2101')]).toBe('800000');

    const sinIdentificacion = construirBorradorLre({
      periodo: '2026-05',
      empresaNombre: 'Demo',
      idLiquidacionPeriodo: 1,
      versionLiquidacion: 1,
      trabajadores: [{ trabajador, conceptos }],
    });
    expect(sinIdentificacion.listoParaEnvio).toBe(true);
    expect(listoParaEnvioDt(sinIdentificacion)).toBe(false);
  });
});
