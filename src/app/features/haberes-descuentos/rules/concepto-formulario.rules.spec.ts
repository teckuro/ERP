import { describe, expect, it } from 'vitest';

import { codigoFicticio, conceptoFicticio } from '../testing/conceptos.fixtures';
import {
  clasificacionDelLibro,
  codigoDesdeNombre,
  codigosParaGrupo,
  datosDeConcepto,
  datosParaCambiarEstado,
  formularioDesdeConcepto,
  formularioNuevoConcepto,
  grupoDeConcepto,
  validarConcepto,
} from './concepto-formulario.rules';

const HOY = new Date(2026, 11, 24);

describe('concepto-formulario.rules', () => {
  it('ubica cada tipo en su pestaña; sin tipo, con los haberes', () => {
    expect(grupoDeConcepto('DESCUENTO')).toBe('descuento');
    expect(grupoDeConcepto('APORTE_EMPLEADOR')).toBe('aporte');
    expect(grupoDeConcepto(null)).toBe('haber');
  });

  // Suplemento del Libro de Remuneraciones Electrónico (DT): totales 5210, 5220, 5230 y 5240.
  it.each([
    ['2103', true, true],
    ['2201', true, false],
    ['2301', false, false],
    ['2417', false, true],
  ])('el código %s es imponible %s y tributable %s', (codigo, imponible, tributable) => {
    expect(clasificacionDelLibro(codigo)).toEqual({ imponible, tributable });
  });

  it('los descuentos y aportes no tienen esa clasificación', () => {
    expect(clasificacionDelLibro('3110')).toBeNull();
    expect(clasificacionDelLibro(null)).toBeNull();
  });

  it('ofrece solo los códigos del tipo', () => {
    const catalogo = ['1101', '2103', '3110', '4151'].map((c, i) => codigoFicticio(i, c));
    const codigos = (grupo: 'haber' | 'descuento' | 'aporte') =>
      codigosParaGrupo(catalogo, grupo).map((codigo) => codigo.codigoLre);
    expect(codigos('haber')).toEqual(['2103']);
    expect(codigos('descuento')).toEqual(['3110']);
    expect(codigos('aporte')).toEqual(['4151']);
  });

  describe('validarConcepto', () => {
    const nuevo = { ...formularioNuevoConcepto('haber'), nombre: 'Bono de ruta', idCatalogoLre: 3 };

    it('acepta uno completo', () => {
      expect(validarConcepto(nuevo, [conceptoFicticio()], null)).toEqual({});
    });

    it('pide nombre y código', () => {
      const errores = validarConcepto(formularioNuevoConcepto('haber'), [], null);
      expect(errores.nombre).toBe('Escriba el nombre.');
      expect(errores.idCatalogoLre).toContain('Elija el código');
    });

    it('no repite nombres, aunque cambien tildes o mayúsculas, salvo el propio', () => {
      const otro = conceptoFicticio({ nombre: 'Comisión' });
      expect(validarConcepto({ ...nuevo, nombre: ' COMISION ' }, [otro], null).nombre).toBe(
        'Ya existe un concepto con ese nombre.',
      );
      expect(validarConcepto(formularioDesdeConcepto(otro), [otro], otro)).toEqual({});
    });

    it('el sueldo base va en la ficha', () => {
      expect(validarConcepto({ ...nuevo, nombre: 'Sueldo base' }, [], null).nombre).toContain(
        'ficha',
      );
    });

    it('no exige código al que no lo lleva', () => {
      const derivado = conceptoFicticio({ idCatalogoLre: null, estrategiaLre: 'NO_EXPORTABLE' });
      expect(validarConcepto(formularioDesdeConcepto(derivado), [], derivado)).toEqual({});
    });

    it('revisa las fechas y el orden', () => {
      const errores = validarConcepto(
        { ...nuevo, desde: '2026-12-02', hasta: '2026-12-01', orden: '-1' },
        [],
        null,
      );
      expect(errores.hasta).toBeTruthy();
      expect(errores.orden).toBeTruthy();
    });
  });

  it('crea el código interno desde el nombre, sin repetir', () => {
    expect(codigoDesdeNombre('Bono de ruta (año 1)', [])).toBe('BONO_DE_RUTA_ANO_1');
    expect(codigoDesdeNombre('Bono', ['bono', 'BONO_2'])).toBe('BONO_3');
    expect(codigoDesdeNombre('¿?', [])).toBe('CONCEPTO');
  });

  describe('datosDeConcepto', () => {
    it('las marcas de un haber deciden las cotizaciones y el impuesto por separado', () => {
      const formulario = {
        ...formularioNuevoConcepto('haber'),
        nombre: '  Bono   de ruta ',
        imponible: false,
        tributable: true,
      };
      expect(datosDeConcepto(formulario, null, [])).toMatchObject({
        codigo: 'BONO_DE_RUTA',
        nombre: 'Bono de ruta',
        tipo: 'HABER',
        naturaleza: 'NO_IMPONIBLE',
        imponible: false,
        tributable: true,
        afectaAfp: false,
        afectaSalud: false,
        afectaAfc: false,
        afectaLiquido: true,
        vigente: true,
      });
    });

    it('un descuento nuevo no toca las cotizaciones', () => {
      const datos = datosDeConcepto(formularioNuevoConcepto('descuento'), null, []);
      expect(datos).toMatchObject({ tipo: 'DESCUENTO', imponible: false, tributable: false });
    });

    it('al editar conserva lo que no se muestra', () => {
      const automatico = conceptoFicticio({
        codigoMotor: 'AFP',
        calculoAutomatico: true,
        afectaAfp: false,
        afectaSis: true,
      });
      const datos = datosDeConcepto(formularioDesdeConcepto(automatico), automatico, []);
      expect(datos).toMatchObject({
        codigo: 'COMISIONES',
        codigoMotor: 'AFP',
        calculoAutomatico: true,
        afectaAfp: false,
        afectaSis: true,
      });
      const descuento = conceptoFicticio({ tipo: 'DESCUENTO', naturaleza: 'IMPONIBLE' });
      expect(datosDeConcepto(formularioDesdeConcepto(descuento), descuento, [])).toMatchObject({
        naturaleza: 'IMPONIBLE',
        imponible: true,
      });
    });
  });

  it('desactivar solo apaga; activar uno vencido le quita el término', () => {
    const vencido = conceptoFicticio({ vigenciaInicio: '2026-01-01', vigenciaFin: '2026-06-30' });
    expect(datosParaCambiarEstado(vencido, false, HOY)).toMatchObject({
      vigente: false,
      vigenciaFin: '2026-06-30',
    });
    expect(datosParaCambiarEstado(vencido, true, HOY)).toMatchObject({
      vigente: true,
      vigenciaInicio: '2026-01-01',
      vigenciaFin: null,
    });
    const apagado = conceptoFicticio({ vigente: false, vigenciaFin: '2027-06-30' });
    expect(datosParaCambiarEstado(apagado, true, HOY).vigenciaFin).toBe('2027-06-30');
  });
});
