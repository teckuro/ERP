import {
  obtenerEtiquetaBrevePaso,
  pasoSegunEstadoNomina,
} from '../../nomina-mensual/generador/containers/nomina-mensual-v2-container/facade/nomina-mensual-v2-navegacion';
import type { NominaPeriodoResumen } from '../../nomina-mensual/models/nomina-periodo.models';
import type { AvanceMes, EntradaAvanceMes, EtapaMes, IdEtapaMes } from '../models/avance-mes.model';

/**
 * Avance del mes: una sola cuenta para Resumen y sus pendientes. Las reglas son
 * puras; el servicio entrega los datos ya consultados y `null` nunca se lee como «listo».
 */

const ESTADOS_LIQUIDADA = new Set(['liquidada', 'cerrada']);

const NOMBRES: Record<IdEtapaMes, string> = {
  parametros: 'Parámetros',
  movimientos: 'Movimientos',
  nomina: 'Nómina',
  liquidaciones: 'Liquidaciones',
  pagos: 'Pagos',
  declaraciones: 'Declaraciones',
};

const RUTAS: Record<IdEtapaMes, string> = {
  parametros: '/parametros',
  movimientos: '/remuneraciones/novedades-mensuales',
  nomina: '/remuneraciones/nominas',
  liquidaciones: '/remuneraciones/liquidaciones',
  pagos: '/pagos',
  declaraciones: '/remuneraciones/declaraciones',
};

/**
 * Nómina que sigue el avance: la mensual ordinaria del período que no esté
 * anulada. Si no hay mensual, la primera vigente.
 */
export function nominaPrincipalDelMes(
  nominas: readonly NominaPeriodoResumen[],
  periodoYm: string,
): NominaPeriodoResumen | null {
  const vigentes = nominas.filter((n) => n.periodo === periodoYm && n.estado !== 'anulada');
  return (
    vigentes.find((n) => n.tipo === 'mensual' && n.naturaleza === 'liquidacion_legal') ??
    vigentes.find((n) => n.tipo === 'mensual') ??
    vigentes[0] ??
    null
  );
}

/** Nómina de sueldos del mes: la que se paga y se declara. Un anticipo no cuenta. */
export function nominaLegalDelMes(
  nominas: readonly NominaPeriodoResumen[],
  periodoYm: string,
): NominaPeriodoResumen | null {
  return nominaPrincipalDelMes(
    nominas.filter((n) => n.naturaleza === 'liquidacion_legal'),
    periodoYm,
  );
}

/**
 * Licencias pendientes que tocan el mes: inicio hasta fin de mes y término
 * desde el primer día. Sin fecha de inicio se cuentan (no se puede descartar).
 */
export function contarLicenciasDelPeriodo(
  licencias: readonly { fechaInicio: string | null; fechaTermino: string | null }[],
  periodoYm: string,
): number {
  const inicioMes = `${periodoYm}-01`;
  const finMes = `${periodoYm}-31`;
  return licencias.filter((l) => {
    if (!l.fechaInicio) return true;
    const inicio = l.fechaInicio.slice(0, 10);
    const termino = (l.fechaTermino ?? l.fechaInicio).slice(0, 10);
    return inicio <= finMes && termino >= inicioMes;
  }).length;
}

const plural = (n: number, singular: string, varios = `${singular}s`): string =>
  `${n} ${n === 1 ? singular : varios}`;

type DatosEtapa = Pick<EtapaMes, 'estado' | 'nota' | 'titulo' | 'detalle' | 'accion'> &
  Partial<EtapaMes>;

const etapa = (id: IdEtapaMes, datos: DatosEtapa): EtapaMes => ({
  id,
  nombre: NOMBRES[id],
  pantalla: RUTAS[id],
  ruta: RUTAS[id],
  ...datos,
});

const sinDatos = (id: IdEtapaMes, detalle: string): EtapaMes =>
  etapa(id, {
    estado: 'sin-datos',
    nota: 'Sin datos',
    titulo: NOMBRES[id],
    detalle,
    accion: 'Revisar',
  });

