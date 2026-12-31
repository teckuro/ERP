import { describe, expect, it } from 'vitest';

import type { ParametrosVista } from '../models/parametros-vista.model';
import {
  evaluarCompletitudParametrosMensual,
  OBSERVACION_SIN_CAJA,
} from '../rules/parametros-completitud.rules';
import {
  catalogosCompletos,
  clienteConfig,
  crearVista,
  parametroOficial,
} from '../testing/parametros.fixtures';
import {
  avisoParametros,
  FILA_USO,
  filasParametros,
  nombreCaja,
  nombreMutual,
  type SituacionParametros,
} from './parametros-vista.presenter';

const buscar = (vista: ParametrosVista, nombre: string) =>
  filasParametros(vista).find((fila) => fila.nombre === nombre);
const corta = (texto = '') => texto.replaceAll('\u00a0', ' ');

describe('filasParametros', () => {
  it('compara con el mes anterior y marca lo que cambió', () => {
    const vista = crearVista();
    expect(buscar(vista, 'UF')).toMatchObject({
      anterior: '$37.900,00',
      actual: '$38.000,00',
      estado: 'cambio',
    });
    expect(buscar(vista, 'UTM')).toMatchObject({ actual: '$69.000', estado: 'igual' });
    expect(corta(buscar(vista, 'Tope AFP y salud')?.actual)).toBe('87,8 UF');
  });

  it('sin datos oficiales no muestra nada', () => {
    const vista = crearVista();
    vista.actual.oficial = null;
    expect(filasParametros(vista)).toEqual([]);
  });

  it('distingue lo que falta cargar de lo que nunca vino', () => {
    const vista = crearVista();
    vista.actual.oficial = parametroOficial({ sis: null, topeIpsUf: null });
    vista.anterior.oficial = parametroOficial({ topeIpsUf: null });
    expect(buscar(vista, 'SIS, paga la empresa')).toMatchObject({ actual: '—', estado: 'falta' });
    expect(buscar(vista, 'Tope ex INP (IPS)')).toBeUndefined();
  });

  it('sin mes anterior el dato está vigente, no cambiado', () => {
    const vista = crearVista();
    vista.anterior = { ...vista.anterior, oficial: null, config: null };
    expect(buscar(vista, 'UF')).toMatchObject({ anterior: '—', estado: 'vigente' });
  });

  it('la AFP suma la comisión y omite las que ya no están vigentes', () => {
    const vista = crearVista();
    const [habitat] = vista.actual.catalogos.afp;
    vista.actual.catalogos.afp = [habitat, { ...habitat, nombre: 'AFP Antigua', vigente: false }];
    const fila = buscar(vista, 'Habitat');
    expect(corta(fila?.actual)).toBe('11,27 %');
    expect(corta(fila?.detalle)).toBe('Del trabajador: 10 % más 1,27 % de comisión');
    expect(buscar(vista, 'Antigua')).toBeUndefined();
  });

  describe('aportes de la reforma (Ley 21.735)', () => {
    // Tasas de Previred: julio, agosto y septiembre de 2026.
    const vistaReforma = (
      actual: string,
      sis: number | null,
      anterior: string,
      sisAntes: number,
    ) => {
      const vista = crearVista();
      const [base] = vista.actual.catalogos.reformaPrevisional;
      const reformaPrevisional = [
        {
          ...base,
          vigenciaInicio: '2025-08-01',
          vigenciaFin: '2026-07-31',
          aporteEmpleadorTotal: 1,
          cotizacionRentabilidadProtegida: 0,
          seguroSocialSisCev: 0.9,
          fappSeguroSocial: 0.9,
        },
        {
          ...base,
          vigenciaInicio: '2026-08-01',
          vigenciaFin: '2027-07-31',
          aporteEmpleadorTotal: 3.5,
          cotizacionRentabilidadProtegida: 0.9,
          seguroSocialSisCev: 2.5,
          fappSeguroSocial: 3.4,
        },
      ];
      vista.actual = {
        ...vista.actual,
        periodo: actual,
        oficial: parametroOficial({ sis }),
        catalogos: { ...vista.actual.catalogos, reformaPrevisional },
      };
      vista.anterior = {
        ...vista.anterior,
        periodo: anterior,
        oficial: parametroOficial({ sis: sisAntes }),
        catalogos: { ...vista.anterior.catalogos, reformaPrevisional },
      };
      return vista;
    };
    const leer = (vista: ParametrosVista, nombre: string) => {
      const encontrada = buscar(vista, nombre);
      return (
        encontrada && [corta(encontrada.anterior), corta(encontrada.actual), encontrada.estado]
      );
    };
    const CEV = 'Expectativa de vida, paga la empresa';
    const CRP = 'Rentabilidad protegida, paga la empresa';
    const TOTAL = 'Total del aporte por la reforma';

    it('en agosto de 2026 descuenta el SIS y marca el aporte que parte', () => {
      const vista = vistaReforma('2026-08', 2, '2026-07', 2);
      expect(leer(vista, CEV)).toEqual(['0,9 %', '0,5 %', 'cambio']);
      expect(leer(vista, CRP)).toEqual(['0 %', '0,9 %', 'cambio']);
      expect(leer(vista, TOTAL)).toEqual(['1 %', '3,5 %', 'cambio']);
      expect(buscar(vista, TOTAL)?.detalle).toContain('incluido el SIS');
    });

    it('cuando cambia el SIS, la expectativa de vida cambia con él', () => {
      const vista = vistaReforma('2026-09', 1.78, '2026-08', 2);
      expect(leer(vista, CEV)).toEqual(['0,5 %', '0,72 %', 'cambio']);
    });

    it('antes de agosto de 2026 no resta el SIS ni muestra aportes en cero', () => {
      const vista = vistaReforma('2026-07', 2, '2026-06', 1.62);
      expect(leer(vista, CEV)).toEqual(['0,9 %', '0,9 %', 'igual']);
      expect(leer(vista, CRP)).toBeUndefined();
      expect(buscar(vista, TOTAL)?.detalle).toContain('aparte del SIS');
    });

    it('sin SIS no inventa la expectativa de vida: el dato que falta es el SIS', () => {
      const vista = vistaReforma('2026-09', null, '2026-08', 2);
      expect(leer(vista, CEV)).toBeUndefined();
      expect(buscar(vista, 'SIS, paga la empresa')?.estado).toBe('falta');
    });
  });

  it('lee los tramos del impuesto en UTM, con su rebaja (art. 43 N° 1, Ley de la Renta)', () => {
    const vista = crearVista();
    const tramo = { id: 1, vigenciaInicio: '2026-05-01', vigenciaFin: null };
    vista.actual.catalogos.tablaImpuestoUnico = [
      { ...tramo, tramo: 3, desde: 2070000.01, hasta: null, factor: 0.135, rebaja: 100000 },
      { ...tramo, tramo: 1, desde: 0, hasta: 931500, factor: 0, rebaja: 0 },
      { ...tramo, tramo: 2, desde: 931500.01, hasta: 2070000, factor: 0.04, rebaja: 37260 },
    ];
    const filas = filasParametros(vista).filter((fila) => fila.pestana === 'impuesto');
    expect(filas.map((fila) => [fila.nombre, corta(fila.actual)])).toEqual([
      ['Hasta 13,5 UTM', 'Exento'],
      ['13,5 a 30 UTM', '4 %'],
      ['Más de 30 UTM', '13,5 %'],
    ]);
    expect(filas[1].detalle).toBe('Renta de $931.500 a $2.070.000, rebaja de $37.260');
  });

  it('la asignación familiar dice hasta qué renta alcanza cada tramo', () => {
    const vista = crearVista();
    vista.actual.catalogos.tramosCarga = [
      { idTramo: 4, periodo: '2026-05', tramo: 'D', desde: 1400001, hasta: 999999999, valor: 0 },
      { idTramo: 1, periodo: '2026-05', tramo: 'A', desde: 0, hasta: 600000, valor: 22000 },
      { idTramo: 2, periodo: '2026-05', tramo: 'B', desde: 600001, hasta: 1400000, valor: 13000 },
    ];
    const filas = filasParametros(vista).filter((fila) => fila.pestana === 'familiar');
    expect(filas.map((fila) => [fila.nombre, fila.detalle, fila.actual])).toEqual([
      ['Tramo A', 'Por carga, con renta de hasta $600.000', '$22.000'],
      ['Tramo B', 'Por carga, con renta de $600.001 a $1.400.000', '$13.000'],
      ['Tramo D', 'Renta desde $1.400.001', 'Sin asignación'],
    ]);
  });

  it('los datos de la empresa quedan por confirmar hasta que se guardan en el mes', () => {
    const vista = crearVista();
    const deEmpresa = () => filasParametros(vista).filter((fila) => fila.pestana === 'empresa');
    expect(deEmpresa().map((fila) => fila.estado)).toEqual(Array(4).fill('confirmar'));
    expect(corta(deEmpresa()[0].actual)).toBe('1,95 %');

    vista.actual.config = clienteConfig({ idCcafEntidad: null });
    expect(deEmpresa().map((fila) => fila.estado)).toEqual([
      'vigente',
      'igual',
      'vigente',
      'igual',
    ]);
  });

  it('nombra las cajas y mutuales como se conocen', () => {
    expect(nombreCaja({ codigo: 'LOS_HEROES', nombre: 'CCAF Los Heroes' })).toBe('Los Héroes');
    expect(nombreCaja({ codigo: 'NUEVA', nombre: 'CCAF Nueva' })).toBe('Nueva');
    expect(nombreMutual({ codigo: 'MUSEG', nombre: 'Mutual de Seguridad' })).toBe('Mutual CChC');
  });
});

