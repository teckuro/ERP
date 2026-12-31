import { describe, expect, it } from 'vitest';

import {
  crearNominaResumen,
  type EstadoNomina,
  type NominaPeriodoResumen,
} from '../../nomina-mensual/models/nomina-periodo.models';
import type { EntradaAvanceMes, IdEtapaMes } from '../models/avance-mes.model';
import {
  construirAvanceMes,
  contarLicenciasDelPeriodo,
  nominaLegalDelMes,
  nominaPrincipalDelMes,
} from './avance-mes.rules';

const nomina = (datos: Partial<NominaPeriodoResumen> = {}): NominaPeriodoResumen =>
  crearNominaResumen({
    id: 'nom-1',
    periodo: '2026-12',
    tipo: 'mensual',
    naturaleza: 'liquidacion_legal',
    estado: 'en_revision',
    totalTrabajadores: 12,
    ...datos,
  });

function entrada(datos: Partial<EntradaAvanceMes> = {}): EntradaAvanceMes {
  return {
    periodoYm: '2026-12',
    etiquetaMes: 'diciembre 2026',
    parametros: { listos: true, nota: 'Listos', titulo: 'Parámetros', detalle: '' },
    movimientos: { registrados: 2, porAutorizar: 0 },
    licenciasPorRevisar: 0,
    nominas: [],
    liquidaciones: null,
    declaraciones: null,
    sinAcceso: [],
    ...datos,
  };
}

const conNomina = (estado: EstadoNomina, datos: Partial<EntradaAvanceMes> = {}) =>
  entrada({ nominas: [nomina({ estado })], ...datos });

const etapaDe = (e: EntradaAvanceMes, id: IdEtapaMes) =>
  construirAvanceMes(e).etapas.find((x) => x.id === id)!;

const resumen = (e: EntradaAvanceMes) =>
  construirAvanceMes(e).etapas.map((x) => `${x.nombre}: ${x.estado}, ${x.nota}`);