const enEspera = (id: IdEtapaMes, detalle: string): EtapaMes =>
  etapa(id, {
    estado: 'espera',
    nota: 'Aún no',
    titulo: NOMBRES[id],
    detalle,
    accion: 'Ver',
  });

function etapaParametros({ parametros }: EntradaAvanceMes): EtapaMes {
  if (!parametros) return sinDatos('parametros', 'No se pudieron consultar los parámetros.');
  const { listos, nota, titulo, detalle } = parametros;
  return etapa('parametros', {
    estado: listos ? 'lista' : 'pendiente',
    nota,
    titulo,
    detalle,
    accion: listos ? 'Ver parámetros' : 'Revisar parámetros',
  });
}

function etapaMovimientos(e: EntradaAvanceMes, nomina: NominaPeriodoResumen | null): EtapaMes {
  const { movimientos, licenciasPorRevisar: licencias } = e;
  if (!movimientos) return sinDatos('movimientos', 'No se pudieron consultar los movimientos.');
  const { porAutorizar, registrados } = movimientos;
  if (porAutorizar > 0 || licencias) {
    const partes = [
      porAutorizar > 0 ? `${plural(porAutorizar, 'movimiento')} por autorizar` : '',
      licencias ? `${plural(licencias, 'licencia')} por revisar` : '',
    ].filter(Boolean);
    const soloLicencias = porAutorizar === 0;
    return etapa('movimientos', {
      estado: 'pendiente',
      nota: soloLicencias ? plural(licencias ?? 0, 'licencia') : `${porAutorizar} por autorizar`,
      titulo: soloLicencias ? 'Revisar licencias médicas' : 'Autorizar los movimientos del mes',
      detalle: `${partes.join(' y ')}.`,
      accion: soloLicencias ? 'Revisar licencias' : 'Revisar movimientos',
      ruta: soloLicencias ? '/licencias-medicas' : RUTAS.movimientos,
    });
  }
  if (licencias === null && !e.sinVerLicencias) {
    return sinDatos('movimientos', 'No se pudieron consultar las licencias médicas.');
  }
  // Un mes sin partir no tiene nada por autorizar, pero tampoco está listo.
  if (registrados === 0 && !nomina) {
    return etapa('movimientos', {
      estado: 'espera',
      nota: 'Sin registros',
      titulo: 'Movimientos',
      detalle: `No hay movimientos registrados en ${e.etiquetaMes}.`,
      accion: 'Ver movimientos',
    });
  }
  return etapa('movimientos', {
    estado: 'lista',
    nota: registrados === 0 ? 'Sin registros' : 'Listos',
    titulo: 'Movimientos',
    detalle: e.sinVerLicencias
      ? 'Sin movimientos por autorizar. Su perfil no ve las licencias médicas.'
      : 'Sin movimientos ni licencias por revisar.',
    accion: 'Ver movimientos',
  });
}

