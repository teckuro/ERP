import type { PeriodoActivoService } from '../core/services/periodo-activo.service';
import { desplazarPeriodo, esPeriodoRemuneracionValido } from '../shared/dominio/periodo';
import type { ShellMes } from './shell-page-context.service';

/**
 * Mes de trabajo en la ruta de la cabecera, con flechas para cambiarlo. El cambio vale
 * para todo el ERP. `bloqueado` apaga las flechas mientras la pantalla guarda. `irAlMes`
 * reemplaza el cambio directo en las pantallas que además llevan el mes en la URL.
 */
export function mesDeTrabajo(
  periodoActivo: Pick<PeriodoActivoService, 'periodoYm' | 'etiqueta' | 'setPeriodoYm'>,
  bloqueado = false,
  irAlMes = (ym: string): void => periodoActivo.setPeriodoYm(ym),
): ShellMes {
  const ir = (meses: number) => {
    const destino = desplazarPeriodo(periodoActivo.periodoYm(), meses);
    return esPeriodoRemuneracionValido(destino) && !bloqueado ? () => irAlMes(destino) : null;
  };
  return { etiqueta: periodoActivo.etiqueta(), anterior: ir(-1), siguiente: ir(1) };
}
