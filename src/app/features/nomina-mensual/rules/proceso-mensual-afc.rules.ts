/**
 * Seguro de cesantía (AFC) por trabajador, Ley 19.728.
 *
 * - Art. 2: no quedan afectos los menores de 18 años (hasta que los cumplan) ni
 *   los pensionados, salvo los pensionados por invalidez parcial.
 * - Art. 5: indefinido 0,6 % trabajador + 2,4 % empleador; plazo fijo, obra o
 *   servicio y casa particular (Ley 21.269) solo empleador 3 %. Las tasas salen
 *   de `afc_parametro`, que además dice si el seguro y el aporte del trabajador
 *   aplican al tipo de contrato (`aplica_seguro`, `aplica_trabajador`).
 * - Art. 5 (Ley 20.328): con 11 años o más en la misma relación laboral el
 *   trabajador deja de cotizar y el empleador aporta solo al Fondo de Cesantía
 *   Solidario (0,8 %, parámetro `AFC_EMPLEADOR_INDEFINIDO_11_ANOS_MAS`).
 *
 * Lógica pura: el motor (navegador y Edge Function `calcular-nomina`) la usa.
 */
import type { AfcParametro } from '../../parametros-generales/models/parametro-general.model';

/** El seguro rige desde el 01-10-2002: los años previos no cuentan como cotizados. */
const INICIO_SEGURO_CESANTIA = '2002-10-01';
const ANIOS_TOPE_COTIZACION = 11;

export type MotivoAfcNoAplica = 'MENOR_18' | 'PENSIONADO' | 'CONTRATO_SIN_SEGURO';

export interface AfcTrabajadorEntrada {
  catalogo: readonly AfcParametro[];
  /** Período de la nómina, `YYYY-MM`. */
  periodo: string;
  tipoContrato: string | null;
  fechaIngreso?: string | null;
  fechaNacimiento?: string | null;
  /** Pensionado por vejez, invalidez total u otra pensión que excluye del seguro. */
  pensionado?: boolean | null;
  pensionadoInvalidezParcial?: boolean | null;
  /** Tasa empleador con 11 años o más (en % o fracción, como el resto de los parámetros). */
  tasaEmpleadorOnceAniosMas?: number | null;
}

export type AfcTrabajadorResultado =
  | { estado: 'falta_parametro' }
  | { estado: 'no_aplica'; motivo: MotivoAfcNoAplica; parametro: AfcParametro | null }
  | {
      estado: 'aplica';
      parametro: AfcParametro;
      /** Tasas tal como vienen del parámetro (el motor las normaliza). */
      tasaTrabajador: number | null;
      tasaEmpleador: number | null;
      onceAniosOMas: boolean;
    };

export function resolverAfcTrabajador(entrada: AfcTrabajadorEntrada): AfcTrabajadorResultado {
  const finPeriodo = ultimoDiaPeriodo(entrada.periodo);

  if (
    entrada.fechaNacimiento &&
    finPeriodo &&
    aniosCumplidos(entrada.fechaNacimiento, finPeriodo) < 18
  ) {
    return { estado: 'no_aplica', motivo: 'MENOR_18', parametro: null };
  }
  if (entrada.pensionado && !entrada.pensionadoInvalidezParcial) {
    return { estado: 'no_aplica', motivo: 'PENSIONADO', parametro: null };
  }

  const parametro = buscarParametroAfc(entrada.catalogo, entrada.tipoContrato);
  if (!parametro) {
    return { estado: 'falta_parametro' };
  }
  if (parametro.aplicaSeguro === false) {
    return { estado: 'no_aplica', motivo: 'CONTRATO_SIN_SEGURO', parametro };
  }

  const tasaTrabajadorBase = parametro.aplicaTrabajador === false ? 0 : parametro.tasaTrabajador;
  const onceAniosOMas =
    normalizar(parametro.codigoTipoContrato) === 'INDEFINIDO' &&
    cumpleOnceAniosCesantia(entrada.fechaIngreso, entrada.periodo);

  if (onceAniosOMas) {
    return {
      estado: 'aplica',
      parametro,
      tasaTrabajador: 0,
      tasaEmpleador: entrada.tasaEmpleadorOnceAniosMas ?? parametro.tasaEmpleador,
      onceAniosOMas,
    };
  }

  return {
    estado: 'aplica',
    parametro,
    tasaTrabajador: tasaTrabajadorBase,
    tasaEmpleador: parametro.tasaEmpleador,
    onceAniosOMas,
  };
}

/** 11 años o más con la empresa, contados desde que rige el seguro. */
export function cumpleOnceAniosCesantia(
  fechaIngreso: string | null | undefined,
  periodo: string,
): boolean {
  const finPeriodo = ultimoDiaPeriodo(periodo);
  return (
    !!fechaIngreso &&
    !!finPeriodo &&
    aniosCumplidos(maxFecha(fechaIngreso, INICIO_SEGURO_CESANTIA), finPeriodo) >=
      ANIOS_TOPE_COTIZACION
  );
}

export function buscarParametroAfc(
  catalogo: readonly AfcParametro[],
  tipoContrato: string | null,
): AfcParametro | null {
  const tipo = normalizar(tipoContrato);
  if (!tipo) return null;
  return (
    catalogo.find((a) => normalizar(a.codigoTipoContrato) === tipo) ??
    catalogo.find((a) => tipo.includes(normalizar(a.codigoTipoContrato))) ??
    null
  );
}

/** Años completos cumplidos entre dos fechas `YYYY-MM-DD`. */
export function aniosCumplidos(desde: string, hasta: string): number {
  const [ad, md, dd] = desde.slice(0, 10).split('-').map(Number);
  const [ah, mh, dh] = hasta.slice(0, 10).split('-').map(Number);
  if (![ad, md, dd, ah, mh, dh].every(Number.isFinite)) return 0;
  let anios = ah - ad;
  if (mh < md || (mh === md && dh < dd)) anios -= 1;
  return anios;
}

function ultimoDiaPeriodo(periodo: string): string | null {
  const [anio, mes] = periodo.split('-').map(Number);
  if (!Number.isFinite(anio) || !Number.isFinite(mes) || mes < 1 || mes > 12) return null;
  const ultimo = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  return `${anio}-${String(mes).padStart(2, '0')}-${String(ultimo).padStart(2, '0')}`;
}

function maxFecha(a: string, b: string): string {
  return a.slice(0, 10) > b ? a.slice(0, 10) : b;
}

function normalizar(valor: string | null | undefined): string {
  return (valor ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toUpperCase();
}