describe('construirAvanceMes', () => {
  it('sin Pagos en el plan, el pago se registra en Liquidaciones (PLAN-01)', () => {
    const liquidaciones = { generadas: 3, porAutorizar: 0, porRectificar: 0, porPagar: 2 };
    const pagos = (datos: Partial<EntradaAvanceMes>) =>
      etapaDe(conNomina('liquidada', { liquidaciones, ...datos }), 'pagos');
    expect(pagos({})).toMatchObject({ ruta: '/pagos', accion: 'Ir a Pagos' });
    expect(pagos({ sinPagos: true })).toMatchObject({
      ruta: '/remuneraciones/liquidaciones',
      accion: 'Ir a Liquidaciones',
      titulo: pagos({}).titulo,
    });
  });

  it('un mes sin partir solo pide crear la nómina; lo demás espera, no está listo', () => {
    const e = entrada({ movimientos: { registrados: 0, porAutorizar: 0 } });
    expect(resumen(e)).toEqual([
      'Parámetros: lista, Listos',
      'Movimientos: espera, Sin registros',
      'Nómina: pendiente, Por crear',
      'Liquidaciones: espera, Aún no',
      'Pagos: espera, Aún no',
      'Declaraciones: espera, Aún no',
    ]);
    expect(construirAvanceMes(e).siguiente).toMatchObject({
      id: 'nomina',
      queryParams: { nueva: '1' },
      pantalla: '/remuneraciones/nominas',
    });
  });

  it('con sueldos por autorizar, pagos y declaraciones pendientes', () => {
    const e = conNomina('liquidada', {
      liquidaciones: { generadas: 3, porAutorizar: 1, porRectificar: 0, porPagar: 1 },
      declaraciones: { previred: false, libro: false },
    });
    expect(resumen(e).slice(2)).toEqual([
      'Nómina: pendiente, Falta cerrar',
      'Liquidaciones: pendiente, 1 por autorizar',
      'Pagos: pendiente, Falta 1 de 3',
      'Declaraciones: pendiente, Sin enviar',
    ]);
    // Primero se autoriza; el cierre queda para el final.
    expect(construirAvanceMes(e).siguiente?.id).toBe('liquidaciones');
    expect(etapaDe(e, 'pagos').dependeDeOtra).toBe(true);
  });

  it('pagar es tarea propia si hay alguien autorizado sin pago', () => {
    const e = conNomina('liquidada', {
      liquidaciones: { generadas: 5, porAutorizar: 1, porRectificar: 0, porPagar: 3 },
    });
    expect(etapaDe(e, 'pagos')).toMatchObject({ nota: 'Faltan 3 de 5', dependeDeOtra: false });
  });

  it('pagado y declarado, sigue cerrar la nómina', () => {
    const datos = {
      liquidaciones: { generadas: 1, porAutorizar: 0, porRectificar: 0, porPagar: 0 },
      declaraciones: { previred: true, libro: true },
    };
    const avance = construirAvanceMes(conNomina('liquidada', datos));
    expect(avance.siguiente).toMatchObject({ id: 'nomina', accion: 'Cerrar nómina' });
    expect(avance.listas).toBe(5);

    const cerrada = construirAvanceMes(conNomina('cerrada', datos));
    expect(cerrada.listas).toBe(6);
    expect(cerrada.siguiente).toBeNull();
    expect(cerrada.etapas[3].nota).toBe('1 generada');
  });

  it('dice cuál declaración falta y abre su pestaña', () => {
    const con = (previred: boolean, libro: boolean) =>
      etapaDe(
        conNomina('cerrada', {
          liquidaciones: { generadas: 1, porAutorizar: 0, porRectificar: 0, porPagar: 0 },
          declaraciones: { previred, libro },
        }),
        'declaraciones',
      );
    expect(con(true, false)).toMatchObject({
      nota: 'Falta el Libro',
      queryParams: { pestana: 'lre' },
    });
    expect(con(false, true)).toMatchObject({
      nota: 'Falta Previred',
      queryParams: { pestana: 'previred' },
    });
  });

  it('la nómina en curso dice en qué está y se abre directo', () => {
    expect(etapaDe(conNomina('dotacion_generada'), 'nomina')).toMatchObject({
      nota: 'En Dotación',
      pantalla: '/remuneraciones/nominas/nom-1',
    });
    expect(etapaDe(conNomina('calculada'), 'nomina').nota).toBe('Falta cerrar');
    const conErrores = entrada({
      nominas: [nomina({ estado: 'calculada', totalIncidenciasCriticas: 2 })],
    });
    expect(etapaDe(conErrores, 'nomina').nota).toBe('2 errores');
  });

  it('aprobada: se generan las liquidaciones desde la nómina, pero la etapa abre su pantalla', () => {
    expect(etapaDe(conNomina('aprobada'), 'liquidaciones')).toMatchObject({
      nota: 'Por generar',
      ruta: '/remuneraciones/nominas/nom-1',
      pantalla: '/remuneraciones/liquidaciones',
    });
  });

  it('una nómina reabierta deja en espera pagos y declaraciones', () => {
    const e = conNomina('reabierta', {
      liquidaciones: { generadas: 3, porAutorizar: 0, porRectificar: 0, porPagar: 0 },
    });
    expect(etapaDe(e, 'pagos').estado).toBe('espera');
  });

  it('un anticipo no se toma por la nómina que se paga y se declara', () => {
    const e = entrada({ nominas: [nomina({ naturaleza: 'anticipo', estado: 'cerrada' })] });
    expect(etapaDe(e, 'pagos').estado).toBe('espera');
  });

  it('movimientos y licencias por revisar van antes que la nómina', () => {
    const e = entrada({
      movimientos: { registrados: 5, porAutorizar: 3 },
      licenciasPorRevisar: 1,
    });
    expect(construirAvanceMes(e).siguiente).toMatchObject({
      id: 'movimientos',
      nota: '3 por autorizar',
      detalle: '3 movimientos por autorizar y 1 licencia por revisar.',
    });
    // Solo licencias: la tarea se hace en Licencias, pero la etapa abre Movimientos.
    expect(etapaDe(entrada({ licenciasPorRevisar: 1 }), 'movimientos')).toMatchObject({
      ruta: '/licencias-medicas',
      pantalla: '/remuneraciones/novedades-mensuales',
    });
  });

  it('lo que no se pudo consultar nunca queda como listo', () => {
    const e = entrada({
      parametros: null,
      movimientos: null,
      nominas: null,
    });
    const avance = construirAvanceMes(e);
    expect(avance.etapas.every((x) => x.estado === 'sin-datos')).toBe(true);
    expect(avance.siguiente).toBeNull();
    expect(etapaDe(entrada({ licenciasPorRevisar: null }), 'movimientos').estado).toBe('sin-datos');
    expect(etapaDe(conNomina('liquidada'), 'pagos').estado).toBe('sin-datos');
  });

  it('no ver licencias o nóminas no se confunde con una falla', () => {
    const sinLicencias = entrada({ licenciasPorRevisar: null, sinVerLicencias: true });
    expect(etapaDe(sinLicencias, 'movimientos')).toMatchObject({
      estado: 'lista',
      detalle: 'Sin movimientos por autorizar. Su perfil no ve las licencias médicas.',
    });
    const sinNominas = entrada({ nominas: null, sinAcceso: ['nomina'] });
    expect(etapaDe(sinNominas, 'pagos').detalle).toBe('Depende de la nómina, que su perfil no ve.');
  });

  it('una rectificación pedida no se ofrece como autorización', () => {
    const e = conNomina('liquidada', {
      liquidaciones: { generadas: 2, porAutorizar: 0, porRectificar: 1, porPagar: 1 },
    });
    expect(etapaDe(e, 'liquidaciones').nota).toBe('1 por rectificar');
    expect(etapaDe(e, 'pagos').dependeDeOtra).toBe(true);
  });

  it('sin permiso para ver el módulo lo dice y no ofrece la tarea', () => {
    const e = entrada({ nominas: null, sinAcceso: ['nomina', 'pagos'] });
    expect(etapaDe(e, 'pagos')).toMatchObject({ nota: 'Sin acceso', sinAcceso: true });
  });
});

