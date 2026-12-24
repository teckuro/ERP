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
import { LRE_COLUMNAS_OFICIALES } from './lre-columnas-oficiales';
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
    const idx = (codigo: string) => LRE_COLUMNAS_OFICIALES.indexOf(codigo);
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
