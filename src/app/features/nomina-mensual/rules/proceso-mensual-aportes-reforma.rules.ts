import type { ReformaPrevisionalParametro } from '../../parametros-generales/models/parametro-general.model';

/** Ley 21.735: primera remuneración con aporte del empleador. */
const PERIODO_INICIO_REFORMA = '2025-08';
/** Desde estas remuneraciones el seguro social («SIS + CEV») incluye el SIS y la RIMA entra en la base. */
export const PERIODO_INICIO_SIS_CEV = '2026-08';
const EDAD_SIN_APORTES = 65;
const EDAD_EXENCION_AFP_MUJER = 60;
const DIAS_MAXIMOS_RIMA = 30;

/** Fila vigente el primer día del período. */
export function resolverReformaPeriodo(
  filas: readonly ReformaPrevisionalParametro[],
  periodo: string,
): ReformaPrevisionalParametro | null {
  if (periodo < PERIODO_INICIO_REFORMA) return null;
  const dia = `${periodo}-01`;
  return (
    filas
      .filter((f) => f.vigenciaInicio <= dia && (f.vigenciaFin == null || f.vigenciaFin >= dia))
      .sort((a, b) => b.vigenciaInicio.localeCompare(a.vigenciaInicio))[0] ?? null
  );
}

export function requiereReforma(periodo: string): boolean {
  return periodo >= PERIODO_INICIO_REFORMA;
}

export interface CondicionAportes {
  periodo: string;
  fechaNacimiento: string | null;
  pensionado: boolean | null;
  pensionadoInvalidezParcial: boolean | null;
  /** Se acogió por escrito a la exención del art. 69 DL 3.500. */
  exentoAfp?: boolean;
  /** Ley 18.156: no cotiza en el sistema de pensiones chileno. */
  tecnicoExtranjeroExento?: boolean;
}

/** Quién queda fuera del SIS y de los aportes de la reforma (cuenta individual, CRP y CEV). */
export function resolverExclusionAportes(condicion: CondicionAportes): {
  sis: boolean;
  reforma: boolean;
  motivo: 'EDAD_65' | 'PENSIONADO' | 'INVALIDEZ_PARCIAL' | 'EXENTO_ART_69' | 'TECNICO_EXTRANJERO' | null;
} {
  if (condicion.tecnicoExtranjeroExento) {
    return { sis: true, reforma: true, motivo: 'TECNICO_EXTRANJERO' };
  }
  if (cumplioEdad(condicion.fechaNacimiento, condicion.periodo, EDAD_SIN_APORTES)) {
    return { sis: true, reforma: true, motivo: 'EDAD_65' };
  }
  // SP, oficio 24.851 de 2025: con la exencion la empresa no paga SIS ni los aportes de la Ley 21.735.
  if (condicion.exentoAfp) {
    return { sis: true, reforma: true, motivo: 'EXENTO_ART_69' };
  }
  if (condicion.pensionadoInvalidezParcial === true) {
    return { sis: true, reforma: false, motivo: 'INVALIDEZ_PARCIAL' };
  }
  if (condicion.pensionado === true) {
    return { sis: true, reforma: true, motivo: 'PENSIONADO' };
  }
  return { sis: false, reforma: false, motivo: null };
}

/**
 * Art. 69 DL 3.500: pensionados por vejez o invalidez total, hombres de 65 y mujeres de 60 no
 * están obligados a cotizar en la AFP (10 % y comisión); la salud sí. No es automático: deben pedirlo
 * por escrito y no es retroactivo, así que exige la marca de la ficha, su respaldo y su fecha.
 */
export function puedeEximirseDeAfp(persona: {
  periodo: string;
  fechaNacimiento: string | null;
  sexo: string | null;
  pensionado: boolean | null;
}): boolean {
  const edad = persona.sexo?.trim().toUpperCase().startsWith('F')
    ? EDAD_EXENCION_AFP_MUJER
    : EDAD_SIN_APORTES;
  return (
    persona.pensionado === true || cumplioEdad(persona.fechaNacimiento, persona.periodo, edad)
  );
}

/** Edad cumplida al primer día del mes. Sin fecha de nacimiento se cotiza. */
function cumplioEdad(fechaNacimiento: string | null, periodo: string, edad: number): boolean {
  const partes = /^(\d{4})(-\d{2}-\d{2})/.exec(fechaNacimiento?.trim() ?? '');
  if (!partes) return false;
  return `${Number(partes[1]) + edad}${partes[2]}` <= `${periodo}-01`;
}

/**
 * Renta imponible del mes anterior a la licencia ÷ 30 × días de licencia (máximo 30).
 * Ni la renta anterior ni su suma con la renta del mes superan el tope: el de AFP o, para el
 * seguro de cesantía, el suyo.
 */
export function calcularRima(args: {
  rentaMesAnterior: number;
  diasLicencia: number;
  baseImponible: number;
  tope: number | null;
}): number {
  const dias = Math.min(args.diasLicencia, DIAS_MAXIMOS_RIMA);
  const renta = Math.min(args.rentaMesAnterior, args.tope ?? Infinity);
  const rima = Math.round((renta / DIAS_MAXIMOS_RIMA) * dias);
  return args.tope == null ? rima : Math.min(rima, Math.max(0, args.tope - args.baseImponible));
}

/**
 * Tasa de expectativa de vida (fracción). Desde 2026-08 la tasa del seguro social incluye el
 * SIS, así que se resta; antes es solo expectativa de vida. Negativa = dato incoherente.
 */
export function tasaExpectativaVida(
  seguroSocialSisCevPorcentaje: number,
  tasaSis: number,
  periodo: string,
): number {
  const total = seguroSocialSisCevPorcentaje / 100;
  return periodo >= PERIODO_INICIO_SIS_CEV ? total - tasaSis : total;
}