describe('avisoParametros', () => {
  const situacion = (cambios: Partial<SituacionParametros> = {}): SituacionParametros => ({
    periodo: '2026-05',
    oficial: true,
    confirmado: true,
    cerrado: false,
    puedeEditar: true,
    heredaDe: null,
    completitud: evaluarCompletitudParametrosMensual({
      periodo: '2026-05',
      periodoRemuneracion: null,
      oficial: parametroOficial(),
      clienteConfig: clienteConfig(),
      catalogos: catalogosCompletos(),
    }),
    ...cambios,
  });

  it('avisa lo primero que falta y ofrece el paso que sigue', () => {
    const listo = situacion();
    expect(avisoParametros(listo).accion?.tipo).toBe('ir_a_movimientos');
    expect(avisoParametros(listo).cantidad).toBeUndefined();
    expect(avisoParametros({ ...listo, confirmado: false }).accion?.tipo).toBe('confirmar');
    expect(avisoParametros({ ...listo, oficial: false })).toMatchObject({
      titulo: 'Faltan los datos oficiales',
      cantidad: 1,
    });
    const { completitud } = listo;
    expect(
      avisoParametros({ ...listo, completitud: { ...completitud, reconciliacionPendiente: true } })
        .accion?.tipo,
    ).toBe('actualizar');
    const pendientesPorGrupo = { ...completitud.pendientesPorGrupo, vigencias: ['Uno.', 'Dos.'] };
    expect(
      avisoParametros({ ...listo, completitud: { ...completitud, pendientesPorGrupo } }),
    ).toMatchObject({ cantidad: 2, detalle: 'Uno. Y 1 más.' });
  });

  it('ofrece mantener los datos del último mes confirmado, solo si falta confirmar', () => {
    const porConfirmar = situacion({ confirmado: false, heredaDe: '2026-04' });
    expect(avisoParametros(porConfirmar).accion).toEqual({
      tipo: 'heredar',
      label: 'Mantener los de Abril 2026',
    });
    expect(avisoParametros({ ...porConfirmar, puedeEditar: false }).accion).toBeUndefined();
    expect(avisoParametros(situacion({ heredaDe: '2026-04' })).accion?.tipo).toBe(
      'ir_a_movimientos',
    );
  });

  it('sin permiso avisa pero no ofrece confirmar, y un mes cerrado ya no pide nada', () => {
    const sinPermiso = avisoParametros(situacion({ confirmado: false, puedeEditar: false }));
    expect(sinPermiso.accion).toBeUndefined();
    const cerrado = avisoParametros(situacion({ confirmado: false, cerrado: true }));
    expect(cerrado.accion).toBeUndefined();
    expect(cerrado.cantidad).toBeUndefined();
  });
});

