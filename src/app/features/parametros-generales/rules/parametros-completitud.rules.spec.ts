import type {
  ParametroGeneral,
  ParametrosGeneralesCatalogos,
  ParametrosGeneralesClienteConfig,
  PeriodoRemuneracionEstadoInfo,
} from '../models/parametro-general.model';
import { describe, expect, it } from 'vitest';

import {
  compararOficialCliente,
  crearClienteConfigDesdeOficiales,
  evaluarCompletitudParametrosMensual,
  hayReconciliacionOficialClientePendiente,
  MENSAJES_COMPLETITUD,
  OBSERVACION_SIN_CAJA,
  resolverEstadoVisualParametros,
  resolverOficialParaComparacionCliente,
} from './parametros-completitud.rules';
import {
  catalogosCompletos,
  clienteConfig,
  parametroOficial,
  periodoInfo,
} from '../testing/parametros.fixtures';

describe('parametros-completitud.rules', () => {
  const periodo = '2026-05';

  it('marca pendiente oficial sanna si el snapshot parametros_generales viene null', () => {
    const resultado = evaluarCompletitudParametrosMensual({
      periodo,
      periodoRemuneracion: periodoInfo('cargado'),
      oficial: parametroOficial({ sanna: null }),
      clienteConfig: clienteConfig(),
      catalogos: catalogosCompletos(),
    });

    expect(resultado.grupos.oficialesMensuales.completo).toBe(false);
    expect(resultado.pendientes.some((p) => p.includes('SANNA'))).toBe(true);
  });

  it('sin fila oficial ni configuración del mes informa un solo pendiente por grupo y separa los pendientes por grupo', () => {
    const resultado = evaluarCompletitudParametrosMensual({
      periodo,
      periodoRemuneracion: periodoInfo('pendiente'),
      oficial: null,
      clienteConfig: null,
      catalogos: catalogosCompletos(),
    });

    expect(resultado.pendientesPorGrupo.oficialesMensuales).toEqual([MENSAJES_COMPLETITUD.sinDatosOficiales]);
    expect(resultado.pendientesPorGrupo.configuracionCliente).toEqual([MENSAJES_COMPLETITUD.sinConfigEmpresa]);
    expect(resultado.pendientes).toEqual([
      ...resultado.pendientesPorGrupo.oficialesMensuales,
      ...resultado.pendientesPorGrupo.configuracionCliente,
      ...resultado.pendientesPorGrupo.vigencias,
    ]);
  });

  it('marca cerrado solo cuando oficiales, configuracion, vigencias y consistencia estan completos', () => {
    const resultado = evaluarCompletitudParametrosMensual({
      periodo,
      periodoRemuneracion: periodoInfo('cerrado'),
      oficial: parametroOficial(),
      clienteConfig: clienteConfig(),
      catalogos: catalogosCompletos(),
    });

    expect(resultado.estadoCalculado).toBe('cerrado');
    expect(resultado.porcentaje).toBe(100);
    expect(resultado.pendientes).toEqual([]);
    expect(resultado.diferencias).toEqual([]);
  });

  it('mantiene estado corregido cuando el periodo esta completo y sin diferencias', () => {
    const resultado = evaluarCompletitudParametrosMensual({
      periodo,
      periodoRemuneracion: periodoInfo('corregido'),
      oficial: parametroOficial(),
      clienteConfig: clienteConfig(),
      catalogos: catalogosCompletos(),
    });

    expect(resultado.estadoCalculado).toBe('corregido');
    expect(resultado.porcentaje).toBe(100);
  });

  it('queda parcial si existen datos oficiales pero falta configuracion cliente', () => {
    const resultado = evaluarCompletitudParametrosMensual({
      periodo,
      periodoRemuneracion: periodoInfo('cargado'),
      oficial: parametroOficial(),
      clienteConfig: null,
      catalogos: catalogosCompletos(),
    });

    expect(resultado.estadoCalculado).toBe('parcial');
    expect(resultado.grupos.configuracionCliente.completo).toBe(false);
    // Sin configuración basta un pendiente: no se lista cada dato faltante.
    expect(resultado.pendientesPorGrupo.configuracionCliente).toEqual([
      MENSAJES_COMPLETITUD.sinConfigEmpresa,
    ]);
  });

  it('queda pendiente si no hay datos oficiales mensuales aunque exista configuracion cliente', () => {
    const resultado = evaluarCompletitudParametrosMensual({
      periodo,
      periodoRemuneracion: periodoInfo('parcial'),
      oficial: null,
      clienteConfig: clienteConfig(),
      catalogos: catalogosCompletos(),
    });

    expect(resultado.estadoCalculado).toBe('pendiente');
    expect(resultado.grupos.oficialesMensuales.completo).toBe(false);
    expect(resultado.pendientes).toContain(MENSAJES_COMPLETITUD.sinDatosOficiales);
  });

  it('mes sin datos oficiales no evalua consistencia (no 1/1 artificial)', () => {
    const resultado = evaluarCompletitudParametrosMensual({
      periodo,
      periodoRemuneracion: periodoInfo('pendiente'),
      oficial: null,
      clienteConfig: null,
      catalogos: catalogosCompletos(),
    });

    expect(resultado.grupos.consistencia.total).toBe(0);
    expect(resultado.grupos.consistencia.completos).toBe(0);
    expect(resultado.grupos.consistencia.porcentaje).toBe(0);
  });

  it('no marca cargado ni 100% cuando la UI muestra referencia anterior pero los oficiales actuales faltan', () => {
    const catalogosActuales = catalogosCompletos();
    catalogosActuales.tramosCarga = [];
    catalogosActuales.tramosImpuesto = [];
    catalogosActuales.tablaImpuestoUnico = [];
    catalogosActuales.ley16744Parametros = [];

    const resultado = evaluarCompletitudParametrosMensual({
      periodo,
      periodoRemuneracion: periodoInfo('parcial'),
      oficial: null,
      clienteConfig: clienteConfig(),
      catalogos: catalogosActuales,
    });

    expect(resultado.estadoCalculado).toBe('pendiente');
    expect(resultado.porcentaje).toBeLessThan(100);
    expect(resultado.grupos.oficialesMensuales.completo).toBe(false);
    expect(resultado.pendientes).toContain(MENSAJES_COMPLETITUD.sinDatosOficiales);
    expect(resultado.pendientes).toContain(MENSAJES_COMPLETITUD.sinTramosCarga);
  });

  it('valida trabajo pesado por solape de vigencia y no por fila mensual exacta', () => {
    const catalogos = catalogosCompletos();
    catalogos.trabajosPesados = [
      {
        ...catalogos.trabajosPesados[0],
        periodo: '2026-04',
        vigenciaInicio: '2026-04-15',
        vigenciaFin: '2026-06-30',
      },
    ];

    const resultado = evaluarCompletitudParametrosMensual({
      periodo,
      periodoRemuneracion: periodoInfo('cargado'),
      oficial: parametroOficial(),
      clienteConfig: clienteConfig(),
      catalogos,
    });

    expect(resultado.grupos.vigencias.completo).toBe(true);
    expect(resultado.pendientes).not.toContain(MENSAJES_COMPLETITUD.sinTrabajoPesado);
  });

  it('queda parcial si no existe vigencia aplicable de trabajo pesado', () => {
    const catalogos = catalogosCompletos();
    catalogos.trabajosPesados = [
      {
        ...catalogos.trabajosPesados[0],
        vigenciaInicio: '2026-01-01',
        vigenciaFin: '2026-04-30',
      },
    ];

    const resultado = evaluarCompletitudParametrosMensual({
      periodo,
      periodoRemuneracion: periodoInfo('cargado'),
      oficial: parametroOficial(),
      clienteConfig: clienteConfig(),
      catalogos,
    });

    expect(resultado.estadoCalculado).toBe('parcial');
    expect(resultado.grupos.vigencias.completo).toBe(false);
    expect(resultado.pendientes).toContain(MENSAJES_COMPLETITUD.sinTrabajoPesado);
  });

  it('marca valores oficiales en cero como pendientes (p. ej. UF del mes)', () => {
    const resultado = evaluarCompletitudParametrosMensual({
      periodo,
      periodoRemuneracion: periodoInfo('parcial'),
      oficial: parametroOficial({ uf: 0 }),
      clienteConfig: clienteConfig(),
      catalogos: catalogosCompletos(),
    });

    expect(resultado.pendientes).toContain('El valor UF mensual no puede quedar en cero en datos oficiales del período.');
    expect(resultado.grupos.oficialesMensuales.completo).toBe(false);
  });

  it('detecta diferencias oficial cliente y no marca cerrado', () => {
    const resultado = evaluarCompletitudParametrosMensual({
      periodo,
      periodoRemuneracion: periodoInfo('cerrado'),
      oficial: parametroOficial(),
      clienteConfig: clienteConfig({ uf: 40000 }),
      catalogos: catalogosCompletos(),
    });

    expect(resultado.estadoCalculado).toBe('cargado');
    expect(resultado.grupos.consistencia.completo).toBe(false);
    expect(resultado.reconciliacionPendiente).toBe(true);
    expect(resultado.diferencias).toEqual([
      { campo: 'uf', oficial: 38000, cliente: 40000 },
    ]);
    expect(resultado.advertencias).toContain(MENSAJES_COMPLETITUD.diferenciasOficialEmpresa);
  });

  it('resuelve estado visual pendiente de reconciliacion cuando hay oficiales y diferencias', () => {
    const estado = resolverEstadoVisualParametros({
      estadoCalculado: 'cargado',
      oficialActual: true,
      clienteConfig: true,
      referenciaAnterior: false,
      diferencias: true,
    });

    expect(estado).toBe('pendiente_reconciliacion');
  });

  it('diferencias sin decision quedan pendientes de reconciliacion', () => {
    const resultado = evaluarCompletitudParametrosMensual({
      periodo,
      periodoRemuneracion: periodoInfo('cargado'),
      oficial: parametroOficial(),
      clienteConfig: clienteConfig({ uf: 40000, estadoReconciliacionOficial: 'pendiente' }),
      catalogos: catalogosCompletos(),
    });

    expect(resultado.diferencias).toHaveLength(1);
    expect(resultado.reconciliacionPendiente).toBe(true);
    expect(resultado.grupos.consistencia.completo).toBe(false);
  });

  it('actualizar con oficiales genera payload cliente actualizado sin mutar oficial', () => {
    const oficial = parametroOficial({ uf: 38100 });
    const actual = clienteConfig({ uf: 40000 });

    const payload = crearClienteConfigDesdeOficiales(oficial, actual, periodo);

    expect(payload.uf).toBe(38100);
    expect(oficial.uf).toBe(38100);
    expect(actual.uf).toBe(40000);
  });

  it('mantener mi configuracion conserva valores y persiste decision cliente_confirmado', () => {
    const resultado = evaluarCompletitudParametrosMensual({
      periodo,
      periodoRemuneracion: periodoInfo('cargado'),
      oficial: parametroOficial(),
      clienteConfig: clienteConfig({
        uf: 40000,
        estadoReconciliacionOficial: 'cliente_confirmado',
        fechaReconciliacionOficial: '2026-05-02T12:00:00',
        fechaActualizacion: '2026-05-02T12:00:00',
      }),
      catalogos: catalogosCompletos(),
    });

    expect(resultado.diferencias).toEqual([{ campo: 'uf', oficial: 38000, cliente: 40000 }]);
    expect(resultado.reconciliacionPendiente).toBe(false);
    expect(resultado.grupos.consistencia.completo).toBe(true);
    expect(resultado.advertencias).toEqual([]);
  });

  it('reconciliacion pendiente tras actualizar con oficiales y volver a editar', () => {
    const oficial = parametroOficial();
    const cliente = clienteConfig({
      uf: 40000,
      estadoReconciliacionOficial: 'actualizado_con_oficiales',
      fechaReconciliacionOficial: '2026-05-10T12:00:00',
      fechaActualizacion: '2026-05-20T08:00:00',
    });
    const diferencias = compararOficialCliente(oficial, cliente);

    expect(diferencias.length).toBeGreaterThan(0);
    expect(hayReconciliacionOficialClientePendiente(cliente, diferencias)).toBe(true);
  });

  it('reconciliacion pendiente si confirmo sin fecha de decision y hay diferencias', () => {
    const resultado = evaluarCompletitudParametrosMensual({
      periodo,
      periodoRemuneracion: periodoInfo('cargado'),
      oficial: parametroOficial(),
      clienteConfig: clienteConfig({
        uf: 40000,
        estadoReconciliacionOficial: 'cliente_confirmado',
        fechaReconciliacionOficial: null,
        fechaActualizacion: '2026-05-20T08:00:00',
      }),
      catalogos: catalogosCompletos(),
    });

    expect(resultado.reconciliacionPendiente).toBe(true);
  });

  it('revisar despues registra decision y no mantiene la reconciliacion en bucle', () => {
    const resultado = evaluarCompletitudParametrosMensual({
      periodo,
      periodoRemuneracion: periodoInfo('cargado'),
      oficial: parametroOficial(),
      clienteConfig: clienteConfig({
        uf: 40000,
        estadoReconciliacionOficial: 'revisar_despues',
        origenReconciliacion: 'revisar_despues',
        fechaReconciliacionOficial: '2026-05-10T12:00:00',
        fechaActualizacion: '2026-05-10T12:00:00',
      }),
      catalogos: catalogosCompletos(),
    });

    expect(resultado.diferencias).toEqual([{ campo: 'uf', oficial: 38000, cliente: 40000 }]);
    expect(resultado.reconciliacionPendiente).toBe(false);
    expect(resultado.grupos.consistencia.completo).toBe(true);
    expect(resultado.advertencias).toEqual([]);
  });

  it('decision cliente_confirmado no se muestra como pendiente bloqueante', () => {
    const resultado = evaluarCompletitudParametrosMensual({
      periodo,
      periodoRemuneracion: periodoInfo('cargado'),
      oficial: parametroOficial(),
      clienteConfig: clienteConfig({
        uf: 40000,
        estadoReconciliacionOficial: 'cliente_confirmado',
        fechaReconciliacionOficial: '2026-05-10T12:00:00',
        fechaActualizacion: '2026-05-10T12:00:00',
      }),
      catalogos: catalogosCompletos(),
    });

    const estado = resolverEstadoVisualParametros({
      estadoCalculado: resultado.estadoCalculado,
      oficialActual: true,
      clienteConfig: true,
      referenciaAnterior: false,
      diferencias: resultado.reconciliacionPendiente,
    });

    expect(estado).toBe('cargado');
  });

  it('resuelve estado visual con referencia anterior sin tratarlo como cargado', () => {
    const estado = resolverEstadoVisualParametros({
      estadoCalculado: 'pendiente',
      oficialActual: false,
      clienteConfig: false,
      referenciaAnterior: true,
      diferencias: false,
    });

    expect(estado).toBe('referencia_anterior');
  });

  it('resuelve oficiales actuales sin configuracion como configuracion pendiente', () => {
    const estado = resolverEstadoVisualParametros({
      estadoCalculado: 'parcial',
      oficialActual: true,
      clienteConfig: false,
      referenciaAnterior: false,
      diferencias: false,
    });

    expect(estado).toBe('oficial_sin_config');
  });

  it('prioriza configuracion parcial sobre referencia cuando no hay oficiales actuales', () => {
    const estado = resolverEstadoVisualParametros({
      estadoCalculado: 'pendiente',
      oficialActual: false,
      clienteConfig: true,
      referenciaAnterior: true,
      diferencias: false,
    });

    expect(estado).toBe('configuracion_parcial');
  });

  it('resuelve sin base disponible cuando faltan oficiales, cliente y referencia', () => {
    const estado = resolverEstadoVisualParametros({
      estadoCalculado: 'pendiente',
      oficialActual: false,
      clienteConfig: false,
      referenciaAnterior: false,
      diferencias: false,
    });

    expect(estado).toBe('sin_base');
  });

  it('crea payload cliente desde oficiales sin modificar la fuente oficial', () => {
    const oficial = parametroOficial({ periodo: '2026-05', uf: 38100 });
    const actual = clienteConfig({
      descuentosBasePorDia: true,
      gratificacion: false,
      immGratificacion: 3.5,
      idCcafEntidad: 2,
      idOrganismoAdministradorLey16744: 3,
    });

    const payload = crearClienteConfigDesdeOficiales(oficial, actual, '2026-05');

    expect(payload.periodo).toBe('2026-05');
    expect(payload.uf).toBe(38100);
    expect(payload.descuentosBasePorDia).toBe(true);
    expect(payload.gratificacion).toBe(false);
    expect(payload.immGratificacion).toBe(3.5);
    expect(payload.idCcafEntidad).toBe(2);
    expect(payload.idOrganismoAdministradorLey16744).toBe(3);
    expect(oficial.periodo).toBe('2026-05');
    expect(oficial.uf).toBe(38100);
  });

  it('no tener caja de compensación vale si la empresa lo confirmó (Ley 18.833, afiliación voluntaria)', () => {
    const evaluar = (observacionReconciliacion: string | null) =>
      evaluarCompletitudParametrosMensual({
        periodo,
        periodoRemuneracion: periodoInfo('cargado'),
        oficial: parametroOficial(),
        clienteConfig: clienteConfig({ idCcafEntidad: null, observacionReconciliacion }),
        catalogos: catalogosCompletos(),
      }).pendientesPorGrupo.configuracionCliente;

    expect(evaluar(null)).toEqual([MENSAJES_COMPLETITUD.sinCcaf]);
    expect(evaluar(OBSERVACION_SIN_CAJA)).toEqual([]);
  });

  it('pide actualizar si los oficiales cambiaron después de confirmar', () => {
    const { reconciliacionPendiente } = evaluarCompletitudParametrosMensual({
      periodo,
      periodoRemuneracion: periodoInfo('cargado'),
      oficial: parametroOficial({ uf: 38100 }),
      clienteConfig: clienteConfig({
        estadoReconciliacionOficial: 'actualizado_con_oficiales',
        fechaReconciliacionOficial: '2026-05-01T00:00:00Z',
        fechaActualizacion: '2026-05-01T00:00:01Z',
      }),
      catalogos: catalogosCompletos(),
    });

    expect(reconciliacionPendiente).toBe(true);
  });

  it('prioriza estado error ante falla tecnica o error de carga', () => {
    const resultado = evaluarCompletitudParametrosMensual({
      periodo,
      periodoRemuneracion: periodoInfo('cargado'),
      oficial: parametroOficial(),
      clienteConfig: clienteConfig(),
      catalogos: catalogosCompletos(),
      errorTecnico: true,
    });

    expect(resultado.estadoCalculado).toBe('error');
    expect(resultado.grupos.tecnico.completo).toBe(false);
    expect(resultado.errores).toContain('Los parámetros del período no se cargaron bien. Recargue la página y, si el error sigue, avise a soporte.');
  });
});
