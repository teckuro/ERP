import { feriadosDe } from '../../../shared/dominio/feriados';
import type { EntradaMensualMotor } from '../models/proceso-mensual.model';
import { diasEnMes } from './proceso-mensual-motor-entradas.rules';

/**
 * Semana corrida (artículo 45 del Código del Trabajo), con el cálculo mensual que admite la
 * Dirección del Trabajo (ord. 833 de 2024 y Suplemento LRE, 2104): variables del mes ÷ días que
 * debía trabajar × domingos y festivos.
 */
const DOMINGO = 7;
const MINIMO_DIAS_SEMANA = 5;

/** Días seguidos en que no debía trabajar: licencia o permiso. */
export interface AusenciaJustificada {
  /** `aaaa-mm-dd`; `null` si el movimiento no lo dice. */
  desde: string | null;
  dias: number;
}

export type ResultadoSemanaCorrida =
  | { estado: 'calculada'; monto: number; diasTrabajo: number; descansos: number }
  | {
      estado:
        'menos_de_cinco_dias' | 'trabaja_domingo' | 'ausencia_sin_fecha' | 'sin_dias_de_trabajo';
    };

export function calcularSemanaCorrida(args: {
  /** `aaaa-mm` */
  periodo: string;
  /** Suma de las remuneraciones variables del mes. */
  base: number;
  /** 1 es lunes y 7, domingo. */
  diasLaborables: readonly number[];
  fechaIngreso?: string | null;
  fechaRetiro?: string | null;
  ausencias?: readonly AusenciaJustificada[];
}): ResultadoSemanaCorrida {
  const laborables = new Set(args.diasLaborables);
  if (laborables.size < MINIMO_DIAS_SEMANA) return { estado: 'menos_de_cinco_dias' };
  // Descansa en días que cambian cada semana y la ficha no los guarda.
  if (laborables.has(DOMINGO)) return { estado: 'trabaja_domingo' };
  const ausencias = args.ausencias ?? [];
  if (ausencias.some((a) => !a.desde)) return { estado: 'ausencia_sin_fecha' };

  const [anio, mes] = args.periodo.split('-').map(Number);
  const feriados = feriadosDe(anio);
  const justificados = new Set(
    ausencias.flatMap(({ desde, dias }) => {
      const inicio = Date.parse(`${desde!.slice(0, 10)}T00:00:00Z`);
      return Array.from({ length: Math.ceil(dias) }, (_, i) =>
        new Date(inicio + i * 86_400_000).toISOString().slice(0, 10),
      );
    }),
  );

  let diasTrabajo = 0;
  let descansos = 0;
  for (let dia = 1; dia <= diasEnMes(args.periodo); dia++) {
    const fecha = new Date(Date.UTC(anio, mes - 1, dia));
    const iso = fecha.toISOString().slice(0, 10);
    if (args.fechaIngreso && iso < args.fechaIngreso.slice(0, 10)) continue;
    if (args.fechaRetiro && iso > args.fechaRetiro.slice(0, 10)) continue;
    if (justificados.has(iso)) continue;
    const semana = fecha.getUTCDay() || DOMINGO;
    if (semana === DOMINGO || feriados.has(iso)) descansos++;
    else if (laborables.has(semana)) diasTrabajo++;
  }
  if (diasTrabajo === 0) return { estado: 'sin_dias_de_trabajo' };
  return {
    estado: 'calculada',
    monto: Math.round((args.base / diasTrabajo) * descansos),
    diasTrabajo,
    descansos,
  };
}

/**
 * Licencias y permisos del mes. La falta injustificada no entra: ese día debía trabajar, así que
 * sigue contando en la división.
 */
export function ausenciasJustificadas(
  entradas: readonly EntradaMensualMotor[],
): AusenciaJustificada[] {
  return entradas.flatMap((entrada) => {
    const motivo = entrada.metadata?.['codigoMotivoAusencia'];
    const dias = entrada.cantidad ?? 0;
    if (typeof motivo !== 'string' || !motivo || motivo === 'AUSENCIA_INJUSTIFICADA') return [];
    if (!(dias > 0) || (entrada.unidad ?? 'dias').toLowerCase().startsWith('hora')) return [];
    const fecha = entrada.metadata?.['fechaEvento'];
    return [{ desde: typeof fecha === 'string' && fecha ? fecha : null, dias }];
  });
}