function etapaNomina(e: EntradaAvanceMes, nomina: NominaPeriodoResumen | null): EtapaMes {
  if (!e.nominas) return sinDatos('nomina', 'No se pudieron consultar las nóminas.');
  if (!nomina) {
    return etapa('nomina', {
      estado: 'pendiente',
      nota: 'Por crear',
      titulo: `Crear la nómina de ${e.etiquetaMes}`,
      detalle: `Aún no existe la nómina de ${e.etiquetaMes}.`,
      accion: 'Crear nómina',
      queryParams: { nueva: '1' },
    });
  }
  const ruta = `${RUTAS.nomina}/${nomina.id}`;
  const abierta = (datos: DatosEtapa) => etapa('nomina', { pantalla: ruta, ruta, ...datos });
  const personas = plural(nomina.totalTrabajadores, 'persona');
  switch (nomina.estado) {
    case 'cerrada':
      return abierta({
        estado: 'lista',
        nota: 'Cerrada',
        titulo: 'Nómina',
        detalle: `Cerrada, con ${personas}.`,
        accion: 'Ver nómina',
      });
    case 'liquidada':
      return abierta({
        estado: 'pendiente',
        nota: 'Falta cerrar',
        titulo: `Cerrar la nómina de ${e.etiquetaMes}`,
        detalle: 'Ciérrela para dejar el mes terminado.',
        accion: 'Cerrar nómina',
        alFinal: true,
      });
    case 'aprobada':
      return abierta({
        estado: 'lista',
        nota: 'Aprobada',
        titulo: 'Nómina',
        detalle: `Aprobada, con ${personas}.`,
        accion: 'Ver nómina',
      });
  }
  const paso = pasoSegunEstadoNomina(nomina.estado, nomina.maximoPasoCompletado);
  const nombrePaso = paso ? obtenerEtiquetaBrevePaso(paso) : 'Parámetros';
  const criticas = nomina.totalIncidenciasCriticas;
  if (criticas > 0) {
    return abierta({
      estado: 'pendiente',
      nota: plural(criticas, 'error', 'errores'),
      titulo: 'Corregir los errores de la nómina',
      detalle: `${plural(criticas, 'incidencia crítica', 'incidencias críticas')} por resolver.`,
      accion: `Continuar en ${nombrePaso}`,
    });
  }
  const calculada = nomina.estado === 'calculada' || nomina.estado === 'validada';
  return abierta({
    estado: 'pendiente',
    nota: calculada ? 'Falta cerrar' : `En ${nombrePaso}`,
    titulo: calculada
      ? `Cerrar la nómina de ${e.etiquetaMes}`
      : `Continuar la nómina de ${e.etiquetaMes}`,
    detalle: calculada
      ? 'Está calculada. Revísela y ciérrela en Cierre.'
      : `Sigue el paso ${nombrePaso}.`,
    accion: `Continuar en ${nombrePaso}`,
  });
}

const motivoSinNominas = (e: EntradaAvanceMes): string =>
  e.sinAcceso.includes('nomina')
    ? 'Depende de la nómina, que su perfil no ve.'
    : 'No se pudieron consultar las nóminas.';

function etapaLiquidaciones(e: EntradaAvanceMes, nomina: NominaPeriodoResumen | null): EtapaMes {
  const id = 'liquidaciones';
  if (!e.nominas) return sinDatos(id, motivoSinNominas(e));
  if (nomina?.estado === 'aprobada') {
    return etapa(id, {
      estado: 'pendiente',
      nota: 'Por generar',
      titulo: 'Generar las liquidaciones',
      detalle: 'Se generan al cerrar la nómina.',
      accion: 'Ir al cierre',
      ruta: `${RUTAS.nomina}/${nomina.id}`,
    });
  }
  if (!nomina || !ESTADOS_LIQUIDADA.has(nomina.estado)) {
    return enEspera(id, 'Se generan al cerrar la nómina.');
  }
  if (!e.liquidaciones?.generadas) {
    return sinDatos(id, 'No se pudieron consultar las liquidaciones.');
  }
  const { generadas, porAutorizar, porRectificar } = e.liquidaciones;
  if (porAutorizar > 0) {
    return etapa(id, {
      estado: 'pendiente',
      nota: `${porAutorizar} por autorizar`,
      titulo: 'Autorizar las liquidaciones',
      detalle: `${porAutorizar} de ${generadas} por autorizar antes de pagar.`,
      accion: 'Ir a Liquidaciones',
    });
  }
  if (porRectificar > 0) {
    return etapa(id, {
      estado: 'pendiente',
      nota: `${porRectificar} por rectificar`,
      titulo: 'Rectificar las liquidaciones',
      detalle: `${porRectificar} de ${generadas} con una rectificación pedida.`,
      accion: 'Ir a Liquidaciones',
    });
  }
  return etapa(id, {
    estado: 'lista',
    nota: plural(generadas, 'generada'),
    titulo: 'Liquidaciones',
    detalle: `${plural(generadas, 'generada')}, sin nada por autorizar.`,
    accion: 'Ver liquidaciones',
  });
}

/** Sin Pagos en el plan, los pagos hechos se registran en Liquidaciones (PLAN-01). */
function etapaPagosSegunPlan(e: EntradaAvanceMes, nomina: NominaPeriodoResumen | null): EtapaMes {
  const pagos = etapaPagos(e, nomina);
  if (!e.sinPagos) return pagos;
  const { liquidaciones: ruta } = RUTAS;
  const accion = pagos.estado === 'pendiente' ? 'Ir a Liquidaciones' : 'Ver liquidaciones';
  return { ...pagos, pantalla: ruta, ruta, accion };
}

