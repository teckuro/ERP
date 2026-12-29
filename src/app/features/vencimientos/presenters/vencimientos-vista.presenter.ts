import type { ShellAviso } from '../../../layout/shell-page-context.service';
import type { EstadoTono } from '../../../shared/components/ui/data-grid';
import type { EstadoVencimiento, Vencimiento } from '../models/vencimiento.model';
import { DIAS_PROXIMOS, diasEntre } from '../rules/vencimientos.rules';

/** Las que listan filas en la grilla. */
export type PestanaLista = 'pendientes' | 'proximos' | 'listos';
export type PestanaVencimientos = 'calendario' | PestanaLista;

/** En el orden de urgencia. */
export const ESTADOS_VENCIMIENTO: Readonly<
  Record<EstadoVencimiento, { texto: string; tono: EstadoTono }>
> = {
  vencido: { texto: 'Vencido', tono: 'critico' },
  hoy: { texto: 'Vence hoy', tono: 'critico' },
  proximo: { texto: 'Próximos días', tono: 'pendiente' },
  'a-tiempo': { texto: 'A tiempo', tono: 'curso' },
  listo: { texto: 'Listo', tono: 'listo' },
};

export interface FilaVencimiento extends Vencimiento {
  dias: number;
  plazo: string;
  estadoTexto: string;
  ordenEstado: number;
}

const contar = (cantidad: number, uno: string, varios: string): string =>
  `${cantidad} ${cantidad === 1 ? uno : varios}`;

export function textoPlazo(dias: number): string {
  if (dias === 0) return 'Hoy';
  return dias < 0 ? `Hace ${contar(-dias, 'día', 'días')}` : `En ${contar(dias, 'día', 'días')}`;
}

export function presentarVencimientos(
  vencimientos: readonly Vencimiento[],
  hoy: string,
): FilaVencimiento[] {
  const orden = Object.keys(ESTADOS_VENCIMIENTO);
  return vencimientos.map((item) => {
    const dias = diasEntre(hoy, item.fecha);
    return {
      ...item,
      dias,
      plazo: item.listo ? '—' : textoPlazo(dias),
      estadoTexto: ESTADOS_VENCIMIENTO[item.estado].texto,
      ordenEstado: orden.indexOf(item.estado),
    };
  });
}

export function filasDePestana(
  filas: readonly FilaVencimiento[],
  pestana: PestanaLista,
): FilaVencimiento[] {
  return filas.filter((fila) => {
    if (pestana === 'listos') return fila.listo;
    return !fila.listo && (pestana === 'pendientes' || fila.dias <= DIAS_PROXIMOS);
  });
}

export function textoFallos(fallos: readonly string[]): string {
  if (!fallos.length) return '';
  const lista =
    fallos.length === 1
      ? fallos[0]
      : `${fallos.slice(0, -1).join(', ')} y ${fallos[fallos.length - 1]}`;
  return `No se pudo leer: ${lista}.`;
}

/** El plazo pendiente más antiguo, que es el más urgente. */
export function avisoVencimientos(
  filas: readonly FilaVencimiento[],
  fallos: readonly string[],
): { aviso: Omit<ShellAviso, 'accion'>; urgente: FilaVencimiento | null } {
  const proximos = filasDePestana(filas, 'proximos').length;
  const urgente = filasDePestana(filas, 'pendientes')[0] ?? null;
  const resumen = proximos
    ? `${contar(proximos, 'plazo vencido', 'plazos vencidos')} o por vencer en ${DIAS_PROXIMOS} días`
    : `Nada en los próximos ${DIAS_PROXIMOS} días`;
  const contexto = !urgente
    ? 'Vencimientos'
    : urgente.dias === 0
      ? 'Vence hoy'
      : urgente.dias < 0
        ? `Vencido ${textoPlazo(urgente.dias).toLowerCase()}`
        : `Vence ${textoPlazo(urgente.dias).toLowerCase()}`;
  const titulo =
    urgente?.titulo ?? (fallos.length ? 'No se pudo revisar todo' : 'Todo está al día');
  return {
    urgente,
    aviso: {
      contexto,
      titulo,
      detalle: textoFallos(fallos) || resumen,
      cantidad: proximos || undefined,
    },
  };
}