describe('nómina del mes', () => {
  const anulada = nomina({ id: 'a', estado: 'anulada' });
  const anticipo = nomina({ id: 'b', naturaleza: 'anticipo' });
  const legal = nomina({ id: 'c' });
  const otroMes = nomina({ id: 'd', periodo: '2026-11' });

  it('prefiere la mensual legal vigente del período', () => {
    expect(nominaPrincipalDelMes([anulada, anticipo, legal, otroMes], '2026-12')?.id).toBe('c');
  });

  it('la legal nunca es un anticipo', () => {
    expect(nominaPrincipalDelMes([anticipo], '2026-12')?.id).toBe('b');
    expect(nominaLegalDelMes([anticipo], '2026-12')).toBeNull();
  });
});

describe('contarLicenciasDelPeriodo', () => {
  it('cuenta solo las licencias que tocan el mes', () => {
    const licencias = [
      { fechaInicio: '2026-11-25', fechaTermino: '2026-12-03' },
      { fechaInicio: '2026-12-10', fechaTermino: null },
      { fechaInicio: '2026-10-01', fechaTermino: '2026-10-15' },
      { fechaInicio: '2027-01-02', fechaTermino: '2027-01-05' },
      { fechaInicio: null, fechaTermino: null },
    ];
    expect(contarLicenciasDelPeriodo(licencias, '2026-12')).toBe(3);
  });
});