describe('filasParametros: lo que la empresa no usa (USO-01)', () => {
  const nombres = (uso?: Parameters<typeof filasParametros>[1], vista = crearVista()) =>
    filasParametros(vista, uso).map((fila) => fila.nombre);

  it('sin caja de compensación no muestra el reparto con Fonasa', () => {
    const conCaja = crearVista();
    conCaja.actual.oficial = parametroOficial({ saludFonasaConCcaf: 2.4, saludCcaf: 4.6 });
    const sinCaja = structuredClone(conCaja);
    sinCaja.actual.config = clienteConfig({
      idCcafEntidad: null,
      observacionReconciliacion: OBSERVACION_SIN_CAJA,
    });
    expect(nombres(null, conCaja)).toContain('Parte que recibe Fonasa');
    expect(nombres(null, sinCaja)).not.toContain('Parte que recibe Fonasa');
    expect(nombres(null, sinCaja)).toContain('Salud obligatoria');
  });

  it('sin poder leer las respuestas no ofrece la fila ni oculta nada', () => {
    expect(nombres()).not.toContain(FILA_USO);
    expect(nombres()).toEqual(expect.arrayContaining(['Trabajo pesado, empresa']));
  });

  it('cuenta las respuestas dadas', () => {
    const fila = (uso: Parameters<typeof filasParametros>[1]) =>
      filasParametros(crearVista(), uso).find((f) => f.nombre === FILA_USO);
    expect(fila(null)?.actual).toBe('Sin responder');
    expect(fila({ honorarios: true, variables: false })?.actual).toBe('2 de 6 respuestas');
  });

  it('quita solo lo que respondió que no', () => {
    const todas = nombres({});
    const quitadas = (uso: Parameters<typeof filasParametros>[1]) =>
      todas.filter((nombre) => !nombres(uso).includes(nombre));
    expect(quitadas({ trabajo_pesado: false })).toEqual([
      'Trabajo pesado, trabajador',
      'Trabajo pesado, empresa',
      'Trabajo menos pesado, trabajador',
      'Trabajo menos pesado, empresa',
    ]);
    expect(quitadas({ casa_particular: false }).sort()).toEqual([
      'Casa particular, empresa',
      'Sueldo mínimo, casa particular',
    ]);
    expect(quitadas({ honorarios: false, variables: false, trabajo_pesado: true })).toEqual([]);
  });
});