function etapaPagos(e: EntradaAvanceMes, nomina: NominaPeriodoResumen | null): EtapaMes {
  if (!e.nominas) return sinDatos('pagos', motivoSinNominas(e));
  if (!nomina || !ESTADOS_LIQUIDADA.has(nomina.estado)) {
    return enEspera('pagos', 'Se paga después de generar las liquidaciones.');
  }
  if (!e.liquidaciones?.generadas) return sinDatos('pagos', 'No se pudieron consultar los pagos.');
  const { generadas, porAutorizar, porRectificar, porPagar } = e.liquidaciones;
  if (porPagar > 0) {
    return etapa('pagos', {
      estado: 'pendiente',
      nota: `Falta${porPagar === 1 ? '' : 'n'} ${porPagar} de ${generadas}`,
      titulo: `Pagar los sueldos de ${e.etiquetaMes}`,
      detalle: `${porPagar} de ${generadas} sin pago registrado.`,
      accion: 'Ir a Pagos',
      dependeDeOtra: porPagar <= porAutorizar + porRectificar,
    });
  }
  return etapa('pagos', {
    estado: 'lista',
    nota: 'Pagados',
    titulo: 'Pagos',
    detalle: `${plural(generadas, 'sueldo pagado', 'sueldos pagados')}.`,
    accion: 'Ver pagos',
  });
}

function etapaDeclaraciones(e: EntradaAvanceMes, nomina: NominaPeriodoResumen | null): EtapaMes {
  const id = 'declaraciones';
  if (!e.nominas) return sinDatos(id, motivoSinNominas(e));
  if (!nomina || !ESTADOS_LIQUIDADA.has(nomina.estado)) {
    return enEspera(id, 'Se preparan después de generar las liquidaciones.');
  }
  if (!e.declaraciones) return sinDatos(id, 'No se pudo consultar si se enviaron.');
  const { previred, libro } = e.declaraciones;
  if (previred && libro) {
    return etapa(id, {
      estado: 'lista',
      nota: 'Enviadas',
      titulo: 'Declaraciones',
      detalle: 'Previred y el Libro de remuneraciones tienen su envío registrado.',
      accion: 'Ver declaraciones',
    });
  }
  const faltaPrevired = !previred;
  return etapa(id, {
    estado: 'pendiente',
    nota: previred ? 'Falta el Libro' : libro ? 'Falta Previred' : 'Sin enviar',
    titulo: `Declarar ${e.etiquetaMes}`,
    detalle: previred
      ? 'Falta registrar el envío del Libro de remuneraciones.'
      : libro
        ? 'Falta registrar el envío de Previred.'
        : 'Falta registrar el envío de Previred y del Libro de remuneraciones.',
    accion: faltaPrevired ? 'Ir a Previred' : 'Ir al Libro',
    queryParams: { pestana: faltaPrevired ? 'previred' : 'lre' },
  });
}

export function construirAvanceMes(e: EntradaAvanceMes): AvanceMes {
  const nomina = e.nominas ? nominaPrincipalDelMes(e.nominas, e.periodoYm) : null;
  const legal = e.nominas ? nominaLegalDelMes(e.nominas, e.periodoYm) : null;
  const etapas = [
    etapaParametros(e),
    etapaMovimientos(e, nomina),
    etapaNomina(e, nomina),
    etapaLiquidaciones(e, legal),
    etapaPagosSegunPlan(e, legal),
    etapaDeclaraciones(e, legal),
  ].map((actual) =>
    e.sinAcceso.includes(actual.id)
      ? {
          ...sinDatos(actual.id, 'Su perfil no ve este módulo.'),
          nota: 'Sin acceso',
          sinAcceso: true,
        }
      : actual,
  );
  const porHacer = etapas.filter((x) => x.estado === 'pendiente' && !x.dependeDeOtra);
  return {
    etapas,
    listas: etapas.filter((x) => x.estado === 'lista').length,
    siguiente: porHacer.find((x) => !x.alFinal) ?? porHacer[0] ?? null,
  };
}
