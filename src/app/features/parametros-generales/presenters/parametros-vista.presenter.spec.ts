import { describe, expect, it } from 'vitest';

import type { ParametrosVista } from '../models/parametros-vista.model';
import { evaluarCompletitudParametrosMensual } from '../rules/parametros-completitud.rules';
import {
  catalogosCompletos,
  clienteConfig,
  crearVista,
  parametroOficial,
} from '../testing/parametros.fixtures';
import {
  avisoParametros,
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

  it('sin permiso avisa pero no ofrece confirmar, y un mes cerrado ya no pide nada', () => {
    const sinPermiso = avisoParametros(situacion({ confirmado: false, puedeEditar: false }));
    expect(sinPermiso.accion).toBeUndefined();
    const cerrado = avisoParametros(situacion({ confirmado: false, cerrado: true }));
    expect(cerrado.accion).toBeUndefined();
    expect(cerrado.cantidad).toBeUndefined();
  });
});
